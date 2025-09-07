/**
 * Base MCP Server Implementation
 * 
 * Provides the foundational architecture for all MCP servers with advanced
 * patterns including circuit breakers, rate limiting, caching, and monitoring.
 */

import { EventEmitter } from 'events';
import { randomUUID } from 'crypto';
import { 
  McpServerConfig, 
  McpTool, 
  McpToolResult, 
  McpExecutionContext,
  McpMessage,
  McpError,
  ConnectionStatus,
  CircuitBreakerState,
  CacheManager,
  Logger,
  MetricsCollector,
  ErrorHandler,
  RateLimitConfig
} from '../types';

export abstract class BaseMcpServer extends EventEmitter {
  protected readonly config: McpServerConfig;
  protected readonly tools: Map<string, McpTool> = new Map();
  protected status: ConnectionStatus = 'disconnected';
  protected readonly circuitBreakers: Map<string, CircuitBreakerState> = new Map();
  protected readonly rateLimiters: Map<string, RateLimiter> = new Map();
  protected startTime: Date = new Date();
  
  protected cache?: CacheManager;
  protected logger?: Logger;
  protected metrics?: MetricsCollector;
  protected errorHandler?: ErrorHandler;

  constructor(
    config: McpServerConfig,
    dependencies?: {
      cache?: CacheManager;
      logger?: Logger;
      metrics?: MetricsCollector;
      errorHandler?: ErrorHandler;
    }
  ) {
    super();
    this.config = config;
    this.cache = dependencies?.cache;
    this.logger = dependencies?.logger;
    this.metrics = dependencies?.metrics;
    this.errorHandler = dependencies?.errorHandler;
    
    this.initializeTools();
    this.setupHealthCheck();
  }

  // Abstract methods to be implemented by concrete servers
  protected abstract initializeTools(): void;
  protected abstract handleConnection(): Promise<void>;
  protected abstract handleDisconnection(): Promise<void>;

  /**
   * Start the MCP server with comprehensive initialization
   */
  async start(): Promise<void> {
    try {
      this.logger?.info(`Starting MCP server: ${this.config.name}`, {
        serverId: this.config.id,
        version: this.config.version
      });

      this.status = 'connecting';
      this.emit('status-change', this.status);

      // Initialize rate limiters for tools
      this.initializeRateLimiters();
      
      // Initialize circuit breakers
      this.initializeCircuitBreakers();

      // Start connection handling
      await this.handleConnection();

      this.status = 'connected';
      this.emit('status-change', this.status);
      this.emit('ready');

      this.logger?.info(`MCP server started successfully: ${this.config.name}`);
      this.metrics?.counter('mcp.server.started', 1, { server_id: this.config.id });

    } catch (error) {
      this.status = 'error';
      this.emit('status-change', this.status);
      this.logger?.error('Failed to start MCP server', error as Error, {
        serverId: this.config.id
      });
      this.metrics?.counter('mcp.server.start_failed', 1, { server_id: this.config.id });
      throw error;
    }
  }

  /**
   * Stop the MCP server with graceful cleanup
   */
  async stop(): Promise<void> {
    try {
      this.logger?.info(`Stopping MCP server: ${this.config.name}`, {
        serverId: this.config.id
      });

      this.status = 'disconnected';
      this.emit('status-change', this.status);

      await this.handleDisconnection();

      // Clean up resources
      this.circuitBreakers.clear();
      this.rateLimiters.clear();

      this.logger?.info(`MCP server stopped: ${this.config.name}`);
      this.metrics?.counter('mcp.server.stopped', 1, { server_id: this.config.id });

    } catch (error) {
      this.logger?.error('Error stopping MCP server', error as Error, {
        serverId: this.config.id
      });
      throw error;
    }
  }

