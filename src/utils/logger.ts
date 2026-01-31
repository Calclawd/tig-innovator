import { appendFile, mkdir } from 'fs/promises';
import { join, dirname } from 'path';
import chalk from 'chalk';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

interface LogEntry {
  timestamp: string;
  level: LogLevel;
  message: string;
  context?: any;
}

export class Logger {
  private level: LogLevel;
  private logFile?: string;
  private readonly levels: Record<LogLevel, number> = {
    debug: 0,
    info: 1,
    warn: 2,
    error: 3,
  };

  constructor(level: LogLevel = 'info', logFile?: string) {
    this.level = level;
    this.logFile = logFile;
  }

  /**
   * Set log level
   */
  setLevel(level: LogLevel): void {
    this.level = level;
  }

  /**
   * Set log file
   */
  setLogFile(file: string): void {
    this.logFile = file;
  }

  /**
   * Debug log
   */
  debug(message: string, context?: any): void {
    this.log('debug', message, context);
  }

  /**
   * Info log
   */
  info(message: string, context?: any): void {
    this.log('info', message, context);
  }

  /**
   * Warning log
   */
  warn(message: string, context?: any): void {
    this.log('warn', message, context);
  }

  /**
   * Error log
   */
  error(message: string, context?: any): void {
    this.log('error', message, context);
  }

  /**
   * Core logging method
   */
  private log(level: LogLevel, message: string, context?: any): void {
    // Check if this log level should be output
    if (this.levels[level] < this.levels[this.level]) {
      return;
    }

    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      message,
      context,
    };

    // Console output with colors
    this.logToConsole(entry);

    // File output
    if (this.logFile) {
      this.logToFile(entry).catch(() => {
        // Silently fail - don't want logging to break the app
      });
    }
  }

  /**
   * Log to console with colors
   */
  private logToConsole(entry: LogEntry): void {
    const timestamp = chalk.gray(entry.timestamp.split('T')[1].split('.')[0]);
    let levelStr = entry.level.toUpperCase().padEnd(5);
    
    switch (entry.level) {
      case 'debug':
        levelStr = chalk.dim(levelStr);
        break;
      case 'info':
        levelStr = chalk.blue(levelStr);
        break;
      case 'warn':
        levelStr = chalk.yellow(levelStr);
        break;
      case 'error':
        levelStr = chalk.red(levelStr);
        break;
    }

    console.log(`${timestamp} ${levelStr} ${entry.message}`);

    if (entry.context) {
      console.log(chalk.dim(JSON.stringify(entry.context, null, 2)));
    }
  }

  /**
   * Log to file
   */
  private async logToFile(entry: LogEntry): Promise<void> {
    if (!this.logFile) return;

    try {
      // Ensure directory exists
      const dir = dirname(this.logFile);
      await mkdir(dir, { recursive: true });

      const line = JSON.stringify(entry) + '\n';
      await appendFile(this.logFile, line, 'utf-8');
    } catch {
      // Silently fail
    }
  }
}

// Global logger instance
let globalLogger: Logger | null = null;

export function getLogger(): Logger {
  if (!globalLogger) {
    globalLogger = new Logger();
  }
  return globalLogger;
}

export function initLogger(level: LogLevel, logFile?: string): Logger {
  globalLogger = new Logger(level, logFile);
  return globalLogger;
}
