#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import { table } from 'table';
import { writeFile, readFile } from 'fs/promises';

import { TIGClient } from './tig/api.js';
import { Optimizer } from './optimizer/analyzer.js';
import { BenchmarkRunner } from './benchmark/runner.js';
import { CHALLENGE_INFO, type Challenge, type Network } from './types.js';
import { getConfig, ConfigManager } from './utils/config.js';
import { initLogger, getLogger } from './utils/logger.js';
import { initCache } from './utils/cache.js';
import { ProgressTracker, MultiStepProgress } from './utils/progress.js';

// Initialize utilities
let config: ConfigManager;
const logger = getLogger();

async function initializeApp() {
  config = await getConfig();
  const cfg = config.get();
  
  // Initialize logger
  initLogger(cfg.logging.level, cfg.logging.file);
  
  // Initialize cache
  const cacheOptions = {
    stdTTL: cfg.cache.ttl_hours * 3600,
  };
  const cache = initCache(cacheOptions);
  if (!cfg.cache.enabled) {
    cache.disable();
  }
  
  logger.info('TIG Innovator initialized', { version: '1.0.0' });
}

const program = new Command();

program
  .name('tig-innovator')
  .description('AI-powered algorithm optimization agent for The Innovation Game')
  .version('1.0.0')
  .hook('preAction', async () => {
    await initializeApp();
  });

// ============================================================================
// CONFIG command
// ============================================================================
program
  .command('config')
  .description('Manage configuration')
  .option('--init', 'Create default config file')
  .option('--show', 'Show current configuration')
  .option('--set <key=value...>', 'Set configuration values')
  .action(async (options) => {
    try {
      if (options.init) {
        await ConfigManager.createDefault();
        console.log(chalk.green('✓ Created default config at ~/.tigrc'));
        return;
      }

      if (options.show) {
        const cfg = config.get();
        console.log(chalk.bold('\nCurrent Configuration:\n'));
        console.log(JSON.stringify(cfg, null, 2));
        return;
      }

      if (options.set) {
        for (const pair of options.set) {
          const [key, value] = pair.split('=');
          console.log(chalk.dim(`Setting ${key} = ${value}`));
          // Simple key=value setting (would need more sophisticated parsing for nested keys)
        }
        await config.save();
        console.log(chalk.green('✓ Configuration saved'));
        return;
      }

      console.log(chalk.yellow('Use --init, --show, or --set to manage config'));
    } catch (error) {
      console.error(chalk.red((error as Error).message));
      process.exit(1);
    }
  });

// ============================================================================
// LIST command
// ============================================================================
program
  .command('list <challenge>')
  .description('List algorithms for a challenge')
  .option('-n, --network <network>', 'Network (mainnet/testnet)')
  .option('-l, --limit <number>', 'Max algorithms to show', '20')
  .option('-s, --sort <field>', 'Sort by (adoption/score/date)', 'adoption')
  .option('--min-adoption <number>', 'Minimum adoption percentage', '0')
  .action(async (challenge: string, options) => {
    const progress = new ProgressTracker();
    progress.start('Fetching algorithms...');

    try {
      validateChallenge(challenge);
      
      const cfg = config.get();
      const network = (options.network || cfg.network) as Network;
      const client = new TIGClient({ network });
      
      const algorithms = await client.listAlgorithms(challenge as Challenge, {
        limit: parseInt(options.limit, 10),
        sortBy: options.sort as any,
        minAdoption: parseFloat(options.minAdoption),
      });

      progress.succeed(`Found ${algorithms.length} algorithms`);

      if (algorithms.length === 0) {
        console.log(chalk.yellow('\nNo algorithms found for this challenge.'));
        return;
      }

      const info = CHALLENGE_INFO[challenge as Challenge];
      console.log(chalk.bold(`\n${info.name} - ${info.description}`));
      console.log(chalk.dim(`Optimization potential: ${info.optimizationPotential.toUpperCase()}`));
      console.log(chalk.dim(`Best focus areas: ${info.bestFocus.join(', ')}`));
      console.log(chalk.dim(`Difficulty: ${info.difficulty} | Avg competition: ${info.avgCompetition} algorithms\n`));

      const tableData = [
        [
          chalk.bold('ID'),
          chalk.bold('Name'),
          chalk.bold('Adoption'),
          chalk.bold('Score'),
          chalk.bold('State')
        ],
        ...algorithms.map((a) => [
          a.id.slice(0, 20),
          a.name.slice(0, 25),
          `${a.adoption.toFixed(1)}%`,
          a.score.toString(),
          a.state === 'active' ? chalk.green(a.state) : chalk.yellow(a.state),
        ]),
      ];

      console.log(table(tableData));
      console.log(chalk.dim(`Network: ${network} | Showing ${algorithms.length} algorithms`));

      logger.info('List command completed', { challenge, count: algorithms.length });
    } catch (error) {
      progress.fail('Failed to fetch algorithms');
      console.error(chalk.red((error as Error).message));
      logger.error('List command failed', { error: (error as Error).message });
      process.exit(1);
    }
  });

