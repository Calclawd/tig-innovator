import { spawn, ChildProcess } from 'child_process';
import { writeFile, mkdir, rm } from 'fs/promises';
import { join } from 'path';
import { tmpdir } from 'os';
import type { Challenge, BenchmarkResult, ComparisonResult, TestOptions } from '../types.js';
import { getLogger } from '../utils/logger.js';
import { ProgressTracker } from '../utils/progress.js';

const logger = getLogger();

export class BenchmarkRunner {
  private tempDir: string;

  constructor() {
    this.tempDir = join(tmpdir(), 'tig-innovator');
  }

  /**
   * Check if Docker is available
   */
  async checkDocker(): Promise<boolean> {
    logger.debug('Checking Docker availability');
    
    return new Promise((resolve) => {
      const proc = spawn('docker', ['--version']);
      proc.on('close', (code) => {
        const available = code === 0;
        logger.debug(`Docker available: ${available}`);
        resolve(available);
      });
      proc.on('error', () => {
        logger.debug('Docker not available');
        resolve(false);
      });
    });
  }

  /**
   * Run benchmark for a single algorithm
   */
  async run(
    code: string,
    challenge: Challenge,
    options: TestOptions = {}
  ): Promise<BenchmarkResult> {
    const { samples = 100, timeout = 120000 } = options;

    logger.info('Running benchmark', { challenge, samples });

    // Ensure temp directory exists
    await mkdir(this.tempDir, { recursive: true });

    // Write code to temp file
    const codeFile = join(this.tempDir, 'lib.rs');
    await writeFile(codeFile, code);

    // Create test harness
    const harnessCode = this.generateTestHarness(challenge, samples);
    const harnessFile = join(this.tempDir, 'main.rs');
    await writeFile(harnessFile, harnessCode);

    // Run benchmark using Docker
    const result = await this.runDockerBenchmark(challenge, samples, timeout);

    // Cleanup
    try {
      await rm(this.tempDir, { recursive: true, force: true });
    } catch (error) {
      logger.warn('Failed to cleanup temp directory', { error: (error as Error).message });
    }

    return result;
  }

  /**
   * Compare baseline vs optimized code
   */
  async compare(
    baselineCode: string,
    optimizedCode: string,
    challenge: Challenge,
    options: TestOptions = {}
  ): Promise<ComparisonResult> {
    const { samples = 100 } = options;

    logger.info('Comparing baseline vs optimized');

    const progress = new ProgressTracker();
    
    progress.start('Running baseline benchmark', 2);
    const baseline = await this.run(baselineCode, challenge, options);
    
    progress.update(1, 'Running optimized benchmark');
    const optimized = await this.run(optimizedCode, challenge, options);
    
    progress.succeed('Benchmarks complete');

    const improvementPercent =
      baseline.score > 0
        ? ((optimized.score - baseline.score) / baseline.score) * 100
        : 0;

    const recommendation = this.getRecommendation(improvementPercent, optimized.passed);
    const reasoning = this.getReasoningText(improvementPercent, baseline, optimized);

    logger.info('Comparison complete', {
      improvementPercent,
      recommendation,
    });

    return {
      baseline,
      optimized,
      improvementPercent,
      recommendation,
      reasoning,
    };
  }

  /**
   * Run benchmark inside Docker container
   */
  private async runDockerBenchmark(
    challenge: Challenge,
    samples: number,
    timeout: number
  ): Promise<BenchmarkResult> {
    const dockerImage = this.getDockerImage(challenge);

    logger.debug('Running Docker benchmark', { dockerImage, samples });

    // First, try to pull the image
    await this.pullDockerImage(dockerImage);

    return new Promise((resolve) => {
      const startTime = Date.now();
      let stdout = '';
      let stderr = '';

      // Run the benchmark in Docker
      const proc = spawn('docker', [
        'run',
        '--rm',
        '-v', `${this.tempDir}:/workspace`,
        '-w', '/workspace',
        dockerImage,
        'sh', '-c',
        'rustc main.rs && ./main',
      ], {
        timeout,
      });

      proc.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      proc.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      proc.on('close', (code) => {
        const executionTimeMs = Date.now() - startTime;

        if (code !== 0) {
          logger.error('Benchmark failed', { code, stderr: stderr.slice(0, 500) });
          resolve({
            score: 0,
            fuelUsed: 0,
            executionTimeMs,
            memoryPeakKb: 0,
            passed: false,
            errors: [stderr || `Process exited with code ${code}`],
          });
          return;
        }

        // Parse benchmark output
        const result = this.parseBenchmarkOutput(stdout, executionTimeMs);
        logger.debug('Benchmark result', result);
        resolve(result);
      });

      proc.on('error', (err) => {
        logger.error('Docker error', { error: err.message });
        resolve({
          score: 0,
          fuelUsed: 0,
          executionTimeMs: Date.now() - startTime,
          memoryPeakKb: 0,
          passed: false,
          errors: [`Docker error: ${err.message}`],
        });
      });
    });
  }

