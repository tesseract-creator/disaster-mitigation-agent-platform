/**
 * Advanced MCP Logger
 * 
 * Production-grade logging system with structured logging, multiple transport
 * options, log correlation, performance monitoring, and emergency alerting.
 */

import { randomUUID } from 'crypto';
import { Logger } from '../types';

interface LogEntry {
  id: string;
  timestamp: Date;
  level: LogLevel;
  message: string;
  metadata?: Record<string, unknown>;
  error?: {
    name: string;
    message: string;
    stack?: string;
    code?: string;
  };
  context: {
    serverId?: string;
    toolName?: string;
    correlationId?: string;
    sessionId?: string;
    requestId?: string;
  };
  performance?: {
    duration?: number;
    memoryUsage?: number;
    cpuUsage?: number;
  };
}

type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'critical';

interface LoggerConfig {
  level: LogLevel;
  transports: LogTransportConfig[];
  correlation: {
    enabled: boolean;
    headerName: string;
    generateIds: boolean;
  };
  performance: {
    enableMetrics: boolean;
    sampleRate: number;
    memoryThreshold: number;
  };
  alerting: {
    enabled: boolean;
    criticalThreshold: number;
    errorThreshold: number;
    alertTargets: string[];
  };
  formatting: {
    includeTimestamp: boolean;
    includeLevel: boolean;
    includeMetadata: boolean;
    prettyPrint: boolean;
    colorize: boolean;
  };
}

interface LogTransportConfig {
  type: 'console' | 'file' | 'http' | 'syslog' | 'webhook';
  level: LogLevel;
  options: Record<string, unknown>;
}

interface LoggerContext {
  serverId?: string;
  toolName?: string;
  correlationId?: string;
  sessionId?: string;
  requestId?: string;
}

export class AdvancedMcpLogger implements Logger {
  private readonly config: LoggerConfig;
  private readonly transports: LogTransport[] = [];
  private readonly logBuffer: LogEntry[] = [];
  private readonly alertCounts = new Map<LogLevel, number>();
  private readonly performanceMetrics = {
    logsPerSecond: 0,
    averageLogSize: 0,
    errorRate: 0,
    lastFlush: new Date()
  };

  private context: LoggerContext = {};
  private flushTimer?: NodeJS.Timeout;
  private metricsTimer?: NodeJS.Timeout;

  constructor(config: Partial<LoggerConfig> = {}) {
    this.config = {
      level: 'info',
      transports: [
        {
          type: 'console',
          level: 'info',
          options: { colorize: true }
        }
      ],
      correlation: {
        enabled: true,
        headerName: 'x-correlation-id',
        generateIds: true
      },
      performance: {
        enableMetrics: true,
        sampleRate: 0.1,
        memoryThreshold: 100 * 1024 * 1024 // 100MB
      },
      alerting: {
        enabled: false,
        criticalThreshold: 1,
        errorThreshold: 10,
        alertTargets: []
      },
      formatting: {
        includeTimestamp: true,
        includeLevel: true,
        includeMetadata: true,
        prettyPrint: false,
        colorize: true
      },
      ...config
    };

    this.initializeTransports();
    this.startPeriodicTasks();
  }

  /**
   * Set logger context for correlation
   */
  setContext(context: LoggerContext): void {
    this.context = { ...this.context, ...context };
  }

  /**
   * Clear logger context
   */
  clearContext(): void {
    this.context = {};
  }

  /**
   * Log debug message
   */
  debug(message: string, metadata?: unknown): void {
    this.log('debug', message, undefined, metadata);
  }

  /**
   * Log info message
   */
  info(message: string, metadata?: unknown): void {
    this.log('info', message, undefined, metadata);
  }

  /**
   * Log warning message
   */
  warn(message: string, errorOrMetadata?: Error | unknown, metadata?: unknown): void {
    if (errorOrMetadata instanceof Error) {
      this.log('warn', message, errorOrMetadata, metadata);
    } else {
      this.log('warn', message, undefined, errorOrMetadata);
    }
  }