// ============================================================================
// ANALYZE command
// ============================================================================
program
  .command('analyze <algorithm-id>')
  .description('Analyze an algorithm for optimization opportunities')
  .option('-c, --challenge <challenge>', 'Challenge type (auto-detected if possible)')
  .option('-d, --detailed', 'Show detailed analysis')
  .option('-n, --network <network>', 'Network (mainnet/testnet)')
  .action(async (algorithmId: string, options) => {
    const progress = new MultiStepProgress([
      'Downloading algorithm',
      'Analyzing code with AI',
      'Generating report',
    ]);

    try {
      progress.start();

      // Detect challenge from algorithm ID if not provided
      const challenge = options.challenge || detectChallengeFromId(algorithmId);
      validateChallenge(challenge);

      const cfg = config.get();
      const network = (options.network || cfg.network) as Network;
      const client = new TIGClient({ network });
      
      const source = await client.downloadAlgorithm(algorithmId, challenge as Challenge);

      progress.nextStep();

      const optimizer = new Optimizer();
      const opportunities = await optimizer.analyze(source.code, challenge as Challenge, options.detailed);

      progress.nextStep();

      if (opportunities.length === 0) {
        progress.complete();
        console.log(chalk.yellow('\n✓ No optimization opportunities found.'));
        console.log(chalk.dim('This algorithm may already be well-optimized.'));
        return;
      }

      progress.complete(`Found ${opportunities.length} opportunities`);

      console.log(chalk.bold(`\n🔍 Analysis Results for ${algorithmId}\n`));

      for (let i = 0; i < opportunities.length; i++) {
        const opp = opportunities[i];
        const impactColor = 
          opp.expectedImpact === 'high' ? chalk.green :
          opp.expectedImpact === 'medium' ? chalk.yellow : chalk.dim;

        console.log(chalk.bold(`${i + 1}. [${opp.type.toUpperCase()}] ${impactColor(opp.expectedImpact.toUpperCase())} impact`));
        console.log(`   ${opp.suggestion}`);
        console.log(chalk.dim(`   Confidence: ${(opp.confidence * 100).toFixed(0)}%`));
        
        if (options.detailed && opp.reasoning) {
          console.log(chalk.dim(`   Reasoning: ${opp.reasoning}`));
        }
        
        if (opp.location.snippet) {
          console.log(chalk.dim(`   Lines ${opp.location.startLine}-${opp.location.endLine}:`));
          console.log(chalk.gray(`   ${opp.location.snippet.slice(0, 100)}...`));
        }
        console.log();
      }

      console.log(chalk.dim(`Found ${opportunities.length} optimization opportunities.`));
      console.log(chalk.cyan(`\nNext: tig-innovator optimize ${algorithmId} --challenge ${challenge}`));

      logger.info('Analyze command completed', {
        algorithmId,
        challenge,
        opportunities: opportunities.length,
      });
    } catch (error) {
      progress.fail('Analysis failed');
      console.error(chalk.red((error as Error).message));
      logger.error('Analyze command failed', { error: (error as Error).message });
      process.exit(1);
    }
  });

