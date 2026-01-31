# Autonomous Agent Setup

Turn TIG Innovator into a fully autonomous earnings bot that continuously finds, optimizes, and submits algorithms.

## Overview

An autonomous TIG agent:
1. Monitors challenges for optimization opportunities
2. Analyzes and optimizes algorithms automatically
3. Runs benchmarks to validate improvements
4. Submits profitable optimizations
5. Tracks earnings and performance
6. Adjusts strategy based on results

## Basic Autonomous Script

```bash
#!/bin/bash
# tig-agent.sh - Simple autonomous agent

CHALLENGES=("vector_search" "neural_network" "knapsack")
NETWORK="testnet"
MIN_IMPROVEMENT=5.0
CHECK_INTERVAL=21600  # 6 hours

while true; do
  echo "=== Agent Run: $(date) ==="
  
  for CHALLENGE in "${CHALLENGES[@]}"; do
    echo "Checking $CHALLENGE..."
    
    # Get low-adoption algorithms
    ALGOS=$(tig-innovator list $CHALLENGE \
      --limit 10 \
      --sort adoption \
      --min-adoption 0 \
      | tail -n +2 \
      | awk '{print $1}')
    
    for ALGO in $ALGOS; do
      echo "  Processing $ALGO..."
      
      # Optimize
      tig-innovator optimize $ALGO \
        --challenge $CHALLENGE \
        --iterations 3 \
        --output /tmp/opt_${ALGO}.rs \
        2>/dev/null
      
      # Test if optimization succeeded
      if [ -f /tmp/opt_${ALGO}.rs ]; then
        RESULT=$(tig-innovator test $ALGO \
          --challenge $CHALLENGE \
          --optimized /tmp/opt_${ALGO}.rs \
          --samples 100 \
          2>/dev/null)
        
        # Extract improvement percentage
        IMPROVEMENT=$(echo "$RESULT" | grep -oP '\+\K[0-9.]+(?=%)')
        
        if [ ! -z "$IMPROVEMENT" ]; then
          if (( $(echo "$IMPROVEMENT >= $MIN_IMPROVEMENT" | bc -l) )); then
            echo "    ✓ $IMPROVEMENT% improvement - submitting!"
            tig-innovator submit $ALGO \
              --challenge $CHALLENGE \
              --code /tmp/opt_${ALGO}.rs \
              --network $NETWORK
          else
            echo "    ℹ $IMPROVEMENT% improvement - below threshold"
          fi
        fi
        
        rm -f /tmp/opt_${ALGO}.rs
      fi
    done
  done
  
  # Show status
  tig-innovator status --network $NETWORK
  
  echo "Sleeping for $CHECK_INTERVAL seconds..."
  sleep $CHECK_INTERVAL
done
```

## Advanced Agent with Strategy Adaptation