  /**
   * Log error message
   */
  error(message: string, error?: Error, metadata?: unknown): void {
    this.log('error', message, error, metadata);
  }

  /**
   * Log critical message with alerting
   */
  critical(message: string, error?: Error, metadata?: unknown): void {
    this.log('critical', message, error, metadata);
  }

  /**
   * Create child logger with additional context
   */
  child(context: LoggerContext): AdvancedMcpLogger {
    const childLogger = new AdvancedMcpLogger(this.config);
    childLogger.setContext({ ...this.context, ...context });
    return childLogger;
  }

  /**
   * Start timing operation
   */
  startTimer(name: string): LogTimer {
    return new LogTimer(name, this);
  }

  /**
   * Log with performance metrics
   */
  logWithMetrics(level: LogLevel, message: string, operation: () => any, metadata?: unknown): any {
    const startTime = Date.now();
    const startMemory = process.memoryUsage();

    try {
      const result = operation();
      const duration = Date.now() - startTime;
      const endMemory = process.memoryUsage();

      this.log(level, message, undefined, {
        ...this.normalizeMetadata(metadata),
        performance: {
          duration,
          memoryDelta: {
            rss: endMemory.rss - startMemory.rss,
            heapUsed: endMemory.heapUsed - startMemory.heapUsed,
            heapTotal: endMemory.heapTotal - startMemory.heapTotal
          }
        }
      });

      return result;
    } catch (error) {
      const duration = Date.now() - startTime;
      this.error(`${message} - Operation failed`, error as Error, {
        ...this.normalizeMetadata(metadata),
        performance: { duration }
      });
      throw error;
    }
  }

  /**
   * Flush all pending logs
   */
  async flush(): Promise<void> {
    if (this.logBuffer.length === 0) return;

    const logsToFlush = [...this.logBuffer];
    this.logBuffer.length = 0;

    await Promise.all(
      this.transports.map(transport => transport.write(logsToFlush))
    );

    this.performanceMetrics.lastFlush = new Date();
  }

  /**
   * Get logger statistics
   */
  getStatistics(): Record<string, unknown> {
    return {
      config: {
        level: this.config.level,
        transportCount: this.transports.length
      },
      buffer: {
        pendingLogs: this.logBuffer.length,
        lastFlush: this.performanceMetrics.lastFlush
      },
      performance: this.performanceMetrics,
      alertCounts: Object.fromEntries(this.alertCounts),
      context: this.context
    };
  }

  /**
   * Shutdown logger gracefully
   */
  async shutdown(): Promise<void> {
    // Stop timers
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
    }
    if (this.metricsTimer) {
      clearInterval(this.metricsTimer);
    }

    // Flush remaining logs
    await this.flush();