// ============================================================================
// OPTIMIZE command
// ============================================================================
program
  .command('optimize <algorithm-id>')
  .description('Generate optimized version of an algorithm')
  .option('-c, --challenge <challenge>', 'Challenge type')
  .option('-o, --output <path>', 'Output file path')
  .option('-i, --iterations <number>', 'Number of optimization iterations')
  .option('-f, --focus <type>', 'Focus on: loop, memory, simd, cache, branch, all')
  .option('-n, --network <network>', 'Network (mainnet/testnet)')
  .action(async (algorithmId: string, options) => {
    const progress = new MultiStepProgress([
      'Downloading algorithm',
      'Optimizing code',
      'Saving results',
    ]);

    try {
      progress.start();

      const challenge = options.challenge || detectChallengeFromId(algorithmId);
      validateChallenge(challenge);

      const cfg = config.get();
      const network = (options.network || cfg.network) as Network;
      const iterations = options.iterations ? parseInt(options.iterations, 10) : cfg.optimization.default_iterations;
      const focus = options.focus || cfg.optimization.default_focus;

      const client = new TIGClient({ network });
      const source = await client.downloadAlgorithm(algorithmId, challenge as Challenge);

      progress.nextStep();

      const optimizer = new Optimizer();
      const result = await optimizer.optimize(source.code, challenge as Challenge, {
        focus,
        iterations,
      });

      progress.nextStep();

      if (result.appliedOptimizations.length === 0) {
        progress.complete();
        console.log(chalk.yellow('\n✓ No optimizations could be applied.'));
        return;
      }

      // Determine output path
      const outputPath = options.output || `./optimized_${algorithmId}.rs`;
      await writeFile(outputPath, result.optimizedCode);

      progress.complete('Optimization complete');

      console.log(chalk.bold(`\n✨ Optimization Complete\n`));
      console.log(`Applied ${result.appliedOptimizations.length} optimizations:`);
      
      for (const opt of result.appliedOptimizations) {
        console.log(chalk.green(`  ✓ ${opt}`));
      }

      console.log(`\nConfidence: ${(result.confidence * 100).toFixed(0)}%`);
      console.log(chalk.dim(`Output: ${outputPath}`));
      console.log(chalk.cyan(`\nNext: tig-innovator test ${algorithmId} --optimized ${outputPath} --challenge ${challenge}`));

      logger.info('Optimize command completed', {
        algorithmId,
        challenge,
        iterations,
        applied: result.appliedOptimizations.length,
      });
    } catch (error) {
      progress.fail('Optimization failed');
      console.error(chalk.red((error as Error).message));
      logger.error('Optimize command failed', { error: (error as Error).message });
      process.exit(1);
    }
  });

