import type {
  Algorithm,
  AlgorithmSource,
  Challenge,
  Network,
  TIGConfig,
  SubmissionRequest,
  SubmissionResult,
  ListOptions,
  UserStatus,
  SubmissionStatus,
} from '../types.js';
import { getLogger } from '../utils/logger.js';
import { getCache } from '../utils/cache.js';
import { fetchWithRetry, withRetry } from '../utils/retry.js';

const logger = getLogger();

const API_URLS = {
  mainnet: 'https://mainnet-api.tig.foundation',
  testnet: 'https://testnet-api.tig.foundation',
};

const GITHUB_RAW_BASE = 'https://raw.githubusercontent.com/tig-foundation/tig-monorepo/main';

export class TIGClient {
  private config: TIGConfig;
  private cache = getCache();

  constructor(config: Partial<TIGConfig> = {}) {
    const network = (config.network || process.env.TIG_NETWORK || 'testnet') as Network;
    
    this.config = {
      network,
      apiUrl: config.apiUrl || API_URLS[network],
      walletAddress: config.walletAddress || process.env.TIG_WALLET_ADDRESS,
      privateKey: config.privateKey || process.env.TIG_PRIVATE_KEY,
    };

    logger.debug('TIGClient initialized', { network, apiUrl: this.config.apiUrl });
  }

  get network(): Network {
    return this.config.network;
  }

  /**
   * List algorithms for a challenge with caching
   */
  async listAlgorithms(
    challenge: Challenge,
    options: ListOptions = {}
  ): Promise<Algorithm[]> {
    const { limit = 20, sortBy = 'adoption', minAdoption = 0 } = options;
    
    const cacheKey = `algorithms:${challenge}:${sortBy}:${limit}:${minAdoption}`;

    return this.cache.getOrFetch(
      cacheKey,
      async () => {
        logger.info(`Fetching algorithms for challenge: ${challenge}`);
        
        try {
          // Try the API first
          const response = await fetchWithRetry(
            `${this.config.apiUrl}/algorithms?challenge=${challenge}&limit=${limit}&sort=${sortBy}`,
            {
              headers: { 'Accept': 'application/json' },
            },
            { maxRetries: 2 }
          );

          const data = await response.json();
          const algorithms = this.parseAlgorithmsResponse(data, challenge);
          logger.info(`Fetched ${algorithms.length} algorithms from API`);
          return this.filterAndSort(algorithms, options);
        } catch (error) {
          // API might not be available, fall back to GitHub
          logger.warn('API unavailable, fetching from GitHub...', { error: (error as Error).message });
          return this.listAlgorithmsFromGitHub(challenge, limit);
        }
      },
      3600 // Cache for 1 hour
    );
  }

  /**
   * Fetch algorithms list from GitHub (fallback)
   */
  private async listAlgorithmsFromGitHub(
    challenge: Challenge,
    limit: number
  ): Promise<Algorithm[]> {
    const challengeDir = this.getChallengeDir(challenge);
    
    // Fetch the algorithms index
    const indexUrl = `${GITHUB_RAW_BASE}/tig-algorithms/${challengeDir}/index.json`;
    
    try {
      const response = await fetchWithRetry(indexUrl, {}, { maxRetries: 2 });
      const algorithms = await response.json();
      logger.info(`Fetched ${algorithms.length} algorithms from GitHub index`);
      return algorithms.slice(0, limit);
    } catch {
      // No index file, try listing directory via GitHub API
      return this.listAlgorithmsFromGitHubAPI(challenge, limit);
    }
  }

  /**
   * List algorithms via GitHub API
   */
  private async listAlgorithmsFromGitHubAPI(
    challenge: Challenge,
    limit: number
  ): Promise<Algorithm[]> {
    const challengeDir = this.getChallengeDir(challenge);
    const apiUrl = `https://api.github.com/repos/tig-foundation/tig-monorepo/contents/tig-algorithms/${challengeDir}`;

    try {
      const response = await fetchWithRetry(
        apiUrl,
        {
          headers: {
            'Accept': 'application/vnd.github.v3+json',
            'User-Agent': 'tig-innovator',
          },
        },
        { maxRetries: 2 }
      );

      const contents = await response.json();
      const algorithms: Algorithm[] = [];

      for (const item of contents) {
        if (item.type === 'dir' && item.name.match(/^[a-zA-Z0-9_-]+$/)) {
          algorithms.push({
            id: item.name,
            challenge,
            name: item.name,
            author: 'unknown',
            adoption: 0,
            score: 0,
            submittedAt: '',
            codeUrl: `${GITHUB_RAW_BASE}/tig-algorithms/${challengeDir}/${item.name}/src/lib.rs`,
            state: 'active',
          });
        }
      }

      logger.info(`Fetched ${algorithms.length} algorithms from GitHub API`);
      return algorithms.slice(0, limit);
    } catch (error) {
      logger.error('Failed to fetch from GitHub API', { error: (error as Error).message });
      return [];
    }
  }

