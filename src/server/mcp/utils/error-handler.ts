/**
 * Advanced MCP Error Handler
 * 
 * Sophisticated error handling system with circuit breakers, exponential backoff,
 * intelligent fallback mechanisms, and comprehensive error recovery strategies.
 */

import { randomUUID } from 'crypto';
import {
  ErrorHandler,
  McpExecutionContext,
  McpToolResult,
  CircuitBreakerState,
  Logger,
  MetricsCollector,
  CacheManager
} from '../types';

interface ErrorHandlerConfig {
  retryConfig: {
    maxRetries: number;
    baseDelayMs: number;
    maxDelayMs: number;
    backoffMultiplier: number;
    jitterFactor: number;
  };
  circuitBreaker: {
    failureThreshold: number;
    recoveryTimeout: number;
    halfOpenMaxAttempts: number;
    monitoringWindow: number;
  };
  fallback: {
    enableFallbackData: boolean;
    fallbackCacheTtl: number;
    degradedModeThreshold: number;
  };
  errorClassification: {
    retryableErrors: string[];
    permanentErrors: string[];
    networkErrors: string[];
    rateLimitErrors: string[];
  };
}

interface ErrorMetadata {
  errorId: string;
  toolName: string;
  timestamp: Date;
  attemptNumber: number;
  errorType: string;
  stackTrace?: string;
  context?: Record<string, unknown>;
}

interface FallbackStrategy {
  strategy: 'cache' | 'alternative_api' | 'degraded_response' | 'synthetic_data';
  priority: number;
  available: boolean;
  estimatedQuality: number;
}

export class McpErrorHandler implements ErrorHandler {
  private readonly config: ErrorHandlerConfig;
  private readonly circuitBreakers = new Map<string, CircuitBreakerState>();
  private readonly errorHistory = new Map<string, ErrorMetadata[]>();
  private readonly fallbackCache = new Map<string, any>();
  private readonly retryQueues = new Map<string, Array<() => Promise<any>>>();

  constructor(
    config: Partial<ErrorHandlerConfig> = {},
    private readonly dependencies: {
      logger?: Logger;
      metrics?: MetricsCollector;
      cache?: CacheManager;
    } = {}
  ) {
    this.config = {
      retryConfig: {
        maxRetries: 3,
        baseDelayMs: 1000,
        maxDelayMs: 30000,
        backoffMultiplier: 2,
        jitterFactor: 0.1
      },
      circuitBreaker: {
        failureThreshold: 5,
        recoveryTimeout: 60000,
        halfOpenMaxAttempts: 3,
        monitoringWindow: 300000 // 5 minutes
      },
      fallback: {
        enableFallbackData: true,
        fallbackCacheTtl: 1800, // 30 minutes
        degradedModeThreshold: 0.5 // 50% error rate
      },
      errorClassification: {
        retryableErrors: [
          'NETWORK_ERROR',
          'TIMEOUT',
          'SERVICE_UNAVAILABLE',
          'TEMPORARY_FAILURE',
          'CONNECTION_RESET'
        ],
        permanentErrors: [
          'INVALID_PARAMETERS',
          'AUTHENTICATION_FAILED',
          'AUTHORIZATION_DENIED',
          'NOT_FOUND',
          'INVALID_REQUEST'
        ],
        networkErrors: [
          'ECONNRESET',
          'ECONNREFUSED',
          'ETIMEOUT',
          'EHOSTUNREACH',
          'ENETUNREACH'
        ],
        rateLimitErrors: [
          'RATE_LIMIT_EXCEEDED',
          'QUOTA_EXCEEDED',
          'TOO_MANY_REQUESTS'
        ]
      },
      ...config
    };
  }

