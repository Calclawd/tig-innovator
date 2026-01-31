import ora, { Ora } from 'ora';
import chalk from 'chalk';

export interface ProgressOptions {
  total?: number;
  current?: number;
  message?: string;
}

export class ProgressTracker {
  private spinner: Ora | null = null;
  private startTime: number = 0;
  private total: number = 0;
  private current: number = 0;

  /**
   * Start tracking progress
   */
  start(message: string, total?: number): void {
    this.startTime = Date.now();
    this.total = total || 0;
    this.current = 0;
    this.spinner = ora(message).start();
  }

  /**
   * Update progress
   */
  update(current: number, message?: string): void {
    if (!this.spinner) return;

    this.current = current;
    const progress = this.formatProgress();
    const elapsed = this.formatElapsed();
    const eta = this.formatETA();

    let text = message || this.spinner.text;
    if (progress) {
      text += ` ${progress}`;
    }
    if (elapsed) {
      text += ` ${chalk.dim(`[${elapsed}]`)}`;
    }
    if (eta) {
      text += ` ${chalk.dim(`ETA: ${eta}`)}`;
    }

    this.spinner.text = text;
  }

  /**
   * Update just the message
   */
  updateMessage(message: string): void {
    if (!this.spinner) return;
    this.spinner.text = message;
  }

  /**
   * Mark as success
   */
  succeed(message?: string): void {
    if (!this.spinner) return;
    
    const elapsed = this.formatElapsed();
    let text = message || this.spinner.text;
    if (elapsed) {
      text += ` ${chalk.dim(`[${elapsed}]`)}`;
    }

    this.spinner.succeed(text);
    this.spinner = null;
  }

  /**
   * Mark as failed
   */
  fail(message?: string): void {
    if (!this.spinner) return;
    this.spinner.fail(message || this.spinner.text);
    this.spinner = null;
  }

  /**
   * Mark as warning
   */
  warn(message?: string): void {
    if (!this.spinner) return;
    this.spinner.warn(message || this.spinner.text);
    this.spinner = null;
  }

  /**
   * Stop without marking success/fail
   */
  stop(): void {
    if (!this.spinner) return;
    this.spinner.stop();
    this.spinner = null;
  }

  /**
   * Check if currently tracking
   */
  isActive(): boolean {
    return this.spinner !== null;
  }

  /**
   * Format progress percentage
   */
  private formatProgress(): string {
    if (this.total <= 0) return '';
    const percent = Math.round((this.current / this.total) * 100);
    return chalk.cyan(`${this.current}/${this.total} (${percent}%)`);
  }

  /**
   * Format elapsed time
   */
  private formatElapsed(): string {
    const elapsed = Date.now() - this.startTime;
    return this.formatDuration(elapsed);
  }

  /**
   * Format estimated time remaining
   */
  private formatETA(): string {
    if (this.total <= 0 || this.current <= 0) return '';

    const elapsed = Date.now() - this.startTime;
    const rate = this.current / elapsed;
    const remaining = (this.total - this.current) / rate;

    if (!isFinite(remaining) || remaining < 0) return '';
    return this.formatDuration(remaining);
  }

  /**
   * Format duration in ms to human readable string
   */
  private formatDuration(ms: number): string {
    const seconds = Math.floor(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);

    if (hours > 0) {
      return `${hours}h ${minutes % 60}m`;
    }
    if (minutes > 0) {
      return `${minutes}m ${seconds % 60}s`;
    }
    return `${seconds}s`;
  }
}

/**
 * Multi-step progress tracker
 */
export class MultiStepProgress {
  private steps: string[];
  private currentStep: number = 0;
  private tracker: ProgressTracker;

  constructor(steps: string[]) {
    this.steps = steps;
    this.tracker = new ProgressTracker();
  }

  /**
   * Start the first step
   */
  start(): void {
    this.currentStep = 0;
    this.nextStep();
  }

  /**
   * Move to next step
   */
  nextStep(): void {
    if (this.currentStep > 0 && this.tracker.isActive()) {
      this.tracker.succeed();
    }

    if (this.currentStep < this.steps.length) {
      const step = this.steps[this.currentStep];
      const progress = chalk.dim(`[${this.currentStep + 1}/${this.steps.length}]`);
      this.tracker.start(`${progress} ${step}`);
      this.currentStep++;
    }
  }

  /**
   * Update current step message
   */
  update(message: string): void {
    const progress = chalk.dim(`[${this.currentStep}/${this.steps.length}]`);
    this.tracker.updateMessage(`${progress} ${message}`);
  }

  /**
   * Complete all steps
   */
  complete(message?: string): void {
    this.tracker.succeed(message || 'All steps completed');
  }

  /**
   * Fail current step
   */
  fail(message?: string): void {
    this.tracker.fail(message);
  }
}