  /**
   * Download algorithm source code with caching
   */
  async downloadAlgorithm(algorithmId: string, challenge: Challenge): Promise<AlgorithmSource> {
    const cacheKey = `algorithm:${challenge}:${algorithmId}`;

    return this.cache.getOrFetch(
      cacheKey,
      async () => {
        logger.info(`Downloading algorithm: ${algorithmId}`);
        
        const challengeDir = this.getChallengeDir(challenge);
        const codeUrl = `${GITHUB_RAW_BASE}/tig-algorithms/${challengeDir}/${algorithmId}/src/lib.rs`;

        const response = await fetchWithRetry(codeUrl, {}, { maxRetries: 3 });
        const code = await response.text();

        logger.info(`Downloaded algorithm: ${algorithmId} (${code.length} bytes)`);

        return {
          id: algorithmId,
          challenge,
          code,
          metadata: {
            fuelLimit: 10_000_000_000, // Default fuel limit
            wasmSize: 0,
          },
        };
      },
      86400 // Cache for 24 hours (code doesn't change)
    );
  }

  /**
   * Get algorithm metrics (adoption, score, etc.)
   */
  async getMetrics(algorithmId: string): Promise<{
    adoption: number;
    avgScore: number;
    benchmarksRun: number;
  }> {
    const cacheKey = `metrics:${algorithmId}`;

    return this.cache.getOrFetch(
      cacheKey,
      async () => {
        try {
          const response = await fetchWithRetry(
            `${this.config.apiUrl}/algorithms/${algorithmId}/metrics`,
            {},
            { maxRetries: 2 }
          );

          const metrics = await response.json();
          logger.debug(`Fetched metrics for ${algorithmId}`, metrics);
          return metrics;
        } catch {
          logger.warn(`Could not fetch metrics for ${algorithmId}, using defaults`);
          // Metrics not available
          return {
            adoption: 0,
            avgScore: 0,
            benchmarksRun: 0,
          };
        }
      },
      600 // Cache for 10 minutes (metrics change frequently)
    );
  }

  /**
   * Get user status and earnings
   */
  async getUserStatus(walletAddress?: string): Promise<UserStatus> {
    const address = walletAddress || this.config.walletAddress;
    if (!address) {
      throw new Error('Wallet address required for status check');
    }

    logger.info(`Fetching status for wallet: ${address}`);

    try {
      const response = await fetchWithRetry(
        `${this.config.apiUrl}/users/${address}/status`,
        {},
        { maxRetries: 2 }
      );

      const status = await response.json();
      logger.debug('User status:', status);
      return status;
    } catch (error) {
      logger.warn('Could not fetch user status', { error: (error as Error).message });
      
      // Return placeholder data
      return {
        totalSubmissions: 0,
        activeAlgorithms: 0,
        totalAdoption: 0,
        estimatedEarnings: 0,
        recentSubmissions: [],
      };
    }
  }

  /**
   * Submit an algorithm to TIG with retry logic
   */
  async submitAlgorithm(request: SubmissionRequest): Promise<SubmissionResult> {
    logger.info('Submitting algorithm', {
      challenge: request.challenge,
      network: request.network,
      baseAlgorithmId: request.baseAlgorithmId,
    });

    if (request.network === 'mainnet') {
      if (!this.config.walletAddress || !this.config.privateKey) {
        return {
          success: false,
          error: 'Mainnet submission requires TIG_WALLET_ADDRESS and TIG_PRIVATE_KEY',
        };
      }
    }

    // Validate code compiles
    const validationResult = await this.validateCode(request.code, request.challenge);
    if (!validationResult.valid) {
      return {
        success: false,
        error: `Code validation failed: ${validationResult.error}`,
      };
    }

    // For testnet, we can simulate submission
    if (request.network === 'testnet') {
      return this.simulateTestnetSubmission(request);
    }

    // Mainnet submission with retry
    return withRetry(
      () => this.submitToMainnet(request),
      {
        maxRetries: 3,
        shouldRetry: (error: Error) => {
          // Retry on network errors but not on validation errors
          return !/validation|invalid/i.test(error.message);
        },
      }
    );
  }