    // Close transports
    await Promise.all(
      this.transports.map(transport => transport.close?.())
    );
  }

  // Private methods

  private log(level: LogLevel, message: string, error?: Error, metadata?: unknown): void {
    if (!this.shouldLog(level)) {
      return;
    }

    const entry: LogEntry = {
      id: randomUUID(),
      timestamp: new Date(),
      level,
      message,
      metadata: this.normalizeMetadata(metadata),
      context: { ...this.context },
      error: error ? this.normalizeError(error) : undefined,
      performance: this.config.performance.enableMetrics ? this.capturePerformanceMetrics() : undefined
    };

    // Add correlation ID if not present
    if (this.config.correlation.enabled && this.config.correlation.generateIds && !entry.context.correlationId) {
      entry.context.correlationId = randomUUID();
    }

    this.logBuffer.push(entry);

    // Update alert counts
    const currentCount = this.alertCounts.get(level) || 0;
    this.alertCounts.set(level, currentCount + 1);

    // Check for immediate alerts
    this.checkAlertThresholds(level, entry);

    // Flush if critical or buffer is full
    if (level === 'critical' || this.logBuffer.length >= 100) {
      setImmediate(() => this.flush());
    }
  }

  private shouldLog(level: LogLevel): boolean {
    const levels: LogLevel[] = ['debug', 'info', 'warn', 'error', 'critical'];
    const configLevel = levels.indexOf(this.config.level);
    const entryLevel = levels.indexOf(level);
    return entryLevel >= configLevel;
  }

  private normalizeMetadata(metadata: unknown): Record<string, unknown> | undefined {
    if (!metadata) return undefined;

    if (typeof metadata === 'object' && metadata !== null) {
      return metadata as Record<string, unknown>;
    }

    return { value: metadata };
  }

  private normalizeError(error: Error): LogEntry['error'] {
    return {
      name: error.name,
      message: error.message,
      stack: error.stack,
      code: (error as any).code
    };
  }

  private capturePerformanceMetrics(): LogEntry['performance'] {
    const memoryUsage = process.memoryUsage();
    const cpuUsage = process.cpuUsage();

    return {
      memoryUsage: memoryUsage.heapUsed,
      cpuUsage: (cpuUsage.user + cpuUsage.system) / 1000 // Convert to milliseconds
    };
  }

  private checkAlertThresholds(level: LogLevel, entry: LogEntry): void {
    if (!this.config.alerting.enabled) return;

    const currentCount = this.alertCounts.get(level) || 0;
    let shouldAlert = false;

    if (level === 'critical' && currentCount >= this.config.alerting.criticalThreshold) {
      shouldAlert = true;
    } else if (level === 'error' && currentCount >= this.config.alerting.errorThreshold) {
      shouldAlert = true;
    }

    if (shouldAlert) {
      this.sendAlert(level, entry);
      this.alertCounts.set(level, 0); // Reset counter after alert
    }
  }

  private sendAlert(level: LogLevel, entry: LogEntry): void {
    // This would implement actual alerting (email, Slack, PagerDuty, etc.)
    console.error(`🚨 ALERT: ${level.toUpperCase()} - ${entry.message}`, {
      entryId: entry.id,
      context: entry.context,
      error: entry.error
    });
  }

  private initializeTransports(): void {
    for (const transportConfig of this.config.transports) {
      const transport = this.createTransport(transportConfig);
      this.transports.push(transport);
    }
  }

  private createTransport(config: LogTransportConfig): LogTransport {
    switch (config.type) {
      case 'console':
        return new ConsoleTransport(config);
      case 'file':
        return new FileTransport(config);
      case 'http':
        return new HttpTransport(config);
      default:
        throw new Error(`Unknown transport type: ${config.type}`);
    }
  }

  private startPeriodicTasks(): void {
    // Flush logs every 5 seconds
    this.flushTimer = setInterval(() => {
      this.flush().catch(error => {
        console.error('Failed to flush logs:', error);
      });
    }, 5000);

    // Reset alert counters every minute
    this.metricsTimer = setInterval(() => {
      this.updatePerformanceMetrics();
    }, 60000);
  }

  private updatePerformanceMetrics(): void {
    // Update logs per second
    const now = new Date();
    const timeDiff = (now.getTime() - this.performanceMetrics.lastFlush.getTime()) / 1000;
    this.performanceMetrics.logsPerSecond = this.logBuffer.length / Math.max(timeDiff, 1);

    // Calculate average log size
    if (this.logBuffer.length > 0) {
      const totalSize = this.logBuffer.reduce((sum, entry) => {
        return sum + JSON.stringify(entry).length;
      }, 0);
      this.performanceMetrics.averageLogSize = totalSize / this.logBuffer.length;
    }

    // Calculate error rate
    const errorCount = (this.alertCounts.get('error') || 0) + (this.alertCounts.get('critical') || 0);
    const totalCount = Array.from(this.alertCounts.values()).reduce((sum, count) => sum + count, 0);
    this.performanceMetrics.errorRate = totalCount > 0 ? errorCount / totalCount : 0;
  }
}

/**
 * Log timer for measuring operation duration
 */
export class LogTimer {
  private startTime = Date.now();

  constructor(
    private name: string,
    private logger: AdvancedMcpLogger
  ) {}

