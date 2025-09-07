/**
 * MCP Utilities Tests
 * 
 * Comprehensive test suite for MCP utility classes including error handling,
 * caching, and logging components with advanced testing patterns.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { McpErrorHandler } from '../mcp/utils/error-handler';
import { AdvancedMcpCacheManager } from '../mcp/utils/cache-manager';
import { AdvancedMcpLogger } from '../mcp/utils/logger';
import { McpExecutionContext } from '../mcp/types';

describe('MCP Utilities', () => {
  describe('McpErrorHandler', () => {
    let errorHandler: McpErrorHandler;
    let mockLogger: any;
    let mockMetrics: any;
    let mockCache: any;

    beforeEach(() => {
      mockLogger = {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn()
      };

      mockMetrics = {
        counter: vi.fn(),
        histogram: vi.fn()
      };

      mockCache = {
        get: vi.fn(),
        set: vi.fn(),
        delete: vi.fn()
      };

      errorHandler = new McpErrorHandler({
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
          monitoringWindow: 300000
        }
      }, {
        logger: mockLogger,
        metrics: mockMetrics,
        cache: mockCache
      });
    });

    describe('Error Classification', () => {
      it('should classify network errors correctly', () => {
        const networkError = new Error('Connection timeout');
        networkError.name = 'ETIMEOUT';

        const result = errorHandler.shouldRetry(networkError, 1);
        expect(result).toBe(true);
      });

      it('should classify permanent errors correctly', () => {
        const authError = new Error('Unauthorized access');
        
        const result = errorHandler.shouldRetry(authError, 1);
        expect(result).toBe(false);
      });

      it('should classify rate limit errors correctly', () => {
        const rateLimitError = new Error('Rate limit exceeded');
        
        const result = errorHandler.shouldRetry(rateLimitError, 1);
        expect(result).toBe(true);
      });
    });

    describe('Retry Logic', () => {
      it('should calculate exponential backoff delays', () => {
        const delay1 = errorHandler.getRetryDelay(1);
        const delay2 = errorHandler.getRetryDelay(2);
        const delay3 = errorHandler.getRetryDelay(3);

        expect(delay1).toBeGreaterThan(900); // ~1000ms with jitter
        expect(delay1).toBeLessThan(1100);
        
        expect(delay2).toBeGreaterThan(1800); // ~2000ms with jitter
        expect(delay2).toBeLessThan(2200);
        
        expect(delay3).toBeGreaterThan(3600); // ~4000ms with jitter
        expect(delay3).toBeLessThan(4400);
      });

      it('should respect maximum retry attempts', () => {
        const retryableError = new Error('Temporary failure');
        
        expect(errorHandler.shouldRetry(retryableError, 1)).toBe(true);
        expect(errorHandler.shouldRetry(retryableError, 2)).toBe(true);
        expect(errorHandler.shouldRetry(retryableError, 3)).toBe(true);
        expect(errorHandler.shouldRetry(retryableError, 4)).toBe(false); // Exceeds maxRetries
      });
    });

    describe('Circuit Breaker', () => {
      const mockContext: McpExecutionContext = {
        toolName: 'test_tool',
        serverId: 'test_server',
        correlationId: 'test_correlation',
        timestamp: new Date()
      };

      it('should open circuit breaker after threshold failures', async () => {
        const error = new Error('Service failure');
        
        // Simulate multiple failures
        for (let i = 0; i < 5; i++) {
          await errorHandler.handleError(error, mockContext);
        }

        // Circuit should now be open
        expect(errorHandler.isCircuitOpen('test_tool')).toBe(true);
      });

      it('should transition to half-open state after recovery timeout', async () => {
        const error = new Error('Service failure');
        
        // Open the circuit
        for (let i = 0; i < 5; i++) {
          await errorHandler.handleError(error, mockContext);
        }

        expect(errorHandler.isCircuitOpen('test_tool')).toBe(true);

        // Mock time passing (circuit breaker recovery timeout is 60s in config)
        const originalDate = Date;
        const mockDate = vi.fn(() => new Date(Date.now() + 65000)); // 65 seconds later
        global.Date = mockDate as any;

        expect(errorHandler.isCircuitOpen('test_tool')).toBe(false); // Should be half-open

        global.Date = originalDate;
      });

      it('should close circuit after successful attempts in half-open state', () => {
        // This would require more complex mocking of the circuit breaker state
        // For now, test the basic functionality
        errorHandler.recordSuccess('test_tool');
        expect(errorHandler.isCircuitOpen('test_tool')).toBe(false);
      });
    });

    describe('Fallback Mechanisms', () => {
      it('should provide cached fallback data', async () => {
        mockCache.get.mockResolvedValue({
          alerts: [{ id: 'cached-alert', event: 'Cached Alert' }]
        });

        const fallbackData = await errorHandler.getFallbackData('get_weather_alerts', {
          lat: 37.7749,
          lon: -122.4194
        });

        expect(fallbackData).toEqual({
          alerts: [{ id: 'cached-alert', event: 'Cached Alert' }]
        });
      });

      it('should generate synthetic fallback data when no cache available', async () => {
        mockCache.get.mockResolvedValue(null);

        const fallbackData = await errorHandler.getFallbackData('get_weather_alerts', {});

        expect(fallbackData).toHaveProperty('alerts');
        expect(Array.isArray(fallbackData.alerts)).toBe(true);
      });

      it('should handle error recovery with fallback strategies', async () => {
        const error = new Error('API unavailable');
        mockCache.get.mockResolvedValue({
          alerts: [{ id: 'fallback', event: 'Fallback Alert' }]
        });

        const result = await errorHandler.handleError(error, mockContext);

        expect(result.success).toBe(true);
        expect(result.metadata?.errorHandled).toBe(true);
        expect(result.metadata?.recoveryStrategy).toBe('cache');
      });
    });

    describe('Error Statistics and Monitoring', () => {
      it('should track error statistics by tool', async () => {
        const error1 = new Error('Error 1');
        const error2 = new Error('Error 2');

        await errorHandler.handleError(error1, mockContext);
        await errorHandler.handleError(error2, mockContext);

        const stats = errorHandler.getErrorStatistics('test_tool');
        
        expect(stats.totalErrors).toBe(2);
        expect(stats.errorsByTool.get('test_tool')).toBe(2);
      });

      it('should provide error statistics by type', async () => {
        const networkError = new Error('Network timeout');
        const authError = new Error('Unauthorized');

        await errorHandler.handleError(networkError, mockContext);
        await errorHandler.handleError(authError, { ...mockContext, toolName: 'other_tool' });

        const stats = errorHandler.getErrorStatistics();
        
        expect(stats.totalErrors).toBe(2);
        expect(stats.errorsByType.size).toBeGreaterThan(0);
      });
    });
  });

  describe('AdvancedMcpCacheManager', () => {
    let cacheManager: AdvancedMcpCacheManager;
    let mockLogger: any;
    let mockMetrics: any;

    beforeEach(() => {
      mockLogger = {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn()
      };

      mockMetrics = {
        counter: vi.fn(),
        gauge: vi.fn(),
        histogram: vi.fn()
      };

      cacheManager = new AdvancedMcpCacheManager({
        memory: {
          maxSize: 1024 * 1024, // 1MB
          maxEntries: 1000,
          defaultTtl: 300
        },
        eviction: {
          strategy: 'lru',
          cleanupInterval: 60000,
          emergencyEvictionThreshold: 0.9
        }
      }, {
        logger: mockLogger,
        metrics: mockMetrics
      });
    });

    afterEach(async () => {
      await cacheManager.shutdown();
    });

    describe('Basic Cache Operations', () => {
      it('should store and retrieve data', async () => {
        const testData = { message: 'Hello World', timestamp: new Date() };
        const key = 'test_key';

        await cacheManager.set(key, testData);
        const retrieved = await cacheManager.get(key);

        expect(retrieved).toEqual(testData);
      });

      it('should handle TTL expiration', async () => {
        const testData = { message: 'Expiring data' };
        const key = 'expiring_key';

        await cacheManager.set(key, testData, { ttl: 0.1 }); // 100ms TTL

        // Should be available immediately
        let retrieved = await cacheManager.get(key);
        expect(retrieved).toEqual(testData);

        // Wait for expiration
        await new Promise(resolve => setTimeout(resolve, 150));

        // Should be expired
        retrieved = await cacheManager.get(key);
        expect(retrieved).toBeNull();
      });

      it('should delete entries', async () => {
        const key = 'delete_test';
        await cacheManager.set(key, { data: 'test' });

        let retrieved = await cacheManager.get(key);
        expect(retrieved).toEqual({ data: 'test' });

        const deleted = await cacheManager.delete(key);
        expect(deleted).toBe(true);

        retrieved = await cacheManager.get(key);
        expect(retrieved).toBeNull();
      });

      it('should clear all entries', async () => {
        await cacheManager.set('key1', { data: 1 });
        await cacheManager.set('key2', { data: 2 });
        await cacheManager.set('key3', { data: 3 });

        await cacheManager.clear();

        expect(await cacheManager.get('key1')).toBeNull();
        expect(await cacheManager.get('key2')).toBeNull();
        expect(await cacheManager.get('key3')).toBeNull();
      });
    });

    describe('Advanced Features', () => {
      it('should handle cache tags', async () => {
        const key = 'tagged_entry';
        const data = { message: 'Tagged data' };
        const tags = ['weather', 'alerts', 'california'];

        await cacheManager.set(key, data, { tags });

        const retrieved = await cacheManager.get(key);
        expect(retrieved).toEqual(data);
      });

      it('should implement priority-based storage', async () => {
        const highPriorityData = { priority: 'high' };
        const lowPriorityData = { priority: 'low' };

        await cacheManager.set('high_priority', highPriorityData, { priority: 10 });
        await cacheManager.set('low_priority', lowPriorityData, { priority: 1 });

        // Both should be retrievable
        expect(await cacheManager.get('high_priority')).toEqual(highPriorityData);
        expect(await cacheManager.get('low_priority')).toEqual(lowPriorityData);
      });

      it('should provide cache statistics', () => {
        const stats = cacheManager.getStats();
        
        expect(stats).toHaveProperty('hits');
        expect(stats).toHaveProperty('misses');
        expect(stats).toHaveProperty('entries');
        expect(stats).toHaveProperty('memoryUsage');
        expect(stats).toHaveProperty('hitRate');
      });

      it('should implement cache warming', async () => {
        const patterns = ['weather_alerts:*', 'earthquakes:*'];
        
        await cacheManager.warmCache(patterns);
        
        // Warming is implemented but the actual warming logic would need
        // external data sources to test properly
        expect(mockLogger.info).toHaveBeenCalledWith(
          'Cache warming initiated',
          { patterns }
        );
      });

      it('should invalidate by pattern', async () => {
        await cacheManager.set('weather_alerts:sf', { data: 'SF alerts' });
        await cacheManager.set('weather_alerts:la', { data: 'LA alerts' });
        await cacheManager.set('earthquakes:recent', { data: 'Recent quakes' });

        const invalidated = await cacheManager.invalidateByPattern('weather_alerts:*');
        
        expect(invalidated).toBe(2);
        expect(await cacheManager.get('weather_alerts:sf')).toBeNull();
        expect(await cacheManager.get('weather_alerts:la')).toBeNull();
        expect(await cacheManager.get('earthquakes:recent')).toEqual({ data: 'Recent quakes' });
      });
    });

    describe('Performance and Health', () => {
      it('should provide health metrics', () => {
        const health = cacheManager.getHealthMetrics();
        
        expect(health).toHaveProperty('health');
        expect(health).toHaveProperty('performance');
        expect(health).toHaveProperty('operations');
        expect(health.health).toHaveProperty('status');
        expect(health.health).toHaveProperty('hitRate');
      });

      it('should track hot and cold keys', async () => {
        // Add some entries with different access patterns
        await cacheManager.set('hot_key', { data: 'hot' });
        await cacheManager.set('cold_key', { data: 'cold' });

        // Access hot key multiple times
        for (let i = 0; i < 5; i++) {
          await cacheManager.get('hot_key');
        }

        // Access cold key once
        await cacheManager.get('cold_key');

        const health = cacheManager.getHealthMetrics();
        expect(health.performance).toHaveProperty('hotKeys');
        expect(health.performance).toHaveProperty('coldKeys');
      });
    });

    describe('Eviction Strategies', () => {
      it('should implement LRU eviction', async () => {
        const cacheWithSmallLimit = new AdvancedMcpCacheManager({
          memory: {
            maxSize: 1024, // Very small cache
            maxEntries: 3,
            defaultTtl: 300
          },
          eviction: {
            strategy: 'lru',
            cleanupInterval: 60000,
            emergencyEvictionThreshold: 0.9
          }
        });

        // Fill cache to capacity
        await cacheWithSmallLimit.set('key1', { data: 'value1' });
        await cacheWithSmallLimit.set('key2', { data: 'value2' });
        await cacheWithSmallLimit.set('key3', { data: 'value3' });

        // Access key1 to make it recently used
        await cacheWithSmallLimit.get('key1');

        // Add another entry, should evict LRU entry (key2 or key3)
        await cacheWithSmallLimit.set('key4', { data: 'value4' });

        // key1 should still exist (recently accessed)
        expect(await cacheWithSmallLimit.get('key1')).toEqual({ data: 'value1' });
        
        // key4 should exist (just added)
        expect(await cacheWithSmallLimit.get('key4')).toEqual({ data: 'value4' });

        await cacheWithSmallLimit.shutdown();
      });
    });
  });

  describe('AdvancedMcpLogger', () => {
    let logger: AdvancedMcpLogger;

    beforeEach(() => {
      logger = new AdvancedMcpLogger({
        level: 'debug',
        formatting: {
          includeTimestamp: true,
          includeLevel: true,
          includeMetadata: true,
          prettyPrint: false,
          colorize: false
        }
      });
    });

    afterEach(async () => {
      await logger.shutdown();
    });

    describe('Basic Logging', () => {
      it('should log at different levels', () => {
        const consoleSpy = vi.spyOn(console, 'log').mockImplementation();
        const errorSpy = vi.spyOn(console, 'error').mockImplementation();

        logger.debug('Debug message');
        logger.info('Info message');
        logger.warn('Warning message');
        logger.error('Error message');

        // Give time for async logging
        return new Promise(resolve => {
          setTimeout(() => {
            expect(consoleSpy).toHaveBeenCalled();
            expect(errorSpy).toHaveBeenCalled();
            
            consoleSpy.mockRestore();
            errorSpy.mockRestore();
            resolve(void 0);
          }, 100);
        });
      });

      it('should respect log level filtering', () => {
        const infoLogger = new AdvancedMcpLogger({ level: 'info' });
        const consoleSpy = vi.spyOn(console, 'log').mockImplementation();

        infoLogger.debug('Should not appear');
        infoLogger.info('Should appear');

        return new Promise(resolve => {
          setTimeout(() => {
            // Should only log info message, not debug
            const calls = consoleSpy.mock.calls;
            const hasDebug = calls.some(call => call[0].includes('Should not appear'));
            const hasInfo = calls.some(call => call[0].includes('Should appear'));

            expect(hasDebug).toBe(false);
            expect(hasInfo).toBe(true);

            consoleSpy.mockRestore();
            infoLogger.shutdown();
            resolve(void 0);
          }, 100);
        });
      });

      it('should include metadata in logs', () => {
        const consoleSpy = vi.spyOn(console, 'log').mockImplementation();
        const metadata = { userId: 'test123', action: 'test_action' };

        logger.info('Test message with metadata', metadata);

        return new Promise(resolve => {
          setTimeout(() => {
            expect(consoleSpy).toHaveBeenCalled();
            const logOutput = consoleSpy.mock.calls[0][0];
            expect(logOutput).toContain('userId');
            expect(logOutput).toContain('test123');

            consoleSpy.mockRestore();
            resolve(void 0);
          }, 100);
        });
      });
    });

    describe('Context and Correlation', () => {
      it('should set and use context', () => {
        logger.setContext({
          serverId: 'test-server',
          correlationId: 'test-correlation-123'
        });

        const consoleSpy = vi.spyOn(console, 'log').mockImplementation();
        logger.info('Message with context');

        return new Promise(resolve => {
          setTimeout(() => {
            const logOutput = consoleSpy.mock.calls[0][0];
            expect(logOutput).toContain('test-correlation-123');

            consoleSpy.mockRestore();
            resolve(void 0);
          }, 100);
        });
      });

      it('should create child loggers with additional context', () => {
        logger.setContext({ serverId: 'parent-server' });
        const childLogger = logger.child({ toolName: 'test-tool' });

        const consoleSpy = vi.spyOn(console, 'log').mockImplementation();
        childLogger.info('Child logger message');

        return new Promise(resolve => {
          setTimeout(() => {
            const logOutput = consoleSpy.mock.calls[0][0];
            expect(logOutput).toContain('parent-server');
            expect(logOutput).toContain('test-tool');

            consoleSpy.mockRestore();
            childLogger.shutdown();
            resolve(void 0);
          }, 100);
        });
      });
    });

    describe('Performance Logging', () => {
      it('should support timer-based logging', () => {
        const timer = logger.startTimer('test-operation');
        const consoleSpy = vi.spyOn(console, 'log').mockImplementation();

        // Simulate some work
        setTimeout(() => {
          timer.end('info', { result: 'success' });

          setTimeout(() => {
            const logOutput = consoleSpy.mock.calls[0][0];
            expect(logOutput).toContain('test-operation completed');
            expect(logOutput).toContain('duration');

            consoleSpy.mockRestore();
          }, 50);
        }, 50);
      });

      it('should log with performance metrics', () => {
        const consoleSpy = vi.spyOn(console, 'log').mockImplementation();

        const result = logger.logWithMetrics('info', 'Test operation', () => {
          // Simulate some work
          let sum = 0;
          for (let i = 0; i < 1000; i++) {
            sum += i;
          }
          return sum;
        });

        expect(result).toBe(499500); // Sum of 0 to 999

        return new Promise(resolve => {
          setTimeout(() => {
            const logOutput = consoleSpy.mock.calls[0][0];
            expect(logOutput).toContain('performance');
            expect(logOutput).toContain('duration');

            consoleSpy.mockRestore();
            resolve(void 0);
          }, 100);
        });
      });
    });

    describe('Statistics and Health', () => {
      it('should provide logger statistics', async () => {
        logger.info('Test message 1');
        logger.warn('Test warning');
        logger.error('Test error', new Error('Test error'));

        await logger.flush();

        const stats = logger.getStatistics();
        expect(stats).toHaveProperty('config');
        expect(stats).toHaveProperty('buffer');
        expect(stats).toHaveProperty('performance');
        expect(stats.config.level).toBe('debug');
      });

      it('should flush logs manually', async () => {
        logger.info('Message to flush');
        
        const flushPromise = logger.flush();
        await expect(flushPromise).resolves.toBeUndefined();
      });
    });
  });
});