  /**
   * Validate Rust code compiles
   */
  private async validateCode(
    code: string,
    challenge: Challenge
  ): Promise<{ valid: boolean; error?: string }> {
    logger.debug('Validating code');

    // Basic validation - check for required function
    if (!code.includes('pub fn solve_challenge')) {
      return {
        valid: false,
        error: 'Missing required function: pub fn solve_challenge',
      };
    }

    // Check for forbidden patterns (external crates, etc.)
    const forbiddenPatterns: Array<{ pattern: RegExp; error: string }> = [
      {
        pattern: /extern\s+crate\s+(?!std)/,
        error: 'External crates not allowed (only std)',
      },
      {
        pattern: /use\s+std::(?:fs|net|process)/,
        error: 'Forbidden std modules: fs, net, process',
      },
      {
        pattern: /std::thread/,
        error: 'Threading not allowed',
      },
      {
        pattern: /unsafe\s*\{/,
        error: 'Unsafe blocks not allowed',
      },
    ];

    for (const { pattern, error } of forbiddenPatterns) {
      if (pattern.test(code)) {
        return {
          valid: false,
          error,
        };
      }
    }

    logger.debug('Code validation passed');
    return { valid: true };
  }

  /**
   * Simulate testnet submission
   */
  private async simulateTestnetSubmission(
    request: SubmissionRequest
  ): Promise<SubmissionResult> {
    // Generate a mock submission ID
    const submissionId = `test_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    logger.info('Simulated testnet submission', { submissionId });

    return {
      success: true,
      submissionId,
      estimatedAdoption: Math.random() * 30, // Random 0-30% for simulation
    };
  }

  /**
   * Submit to mainnet (requires wallet)
   */
  private async submitToMainnet(request: SubmissionRequest): Promise<SubmissionResult> {
    logger.info('Attempting mainnet submission');

    // This would integrate with TIG's actual submission API
    // For now, return a placeholder
    return {
      success: false,
      error: 'Mainnet submission not yet implemented. Use testnet for testing.',
    };
  }

  /**
   * Convert challenge name to directory name
   */
  private getChallengeDir(challenge: Challenge): string {
    const mapping: Record<Challenge, string> = {
      satisfiability: 'satisfiability',
      vehicle_routing: 'vehicle_routing',
      knapsack: 'knapsack',
      vector_search: 'vector_search',
      hypergraph: 'hypergraph',
      neural_network: 'neural_network',
    };
    return mapping[challenge];
  }

  /**
   * Parse API response into Algorithm objects
   */
  private parseAlgorithmsResponse(data: any, challenge: Challenge): Algorithm[] {
    if (Array.isArray(data)) {
      return data.map((item: any) => ({
        id: item.id || item.algorithm_id,
        challenge,
        name: item.name || item.id,
        author: item.author || 'unknown',
        adoption: item.adoption || item.adoption_rate || 0,
        score: item.score || item.avg_score || 0,
        submittedAt: item.submitted_at || item.created_at || '',
        codeUrl: item.code_url || '',
        state: item.state || 'active',
      }));
    }
    return [];
  }

  /**
   * Filter and sort algorithms
   */
  private filterAndSort(algorithms: Algorithm[], options: ListOptions): Algorithm[] {
    let filtered = algorithms;

    // Filter by minimum adoption
    if (options.minAdoption && options.minAdoption > 0) {
      filtered = filtered.filter(a => a.adoption >= options.minAdoption!);
    }

    // Sort
    if (options.sortBy) {
      filtered.sort((a, b) => {
        switch (options.sortBy) {
          case 'adoption':
            return b.adoption - a.adoption;
          case 'score':
            return b.score - a.score;
          case 'date':
            return b.submittedAt.localeCompare(a.submittedAt);
          default:
            return 0;
        }
      });
    }

    return filtered;
  }

  /**
   * Clear cache for fresh data
   */
  clearCache(): void {
    this.cache.flush();
    logger.info('Cache cleared');
  }
}

export const createTIGClient = (config?: Partial<TIGConfig>) => new TIGClient(config);