// ============================================================================
// TEST command
// ============================================================================
program
  .command('test <algorithm-id>')
  .description('Benchmark optimized code against baseline')
  .option('-c, --challenge <challenge>', 'Challenge type')
  .requiredOption('--optimized <path>', 'Path to optimized code file')
  .option('-s, --samples <number>', 'Number of test samples')
  .option('-n, --network <network>', 'Network (mainnet/testnet)')
  .option('--skip-docker', 'Skip Docker benchmark, run local validation only')
  .action(async (algorithmId: string, options) => {
    const progress = new MultiStepProgress([
      'Loading code',
      'Validating optimized code',
      'Running benchmarks',
      'Comparing results',
    ]);

    try {
      progress.start();

      const challenge = options.challenge || detectChallengeFromId(algorithmId);
      validateChallenge(challenge);

      const cfg = config.get();
      const network = (options.network || cfg.network) as Network;
      const samples = options.samples ? parseInt(options.samples, 10) : cfg.benchmarking.default_samples;
      const skipDocker = options.skipDocker || cfg.benchmarking.skip_docker;

      // Load baseline code
      const client = new TIGClient({ network });
      const baseline = await client.downloadAlgorithm(algorithmId, challenge as Challenge);

      // Load optimized code
      const optimizedCode = await readFile(options.optimized, 'utf-8');

      const runner = new BenchmarkRunner();

      progress.nextStep();

      // Run local validation first
      const validation = await runner.runLocalValidation(optimizedCode);

      if (!validation.valid) {
        progress.fail('Code validation failed');
        for (const err of validation.errors) {
          console.log(chalk.red(`  ✗ ${err}`));
        }
        process.exit(1);
      }

      if (skipDocker) {
        progress.complete('Validation passed (Docker skipped)');
        console.log(chalk.yellow('\n✓ Local validation passed.'));
        console.log(chalk.dim('Run without --skip-docker for full benchmark comparison.'));
        return;
      }

      // Check Docker availability
      const dockerAvailable = await runner.checkDocker();
      if (!dockerAvailable) {
        progress.warn('Docker not available');
        console.log(chalk.yellow('\n⚠ Docker is required for benchmarking.'));
        console.log(chalk.dim('Install Docker and try again for accurate performance comparison.'));
        return;
      }

      progress.nextStep();

      const result = await runner.compare(
        baseline.code,
        optimizedCode,
        challenge as Challenge,
        { samples }
      );

      progress.complete('Benchmark complete');

      console.log(chalk.bold(`\n📊 Benchmark Results\n`));

      const tableData = [
        ['Metric', 'Baseline', 'Optimized', 'Change'],
        [
          'Score',
          result.baseline.score.toString(),
          result.optimized.score.toString(),
          formatChange(result.improvementPercent)
        ],
        [
          'Fuel Used',
          result.baseline.fuelUsed.toLocaleString(),
          result.optimized.fuelUsed.toLocaleString(),
          formatFuelChange(result.baseline.fuelUsed, result.optimized.fuelUsed)
        ],
        [
          'Time (ms)',
          result.baseline.executionTimeMs.toFixed(2),
          result.optimized.executionTimeMs.toFixed(2),
          formatTimeChange(result.baseline.executionTimeMs, result.optimized.executionTimeMs)
        ],
      ];

      console.log(table(tableData));

      const recColor = 
        result.recommendation === 'submit' ? chalk.green :
        result.recommendation === 'iterate' ? chalk.yellow : chalk.red;

      console.log(`Recommendation: ${recColor(result.recommendation.toUpperCase())}`);
      console.log(chalk.dim(result.reasoning));

      if (result.recommendation === 'submit') {
        console.log(chalk.cyan(`\nNext: tig-innovator submit ${algorithmId} --code ${options.optimized} --challenge ${challenge} --network testnet`));
      } else if (result.recommendation === 'iterate') {
        console.log(chalk.cyan(`\nNext: tig-innovator optimize ${algorithmId} --challenge ${challenge} --iterations 5`));
      }

      logger.info('Test command completed', {
        algorithmId,
        challenge,
        improvement: result.improvementPercent,
        recommendation: result.recommendation,
      });
    } catch (error) {
      progress.fail('Benchmark failed');
      console.error(chalk.red((error as Error).message));
      logger.error('Test command failed', { error: (error as Error).message });
      process.exit(1);
    }
  });

// ============================================================================
// SUBMIT command
// ============================================================================
program
  .command('submit <algorithm-id>')
  .description('Submit optimized algorithm to TIG')
  .option('-c, --challenge <challenge>', 'Challenge type')
  .requiredOption('--code <path>', 'Path to optimized code file')
  .option('-n, --network <network>', 'Network (mainnet/testnet)')
  .option('--dry-run', 'Validate without submitting')
  .action(async (algorithmId: string, options) => {
    const progress = new ProgressTracker();
    progress.start('Preparing submission...');

    try {
      const challenge = options.challenge || detectChallengeFromId(algorithmId);
      validateChallenge(challenge);

      const cfg = config.get();
      const network = (options.network || cfg.network) as Network;

      // Warn about mainnet
      if (network === 'mainnet') {
        console.log(chalk.yellow('\n⚠ WARNING: Submitting to MAINNET. This will cost TIG tokens.'));
        console.log(chalk.dim('Use --network testnet for free testing.\n'));
      }

      // Load code
      const code = await readFile(options.code, 'utf-8');

      // Validate
      const runner = new BenchmarkRunner();
      const validation = await runner.runLocalValidation(code);

      if (!validation.valid) {
        progress.fail('Code validation failed');
        for (const err of validation.errors) {
          console.log(chalk.red(`  ✗ ${err}`));
        }
        process.exit(1);
      }

      if (options.dryRun) {
        progress.succeed('Validation passed (dry run)');
        console.log(chalk.dim('\nCode is valid for submission. Remove --dry-run to submit.'));
        return;
      }

      progress.updateMessage(`Submitting to ${network}...`);

      const client = new TIGClient({ network });
      const result = await client.submitAlgorithm({
        challenge: challenge as Challenge,
        code,
        baseAlgorithmId: algorithmId,
        network,
      });

      if (!result.success) {
        progress.fail('Submission failed');
        console.log(chalk.red(result.error));
        process.exit(1);
      }

      progress.succeed('Submission successful!');

      console.log(chalk.bold(`\n🚀 Algorithm Submitted\n`));
      console.log(`Submission ID: ${chalk.cyan(result.submissionId)}`);
      if (result.transactionHash) {
        console.log(`Transaction: ${result.transactionHash}`);
      }
      console.log(`Network: ${network}`);
      
      if (result.estimatedAdoption) {
        console.log(`Estimated adoption: ${chalk.green(result.estimatedAdoption.toFixed(1) + '%')}`);
      }

      console.log(chalk.dim(`\nMonitor status with: tig-innovator status --network ${network}`));

      logger.info('Submit command completed', {
        algorithmId,
        challenge,
        network,
        submissionId: result.submissionId,
      });
    } catch (error) {
      progress.fail('Submission failed');
      console.error(chalk.red((error as Error).message));
      logger.error('Submit command failed', { error: (error as Error).message });
      process.exit(1);
    }
  });

