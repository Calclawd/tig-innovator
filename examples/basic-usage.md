# Basic Usage Example

This guide walks you through a complete optimization workflow using TIG Innovator.

## Prerequisites

```bash
# Set your API key
export ANTHROPIC_API_KEY="your-api-key-here"

# Optional: Configure for testnet (recommended for learning)
export TIG_NETWORK="testnet"
```

## Step 1: Explore Available Challenges

```bash
# See all challenges
tig-innovator challenges

# Expected output:
# Challenge               | Potential | Difficulty | Competition
# vector_search          | HIGH      | medium     | ~15
# neural_network         | HIGH      | hard       | ~20
# ...
```

## Step 2: List Algorithms for a Challenge

```bash
# List vector search algorithms
tig-innovator list vector_search

# With options
tig-innovator list vector_search \
  --limit 10 \
  --sort adoption \
  --min-adoption 5
```

Expected output:
```
Vector Search - Nearest neighbor search in high-dimensional spaces
Optimization potential: HIGH
Best focus areas: simd, cache, loop

ID          | Name         | Adoption | Score | State
c004_a001   | baseline_v1  | 15.2%    | 1250  | active
c004_a042   | optimized_v2 | 8.7%     | 1380  | active
...
```

## Step 3: Analyze an Algorithm

```bash
# Analyze an algorithm for opportunities
tig-innovator analyze c004_a001 --challenge vector_search

# With detailed analysis
tig-innovator analyze c004_a001 \
  --challenge vector_search \
  --detailed
```

Expected output:
```
🔍 Analysis Results for c004_a001

1. [LOOP] HIGH impact
   Loop unrolling opportunity in distance calculation
   Confidence: 85%
   Lines 42-58: for i in 0..database.len() { ... }

2. [SIMD] MEDIUM impact
   Vectorize dot product computation
   Confidence: 70%
   Lines 45-48: let dist = query.iter()...

3. [CACHE] MEDIUM impact
   Improve data locality by reordering struct fields
   Confidence: 65%
   Lines 12-20: struct SearchNode { ... }
```

## Step 4: Generate Optimized Code

```bash
# Optimize the algorithm
tig-innovator optimize c004_a001 \
  --challenge vector_search \
  --iterations 3 \
  --focus all \
  --output ./my_optimized.rs
```

Expected output:
```
✨ Optimization Complete

Applied 4 optimizations:
  ✓ Unrolled inner loop by factor of 4
  ✓ Added SIMD operations for distance calculation
  ✓ Reordered struct fields for cache efficiency
  ✓ Eliminated redundant bound checks

Confidence: 78%
Output: ./my_optimized.rs

Next: tig-innovator test c004_a001 --optimized ./my_optimized.rs --challenge vector_search
```

## Step 5: Test the Optimization

```bash
# Benchmark against baseline
tig-innovator test c004_a001 \
  --challenge vector_search \
  --optimized ./my_optimized.rs \
  --samples 100
```

Expected output:
```
📊 Benchmark Results

Metric      | Baseline | Optimized | Change
Score       | 1250     | 1405      | +12.4%
Fuel Used   | 8500000  | 7200000   | -15.3%
Time (ms)   | 145.20   | 122.80    | -15.4%

Recommendation: SUBMIT
Excellent! 12.4% improvement. Score: 1250 → 1405. Ready to submit.

Next: tig-innovator submit c004_a001 --code ./my_optimized.rs --challenge vector_search --network testnet
```

## Step 6: Submit to TIG (Testnet First!)

```bash
# Always test on testnet first (free!)
tig-innovator submit c004_a001 \
  --challenge vector_search \
  --code ./my_optimized.rs \
  --network testnet

# Dry run to validate without submitting
tig-innovator submit c004_a001 \
  --challenge vector_search \
  --code ./my_optimized.rs \
  --dry-run
```

Expected output:
```
🚀 Algorithm Submitted

Submission ID: test_1234567890_abc123
Network: testnet
Estimated adoption: 8.5%

Monitor status with: tig-innovator status --network testnet
```

## Step 7: Check Your Status

```bash
# View your submissions and earnings
tig-innovator status --network testnet
```

Expected output:
```
📈 TIG Innovator Status

Network: testnet
Wallet: 0x1234...5678

Metric              | Value
Total Submissions   | 5
Active Algorithms   | 3
Total Adoption      | 12.45%
Estimated Earnings  | 0.0234 TIG

Recent Submissions:
ID          | Challenge      | State  | Adoption | Score | Earnings
test_12...  | vector_search  | active | 8.5%     | 1405  | 0.0123 TIG
test_98...  | knapsack       | active | 3.9%     | 890   | 0.0089 TIG
```

## Tips for Success

1. **Start with high-potential challenges**: `vector_search` and `neural_network` have the most optimization opportunities.

2. **Iterate multiple times**: Use `--iterations 5` for more aggressive optimization.

3. **Focus on specific areas**: Use `--focus simd` or `--focus cache` based on analysis results.

4. **Always test on testnet first**: It's free and lets you validate your optimizations.

5. **Check adoption rates**: Algorithms with low adoption (< 5%) have more room for improvement.

6. **Monitor your earnings**: Use `tig-innovator status` regularly to track performance.

## Common Issues

### "No wallet address configured"
```bash
export TIG_WALLET_ADDRESS="your-address-here"
```

### "Docker not available"
```bash
# Install Docker for benchmarking
# Or use: --skip-docker for quick validation
```

### "API rate limit"
Retry logic is built-in, but if you hit rate limits frequently:
```bash
# Slow down iterations
tig-innovator optimize algo_id --iterations 2

# Use cache
tig-innovator config --set cache.enabled=true
```

## Next Steps

- Read [Advanced Workflow](./advanced-workflow.md) for optimization strategies
- See [Autonomous Agent](./autonomous-agent.md) for automated earnings
- Check the [README](../README.md) for all commands and options