  /**
   * Handle error with comprehensive recovery strategies
   */
  async handleError(error: Error, context: McpExecutionContext): Promise<McpToolResult> {
    const errorId = randomUUID();
    const startTime = Date.now();

    try {
      this.dependencies.logger?.error('Handling MCP tool error', error, {
        errorId,
        toolName: context.toolName,
        serverId: context.serverId,
        correlationId: context.correlationId
      });

      // Record error metadata
      const errorMetadata = this.createErrorMetadata(error, context, errorId);
      this.recordError(errorMetadata);

      // Classify error type
      const errorType = this.classifyError(error);
      
      // Update circuit breaker
      this.updateCircuitBreakerOnFailure(context.toolName);

      // Determine recovery strategy
      const recoveryStrategy = await this.determineRecoveryStrategy(error, errorType, context);

      // Execute recovery strategy
      const result = await this.executeRecoveryStrategy(recoveryStrategy, error, context);

      // Update metrics
      this.updateErrorMetrics(context.toolName, errorType, Date.now() - startTime, true);

      return {
        ...result,
        metadata: {
          ...result.metadata,
          errorHandled: true,
          errorId,
          recoveryStrategy: recoveryStrategy.strategy,
          executionTime: Date.now() - startTime
        }
      };

    } catch (recoveryError) {
      this.dependencies.logger?.error('Error recovery failed', recoveryError as Error, {
        originalError: error.message,
        errorId
      });

      this.updateErrorMetrics(context.toolName, 'RECOVERY_FAILED', Date.now() - startTime, false);

      // Return degraded response as last resort
      return this.createDegradedResponse(error, context, errorId);
    }
  }

  /**
   * Check if error should be retried
   */
  shouldRetry(error: Error, attemptNumber: number): boolean {
    if (attemptNumber >= this.config.retryConfig.maxRetries) {
      return false;
    }

    const errorType = this.classifyError(error);
    
    // Never retry permanent errors
    if (this.config.errorClassification.permanentErrors.includes(errorType)) {
      return false;
    }

    // Always retry retryable errors (with attempt limit)
    if (this.config.errorClassification.retryableErrors.includes(errorType)) {
      return true;
    }

    // Retry network errors with backoff
    if (this.config.errorClassification.networkErrors.includes(errorType)) {
      return true;
    }

    // Special handling for rate limit errors
    if (this.config.errorClassification.rateLimitErrors.includes(errorType)) {
      return attemptNumber < 2; // Limited retries for rate limits
    }

    return false;
  }

  /**
   * Calculate retry delay with exponential backoff and jitter
   */
  getRetryDelay(attemptNumber: number): number {
    const baseDelay = this.config.retryConfig.baseDelayMs;
    const multiplier = this.config.retryConfig.backoffMultiplier;
    const maxDelay = this.config.retryConfig.maxDelayMs;
    const jitter = this.config.retryConfig.jitterFactor;

    // Exponential backoff
    const exponentialDelay = baseDelay * Math.pow(multiplier, attemptNumber - 1);
    
    // Apply jitter to prevent thundering herd
    const jitterAmount = exponentialDelay * jitter * (Math.random() - 0.5);
    const delayWithJitter = exponentialDelay + jitterAmount;

    // Cap at maximum delay
    return Math.min(delayWithJitter, maxDelay);
  }

  /**
   * Get fallback data for a tool
   */
  async getFallbackData(toolName: string, params: unknown): Promise<unknown> {
    try {
      // Try cached fallback data first
      const cacheKey = `fallback:${toolName}:${JSON.stringify(params)}`;
      const cachedFallback = this.fallbackCache.get(cacheKey);
      
      if (cachedFallback) {
        this.dependencies.logger?.info('Using cached fallback data', { toolName });
        return cachedFallback;
      }

      // Try persistent cache
      if (this.dependencies.cache) {
        const persistentFallback = await this.dependencies.cache.get(cacheKey);
        if (persistentFallback) {
          this.dependencies.logger?.info('Using persistent fallback data', { toolName });
          return persistentFallback;
        }
      }

      // Generate synthetic fallback data based on tool type
      const syntheticData = this.generateSyntheticData(toolName, params);
      
      if (syntheticData) {
        // Cache the synthetic data for future use
        this.fallbackCache.set(cacheKey, syntheticData);
        
        if (this.dependencies.cache) {
          await this.dependencies.cache.set(cacheKey, syntheticData, {
            ttl: this.config.fallback.fallbackCacheTtl
          });
        }

        this.dependencies.logger?.info('Generated synthetic fallback data', { toolName });
        return syntheticData;
      }

      throw new Error(`No fallback data available for tool: ${toolName}`);

    } catch (error) {
      this.dependencies.logger?.warn('Failed to get fallback data', error as Error, { toolName });
      throw error;
    }
  }

