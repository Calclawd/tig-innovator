# Advanced Workflow

Advanced strategies and workflows for maximizing optimization success and earnings with TIG Innovator.

## Strategy 1: Targeted Optimization

Focus on specific optimization types based on challenge characteristics.

### Vector Search - SIMD Focus

```bash
# Analyze first
tig-innovator analyze c004_a023 --challenge vector_search --detailed

# If SIMD opportunities found, focus there
tig-innovator optimize c004_a023 \
  --challenge vector_search \
  --focus simd \
  --iterations 5 \
  --output ./simd_optimized.rs

# Test
tig-innovator test c004_a023 \
  --challenge vector_search \
  --optimized ./simd_optimized.rs
```

### Knapsack - Branch Prediction Focus

```bash
# Branch-heavy algorithms benefit from reducing conditionals
tig-innovator optimize c003_a015 \
  --challenge knapsack \
  --focus branch \
  --iterations 4
```

## Strategy 2: Iterative Refinement

Start broad, then narrow focus based on results.

```bash
# Round 1: Broad optimization
tig-innovator optimize algo_id \
  --challenge vector_search \
  --focus all \
  --iterations 3 \
  --output ./v1.rs

# Test to see improvement areas
tig-innovator test algo_id --optimized ./v1.rs --challenge vector_search

# Round 2: Focus on top opportunities
tig-innovator optimize algo_id \
  --challenge vector_search \
  --focus cache \
  --iterations 2 \
  --output ./v2.rs

# Compare
tig-innovator test algo_id --optimized ./v2.rs --challenge vector_search
```

## Strategy 3: Batch Processing

Optimize multiple algorithms in parallel.

```bash
#!/bin/bash
# optimize-batch.sh

CHALLENGE="vector_search"
NETWORK="testnet"

# Get top algorithms
tig-innovator list $CHALLENGE --limit 10 --sort adoption > algorithms.txt

# Process each
while IFS= read -r line; do
  ALGO_ID=$(echo $line | awk '{print $1}')
  
  echo "Processing $ALGO_ID..."
  
  # Optimize
  tig-innovator optimize $ALGO_ID \
    --challenge $CHALLENGE \
    --output ./opt_${ALGO_ID}.rs \
    --iterations 3
  
  # Test
  RESULT=$(tig-innovator test $ALGO_ID \
    --challenge $CHALLENGE \
    --optimized ./opt_${ALGO_ID}.rs \
    --samples 50 \
    | grep "Recommendation")
  
  # Submit if recommended
  if echo "$RESULT" | grep -q "SUBMIT"; then
    tig-innovator submit $ALGO_ID \
      --challenge $CHALLENGE \
      --code ./opt_${ALGO_ID}.rs \
      --network $NETWORK
  fi
done < algorithms.txt
```

## Strategy 4: Configuration Optimization

Create challenge-specific configurations.

```bash
# Create config file
cat > ~/.tigrc-vector-search << EOF
network: testnet
optimization:
  default_iterations: 5
  default_focus: simd
  max_retries: 5
benchmarking:
  default_samples: 200
  docker_timeout: 180000
cache:
  enabled: true
  ttl_hours: 48
logging:
  level: info
  file: /tmp/tig-vector-search.log
EOF

# Use config
TIG_CONFIG=~/.tigrc-vector-search tig-innovator optimize c004_a001
```

## Strategy 5: Competitive Analysis

Identify under-optimized algorithms with high potential.

```bash
#!/bin/bash
# find-opportunities.sh

CHALLENGE="vector_search"

# Get algorithms sorted by adoption
tig-innovator list $CHALLENGE --limit 50 --sort adoption > all_algos.txt

# Filter: low adoption (< 5%) but not rejected
grep -v "rejected" all_algos.txt | awk '$3 < 5.0' > low_adoption.txt

# Analyze each
while IFS= read -r line; do
  ALGO_ID=$(echo $line | awk '{print $1}')
  
  echo "=== Analyzing $ALGO_ID ==="
  tig-innovator analyze $ALGO_ID --challenge $CHALLENGE
  echo ""
done < low_adoption.txt
```

## Strategy 6: A/B Testing Optimizations

Compare different optimization strategies.

```bash
#!/bin/bash
# ab-test.sh

ALGO_ID="c004_a012"
CHALLENGE="vector_search"

# Strategy A: SIMD focus
tig-innovator optimize $ALGO_ID \
  --challenge $CHALLENGE \
  --focus simd \
  --iterations 5 \
  --output ./strategy_a.rs

# Strategy B: Cache focus
tig-innovator optimize $ALGO_ID \
  --challenge $CHALLENGE \
  --focus cache \
  --iterations 5 \
  --output ./strategy_b.rs

# Strategy C: Balanced
tig-innovator optimize $ALGO_ID \
  --challenge $CHALLENGE \
  --focus all \
  --iterations 3 \
  --output ./strategy_c.rs

# Test all
echo "=== Strategy A: SIMD ==="
tig-innovator test $ALGO_ID --challenge $CHALLENGE --optimized ./strategy_a.rs

echo "=== Strategy B: Cache ==="
tig-innovator test $ALGO_ID --challenge $CHALLENGE --optimized ./strategy_b.rs

echo "=== Strategy C: Balanced ==="
tig-innovator test $ALGO_ID --challenge $CHALLENGE --optimized ./strategy_c.rs
```