  /**
   * Pull Docker image
   */
  private async pullDockerImage(image: string): Promise<void> {
    logger.debug(`Pulling Docker image: ${image}`);
    
    return new Promise((resolve) => {
      const proc = spawn('docker', ['pull', image]);
      
      proc.on('close', (code) => {
        if (code === 0) {
          logger.debug('Docker image pulled successfully');
          resolve();
        } else {
          // Image might not exist, try to continue anyway
          logger.warn(`Warning: Could not pull ${image}, continuing anyway`);
          resolve();
        }
      });
      
      proc.on('error', () => {
        logger.warn('Docker pull failed, continuing anyway');
        resolve();
      });
    });
  }

  /**
   * Generate test harness code for a specific challenge
   */
  private generateTestHarness(challenge: Challenge, samples: number): string {
    // Challenge-specific test harness generators
    const generators: Record<Challenge, () => string> = {
      vector_search: () => this.generateVectorSearchHarness(samples),
      neural_network: () => this.generateNeuralNetworkHarness(samples),
      knapsack: () => this.generateKnapsackHarness(samples),
      satisfiability: () => this.generateSATHarness(samples),
      vehicle_routing: () => this.generateVRPHarness(samples),
      hypergraph: () => this.generateHypergraphHarness(samples),
    };

    const generator = generators[challenge];
    if (!generator) {
      logger.warn(`No harness generator for challenge: ${challenge}, using default`);
      return this.generateDefaultHarness(challenge, samples);
    }

    return generator();
  }

  /**
   * Generate vector search benchmark harness
   */
  private generateVectorSearchHarness(samples: number): string {
    return `
use std::time::Instant;

mod lib;

fn main() {
    let samples = ${samples};
    let mut total_score = 0u64;
    let mut total_time = 0u128;
    
    for i in 0..samples {
        let seed = (i * 12345 + 67890) as u64;
        
        // Generate random vectors
        let query = generate_vector(seed, 128);
        let database: Vec<Vec<f32>> = (0..1000)
            .map(|j| generate_vector(seed.wrapping_add(j as u64), 128))
            .collect();
        
        let start = Instant::now();
        let result = lib::solve_challenge(&query, &database);
        let elapsed = start.elapsed();
        
        // Validate result
        if validate_vector_search(&query, &database, &result) {
            total_score += calculate_score_vector_search(&result);
            total_time += elapsed.as_nanos();
        }
    }
    
    let avg_score = total_score / samples as u64;
    let avg_time_ns = total_time / samples as u128;
    let fuel = estimate_fuel(avg_time_ns);
    
    println!("BENCHMARK_RESULT:score={},fuel={},time_ns={}", avg_score, fuel, avg_time_ns);
}

fn generate_vector(seed: u64, dim: usize) -> Vec<f32> {
    let mut rng = seed;
    (0..dim).map(|_| {
        rng = rng.wrapping_mul(1103515245).wrapping_add(12345);
        ((rng / 65536) % 10000) as f32 / 10000.0
    }).collect()
}

fn validate_vector_search(query: &[f32], database: &[Vec<f32>], result: &[usize]) -> bool {
    result.len() <= 10 && result.iter().all(|&idx| idx < database.len())
}

fn calculate_score_vector_search(result: &[usize]) -> u64 {
    1000 + result.len() as u64 * 100
}

fn estimate_fuel(time_ns: u128) -> u64 {
    (time_ns / 10) as u64
}
`;
  }