  /**
   * Check if circuit breaker is open for a tool
   */
  isCircuitOpen(toolName: string): boolean {
    const circuitBreaker = this.circuitBreakers.get(toolName);
    
    if (!circuitBreaker) {
      return false;
    }

    if (circuitBreaker.state === 'open') {
      // Check if recovery timeout has passed
      if (circuitBreaker.nextAttemptTime && new Date() >= circuitBreaker.nextAttemptTime) {
        circuitBreaker.state = 'half-open';
        circuitBreaker.successCount = 0;
        
        this.dependencies.logger?.info('Circuit breaker transitioning to half-open', { toolName });
        return false;
      }
      return true;
    }

    return false;
  }

  /**
   * Record successful operation for circuit breaker
   */
  recordSuccess(toolName: string): void {
    const circuitBreaker = this.circuitBreakers.get(toolName);
    
    if (circuitBreaker) {
      if (circuitBreaker.state === 'half-open') {
        circuitBreaker.successCount = (circuitBreaker.successCount || 0) + 1;
        
        // Close circuit breaker after successful attempts
        if (circuitBreaker.successCount >= this.config.circuitBreaker.halfOpenMaxAttempts) {
          circuitBreaker.state = 'closed';
          circuitBreaker.failureCount = 0;
          circuitBreaker.lastFailureTime = undefined;
          circuitBreaker.nextAttemptTime = undefined;
          
          this.dependencies.logger?.info('Circuit breaker closed after recovery', { toolName });
        }
      } else if (circuitBreaker.state === 'closed') {
        // Decrease failure count on success
        circuitBreaker.failureCount = Math.max(0, circuitBreaker.failureCount - 1);
      }
    }
  }

  /**
   * Get error statistics for monitoring and alerting
   */
  getErrorStatistics(toolName?: string): Record<string, any> {
    const stats: Record<string, any> = {
      totalErrors: 0,
      errorsByTool: new Map<string, number>(),
      errorsByType: new Map<string, number>(),
      circuitBreakerStates: new Map<string, string>(),
      recentErrors: [] as ErrorMetadata[]
    };

    // Aggregate error history
    for (const [tool, errors] of this.errorHistory) {
      if (toolName && tool !== toolName) continue;

      stats.totalErrors += errors.length;
      stats.errorsByTool.set(tool, errors.length);

      for (const error of errors) {
        const count = stats.errorsByType.get(error.errorType) || 0;
        stats.errorsByType.set(error.errorType, count + 1);

        // Include recent errors (last 1 hour)
        const oneHourAgo = new Date(Date.now() - 3600000);
        if (error.timestamp > oneHourAgo) {
          stats.recentErrors.push(error);
        }
      }
    }

    // Add circuit breaker states
    for (const [tool, state] of this.circuitBreakers) {
      if (toolName && tool !== toolName) continue;
      stats.circuitBreakerStates.set(tool, state.state);
    }

    return stats;
  }

  // Private methods

  private createErrorMetadata(error: Error, context: McpExecutionContext, errorId: string): ErrorMetadata {
    return {
      errorId,
      toolName: context.toolName,
      timestamp: new Date(),
      attemptNumber: 1, // This would be tracked in the calling code
      errorType: this.classifyError(error),
      stackTrace: error.stack,
      context: {
        serverId: context.serverId,
        correlationId: context.correlationId,
        timestamp: context.timestamp
      }
    };
  }

  private recordError(errorMetadata: ErrorMetadata): void {
    let errors = this.errorHistory.get(errorMetadata.toolName);
    if (!errors) {
      errors = [];
      this.errorHistory.set(errorMetadata.toolName, errors);
    }

    errors.push(errorMetadata);

    // Keep only errors within monitoring window
    const cutoffTime = new Date(Date.now() - this.config.circuitBreaker.monitoringWindow);
    this.errorHistory.set(
      errorMetadata.toolName,
      errors.filter(e => e.timestamp > cutoffTime)
    );
  }

  private classifyError(error: Error): string {
    const message = error.message.toUpperCase();
    const name = error.name.toUpperCase();

    // Check for specific error patterns
    if (message.includes('TIMEOUT') || name.includes('TIMEOUT')) {
      return 'TIMEOUT';
    }

    if (message.includes('NETWORK') || message.includes('CONNECTION')) {
      return 'NETWORK_ERROR';
    }

    if (message.includes('RATE LIMIT') || message.includes('TOO MANY')) {
      return 'RATE_LIMIT_EXCEEDED';
    }

    if (message.includes('UNAUTHORIZED') || message.includes('AUTHENTICATION')) {
      return 'AUTHENTICATION_FAILED';
    }

    if (message.includes('FORBIDDEN') || message.includes('AUTHORIZATION')) {
      return 'AUTHORIZATION_DENIED';
    }

    if (message.includes('NOT FOUND')) {
      return 'NOT_FOUND';
    }

    if (message.includes('BAD REQUEST') || message.includes('INVALID')) {
      return 'INVALID_REQUEST';
    }

    if (message.includes('SERVICE UNAVAILABLE') || message.includes('SERVER ERROR')) {
      return 'SERVICE_UNAVAILABLE';
    }

    // Check error codes/names for network errors
    for (const networkError of this.config.errorClassification.networkErrors) {
      if (message.includes(networkError) || name.includes(networkError)) {
        return networkError;
      }
    }

    return 'UNKNOWN_ERROR';
  }