  /**
   * Execute a tool with comprehensive error handling and monitoring
   */
  async executeTool(toolName: string, params: unknown, context?: Partial<McpExecutionContext>): Promise<McpToolResult> {
    const correlationId = context?.correlationId || randomUUID();
    const executionContext: McpExecutionContext = {
      toolName,
      serverId: this.config.id,
      correlationId,
      timestamp: new Date(),
      cache: this.cache,
      logger: this.logger,
      metrics: this.metrics,
      ...context
    };

    const timer = this.metrics?.timer('mcp.tool.execution_time');
    const tags = { 
      server_id: this.config.id, 
      tool_name: toolName,
      correlation_id: correlationId
    };

    try {
      this.logger?.debug(`Executing tool: ${toolName}`, { 
        params, 
        context: executionContext 
      });

      // Check if tool exists
      const tool = this.tools.get(toolName);
      if (!tool) {
        throw new Error(`Tool not found: ${toolName}`);
      }

      // Check circuit breaker
      if (this.isCircuitOpen(toolName)) {
        throw new Error(`Circuit breaker is open for tool: ${toolName}`);
      }

      // Check rate limit
      if (!this.checkRateLimit(toolName)) {
        throw new Error(`Rate limit exceeded for tool: ${toolName}`);
      }

      // Check cache if tool is cacheable
      const cacheKey = this.generateCacheKey(toolName, params);
      if (tool.metadata?.cacheable && this.cache) {
        const cachedResult = await this.cache.get<McpToolResult>(cacheKey);
        if (cachedResult) {
          this.metrics?.counter('mcp.tool.cache_hit', 1, tags);
          this.logger?.debug(`Cache hit for tool: ${toolName}`, { cacheKey });
          return {
            ...cachedResult,
            metadata: {
              ...cachedResult.metadata,
              fromCache: true
            }
          };
        } else {
          this.metrics?.counter('mcp.tool.cache_miss', 1, tags);
        }
      }

      // Execute the tool
      const startTime = Date.now();
      const result = await tool.handler(params, executionContext);
      const executionTime = Date.now() - startTime;

      // Update metrics
      this.metrics?.counter('mcp.tool.executed', 1, tags);
      this.metrics?.histogram('mcp.tool.duration', executionTime, tags);
      
      if (result.success) {
        this.metrics?.counter('mcp.tool.success', 1, tags);
        this.recordCircuitBreakerSuccess(toolName);
      } else {
        this.metrics?.counter('mcp.tool.failure', 1, tags);
        this.recordCircuitBreakerFailure(toolName);
      }

      // Cache successful results
      if (result.success && tool.metadata?.cacheable && this.cache) {
        const ttl = tool.metadata.cacheTtl || 300; // 5 minutes default
        await this.cache.set(cacheKey, result, { ttl });
        this.logger?.debug(`Cached tool result: ${toolName}`, { cacheKey, ttl });
      }

      // Add execution metadata
      result.metadata = {
        ...result.metadata,
        executionTime,
        fromCache: false,
        source: this.config.id
      };

      this.logger?.debug(`Tool execution completed: ${toolName}`, { 
        success: result.success,
        executionTime
      });

      return result;

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      
      this.logger?.error(`Tool execution failed: ${toolName}`, error as Error, {
        params,
        context: executionContext
      });

      this.metrics?.counter('mcp.tool.error', 1, { 
        ...tags, 
        error_type: error instanceof Error ? error.constructor.name : 'Unknown'
      });

      this.recordCircuitBreakerFailure(toolName);

      // Try error handler for fallback
      if (this.errorHandler) {
        try {
          const fallbackResult = await this.errorHandler.handleError(error as Error, executionContext);
          if (fallbackResult.success) {
            this.metrics?.counter('mcp.tool.fallback_success', 1, tags);
            return fallbackResult;
          }
        } catch (fallbackError) {
          this.logger?.warn('Fallback handler failed', fallbackError as Error);
        }
      }

      return {
        success: false,
        error: errorMessage,
        metadata: {
          executionTime: Date.now() - (executionContext.timestamp.getTime()),
          source: this.config.id
        }
      };

    } finally {
      timer?.stop(tags);
    }
  }

  /**
   * List all available tools with their metadata
   */
  listTools(): McpTool[] {
    return Array.from(this.tools.values()).map(tool => ({
      ...tool,
      // Don't expose the handler function
      handler: undefined as any
    }));
  }

  /**
   * Get server status and health information
   */
  getStatus() {
    const uptime = Date.now() - this.startTime.getTime();
    
    return {
      id: this.config.id,
      name: this.config.name,
      version: this.config.version,
      status: this.status,
      uptime,
      tools: this.tools.size,
      capabilities: this.config.capabilities,
      circuitBreakers: Array.from(this.circuitBreakers.entries()).map(([tool, state]) => ({
        tool,
        ...state
      })),
      cache: this.cache?.getStats(),
      timestamp: new Date()
    };
  }

  /**
   * Handle incoming MCP messages
   */
  protected async handleMessage(message: McpMessage): Promise<McpMessage> {
    const correlationId = message.id;
    
    try {
      if (message.type === 'request' && message.method) {
        switch (message.method) {
          case 'tools/list':
            return {
              id: correlationId,
              type: 'response',
              result: { tools: this.listTools() }
            };

          case 'tools/call':
            const { name: toolName, arguments: params } = message.params as any;
            const result = await this.executeTool(toolName, params, { correlationId });
            return {
              id: correlationId,
              type: 'response',
              result
            };

          case 'server/status':
            return {
              id: correlationId,
              type: 'response',
              result: this.getStatus()
            };

          default:
            throw new Error(`Unknown method: ${message.method}`);
        }
      }

      throw new Error(`Invalid message type: ${message.type}`);

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      
      return {
        id: correlationId,
        type: 'response',
        error: {
          code: -1,
          message: errorMessage
        }
      };
    }
  }

  // Protected helper methods
  protected registerTool(tool: McpTool): void {
    this.tools.set(tool.name, tool);
    this.logger?.debug(`Registered tool: ${tool.name}`, {
      category: tool.metadata?.category,
      tags: tool.metadata?.tags
    });
  }

