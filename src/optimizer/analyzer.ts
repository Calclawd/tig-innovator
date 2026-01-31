import Anthropic from '@anthropic-ai/sdk';
import type {
  Challenge,
  OptimizationOpportunity,
  OptimizationResult,
  OptimizeOptions,
  CHALLENGE_INFO,
} from '../types.js';
import { getLogger } from '../utils/logger.js';
import { withRetry } from '../utils/retry.js';
import { ProgressTracker } from '../utils/progress.js';

const logger = getLogger();

export class Optimizer {
  private client: Anthropic;
  private model: string;

  constructor(model?: string) {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error('ANTHROPIC_API_KEY environment variable is required');
    }
    this.client = new Anthropic({ apiKey });
    this.model = model || 'claude-sonnet-4-20250514';
    
    logger.debug('Optimizer initialized', { model: this.model });
  }

  /**
   * Analyze code for optimization opportunities
   */
  async analyze(
    code: string,
    challenge: Challenge,
    detailed: boolean = false
  ): Promise<OptimizationOpportunity[]> {
    logger.info('Analyzing code for optimization opportunities', { challenge, detailed });

    const prompt = this.buildAnalysisPrompt(code, challenge, detailed);

    const opportunities = await withRetry(
      async () => {
        const response = await this.client.messages.create({
          model: this.model,
          max_tokens: 4096,
          messages: [{ role: 'user', content: prompt }],
        });

        const content = response.content[0];
        if (content.type !== 'text') {
          throw new Error('Unexpected response type from Claude');
        }

        return this.parseAnalysisResponse(content.text);
      },
      {
        maxRetries: 2,
        shouldRetry: (error: Error) => {
          // Retry on rate limits and network errors
          return /rate|timeout|network/i.test(error.message);
        },
      }
    );

    logger.info(`Analysis complete: found ${opportunities.length} opportunities`);
    return opportunities;
  }

  /**
   * Generate optimized version of the code
   */
  async optimize(
    code: string,
    challenge: Challenge,
    options: OptimizeOptions = {}
  ): Promise<OptimizationResult> {
    const { focus = 'all', iterations = 3 } = options;

    logger.info('Starting optimization', { challenge, focus, iterations });

    const progress = new ProgressTracker();
    progress.start(`Optimizing code`, iterations);

    let currentCode = code;
    const allOpportunities: OptimizationOpportunity[] = [];
    const appliedOptimizations: string[] = [];

    for (let i = 0; i < iterations; i++) {
      progress.update(i + 1, `Optimization iteration ${i + 1}/${iterations}`);
      logger.debug(`Optimization iteration ${i + 1}/${iterations}`);

      try {
        const prompt = this.buildOptimizationPrompt(currentCode, challenge, focus, i + 1);

        const result = await withRetry(
          async () => {
            const response = await this.client.messages.create({
              model: this.model,
              max_tokens: 8192,
              messages: [{ role: 'user', content: prompt }],
            });

            const content = response.content[0];
            if (content.type !== 'text') {
              throw new Error('Unexpected response type from Claude');
            }

            return this.parseOptimizationResponse(content.text);
          },
          {
            maxRetries: 2,
            shouldRetry: (error: Error) => {
              return /rate|timeout|network/i.test(error.message);
            },
          }
        );
        
        if (result.code && result.code !== currentCode && result.code.length > 100) {
          currentCode = result.code;
          allOpportunities.push(...result.opportunities);
          appliedOptimizations.push(...result.applied);
          logger.debug(`Applied ${result.applied.length} optimizations`);
        } else {
          // No more optimizations found
          logger.info(`No new optimizations in iteration ${i + 1}, stopping early`);
          break;
        }
      } catch (error) {
        logger.error(`Optimization iteration ${i + 1} failed`, { error: (error as Error).message });
        // Continue with what we have
        break;
      }
    }

    progress.succeed(`Optimization complete: ${appliedOptimizations.length} improvements applied`);

    // Calculate overall confidence based on opportunities found
    const confidence = this.calculateConfidence(allOpportunities);

    logger.info('Optimization complete', {
      opportunities: allOpportunities.length,
      applied: appliedOptimizations.length,
      confidence,
    });

    return {
      originalCode: code,
      optimizedCode: currentCode,
      opportunities: allOpportunities,
      appliedOptimizations,
      confidence,
    };
  }

  /**
   * Build the analysis prompt
   */
  private buildAnalysisPrompt(
    code: string,
    challenge: Challenge,
    detailed: boolean
  ): string {
    return `You are an expert Rust performance engineer analyzing algorithms for The Innovation Game (TIG) protocol.

## Context
- Challenge: ${challenge}
- Code must be deterministic (same input = same output every time)
- No external crates allowed (only std library)
- Code compiles to WebAssembly for benchmarking
- Performance is measured by "fuel" consumption (instruction count) and execution time
- Small improvements (1-5%) can be significant

## Task
Analyze this Rust code for performance optimization opportunities. Focus on:
1. **Loop optimizations** - unrolling, reducing iterator overhead, early termination
2. **Memory access patterns** - cache-friendly data structures, reducing allocations
3. **SIMD opportunities** - vectorizable operations (if std::simd is available)
4. **Cache efficiency** - data locality, struct layout, prefetching
5. **Branch prediction** - reducing conditional logic, using bitwise tricks
6. **Algorithmic micro-optimizations** - mathematical shortcuts, lookup tables

## Code to Analyze
\`\`\`rust
${code}
\`\`\`

## Response Format
Respond with a JSON array of optimization opportunities:
\`\`\`json
[
  {
    "type": "loop|memory|simd|cache|branch|general",
    "location": {
      "startLine": <number>,
      "endLine": <number>,
      "snippet": "<relevant code snippet>"
    },
    "suggestion": "<specific, actionable optimization suggestion>",
    "reasoning": "<explain why this would improve performance>",
    "confidence": <0.0-1.0>,
    "expectedImpact": "low|medium|high"
  }
]
\`\`\`

${detailed ? 'Provide detailed explanations with performance analysis.' : 'Be concise but specific.'}

**Important**: Return ONLY the JSON array, no markdown formatting, no extra text.`;
  }

  /**
   * Build the optimization prompt
   */
  private buildOptimizationPrompt(
    code: string,
    challenge: Challenge,
    focus: string,
    iteration: number
  ): string {
    const focusInstructions = focus === 'all'
      ? 'Apply all applicable optimizations you can identify'
      : `Focus specifically on ${focus} optimizations`;

    return `You are an expert Rust performance engineer optimizing algorithms for The Innovation Game (TIG) protocol.

## Context
- Challenge: ${challenge}
- Optimization iteration: ${iteration}
- Focus: ${focusInstructions}
- Code must remain deterministic (same input always produces same output)
- No external crates allowed (only std)
- Must maintain the same function signature

## Critical Constraints
- Do NOT use unsafe blocks
- Do NOT use threading or async
- Do NOT add external dependencies
- Preserve the exact function signature of solve_challenge
- Maintain correctness - optimization must not change output

## Current Code
\`\`\`rust
${code}
\`\`\`

## Task
Apply performance optimizations to this code. Consider:
${focus === 'all' ? `
- **Loop optimizations**: unroll small loops, reduce iterator overhead, combine nested loops
- **Memory optimizations**: reduce allocations, use stack when possible, reuse buffers
- **Cache optimizations**: improve data locality, better struct layout, sequential access
- **Branch optimizations**: reduce conditionals, use bitwise operations, branchless code
- **SIMD**: vectorize operations where possible (if std::simd available)
` : `- **${focus} optimizations** specifically`}

## Response Format
Respond with a JSON object:
\`\`\`json
{
  "code": "<full optimized code here>",
  "opportunities": [
    {
      "type": "loop|memory|simd|cache|branch|general",
      "location": { "startLine": 0, "endLine": 0, "snippet": "" },
      "suggestion": "<what was changed>",
      "reasoning": "<why this improves performance>",
      "confidence": 0.8,
      "expectedImpact": "medium"
    }
  ],
  "applied": ["<brief description of optimization 1>", "<brief description of optimization 2>"]
}
\`\`\`

**Important**: Return ONLY the JSON object, no markdown formatting, no extra text. Include the FULL optimized code.`;
  }

  /**
   * Parse analysis response
   */
  private parseAnalysisResponse(text: string): OptimizationOpportunity[] {
    try {
      // Extract JSON from response - handle markdown code blocks
      let jsonText = text.trim();
      
      // Remove markdown code blocks if present
      jsonText = jsonText.replace(/^```(?:json)?\s*\n?/m, '');
      jsonText = jsonText.replace(/\n?```\s*$/m, '');
      
      // Find JSON array
      const jsonMatch = jsonText.match(/\[[\s\S]*\]/);
      if (!jsonMatch) {
        logger.warn('No JSON array found in analysis response');
        return [];
      }

      const opportunities = JSON.parse(jsonMatch[0]);
      
      return opportunities.map((o: any) => ({
        type: o.type || 'general',
        location: o.location || { startLine: 0, endLine: 0, snippet: '' },
        suggestion: o.suggestion || '',
        reasoning: o.reasoning || '',
        confidence: typeof o.confidence === 'number' ? o.confidence : 0.5,
        expectedImpact: o.expectedImpact || 'medium',
      }));
    } catch (error) {
      logger.error('Failed to parse analysis response', { error: (error as Error).message });
      return [];
    }
  }

  /**
   * Parse optimization response
   */
  private parseOptimizationResponse(text: string): {
    code: string;
    opportunities: OptimizationOpportunity[];
    applied: string[];
  } {
    try {
      // Extract JSON from response - handle markdown code blocks
      let jsonText = text.trim();
      
      // Remove markdown code blocks if present
      jsonText = jsonText.replace(/^```(?:json)?\s*\n?/m, '');
      jsonText = jsonText.replace(/\n?```\s*$/m, '');
      
      // Find JSON object
      const jsonMatch = jsonText.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        logger.warn('No JSON object found in optimization response');
        return { code: '', opportunities: [], applied: [] };
      }

      const result = JSON.parse(jsonMatch[0]);
      
      return {
        code: result.code || '',
        opportunities: (result.opportunities || []).map((o: any) => ({
          type: o.type || 'general',
          location: o.location || { startLine: 0, endLine: 0, snippet: '' },
          suggestion: o.suggestion || '',
          reasoning: o.reasoning || '',
          confidence: typeof o.confidence === 'number' ? o.confidence : 0.5,
          expectedImpact: o.expectedImpact || 'medium',
        })),
        applied: result.applied || [],
      };
    } catch (error) {
      logger.error('Failed to parse optimization response', { error: (error as Error).message });
      return { code: '', opportunities: [], applied: [] };
    }
  }

  /**
   * Calculate confidence score based on opportunities
   */
  private calculateConfidence(opportunities: OptimizationOpportunity[]): number {
    if (opportunities.length === 0) return 0;

    const avgConfidence =
      opportunities.reduce((sum, o) => sum + o.confidence, 0) / opportunities.length;

    const impactBonus = opportunities.reduce((sum, o) => {
      switch (o.expectedImpact) {
        case 'high': return sum + 0.1;
        case 'medium': return sum + 0.05;
        default: return sum;
      }
    }, 0);

    return Math.min(1, avgConfidence + impactBonus);
  }
}

export const createOptimizer = (model?: string) => new Optimizer(model);