  private updateCircuitBreakerOnFailure(toolName: string): void {
    let circuitBreaker = this.circuitBreakers.get(toolName);
    
    if (!circuitBreaker) {
      circuitBreaker = {
        state: 'closed',
        failureCount: 0
      };
      this.circuitBreakers.set(toolName, circuitBreaker);
    }

    circuitBreaker.failureCount++;
    circuitBreaker.lastFailureTime = new Date();

    // Open circuit breaker if failure threshold reached
    if (circuitBreaker.failureCount >= this.config.circuitBreaker.failureThreshold) {
      circuitBreaker.state = 'open';
      circuitBreaker.nextAttemptTime = new Date(
        Date.now() + this.config.circuitBreaker.recoveryTimeout
      );

      this.dependencies.logger?.warn('Circuit breaker opened', {
        toolName,
        failureCount: circuitBreaker.failureCount,
        nextAttempt: circuitBreaker.nextAttemptTime
      });

      this.dependencies.metrics?.counter('mcp.circuit_breaker.opened', 1, {
        tool_name: toolName
      });
    }
  }

  private async determineRecoveryStrategy(
    error: Error,
    errorType: string,
    context: McpExecutionContext
  ): Promise<FallbackStrategy> {
    const strategies: FallbackStrategy[] = [];

    // Cache-based fallback
    if (this.config.fallback.enableFallbackData) {
      strategies.push({
        strategy: 'cache',
        priority: 10,
        available: await this.isFallbackDataAvailable(context.toolName),
        estimatedQuality: 0.7
      });
    }

    // Alternative API fallback
    strategies.push({
      strategy: 'alternative_api',
      priority: 8,
      available: await this.isAlternativeApiAvailable(context.toolName),
      estimatedQuality: 0.8
    });

    // Degraded response
    strategies.push({
      strategy: 'degraded_response',
      priority: 6,
      available: true,
      estimatedQuality: 0.3
    });

    // Synthetic data
    if (this.canGenerateSyntheticData(context.toolName)) {
      strategies.push({
        strategy: 'synthetic_data',
        priority: 4,
        available: true,
        estimatedQuality: 0.5
      });
    }

    // Filter available strategies and sort by priority
    const availableStrategies = strategies
      .filter(s => s.available)
      .sort((a, b) => b.priority - a.priority);

    if (availableStrategies.length === 0) {
      throw new Error('No recovery strategies available');
    }

    return availableStrategies[0];
  }

  private async executeRecoveryStrategy(
    strategy: FallbackStrategy,
    error: Error,
    context: McpExecutionContext
  ): Promise<McpToolResult> {
    this.dependencies.logger?.info('Executing recovery strategy', {
      strategy: strategy.strategy,
      toolName: context.toolName
    });

    switch (strategy.strategy) {
      case 'cache':
        return this.executeCacheFallback(context);
      
      case 'alternative_api':
        return this.executeAlternativeApiFallback(context);
      
      case 'degraded_response':
        return this.executeDegradedResponse(error, context);
      
      case 'synthetic_data':
        return this.executeSyntheticDataFallback(context);
      
      default:
        throw new Error(`Unknown recovery strategy: ${strategy.strategy}`);
    }
  }

  private async executeCacheFallback(context: McpExecutionContext): Promise<McpToolResult> {
    try {
      const fallbackData = await this.getFallbackData(context.toolName, {});
      
      return {
        success: true,
        data: fallbackData,
        metadata: {
          source: 'fallback_cache',
          quality: 'degraded',
          timestamp: new Date()
        }
      };
    } catch (error) {
      throw new Error(`Cache fallback failed: ${error}`);
    }
  }

