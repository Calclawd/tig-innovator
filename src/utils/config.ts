import { readFile, writeFile } from 'fs/promises';
import { homedir } from 'os';
import { join } from 'path';
import YAML from 'yaml';
import type { Network } from '../types.js';

export interface TIGRCConfig {
  network: Network;
  api_url?: string;
  wallet_address?: string;
  optimization: {
    default_iterations: number;
    default_focus: string;
    max_retries: number;
  };
  benchmarking: {
    default_samples: number;
    docker_timeout: number;
    skip_docker: boolean;
  };
  cache: {
    enabled: boolean;
    ttl_hours: number;
  };
  logging: {
    level: 'debug' | 'info' | 'warn' | 'error';
    file?: string;
  };
}

const DEFAULT_CONFIG: TIGRCConfig = {
  network: 'testnet',
  optimization: {
    default_iterations: 3,
    default_focus: 'all',
    max_retries: 3,
  },
  benchmarking: {
    default_samples: 100,
    docker_timeout: 120000,
    skip_docker: false,
  },
  cache: {
    enabled: true,
    ttl_hours: 24,
  },
  logging: {
    level: 'info',
  },
};

export class ConfigManager {
  private config: TIGRCConfig;
  private configPath: string;

  constructor(configPath?: string) {
    this.configPath = configPath || join(homedir(), '.tigrc');
    this.config = { ...DEFAULT_CONFIG };
  }

  /**
   * Load configuration from file
   */
  async load(): Promise<TIGRCConfig> {
    try {
      const content = await readFile(this.configPath, 'utf-8');
      const loaded = YAML.parse(content);
      
      // Merge with defaults
      this.config = this.mergeConfig(DEFAULT_CONFIG, loaded);
    } catch (error) {
      // Config file doesn't exist or is invalid - use defaults
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        console.warn(`Warning: Could not load config from ${this.configPath}`);
      }
    }

    // Override with environment variables
    this.applyEnvOverrides();

    return this.config;
  }

  /**
   * Save configuration to file
   */
  async save(config?: Partial<TIGRCConfig>): Promise<void> {
    if (config) {
      this.config = this.mergeConfig(this.config, config);
    }

    const yaml = YAML.stringify(this.config);
    await writeFile(this.configPath, yaml, 'utf-8');
  }

  /**
   * Get current configuration
   */
  get(): TIGRCConfig {
    return { ...this.config };
  }

  /**
   * Update specific config values
   */
  set(updates: Partial<TIGRCConfig>): void {
    this.config = this.mergeConfig(this.config, updates);
  }

  /**
   * Merge configurations (deep merge)
   */
  private mergeConfig(base: any, override: any): any {
    const result = { ...base };

    for (const key in override) {
      if (override[key] && typeof override[key] === 'object' && !Array.isArray(override[key])) {
        result[key] = this.mergeConfig(base[key] || {}, override[key]);
      } else {
        result[key] = override[key];
      }
    }

    return result;
  }

  /**
   * Apply environment variable overrides
   */
  private applyEnvOverrides(): void {
    if (process.env.TIG_NETWORK) {
      this.config.network = process.env.TIG_NETWORK as Network;
    }

    if (process.env.TIG_API_URL) {
      this.config.api_url = process.env.TIG_API_URL;
    }

    if (process.env.TIG_WALLET_ADDRESS) {
      this.config.wallet_address = process.env.TIG_WALLET_ADDRESS;
    }

    if (process.env.TIG_LOG_LEVEL) {
      this.config.logging.level = process.env.TIG_LOG_LEVEL as any;
    }
  }

  /**
   * Create a default config file
   */
  static async createDefault(path?: string): Promise<void> {
    const configPath = path || join(homedir(), '.tigrc');
    const yaml = YAML.stringify(DEFAULT_CONFIG);
    await writeFile(configPath, yaml, 'utf-8');
  }
}

// Singleton instance
let globalConfig: ConfigManager | null = null;

export async function getConfig(): Promise<ConfigManager> {
  if (!globalConfig) {
    globalConfig = new ConfigManager();
    await globalConfig.load();
  }
  return globalConfig;
}