## Advanced Configuration

### Custom Logging

```bash
# Debug logging for troubleshooting
export TIG_LOG_LEVEL=debug

# Log to file
tig-innovator config --set logging.file=/var/log/tig-innovator.log
```

### Caching Strategies

```bash
# Disable cache for fresh data
tig-innovator cache --clear
tig-innovator config --set cache.enabled=false

# Aggressive caching
tig-innovator config --set cache.ttl_hours=72

# Check cache performance
tig-innovator cache --stats
```

### Retry Configuration

```bash
# More aggressive retries for unreliable networks
tig-innovator config --set optimization.max_retries=10
```

## Performance Tuning

### Parallel Optimization

Use GNU Parallel for batch processing:

```bash
# Install: apt-get install parallel

# Optimize 4 algorithms in parallel
cat algorithm_ids.txt | parallel -j4 \
  "tig-innovator optimize {} --challenge vector_search --output ./opt_{}.rs"
```

### Resource Management

```bash
# Limit Docker memory for benchmarks
docker run --memory=2g --cpus=2.0 ...

# Use tmpfs for faster temp file I/O
mkdir -p /tmp/ramdisk
mount -t tmpfs -o size=512M tmpfs /tmp/ramdisk
export TMPDIR=/tmp/ramdisk
```

## Monitoring and Alerting

### Track Earnings

```bash
#!/bin/bash
# monitor-earnings.sh

while true; do
  EARNINGS=$(tig-innovator status --network mainnet | grep "Estimated Earnings" | awk '{print $3}')
  echo "$(date): $EARNINGS TIG"
  
  # Alert if > threshold
  if (( $(echo "$EARNINGS > 1.0" | bc -l) )); then
    echo "Earnings milestone reached!" | mail -s "TIG Alert" you@example.com
  fi
  
  sleep 3600  # Check hourly
done
```

### Automated Submissions

```bash
#!/bin/bash
# auto-optimize.sh - Cron job for continuous optimization

CHALLENGE="vector_search"
LOG="/var/log/tig-auto-optimize.log"

{
  echo "=== Run started: $(date) ==="
  
  # Get top 5 low-adoption algorithms
  ALGOS=$(tig-innovator list $CHALLENGE --limit 20 --sort adoption | \
    awk '$3 < 10.0 {print $1}' | head -5)
  
  for ALGO in $ALGOS; do
    echo "Processing $ALGO..."
    
    # Optimize
    tig-innovator optimize $ALGO \
      --challenge $CHALLENGE \
      --iterations 4 \
      --output /tmp/opt_${ALGO}.rs
    
    # Test
    RESULT=$(tig-innovator test $ALGO \
      --challenge $CHALLENGE \
      --optimized /tmp/opt_${ALGO}.rs \
      --samples 100)
    
    # Submit if improvement > 7%
    IMPROVEMENT=$(echo "$RESULT" | grep -oP 'Change.*\+\K[0-9.]+')
    if (( $(echo "$IMPROVEMENT > 7.0" | bc -l) )); then
      tig-innovator submit $ALGO \
        --challenge $CHALLENGE \
        --code /tmp/opt_${ALGO}.rs \
        --network testnet
      echo "✓ Submitted $ALGO ($IMPROVEMENT% improvement)"
    fi
  done
  
  echo "=== Run completed: $(date) ==="
} >> $LOG 2>&1
```

Add to crontab:
```bash
# Run every 6 hours
0 */6 * * * /path/to/auto-optimize.sh
```

## Tips and Tricks

1. **Focus on low-hanging fruit**: Algorithms with 0-10% adoption often have obvious optimizations.

2. **Challenge rotation**: Different challenges have different adoption cycles. Rotate focus monthly.

3. **Test locally first**: Use `--skip-docker` for quick validation before full benchmarks.

4. **Monitor gas fees**: On mainnet, submit during low-traffic periods to save on transaction costs.

5. **Keep optimized code**: Build a library of successful optimizations to reuse patterns.

6. **Track metrics**: Log all runs and analyze what optimization strategies work best.

## Next Steps

- Explore [Autonomous Agent](./autonomous-agent.md) setup
- Read about [TIG Protocol Economics](https://docs.tig.foundation/economics)
- Join the TIG community for strategy discussions