```python
#!/usr/bin/env python3
# tig-agent-advanced.py

import subprocess
import json
import time
from datetime import datetime
from typing import List, Dict, Optional

class TIGAgent:
    def __init__(self, network='testnet'):
        self.network = network
        self.challenges = [
            'vector_search',
            'neural_network',
            'knapsack',
            'satisfiability',
            'vehicle_routing'
        ]
        self.min_improvement = 5.0
        self.stats = {
            'runs': 0,
            'optimizations': 0,
            'submissions': 0,
            'successes': 0
        }
    
    def run_command(self, cmd: List[str]) -> Optional[str]:
        """Run a TIG Innovator command and return output"""
        try:
            result = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                timeout=300
            )
            return result.stdout if result.returncode == 0 else None
        except Exception as e:
            print(f"Error running command: {e}")
            return None
    
    def get_algorithms(self, challenge: str, limit: int = 10) -> List[str]:
        """Get list of algorithms for a challenge"""
        output = self.run_command([
            'tig-innovator', 'list', challenge,
            '--limit', str(limit),
            '--sort', 'adoption'
        ])
        
        if not output:
            return []
        
        # Parse algorithm IDs from table output
        lines = output.strip().split('\n')
        algo_ids = []
        for line in lines[5:]:  # Skip header rows
            if line.strip():
                parts = line.split('|')
                if len(parts) >= 2:
                    algo_id = parts[0].strip()
                    if algo_id and not algo_id.startswith('ID'):
                        algo_ids.append(algo_id)
        
        return algo_ids
    
    def optimize_algorithm(self, algo_id: str, challenge: str) -> Optional[str]:
        """Optimize an algorithm and return output file path"""
        output_file = f'/tmp/opt_{algo_id}.rs'
        
        result = self.run_command([
            'tig-innovator', 'optimize', algo_id,
            '--challenge', challenge,
            '--iterations', '4',
            '--output', output_file
        ])
        
        if result:
            self.stats['optimizations'] += 1
            return output_file
        return None
    
    def test_optimization(self, algo_id: str, challenge: str, code_path: str) -> Optional[float]:
        """Test optimization and return improvement percentage"""
        output = self.run_command([
            'tig-innovator', 'test', algo_id,
            '--challenge', challenge,
            '--optimized', code_path,
            '--samples', '100'
        ])
        
        if not output:
            return None
        
        # Parse improvement from output
        for line in output.split('\n'):
            if '+' in line and '%' in line:
                try:
                    improvement = float(line.split('+')[1].split('%')[0])
                    return improvement
                except:
                    pass
        
        return None
    
    def submit_optimization(self, algo_id: str, challenge: str, code_path: str) -> bool:
        """Submit optimization to TIG"""
        result = self.run_command([
            'tig-innovator', 'submit', algo_id,
            '--challenge', challenge,
            '--code', code_path,
            '--network', self.network
        ])
        
        if result and 'Submission successful' in result:
            self.stats['submissions'] += 1
            self.stats['successes'] += 1
            return True
        
        return False
    
    def process_challenge(self, challenge: str):
        """Process all algorithms for a challenge"""
        print(f"\n=== Processing {challenge} ===")
        
        algos = self.get_algorithms(challenge)
        print(f"Found {len(algos)} algorithms")
        
        for algo_id in algos:
            print(f"\n  Processing {algo_id}...")
            
            # Optimize
            code_path = self.optimize_algorithm(algo_id, challenge)
            if not code_path:
                print(f"    ✗ Optimization failed")
                continue
            
            # Test
            improvement = self.test_optimization(algo_id, challenge, code_path)
            if improvement is None:
                print(f"    ✗ Testing failed")
                continue
            
            print(f"    ℹ {improvement:.1f}% improvement")
            
            # Submit if above threshold
            if improvement >= self.min_improvement:
                print(f"    ✓ Submitting...")
                success = self.submit_optimization(algo_id, challenge, code_path)
                if success:
                    print(f"    ✓ Submitted successfully!")
                else:
                    print(f"    ✗ Submission failed")
            else:
                print(f"    ℹ Below {self.min_improvement}% threshold, skipping")
    
    def run_cycle(self):
        """Run one complete optimization cycle"""
        self.stats['runs'] += 1
        print(f"\n{'='*60}")
        print(f"Agent Cycle #{self.stats['runs']} - {datetime.now()}")
        print(f"{'='*60}")
        
        for challenge in self.challenges:
            try:
                self.process_challenge(challenge)
            except Exception as e:
                print(f"Error processing {challenge}: {e}")
        
        # Print stats
        print(f"\n{'='*60}")
        print(f"Stats: {self.stats['runs']} runs, "
              f"{self.stats['optimizations']} optimizations, "
              f"{self.stats['submissions']} submissions, "
              f"{self.stats['successes']} successes")
        print(f"{'='*60}")
    
    def run(self, interval_hours=6):
        """Run agent continuously"""
        print(f"Starting TIG Agent (network: {self.network})")
        print(f"Running every {interval_hours} hours")
        print(f"Min improvement threshold: {self.min_improvement}%")
        
        while True:
            try:
                self.run_cycle()
                
                # Sleep
                sleep_seconds = interval_hours * 3600
                print(f"\nSleeping for {interval_hours} hours...")
                time.sleep(sleep_seconds)
                
            except KeyboardInterrupt:
                print("\nAgent stopped by user")
                break
            except Exception as e:
                print(f"Error in agent loop: {e}")
                print("Retrying in 5 minutes...")
                time.sleep(300)

if __name__ == '__main__':
    agent = TIGAgent(network='testnet')
    agent.run(interval_hours=6)
```

## Running as a Service (systemd)

```ini
# /etc/systemd/system/tig-agent.service
[Unit]
Description=TIG Innovator Autonomous Agent
After=network.target

[Service]
Type=simple
User=tig
WorkingDirectory=/home/tig
Environment="ANTHROPIC_API_KEY=your-key-here"
Environment="TIG_NETWORK=testnet"
ExecStart=/home/tig/tig-agent.sh
Restart=always
RestartSec=60

[Install]
WantedBy=multi-user.target
```

Enable and start:
```bash
sudo systemctl enable tig-agent
sudo systemctl start tig-agent
sudo systemctl status tig-agent

# View logs
sudo journalctl -u tig-agent -f
```