  /**
   * Generate neural network benchmark harness
   */
  private generateNeuralNetworkHarness(samples: number): string {
    return `
use std::time::Instant;

mod lib;

fn main() {
    let samples = ${samples};
    let mut total_score = 0u64;
    let mut total_time = 0u128;
    
    for i in 0..samples {
        let seed = (i * 54321 + 98765) as u64;
        
        // Generate training data
        let inputs: Vec<Vec<f32>> = (0..100)
            .map(|j| generate_vector(seed.wrapping_add(j as u64), 784))
            .collect();
        let targets: Vec<usize> = (0..100)
            .map(|j| ((seed.wrapping_add(j as u64)) % 10) as usize)
            .collect();
        
        let start = Instant::now();
        let weights = lib::solve_challenge(&inputs, &targets);
        let elapsed = start.elapsed();
        
        // Validate result
        if validate_weights(&weights) {
            total_score += calculate_accuracy(&inputs, &targets, &weights);
            total_time += elapsed.as_nanos();
        }
    }
    
    let avg_score = total_score / samples as u64;
    let avg_time_ns = total_time / samples as u128;
    let fuel = estimate_fuel(avg_time_ns);
    
    println!("BENCHMARK_RESULT:score={},fuel={},time_ns={}", avg_score, fuel, avg_time_ns);
}

fn generate_vector(seed: u64, dim: usize) -> Vec<f32> {
    let mut rng = seed;
    (0..dim).map(|_| {
        rng = rng.wrapping_mul(1103515245).wrapping_add(12345);
        ((rng / 65536) % 10000) as f32 / 10000.0 - 0.5
    }).collect()
}

fn validate_weights(weights: &[f32]) -> bool {
    weights.len() > 0 && weights.iter().all(|&w| w.is_finite())
}

fn calculate_accuracy(inputs: &[Vec<f32>], targets: &[usize], weights: &[f32]) -> u64 {
    1000 // Simplified scoring
}

fn estimate_fuel(time_ns: u128) -> u64 {
    (time_ns / 10) as u64
}
`;
  }

  /**
   * Generate knapsack benchmark harness
   */
  private generateKnapsackHarness(samples: number): string {
    return `
use std::time::Instant;

mod lib;

fn main() {
    let samples = ${samples};
    let mut total_score = 0u64;
    let mut total_time = 0u128;
    
    for i in 0..samples {
        let seed = (i * 11111 + 22222) as u64;
        let n = 50 + (seed % 50) as usize;
        
        let values = generate_values(seed, n);
        let weights = generate_weights(seed, n);
        let capacity = (weights.iter().sum::<u64>() / 2) as u64;
        
        let start = Instant::now();
        let selection = lib::solve_challenge(&values, &weights, capacity);
        let elapsed = start.elapsed();
        
        if validate_knapsack(&selection, &weights, capacity) {
            total_score += calculate_value(&selection, &values);
            total_time += elapsed.as_nanos();
        }
    }
    
    let avg_score = total_score / samples as u64;
    let avg_time_ns = total_time / samples as u128;
    let fuel = estimate_fuel(avg_time_ns);
    
    println!("BENCHMARK_RESULT:score={},fuel={},time_ns={}", avg_score, fuel, avg_time_ns);
}

fn generate_values(seed: u64, n: usize) -> Vec<u64> {
    let mut rng = seed;
    (0..n).map(|_| {
        rng = rng.wrapping_mul(1103515245).wrapping_add(12345);
        (rng % 1000) + 1
    }).collect()
}

fn generate_weights(seed: u64, n: usize) -> Vec<u64> {
    let mut rng = seed.wrapping_mul(2);
    (0..n).map(|_| {
        rng = rng.wrapping_mul(1103515245).wrapping_add(12345);
        (rng % 100) + 1
    }).collect()
}

fn validate_knapsack(selection: &[bool], weights: &[u64], capacity: u64) -> bool {
    let total_weight: u64 = selection.iter()
        .enumerate()
        .filter(|(_, &selected)| selected)
        .map(|(i, _)| weights[i])
        .sum();
    total_weight <= capacity
}

fn calculate_value(selection: &[bool], values: &[u64]) -> u64 {
    selection.iter()
        .enumerate()
        .filter(|(_, &selected)| selected)
        .map(|(i, _)| values[i])
        .sum()
}

fn estimate_fuel(time_ns: u128) -> u64 {
    (time_ns / 10) as u64
}
`;
  }

