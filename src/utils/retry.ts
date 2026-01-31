import { getLogger } from './logger.js';

const logger = getLogger();

export interface RetryOptions {
  maxRetries?: number;
  initialDelay?: number;
  maxDelay?: number;
  factor?: number;
  shouldRetry?: (error: Error) => boolean;
}

const DEFAULT_OPTIONS: Required<RetryOptions> = {
  maxRetries: 3,
  initialDelay: 1000,
  maxDelay: 30000,
  factor: 2,
  shouldRetry: (error: Error) => {
    // Retry on network errors and rate limits
    const retryablePatterns = [
      /ECONNREFUSED/,
      /ETIMEDOUT/,
      /ENOTFOUND/,
      /429/, // Rate limit
      /5\d{2}/, // Server errors
    ];
    return retryablePatterns.some(pattern => pattern.test(error.message));
  },
};

/**
 * Execute function with exponential backoff retry
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  let lastError: Error | undefined;
  let delay = opts.initialDelay;

  for (let attempt = 0; attempt <= opts.maxRetries; attempt++) {
    try {
      logger.debug(`Attempt ${attempt + 1}/${opts.maxRetries + 1}`);
      return await fn();
    } catch (error) {
      lastError = error as Error;

      // Check if we should retry
      if (attempt < opts.maxRetries && opts.shouldRetry(lastError)) {
        logger.warn(
          `Attempt ${attempt + 1} failed: ${lastError.message}. Retrying in ${delay}ms...`
        );

        await sleep(delay);

        // Exponential backoff
        delay = Math.min(delay * opts.factor, opts.maxDelay);
      } else {
        // Don't retry, throw the error
        break;
      }
    }
  }

  logger.error(`All ${opts.maxRetries + 1} attempts failed`);
  throw lastError || new Error('Unknown error');
}

/**
 * Sleep for specified milliseconds
 */
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Retry with progress callback
 */
export async function withRetryProgress<T>(
  fn: () => Promise<T>,
  onProgress: (attempt: number, maxAttempts: number, delay: number) => void,
  options: RetryOptions = {}
): Promise<T> {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  let lastError: Error | undefined;
  let delay = opts.initialDelay;

  for (let attempt = 0; attempt <= opts.maxRetries; attempt++) {
    try {
      onProgress(attempt + 1, opts.maxRetries + 1, delay);
      return await fn();
    } catch (error) {
      lastError = error as Error;

      if (attempt < opts.maxRetries && opts.shouldRetry(lastError)) {
        await sleep(delay);
        delay = Math.min(delay * opts.factor, opts.maxDelay);
      } else {
        break;
      }
    }
  }

  throw lastError || new Error('Unknown error');
}

/**
 * Retry specifically for fetch requests
 */
export async function fetchWithRetry(
  url: string,
  init?: RequestInit,
  options: RetryOptions = {}
): Promise<Response> {
  return withRetry(async () => {
    const response = await fetch(url, init);

    // Throw on HTTP errors to trigger retry
    if (!response.ok) {
      const error = new Error(`HTTP ${response.status}: ${response.statusText}`);
      throw error;
    }

    return response;
  }, options);
}