## Docker Container

```dockerfile
# Dockerfile
FROM node:20-slim

# Install dependencies
RUN apt-get update && apt-get install -y \
    git \
    docker.io \
    && rm -rf /var/lib/apt/lists/*

# Install TIG Innovator
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build

# Agent script
COPY tig-agent.sh /app/
RUN chmod +x /app/tig-agent.sh

# Run agent
CMD ["/app/tig-agent.sh"]
```

Build and run:
```bash
docker build -t tig-agent .
docker run -d \
  --name tig-agent \
  -e ANTHROPIC_API_KEY="your-key" \
  -e TIG_NETWORK="testnet" \
  -v /var/run/docker.sock:/var/run/docker.sock \
  --restart unless-stopped \
  tig-agent
```

## Monitoring and Alerts

### Prometheus Metrics

```python
# Add to Python agent
from prometheus_client import start_http_server, Counter, Gauge

# Metrics
optimizations_total = Counter('tig_optimizations_total', 'Total optimizations attempted')
submissions_total = Counter('tig_submissions_total', 'Total submissions')
successes_total = Counter('tig_successes_total', 'Successful submissions')
improvement_gauge = Gauge('tig_improvement_percent', 'Average improvement percentage')

# Start metrics server
start_http_server(8000)
```

### Slack Notifications

```bash
# Add to bash agent
send_slack_notification() {
  local message=$1
  curl -X POST -H 'Content-type: application/json' \
    --data "{\"text\":\"$message\"}" \
    $SLACK_WEBHOOK_URL
}

# Use it
if [ $IMPROVEMENT -ge 10 ]; then
  send_slack_notification "🎉 TIG Agent: ${IMPROVEMENT}% improvement on $ALGO_ID!"
fi
```

## Cost Management

### API Token Tracking

```bash
# Track Claude API usage
COST_PER_1K_TOKENS=0.003
TOKENS_USED=0

track_usage() {
  local tokens=$1
  TOKENS_USED=$((TOKENS_USED + tokens))
  COST=$(echo "scale=4; $TOKENS_USED * $COST_PER_1K_TOKENS / 1000" | bc)
  echo "API Cost: \$${COST}"
}
```

### Submission Budgeting

```bash
# Limit submissions per day
MAX_SUBMISSIONS_PER_DAY=10
SUBMISSIONS_TODAY=0

if [ $SUBMISSIONS_TODAY -lt $MAX_SUBMISSIONS_PER_DAY ]; then
  # Submit
  SUBMISSIONS_TODAY=$((SUBMISSIONS_TODAY + 1))
else
  echo "Daily submission limit reached"
fi
```

## Best Practices

1. **Start with testnet**: Test your agent thoroughly before moving to mainnet
2. **Monitor closely**: Check logs regularly in the first week
3. **Adjust thresholds**: Fine-tune `MIN_IMPROVEMENT` based on success rate
4. **Rate limiting**: Don't spam the TIG network - 6-hour cycles are reasonable
5. **Error handling**: Implement robust error handling and retries
6. **Backup**: Keep submitted code and logs for analysis
7. **Diversify**: Don't focus on just one challenge
8. **Update regularly**: Pull new TIG Innovator updates

## Performance Tuning

```bash
# Agent config for optimal performance
cat > ~/.tigrc << EOF
network: testnet
optimization:
  default_iterations: 4
  default_focus: all
  max_retries: 5
benchmarking:
  default_samples: 150
  docker_timeout: 180000
cache:
  enabled: true
  ttl_hours: 12
logging:
  level: info
  file: /var/log/tig-agent.log
EOF
```

## Security Considerations

1. **Protect API keys**: Never commit keys to git, use environment variables
2. **Wallet security**: Use a dedicated wallet with limited funds for testnet
3. **Network isolation**: Run agent in isolated environment
4. **Audit submissions**: Regularly review what the agent submitted
5. **Rate limiting**: Implement submission caps to prevent runaway costs

## Troubleshooting

```bash
# Check agent is running
ps aux | grep tig-agent

# View recent logs
tail -f /var/log/tig-agent.log

# Check API usage
grep "API" /var/log/tig-agent.log | tail -20

# Test single optimization
tig-innovator optimize test_algo --challenge vector_search --iterations 1

# Clear cache if stale data
tig-innovator cache --clear
```

## Next Steps

- Monitor earnings: `tig-innovator status` regularly
- Analyze success patterns: Which challenges perform best?
- Scale up: Add more challenges, increase iteration count
- Go mainnet: Once confident, switch to `TIG_NETWORK=mainnet`