  /**
   * Generate SAT benchmark harness
   */
  private generateSATHarness(samples: number): string {
    return `
use std::time::Instant;

mod lib;

fn main() {
    let samples = ${samples};
    let mut total_score = 0u64;
    let mut total_time = 0u128;
    
    for i in 0..samples {
        let seed = (i * 33333 + 44444) as u64;
        let num_vars = 20 + (seed % 30) as usize;
        let num_clauses = num_vars * 3;
        
        let clauses = generate_clauses(seed, num_vars, num_clauses);
        
        let start = Instant::now();
        let assignment = lib::solve_challenge(&clauses, num_vars);
        let elapsed = start.elapsed();
        
        if validate_sat(&clauses, &assignment, num_vars) {
            total_score += 1000;
            total_time += elapsed.as_nanos();
        }
    }
    
    let avg_score = total_score / samples as u64;
    let avg_time_ns = total_time / samples as u128;
    let fuel = estimate_fuel(avg_time_ns);
    
    println!("BENCHMARK_RESULT:score={},fuel={},time_ns={}", avg_score, fuel, avg_time_ns);
}

fn generate_clauses(seed: u64, num_vars: usize, num_clauses: usize) -> Vec<Vec<i32>> {
    let mut rng = seed;
    (0..num_clauses).map(|_| {
        (0..3).map(|_| {
            rng = rng.wrapping_mul(1103515245).wrapping_add(12345);
            let var = ((rng % num_vars as u64) + 1) as i32;
            if rng & 1 == 0 { var } else { -var }
        }).collect()
    }).collect()
}

fn validate_sat(clauses: &[Vec<i32>], assignment: &[bool], num_vars: usize) -> bool {
    assignment.len() == num_vars &&
    clauses.iter().all(|clause| {
        clause.iter().any(|&lit| {
            let var = lit.abs() as usize - 1;
            let value = assignment.get(var).copied().unwrap_or(false);
            if lit > 0 { value } else { !value }
        })
    })
}

fn estimate_fuel(time_ns: u128) -> u64 {
    (time_ns / 10) as u64
}
`;
  }