  end(level: LogLevel = 'info', metadata?: unknown): void {
    const duration = Date.now() - this.startTime;
    
    this.logger.log(level, `${this.name} completed`, undefined, {
      ...this.logger.normalizeMetadata(metadata),
      performance: { duration }
    });
  }
}

// Transport implementations

abstract class LogTransport {
  constructor(protected config: LogTransportConfig) {}

  abstract write(entries: LogEntry[]): Promise<void>;

  async close?(): Promise<void> {
    // Default implementation - no cleanup needed
  }

  protected shouldWrite(entry: LogEntry): boolean {
    const levels: LogLevel[] = ['debug', 'info', 'warn', 'error', 'critical'];
    const configLevel = levels.indexOf(this.config.level);
    const entryLevel = levels.indexOf(entry.level);
    return entryLevel >= configLevel;
  }

  protected formatEntry(entry: LogEntry, options: LoggerConfig['formatting']): string {
    const parts: string[] = [];

    if (options.includeTimestamp) {
      parts.push(entry.timestamp.toISOString());
    }

    if (options.includeLevel) {
      const levelStr = options.colorize ? this.colorizeLevel(entry.level) : entry.level.toUpperCase();
      parts.push(`[${levelStr}]`);
    }

    if (entry.context.correlationId) {
      parts.push(`(${entry.context.correlationId.slice(0, 8)})`);
    }

    parts.push(entry.message);

    let formatted = parts.join(' ');

    if (options.includeMetadata && (entry.metadata || entry.error || entry.performance)) {
      const additionalData: Record<string, unknown> = {};
      
      if (entry.metadata) {
        Object.assign(additionalData, entry.metadata);
      }
      
      if (entry.error) {
        additionalData.error = entry.error;
      }
      
      if (entry.performance) {
        additionalData.performance = entry.performance;
      }
      
      if (entry.context && Object.keys(entry.context).length > 0) {
        additionalData.context = entry.context;
      }

      const metadataStr = options.prettyPrint 
        ? JSON.stringify(additionalData, null, 2)
        : JSON.stringify(additionalData);
      
      formatted += ` ${metadataStr}`;
    }

    return formatted;
  }

  private colorizeLevel(level: LogLevel): string {
    const colors: Record<LogLevel, string> = {
      debug: '\x1b[36m', // cyan
      info: '\x1b[32m',  // green
      warn: '\x1b[33m',  // yellow
      error: '\x1b[31m', // red
      critical: '\x1b[35m' // magenta
    };

    const reset = '\x1b[0m';
    return `${colors[level]}${level.toUpperCase()}${reset}`;
  }
}

class ConsoleTransport extends LogTransport {
  async write(entries: LogEntry[]): Promise<void> {
    for (const entry of entries) {
      if (!this.shouldWrite(entry)) continue;

      const formatted = this.formatEntry(entry, {
        includeTimestamp: true,
        includeLevel: true,
        includeMetadata: true,
        prettyPrint: false,
        colorize: Boolean(this.config.options.colorize)
      });

      if (entry.level === 'error' || entry.level === 'critical') {
        console.error(formatted);
      } else {
        console.log(formatted);
      }
    }
  }
}

class FileTransport extends LogTransport {
  async write(entries: LogEntry[]): Promise<void> {
    // File transport implementation would go here
    // For now, fallback to console
    const consoleTransport = new ConsoleTransport(this.config);
    await consoleTransport.write(entries);
  }
}

class HttpTransport extends LogTransport {
  async write(entries: LogEntry[]): Promise<void> {
    const validEntries = entries.filter(entry => this.shouldWrite(entry));
    
    if (validEntries.length === 0) return;

    try {
      const url = this.config.options.url as string;
      const headers = this.config.options.headers as Record<string, string> || {};
      
      await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...headers
        },
        body: JSON.stringify({ logs: validEntries })
      });
    } catch (error) {
      // Fallback to console for HTTP transport errors
      console.error('HTTP transport failed:', error);
      const consoleTransport = new ConsoleTransport(this.config);
      await consoleTransport.write(entries);
    }
  }
}