  private async executeAlternativeApiFallback(context: McpExecutionContext): Promise<McpToolResult> {
    // This would attempt to use alternative APIs/services
    // For now, return a mock successful response
    return {
      success: true,
      data: { message: 'Alternative API response' },
      metadata: {
        source: 'alternative_api',
        quality: 'standard',
        timestamp: new Date()
      }
    };
  }

  private async executeDegradedResponse(error: Error, context: McpExecutionContext): Promise<McpToolResult> {
    return {
      success: false,
      error: `Service temporarily unavailable: ${error.message}`,
      metadata: {
        source: 'degraded_response',
        quality: 'degraded',
        originalError: error.message,
        timestamp: new Date()
      }
    };
  }

  private async executeSyntheticDataFallback(context: McpExecutionContext): Promise<McpToolResult> {
    const syntheticData = this.generateSyntheticData(context.toolName, {});
    
    return {
      success: true,
      data: syntheticData,
      metadata: {
        source: 'synthetic_data',
        quality: 'synthetic',
        confidence: 0.3,
        timestamp: new Date()
      }
    };
  }

  private createDegradedResponse(error: Error, context: McpExecutionContext, errorId: string): McpToolResult {
    return {
      success: false,
      error: `Tool execution failed: ${error.message}`,
      metadata: {
        errorId,
        source: 'error_handler',
        quality: 'failed',
        recoveryAttempted: true,
        timestamp: new Date()
      }
    };
  }

  private async isFallbackDataAvailable(toolName: string): Promise<boolean> {
    try {
      const fallbackData = await this.getFallbackData(toolName, {});
      return fallbackData !== null;
    } catch {
      return false;
    }
  }

  private async isAlternativeApiAvailable(toolName: string): Promise<boolean> {
    // Check if alternative APIs are configured and available
    // This would check service registrations, health status, etc.
    return false; // For now, assume no alternatives
  }

  private canGenerateSyntheticData(toolName: string): boolean {
    const syntheticCapableTools = [
      'get_weather_alerts',
      'search_disaster_news',
      'get_evacuation_routes'
    ];
    
    return syntheticCapableTools.includes(toolName);
  }

  private generateSyntheticData(toolName: string, params: unknown): any {
    const timestamp = new Date();
    
    switch (toolName) {
      case 'get_weather_alerts':
        return {
          alerts: [{
            id: 'synthetic-alert-1',
            event: 'Service Unavailable Alert',
            severity: 'minor',
            senderName: 'System',
            startTime: timestamp,
            endTime: new Date(timestamp.getTime() + 3600000),
            description: 'Weather data temporarily unavailable. Using fallback information.',
            tags: ['system', 'fallback'],
            source: 'synthetic'
          }],
          metadata: {
            synthetic: true,
            quality: 'degraded'
          }
        };

      case 'search_disaster_news':
        return {
          articles: [{
            title: 'Service Temporarily Unavailable',
            url: '',
            source: 'System',
            published: timestamp,
            summary: 'News services are temporarily unavailable. Please check back later.',
            keywords: ['system', 'maintenance']
          }],
          metadata: {
            synthetic: true,
            total_results: 0
          }
        };

      case 'get_evacuation_routes':
        return {
          routes: [{
            id: 'synthetic-route-1',
            name: 'Emergency Route Information Unavailable',
            start_location: 'Current Location',
            end_location: 'Safety Zone',
            estimated_travel_time: 'Unknown',
            capacity: 0,
            current_load: 0,
            status: 'unknown' as const,
            alternate_routes: []
          }],
          metadata: {
            synthetic: true,
            message: 'Route data temporarily unavailable'
          }
        };

      default:
        return {
          message: `Synthetic data not available for ${toolName}`,
          timestamp,
          synthetic: true
        };
    }
  }

  private updateErrorMetrics(
    toolName: string, 
    errorType: string, 
    duration: number, 
    recovered: boolean
  ): void {
    const tags = { tool_name: toolName, error_type: errorType };
    
    this.dependencies.metrics?.counter('mcp.errors.total', 1, tags);
    this.dependencies.metrics?.counter('mcp.errors.by_type', 1, tags);
    this.dependencies.metrics?.histogram('mcp.error_handling.duration', duration, tags);
    
    if (recovered) {
      this.dependencies.metrics?.counter('mcp.errors.recovered', 1, tags);
    } else {
      this.dependencies.metrics?.counter('mcp.errors.failed_recovery', 1, tags);
    }
  }
}