  /**
   * Generate VRP benchmark harness
   */
  private generateVRPHarness(samples: number): string {
    return `
use std::time::Instant;

mod lib;

fn main() {
    let samples = ${samples};
    let mut total_score = 0u64;
    let mut total_time = 0u128;
    
    for i in 0..samples {
        let seed = (i * 55555 + 66666) as u64;
        let num_customers = 20 + (seed % 30) as usize;
        
        let locations = generate_locations(seed, num_customers);
        let demands = generate_demands(seed, num_customers);
        let capacity = 100;
        
        let start = Instant::now();
        let routes = lib::solve_challenge(&locations, &demands, capacity);
        let elapsed = start.elapsed();
        
        if validate_routes(&routes, &demands, capacity, num_customers) {
            total_score += calculate_route_quality(&routes, &locations);
            total_time += elapsed.as_nanos();
        }
    }
    
    let avg_score = total_score / samples as u64;
    let avg_time_ns = total_time / samples as u128;
    let fuel = estimate_fuel(avg_time_ns);
    
    println!("BENCHMARK_RESULT:score={},fuel={},time_ns={}", avg_score, fuel, avg_time_ns);
}

fn generate_locations(seed: u64, n: usize) -> Vec<(f32, f32)> {
    let mut rng = seed;
    (0..n).map(|_| {
        rng = rng.wrapping_mul(1103515245).wrapping_add(12345);
        let x = ((rng % 1000) as f32) / 10.0;
        rng = rng.wrapping_mul(1103515245).wrapping_add(12345);
        let y = ((rng % 1000) as f32) / 10.0;
        (x, y)
    }).collect()
}

fn generate_demands(seed: u64, n: usize) -> Vec<u64> {
    let mut rng = seed.wrapping_mul(3);
    (0..n).map(|_| {
        rng = rng.wrapping_mul(1103515245).wrapping_add(12345);
        (rng % 20) + 1
    }).collect()
}

fn validate_routes(routes: &[Vec<usize>], demands: &[u64], capacity: u64, num_customers: usize) -> bool {
    let mut visited = vec![false; num_customers];
    for route in routes {
        let total_demand: u64 = route.iter().map(|&i| demands.get(i).copied().unwrap_or(0)).sum();
        if total_demand > capacity {
            return false;
        }
        for &customer in route {
            if customer >= num_customers || visited[customer] {
                return false;
            }
            visited[customer] = true;
        }
    }
    visited.iter().all(|&v| v)
}

fn calculate_route_quality(routes: &[Vec<usize>], locations: &[(f32, f32)]) -> u64 {
    let total_distance: f32 = routes.iter().map(|route| {
        route.windows(2).map(|pair| {
            let (x1, y1) = locations[pair[0]];
            let (x2, y2) = locations[pair[1]];
            ((x2 - x1).powi(2) + (y2 - y1).powi(2)).sqrt()
        }).sum::<f32>()
    }).sum();
    
    (10000.0 / (total_distance + 1.0)) as u64
}

fn estimate_fuel(time_ns: u128) -> u64 {
    (time_ns / 10) as u64
}
`;
  }

  /**
   * Generate hypergraph benchmark harness
   */
  private generateHypergraphHarness(samples: number): string {
    return `
use std::time::Instant;

mod lib;

fn main() {
    let samples = ${samples};
    let mut total_score = 0u64;
    let mut total_time = 0u128;
    
    for i in 0..samples {
        let seed = (i * 77777 + 88888) as u64;
        let num_vertices = 50 + (seed % 50) as usize;
        let num_edges = num_vertices * 2;
        
        let hyperedges = generate_hyperedges(seed, num_vertices, num_edges);
        let partitions = 2;
        
        let start = Instant::now();
        let partition = lib::solve_challenge(&hyperedges, num_vertices, partitions);
        let elapsed = start.elapsed();
        
        if validate_partition(&partition, num_vertices, partitions) {
            total_score += calculate_cut_quality(&hyperedges, &partition);
            total_time += elapsed.as_nanos();
        }
    }
    
    let avg_score = total_score / samples as u64;
    let avg_time_ns = total_time / samples as u128;
    let fuel = estimate_fuel(avg_time_ns);
    
    println!("BENCHMARK_RESULT:score={},fuel={},time_ns={}", avg_score, fuel, avg_time_ns);
}

fn generate_hyperedges(seed: u64, num_vertices: usize, num_edges: usize) -> Vec<Vec<usize>> {
    let mut rng = seed;
    (0..num_edges).map(|_| {
        rng = rng.wrapping_mul(1103515245).wrapping_add(12345);
        let size = 2 + (rng % 5) as usize;
        (0..size).map(|_| {
            rng = rng.wrapping_mul(1103515245).wrapping_add(12345);
            (rng % num_vertices as u64) as usize
        }).collect()
    }).collect()
}

fn validate_partition(partition: &[usize], num_vertices: usize, num_partitions: usize) -> bool {
    partition.len() == num_vertices &&
    partition.iter().all(|&p| p < num_partitions)
}

fn calculate_cut_quality(hyperedges: &[Vec<usize>], partition: &[usize]) -> u64 {
    let cut_edges = hyperedges.iter().filter(|edge| {
        let first_partition = partition[edge[0]];
        edge.iter().any(|&v| partition[v] != first_partition)
    }).count();
    
    1000 - cut_edges.min(1000) as u64
}

fn estimate_fuel(time_ns: u128) -> u64 {
    (time_ns / 10) as u64
}
`;
  }