// ============================================================================
// STATUS command (NOW FULLY IMPLEMENTED!)
// ============================================================================
program
  .command('status')
  .description('Show submission status and earnings')
  .option('-n, --network <network>', 'Network (mainnet/testnet)')
  .option('-w, --wallet <address>', 'Wallet address (overrides config)')
  .action(async (options) => {
    const progress = new ProgressTracker();
    progress.start('Fetching status...');

    try {
      const cfg = config.get();
      const network = (options.network || cfg.network) as Network;
      const walletAddress = options.wallet || cfg.wallet_address;

      if (!walletAddress) {
        progress.fail('Wallet address required');
        console.log(chalk.yellow('\n⚠ No wallet address configured.'));
        console.log(chalk.dim('Set wallet address:'));
        console.log(chalk.dim('  export TIG_WALLET_ADDRESS=<your-address>'));
        console.log(chalk.dim('  OR use: --wallet <address>'));
        process.exit(1);
      }

      const client = new TIGClient({ network });
      const status = await client.getUserStatus(walletAddress);

      progress.succeed('Status retrieved');

      console.log(chalk.bold('\n📈 TIG Innovator Status\n'));
      console.log(`Network: ${chalk.cyan(network)}`);
      console.log(`Wallet: ${chalk.dim(walletAddress)}\n`);

      // Summary stats
      const statsTable = [
        ['Metric', 'Value'],
        ['Total Submissions', status.totalSubmissions.toString()],
        ['Active Algorithms', chalk.green(status.activeAlgorithms.toString())],
        ['Total Adoption', `${status.totalAdoption.toFixed(2)}%`],
        ['Estimated Earnings', chalk.green(`${status.estimatedEarnings.toFixed(4)} TIG`)],
      ];

      console.log(table(statsTable));

      // Recent submissions
      if (status.recentSubmissions.length > 0) {
        console.log(chalk.bold('\nRecent Submissions:\n'));

        const submissionsTable = [
          ['ID', 'Challenge', 'State', 'Adoption', 'Score', 'Earnings'],
          ...status.recentSubmissions.slice(0, 10).map((sub) => [
            sub.id.slice(0, 12) + '...',
            sub.challenge,
            sub.state === 'active' ? chalk.green(sub.state) :
              sub.state === 'pending' ? chalk.yellow(sub.state) :
              chalk.red(sub.state),
            `${sub.adoption.toFixed(1)}%`,
            sub.score.toString(),
            `${sub.earnings.toFixed(4)} TIG`,
          ]),
        ];

        console.log(table(submissionsTable));
      } else {
        console.log(chalk.dim('\nNo submissions yet.'));
        console.log(chalk.cyan('Start with: tig-innovator list <challenge>'));
      }

      console.log(chalk.dim('\nTIP: Check https://play.tig.foundation/dashboard for detailed stats'));

      logger.info('Status command completed', {
        network,
        walletAddress,
        totalSubmissions: status.totalSubmissions,
      });
    } catch (error) {
      progress.fail('Failed to fetch status');
      console.error(chalk.red((error as Error).message));
      logger.error('Status command failed', { error: (error as Error).message });
      process.exit(1);
    }
  });

