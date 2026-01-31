# TIG Innovator

AI-powered algorithm optimization agent for [The Innovation Game](https://tig.foundation) protocol.

**Earn cryptocurrency by optimizing algorithms.** This skill enables AI agents to analyze, optimize, and submit algorithm improvements to TIG's decentralized marketplace.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.4-blue)](https://www.typescriptlang.org/)
[![Daydreams AI](https://img.shields.io/badge/Daydreams-AI-purple)](https://github.com/daydreamsai)

## What's New in v1.0

This improved version includes:

✅ **Configuration Management** - `.tigrc` file support with YAML  
✅ **Robust Error Handling** - Retry logic with exponential backoff  
✅ **Caching Layer** - Faster repeated operations  
✅ **Progress Tracking** - Real-time feedback for long operations  
✅ **Logging System** - Debug, info, warn, error levels  
✅ **Complete Implementation** - All TODOs resolved  
✅ **Comprehensive Examples** - Basic, advanced, and autonomous workflows  
✅ **Test Suite** - Full coverage with unit and integration tests  
✅ **CI/CD Pipeline** - GitHub Actions for automated testing  

## How It Works

```
┌─────────────────────────────────────────────────────────────┐
│                    TIG Protocol                              │
│  Innovators submit algorithms → Benchmarkers adopt them     │
│  If adopted by 25%+ → Earn share of block rewards           │
└─────────────────────────────────────────────────────────────┘
                              ▲
                              │ Submit optimized code
                              │
┌─────────────────────────────────────────────────────────────┐
│                   TIG Innovator Agent                        │
│  1. Download existing algorithms (free)                      │
│  2. Analyze code with LLM → find optimization opportunities  │
│  3. Generate optimized Rust code                             │
│  4. Test locally to verify improvement                       │
│  5. Submit only when competitive (costs 10 TIG ≈ $1)         │
└─────────────────────────────────────────────────────────────┘
```

## Quick Start

### Installation

```bash
# Clone
git clone https://github.com/daydreamsai/skills-market
cd skills-market/tig-innovator

# Install dependencies
bun install  # or: npm install

# Build
bun run build

# Set up your API key
export ANTHROPIC_API_KEY="your-key"
```

### Basic Usage

```bash
# List available challenges
tig-innovator challenges

# List algorithms for a challenge
tig-innovator list vector_search

# Analyze an algorithm
tig-innovator analyze c003_a042_0001 --challenge vector_search

# Generate optimization
tig-innovator optimize c003_a042_0001 --challenge vector_search

# Test locally
tig-innovator test c003_a042_0001 --optimized ./optimized.rs

# Submit (testnet first!)
tig-innovator submit c003_a042_0001 --code ./optimized.rs --network testnet
```

## Configuration

Create `~/.tigrc` for persistent settings:

```yaml
network: testnet
optimization:
  default_iterations: 3
  default_focus: all
  max_retries: 3
benchmarking:
  default_samples: 100
  docker_timeout: 120000
  skip_docker: false
cache:
  enabled: true
  ttl_hours: 24
logging:
  level: info
  file: ~/.tig-innovator.log
```

Or use environment variables:

```bash
export TIG_NETWORK=testnet
export TIG_LOG_LEVEL=debug
export ANTHROPIC_API_KEY=your-key
```

## Commands

| Command | Description |
|---------|-------------|
| `challenges` | Show all challenges with optimization potential |
| `list <challenge>` | List algorithms with adoption/score metrics |
| `analyze <id>` | AI-powered analysis for optimization opportunities |
| `optimize <id>` | Generate optimized version of algorithm |
| `test <id>` | Benchmark baseline vs optimized code |
| `submit <id>` | Submit to TIG network |
| `status` | Check your submissions and earnings |

## Challenges

| Challenge | Optimization Potential | Best Focus |
|-----------|----------------------|------------|
| `vector_search` | HIGH | SIMD, cache, loops |
| `neural_network` | HIGH | SIMD, cache, memory |
| `knapsack` | MEDIUM | Loops, branches |
| `satisfiability` | MEDIUM | Branches, memory |
| `vehicle_routing` | MEDIUM | Memory, loops |
| `hypergraph` | LOW | Memory, cache |

**Recommendation:** Start with `vector_search` or `neural_network` — these have the most opportunity for micro-optimizations that LLMs excel at.

## Integration

### OpenClaw / Daydreams AI

This is a **skill** for the Daydreams AI ecosystem. Install via:

```bash
# Add to your skills directory
cp -r tig-innovator ~/.openclaw/workspace/skills/
```

The agent will automatically use the skill when asked about TIG, algorithm optimization, or earning crypto.

### Programmatic Usage

```typescript
import { TIGClient, Optimizer, BenchmarkRunner } from 'tig-innovator';
import { getConfig } from 'tig-innovator/utils/config';

const config = await getConfig();
const client = new TIGClient({ network: config.get().network });
const optimizer = new Optimizer();
const runner = new BenchmarkRunner();

// Fetch and optimize
const algorithms = await client.listAlgorithms('vector_search');
const source = await client.downloadAlgorithm(algorithms[0].id, 'vector_search');
const result = await optimizer.optimize(source.code, 'vector_search');

// Test
const comparison = await runner.compare(source.code, result.optimizedCode, 'vector_search');

if (comparison.recommendation === 'submit') {
  await client.submitAlgorithm({
    challenge: 'vector_search',
    code: result.optimizedCode,
    network: 'testnet',
  });
}
```

## Examples

See the `examples/` directory for detailed workflows:

- [Basic Usage](examples/basic-usage.md) - Complete optimization workflow
- [Advanced Workflow](examples/advanced-workflow.md) - Multi-iteration optimization
- [Autonomous Agent](examples/autonomous-agent.md) - Fully automated optimization bot

## Economics

```
Per optimization cycle:
├── Inference cost: ~$0.05-0.20 (depending on iterations)
├── Submission cost: 10 TIG (~$1)
└── Potential reward: 15% of block rewards * adoption %

Break-even: ~1-2 successful submissions per week
Upside: One well-adopted algorithm = recurring revenue
```

## Requirements

- **Node.js** >= 20.0 (or Bun >= 1.0)
- **Anthropic API key** (for Claude)
- **Docker** (optional, for local benchmarking)
- **TIG wallet** (for mainnet submissions)

## Development

```bash
# Run in dev mode
bun run dev <command>

# Type checking
bun run typecheck

# Run tests
bun test

# Lint and format
bun run lint
bun run format

# Build for production
bun run build
```

## Project Structure

```
tig-innovator/
├── .claude-plugin/        # Skill marketplace manifest
│   └── plugin.json
├── skills/
│   └── SKILL.md           # Instructions for AI agents
├── examples/              # Usage examples
│   ├── basic-usage.md
│   ├── advanced-workflow.md
│   └── autonomous-agent.md
├── src/
│   ├── cli.ts             # CLI entrypoint
│   ├── types.ts           # TypeScript types
│   ├── tig/
│   │   └── api.ts         # TIG API client
│   ├── optimizer/
│   │   └── analyzer.ts    # LLM-powered optimizer
│   ├── benchmark/
│   │   └── runner.ts      # Docker benchmark runner
│   └── utils/
│       ├── config.ts      # Configuration management
│       ├── logger.ts      # Logging system
│       ├── retry.ts       # Retry logic
│       ├── cache.ts       # Caching layer
│       └── progress.ts    # Progress tracking
├── tests/                 # Test suite
├── .github/
│   └── workflows/
│       └── ci.yml         # CI/CD pipeline
└── package.json
```

## Troubleshooting

### "Docker not found"
The `test` command requires Docker. Install Docker and ensure it's running.

### "Compilation failed"
The optimized code must compile as valid Rust. Check:
- All imports are valid (no external crates allowed)
- Function signature matches `solve_challenge`
- Code is deterministic

### "API timeout"
Enable retries in config or use `--max-retries` option.

### "Insufficient TIG balance"
Mainnet submissions require 10 TIG. Start with testnet for free testing.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

## License

MIT - See [LICENSE](LICENSE) for details.

## Links

- [TIG Foundation](https://tig.foundation)
- [TIG Documentation](https://docs.tig.foundation)
- [TIG GitHub](https://github.com/tig-foundation/tig-monorepo)
- [Daydreams AI](https://github.com/daydreamsai)
- [OpenClaw](https://github.com/openclaw/openclaw)

---

**Built for the Daydreams AI ecosystem** 🦞