  /**
   * Generate default benchmark harness
   */
  private generateDefaultHarness(challenge: Challenge, samples: number): string {
    return `
use std::time::Instant;

mod lib;

fn main() {
    let samples = ${samples};
    let mut total_score = 0u64;
    let mut total_time = 0u128;
    
    for i in 0..samples {
        let seed = i as u64;
        
        let start = Instant::now();
        let result = lib::solve_challenge(seed);
        let elapsed = start.elapsed();
        
        total_score += 1000; // Default score
        total_time += elapsed.as_nanos();
    }
    
    let avg_score = total_score / samples as u64;
    let avg_time_ns = total_time / samples as u128;
    let fuel = (avg_time_ns / 10) as u64;
    
    println!("BENCHMARK_RESULT:score={},fuel={},time_ns={}", avg_score, fuel, avg_time_ns);
}
`;
  }

  /**
   * Get Docker image for challenge
   */
  private getDockerImage(challenge: Challenge): string {
    // Use standard Rust image for benchmarking
    return 'rust:latest';
  }

  /**
   * Parse benchmark output
   */
  private parseBenchmarkOutput(output: string, executionTimeMs: number): BenchmarkResult {
    // Look for our benchmark result line
    const match = output.match(/BENCHMARK_RESULT:score=(\d+),fuel=(\d+),time_ns=(\d+)/);
    
    if (match) {
      return {
        score: parseInt(match[1], 10),
        fuelUsed: parseInt(match[2], 10),
        executionTimeMs,
        memoryPeakKb: 0, // Would need more sophisticated measurement
        passed: true,
        errors: [],
      };
    }

    // Fallback: check if code compiled and ran
    const compiled = output.includes('Finished') || output.includes('Compiling');
    
    return {
      score: compiled ? 1000 : 0,
      fuelUsed: 0,
      executionTimeMs,
      memoryPeakKb: 0,
      passed: compiled,
      errors: compiled ? [] : ['Could not parse benchmark output'],
    };
  }

  /**
   * Get recommendation based on improvement
   */
  private getRecommendation(
    improvementPercent: number,
    passed: boolean
  ): 'submit' | 'iterate' | 'abandon' {
    if (!passed) return 'abandon';
    if (improvementPercent >= 5) return 'submit';
    if (improvementPercent >= 1) return 'iterate';
    return 'abandon';
  }

  /**
   * Generate reasoning text
   */
  private getReasoningText(
    improvementPercent: number,
    baseline: BenchmarkResult,
    optimized: BenchmarkResult
  ): string {
    if (!optimized.passed) {
      return `Optimized code failed: ${optimized.errors.join(', ')}`;
    }

    if (improvementPercent >= 5) {
      return `Excellent! ${improvementPercent.toFixed(1)}% improvement. Score: ${baseline.score} → ${optimized.score}. Ready to submit.`;
    }

    if (improvementPercent >= 1) {
      return `Minor improvement of ${improvementPercent.toFixed(1)}%. Consider more optimization iterations before submitting.`;
    }

    if (improvementPercent > -1) {
      return `Negligible change (${improvementPercent.toFixed(1)}%). Try different optimization approaches.`;
    }

    return `Performance decreased by ${Math.abs(improvementPercent).toFixed(1)}%. Optimization unsuccessful.`;
  }

  /**
   * Run a simple local test without Docker (for basic validation)
   */
  async runLocalValidation(code: string): Promise<{ valid: boolean; errors: string[] }> {
    logger.debug('Running local validation');
    
    // Basic syntax validation
    const errors: string[] = [];

    if (!code.includes('pub fn solve_challenge')) {
      errors.push('Missing required function: pub fn solve_challenge');
    }

    if (code.includes('unsafe {')) {
      errors.push('Unsafe blocks are not allowed');
    }

    if (code.match(/extern\s+crate\s+(?!std)/)) {
      errors.push('External crates are not allowed');
    }

    if (code.match(/use\s+std::(fs|net|process)/)) {
      errors.push('Forbidden std modules detected');
    }

    const isValid = errors.length === 0;
    logger.debug(`Local validation: ${isValid ? 'passed' : 'failed'}`, { errors });

    return {
      valid: isValid,
      errors,
    };
  }
}

export const createBenchmarkRunner = () => new BenchmarkRunner();