  protected generateCacheKey(toolName: string, params: unknown): string {
    const paramsHash = JSON.stringify(params);
    return `${this.config.id}:${toolName}:${Buffer.from(paramsHash).toString('base64')}`;
  }

  protected checkRateLimit(toolName: string): boolean {
    const rateLimiter = this.rateLimiters.get(toolName);
    if (!rateLimiter) return true;

    return rateLimiter.checkLimit();
  }

  protected isCircuitOpen(toolName: string): boolean {
    const circuitBreaker = this.circuitBreakers.get(toolName);
    if (!circuitBreaker) return false;

    if (circuitBreaker.state === 'open') {
      // Check if we should try half-open
      if (circuitBreaker.nextAttemptTime && new Date() >= circuitBreaker.nextAttemptTime) {
        circuitBreaker.state = 'half-open';
        circuitBreaker.successCount = 0;
        return false;
      }
      return true;
    }

    return false;
  }

  protected recordCircuitBreakerSuccess(toolName: string): void {
    const circuitBreaker = this.circuitBreakers.get(toolName);
    if (!circuitBreaker) return;

    if (circuitBreaker.state === 'half-open') {
      circuitBreaker.successCount = (circuitBreaker.successCount || 0) + 1;
      
      // Reset circuit breaker after successful calls
      if (circuitBreaker.successCount >= 3) {
        circuitBreaker.state = 'closed';
        circuitBreaker.failureCount = 0;
        circuitBreaker.lastFailureTime = undefined;
        circuitBreaker.nextAttemptTime = undefined;
      }
    } else if (circuitBreaker.state === 'closed') {
      circuitBreaker.failureCount = Math.max(0, circuitBreaker.failureCount - 1);
    }
  }

  protected recordCircuitBreakerFailure(toolName: string): void {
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

    // Open circuit breaker after threshold failures
    const threshold = 5; // Configurable threshold
    if (circuitBreaker.failureCount >= threshold) {
      circuitBreaker.state = 'open';
      circuitBreaker.nextAttemptTime = new Date(Date.now() + 60000); // 1 minute timeout
      
      this.logger?.warn(`Circuit breaker opened for tool: ${toolName}`, {
        failureCount: circuitBreaker.failureCount,
        nextAttempt: circuitBreaker.nextAttemptTime
      });
    }
  }

  private initializeRateLimiters(): void {
    for (const [toolName, tool] of this.tools) {
      if (tool.metadata?.rateLimit) {
        this.rateLimiters.set(toolName, new RateLimiter(tool.metadata.rateLimit));
      }
    }
  }

  private initializeCircuitBreakers(): void {
    for (const toolName of this.tools.keys()) {
      this.circuitBreakers.set(toolName, {
        state: 'closed',
        failureCount: 0
      });
    }
  }

  private setupHealthCheck(): void {
    if (!this.config.healthCheck?.enabled) return;

    const interval = this.config.healthCheck.interval || 30000; // 30 seconds
    
    setInterval(async () => {
      try {
        const health = await this.performHealthCheck();
        if (!health.healthy) {
          this.logger?.warn('Health check failed', health);
          this.emit('health-check-failed', health);
        }
      } catch (error) {
        this.logger?.error('Health check error', error as Error);
      }
    }, interval);
  }

  private async performHealthCheck() {
    const checks: Record<string, boolean> = {};
    
    // Check connection status
    checks.connection = this.status === 'connected';
    
    // Check cache if available
    if (this.cache) {
      try {
        await this.cache.get('health-check');
        checks.cache = true;
      } catch {
        checks.cache = false;
      }
    }

    // Check tool availability
    checks.tools = this.tools.size > 0;

    const healthy = Object.values(checks).every(check => check);
    
    return {
      healthy,
      checks,
      timestamp: new Date(),
      uptime: Date.now() - this.startTime.getTime()
    };
  }
}

/**
 * Rate Limiter Implementation using Token Bucket Algorithm
 */
class RateLimiter {
  private tokens: number;
  private lastRefill: number;
  private readonly config: RateLimitConfig;

  constructor(config: RateLimitConfig) {
    this.config = config;
    this.tokens = config.burst || config.requests;
    this.lastRefill = Date.now();
  }

  checkLimit(): boolean {
    this.refillTokens();
    
    if (this.tokens > 0) {
      this.tokens--;
      return true;
    }
    
    return false;
  }

  private refillTokens(): void {
    const now = Date.now();
    const timePassed = (now - this.lastRefill) / 1000; // seconds
    const tokensToAdd = Math.floor(timePassed * (this.config.requests / this.config.per));
    
    if (tokensToAdd > 0) {
      this.tokens = Math.min(
        this.config.burst || this.config.requests,
        this.tokens + tokensToAdd
      );
      this.lastRefill = now;
    }
  }
}