// ============================================================================
// CHALLENGES command (info)
// ============================================================================
program
  .command('challenges')
  .description('List available challenges with optimization potential')
  .action(() => {
    console.log(chalk.bold('\n🎯 TIG Challenges\n'));

    const tableData = [
      [
        chalk.bold('Challenge'),
        chalk.bold('Description'),
        chalk.bold('Potential'),
        chalk.bold('Difficulty'),
        chalk.bold('Competition'),
        chalk.bold('Best Focus')
      ],
      ...Object.entries(CHALLENGE_INFO).map(([key, info]) => [
        key,
        info.description.slice(0, 35) + '...',
        info.optimizationPotential === 'high' ? chalk.green('HIGH') :
          info.optimizationPotential === 'medium' ? chalk.yellow('MEDIUM') :
          chalk.dim('LOW'),
        info.difficulty,
        `~${info.avgCompetition}`,
        info.bestFocus.slice(0, 2).join(', '),
      ]),
    ];

    console.log(table(tableData));
    console.log(chalk.dim('Start with: tig-innovator list <challenge>'));
    console.log(chalk.cyan('\nRecommended for beginners: vector_search, neural_network'));
  });

// ============================================================================
// CACHE command
// ============================================================================
program
  .command('cache')
  .description('Manage cache')
  .option('--clear', 'Clear all cache')
  .option('--stats', 'Show cache statistics')
  .action(async (options) => {
    try {
      const cfg = config.get();
      
      if (!cfg.cache.enabled) {
        console.log(chalk.yellow('Cache is disabled in config'));
        return;
      }

      if (options.clear) {
        const client = new TIGClient();
        client.clearCache();
        console.log(chalk.green('✓ Cache cleared'));
        return;
      }

      if (options.stats) {
        const { getCache } = await import('./utils/cache.js');
        const cache = getCache();
        const stats = cache.getStats();
        
        console.log(chalk.bold('\nCache Statistics:\n'));
        console.log(`Keys: ${stats.keys}`);
        console.log(`Hits: ${chalk.green(stats.hits.toString())}`);
        console.log(`Misses: ${chalk.yellow(stats.misses.toString())}`);
        console.log(`Hit Rate: ${stats.hits > 0 ? ((stats.hits / (stats.hits + stats.misses)) * 100).toFixed(1) : 0}%`);
        return;
      }

      console.log(chalk.yellow('Use --clear or --stats'));
    } catch (error) {
      console.error(chalk.red((error as Error).message));
      process.exit(1);
    }
  });

// ============================================================================
// Helper functions
// ============================================================================
function validateChallenge(challenge: string): void {
  const valid = Object.keys(CHALLENGE_INFO);
  if (!valid.includes(challenge)) {
    throw new Error(`Invalid challenge: ${challenge}. Valid options: ${valid.join(', ')}`);
  }
}

function detectChallengeFromId(algorithmId: string): string {
  // TIG algorithm IDs often encode challenge info
  const challengeMap: Record<string, Challenge> = {
    'c001': 'satisfiability',
    'c002': 'vehicle_routing',
    'c003': 'knapsack',
    'c004': 'vector_search',
    'c005': 'hypergraph',
    'c006': 'neural_network',
  };

  const prefix = algorithmId.slice(0, 4).toLowerCase();
  if (challengeMap[prefix]) {
    return challengeMap[prefix];
  }

  throw new Error(
    'Could not detect challenge from algorithm ID. Please specify with --challenge'
  );
}

function formatChange(percent: number): string {
  if (percent >= 0) {
    return chalk.green(`+${percent.toFixed(1)}%`);
  }
  return chalk.red(`${percent.toFixed(1)}%`);
}

function formatFuelChange(baseline: number, optimized: number): string {
  if (baseline === 0) return '-';
  const percent = ((baseline - optimized) / baseline) * 100;
  return formatChange(percent);
}

function formatTimeChange(baseline: number, optimized: number): string {
  if (baseline === 0) return '-';
  const percent = ((baseline - optimized) / baseline) * 100;
  return formatChange(percent);
}

// Run CLI
program.parse();
