// TIG Protocol Types

export type Challenge =
  | 'satisfiability'
  | 'vehicle_routing'
  | 'knapsack'
  | 'vector_search'
  | 'hypergraph'
  | 'neural_network';

export type Network = 'mainnet' | 'testnet';

export interface Algorithm {
  id: string;
  challenge: Challenge;
  name: string;
  author: string;
  adoption: number; // percentage
  score: number;
  submittedAt: string;
  codeUrl: string;
  state: 'active' | 'pending' | 'rejected';
}

export interface AlgorithmSource {
  id: string;
  challenge: Challenge;
  code: string;
  metadata: {
    fuelLimit: number;
    wasmSize: number;
  };
}

export interface AlgorithmMetrics {
  id: string;
  adoption: number;
  avgScore: number;
  benchmarksRun: number;
  lastBenchmark: string;
}

export interface OptimizationOpportunity {
  type: 'loop' | 'memory' | 'simd' | 'cache' | 'branch' | 'general';
  location: {
    startLine: number;
    endLine: number;
    snippet: string;
  };
  suggestion: string;
  reasoning: string;
  confidence: number; // 0-1
  expectedImpact: 'low' | 'medium' | 'high';
}

export interface OptimizationResult {
  originalCode: string;
  optimizedCode: string;
  opportunities: OptimizationOpportunity[];
  appliedOptimizations: string[];
  confidence: number;
}

export interface BenchmarkResult {
  score: number;
  fuelUsed: number;
  executionTimeMs: number;
  memoryPeakKb: number;
  passed: boolean;
  errors: string[];
}

export interface ComparisonResult {
  baseline: BenchmarkResult;
  optimized: BenchmarkResult;
  improvementPercent: number;
  recommendation: 'submit' | 'iterate' | 'abandon';
  reasoning: string;
}

export interface SubmissionRequest {
  challenge: Challenge;
  code: string;
  baseAlgorithmId?: string;
  network: Network;
}

export interface SubmissionResult {
  success: boolean;
  submissionId?: string;
  transactionHash?: string;
  error?: string;
  estimatedAdoption?: number;
}

export interface TIGConfig {
  network: Network;
  apiUrl: string;
  walletAddress?: string;
  privateKey?: string;
}

export interface UserStatus {
  totalSubmissions: number;
  activeAlgorithms: number;
  totalAdoption: number;
  estimatedEarnings: number;
  recentSubmissions: SubmissionStatus[];
}

export interface SubmissionStatus {
  id: string;
  challenge: Challenge;
  submittedAt: string;
  state: 'pending' | 'active' | 'rejected';
  adoption: number;
  score: number;
  earnings: number;
}

// Challenge metadata
export const CHALLENGE_INFO: Record<Challenge, {
  name: string;
  description: string;
  optimizationPotential: 'low' | 'medium' | 'high';
  bestFocus: ('loop' | 'memory' | 'simd' | 'cache' | 'branch')[];
  difficulty: 'easy' | 'medium' | 'hard';
  avgCompetition: number;
}> = {
  vector_search: {
    name: 'Vector Search',
    description: 'Nearest neighbor search in high-dimensional spaces',
    optimizationPotential: 'high',
    bestFocus: ['simd', 'cache', 'loop'],
    difficulty: 'medium',
    avgCompetition: 15,
  },
  neural_network: {
    name: 'Neural Network Optimizer',
    description: 'Training optimization for neural networks',
    optimizationPotential: 'high',
    bestFocus: ['simd', 'cache', 'memory'],
    difficulty: 'hard',
    avgCompetition: 20,
  },
  knapsack: {
    name: 'Quadratic Knapsack',
    description: 'Quadratic knapsack optimization problem',
    optimizationPotential: 'medium',
    bestFocus: ['loop', 'branch', 'memory'],
    difficulty: 'medium',
    avgCompetition: 12,
  },
  satisfiability: {
    name: 'Boolean Satisfiability',
    description: 'SAT solver optimization',
    optimizationPotential: 'medium',
    bestFocus: ['branch', 'memory', 'loop'],
    difficulty: 'hard',
    avgCompetition: 18,
  },
  vehicle_routing: {
    name: 'Vehicle Routing',
    description: 'VRPTW vehicle routing problem',
    optimizationPotential: 'medium',
    bestFocus: ['memory', 'loop', 'cache'],
    difficulty: 'medium',
    avgCompetition: 10,
  },
  hypergraph: {
    name: 'Hypergraph Partitioning',
    description: 'Graph partitioning optimization',
    optimizationPotential: 'low',
    bestFocus: ['memory', 'cache'],
    difficulty: 'hard',
    avgCompetition: 8,
  },
};

// Export utility types
export type OptimizationFocus = 'loop' | 'memory' | 'simd' | 'cache' | 'branch' | 'all';

export type SortField = 'adoption' | 'score' | 'date';

export interface ListOptions {
  limit?: number;
  sortBy?: SortField;
  minAdoption?: number;
}

export interface OptimizeOptions {
  focus?: OptimizationFocus;
  iterations?: number;
  detailed?: boolean;
}

export interface TestOptions {
  samples?: number;
  skipDocker?: boolean;
  timeout?: number;
}
