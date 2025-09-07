/**
 * Advanced MCP Cache Manager
 * 
 * High-performance caching system with intelligent cache warming, tiered storage,
 * cache coherence protocols, and advanced eviction strategies optimized for
 * emergency response scenarios.
 */

import { randomUUID } from 'crypto';
import {
  CacheManager,
  CacheOptions,
  CacheStats,
  Logger,
  MetricsCollector
} from '../types';

interface AdvancedCacheConfig {
  memory: {
    maxSize: number; // bytes
    maxEntries: number;
    defaultTtl: number; // seconds
  };
  tiered: {
    enableL2Cache: boolean;
    l2CacheSize: number;
    persistToDisk: boolean;
    diskCachePath?: string;
  };
  eviction: {
    strategy: 'lru' | 'lfu' | 'ttl' | 'adaptive';
    cleanupInterval: number;
    emergencyEvictionThreshold: number;
  };
  warming: {
    enablePreWarming: boolean;
    warmingPatterns: string[];
    warmingConcurrency: number;
  };
  coherence: {
    enableInvalidation: boolean;
    invalidationPatterns: Record<string, string[]>;
  };
  performance: {
    compressionEnabled: boolean;
    compressionThreshold: number;
    encryptSensitiveData: boolean;
  };
}

interface CacheEntry {
  key: string;
  value: any;
  metadata: {
    createdAt: Date;
    expiresAt: Date;
    lastAccessed: Date;
    accessCount: number;
    size: number;
    tags: string[];
    priority: number;
    compressed: boolean;
    encrypted: boolean;
  };
}

interface CacheWarmingJob {
  id: string;
  pattern: string;
  parameters: Record<string, unknown>;
  priority: number;
  scheduled: Date;
  status: 'pending' | 'running' | 'completed' | 'failed';
}

export class AdvancedMcpCacheManager implements CacheManager {
  private readonly config: AdvancedCacheConfig;
  private readonly memoryCache = new Map<string, CacheEntry>();
  private readonly l2Cache = new Map<string, CacheEntry>();
  private readonly accessHistory = new Map<string, number[]>();
  private readonly warmingJobs = new Map<string, CacheWarmingJob>();
  
  private stats: CacheStats = {
    hits: 0,
    misses: 0,
    entries: 0,
    memoryUsage: 0,
    hitRate: 0
  };

  private cleanupTimer?: NodeJS.Timeout;
  private warmingTimer?: NodeJS.Timeout;
  private memoryUsage = 0;

  constructor(
    config: Partial<AdvancedCacheConfig> = {},
    private readonly dependencies: {
      logger?: Logger;
      metrics?: MetricsCollector;
    } = {}
  ) {
    this.config = {
      memory: {
        maxSize: 128 * 1024 * 1024, // 128MB
        maxEntries: 10000,
        defaultTtl: 300 // 5 minutes
      },
      tiered: {
        enableL2Cache: true,
        l2CacheSize: 512 * 1024 * 1024, // 512MB
        persistToDisk: false,
        diskCachePath: './cache'
      },
      eviction: {
        strategy: 'adaptive',
        cleanupInterval: 60000, // 1 minute
        emergencyEvictionThreshold: 0.9 // 90%
      },
      warming: {
        enablePreWarming: true,
        warmingPatterns: [
          'weather_alerts:*',
          'earthquakes:recent:*',
          'evacuation_routes:*'
        ],
        warmingConcurrency: 3
      },
      coherence: {
        enableInvalidation: true,
        invalidationPatterns: {
          'weather_alerts': ['weather_*', 'evacuation_*'],
          'earthquakes': ['seismic_*', 'historical_*'],
          'news': ['disaster_news:*']
        }
      },
      performance: {
        compressionEnabled: true,
        compressionThreshold: 1024, // 1KB
        encryptSensitiveData: false
      },
      ...config
    };

    this.startCleanupTimer();
    this.startWarmingTimer();
  }

  /**
   * Get value from cache with intelligent tiered lookup
   */
  async get<T>(key: string): Promise<T | null> {
    const startTime = Date.now();
    
    try {
      // Check L1 (memory) cache first
      let entry = this.memoryCache.get(key);
      let cacheLevel = 'L1';

      // Check L2 cache if not in L1
      if (!entry && this.config.tiered.enableL2Cache) {
        entry = this.l2Cache.get(key);
        cacheLevel = 'L2';
        
        // Promote to L1 cache
        if (entry && !this.isExpired(entry)) {
          this.promoteToL1(entry);
        }
      }

      if (!entry || this.isExpired(entry)) {
        this.stats.misses++;
        this.updateHitRate();
        
        this.dependencies.metrics?.counter('mcp.cache.miss', 1, {
          cache_level: entry ? 'expired' : 'not_found'
        });

        // Remove expired entry
        if (entry) {
          this.removeEntry(key);
        }

        return null;
      }

      // Update access metadata
      entry.metadata.lastAccessed = new Date();
      entry.metadata.accessCount++;
      this.recordAccess(key);

      // Decompress if needed
      const value = entry.metadata.compressed 
        ? this.decompress(entry.value)
        : entry.value;

      // Decrypt if needed
      const finalValue = entry.metadata.encrypted
        ? this.decrypt(value)
        : value;

      this.stats.hits++;
      this.updateHitRate();

      this.dependencies.metrics?.counter('mcp.cache.hit', 1, { cache_level: cacheLevel });
      this.dependencies.metrics?.histogram('mcp.cache.get_time', Date.now() - startTime);

      return finalValue as T;

    } catch (error) {
      this.dependencies.logger?.error('Cache get operation failed', error as Error, { key });
      this.dependencies.metrics?.counter('mcp.cache.error', 1, { operation: 'get' });
      return null;
    }
  }

  /**
   * Set value in cache with intelligent storage decisions
   */
  async set<T>(key: string, value: T, options: CacheOptions = {}): Promise<void> {
    const startTime = Date.now();
    
    try {
      const ttl = options.ttl || this.config.memory.defaultTtl;
      const now = new Date();
      const expiresAt = new Date(now.getTime() + (ttl * 1000));
      
      // Prepare value for storage
      let processedValue = value;
      let compressed = false;
      let encrypted = false;

      // Calculate size
      const serializedValue = JSON.stringify(value);
      const size = Buffer.byteLength(serializedValue, 'utf8');

      // Compress large values
      if (this.config.performance.compressionEnabled && 
          size > this.config.performance.compressionThreshold) {
        processedValue = this.compress(value);
        compressed = true;
      }

      // Encrypt sensitive data
      if (this.config.performance.encryptSensitiveData && 
          this.isSensitiveData(key, value)) {
        processedValue = this.encrypt(processedValue);
        encrypted = true;
      }

      const entry: CacheEntry = {
        key,
        value: processedValue,
        metadata: {
          createdAt: now,
          expiresAt,
          lastAccessed: now,
          accessCount: 1,
          size,
          tags: options.tags || [],
          priority: options.priority || 1,
          compressed,
          encrypted
        }
      };

      // Determine cache level based on size and priority
      const useL1 = this.shouldStoreInL1(entry);
      
      if (useL1) {
        // Check if we need to evict entries
        await this.ensureSpace(size);
        
        this.memoryCache.set(key, entry);
        this.memoryUsage += size;
        this.stats.entries++;
      } else if (this.config.tiered.enableL2Cache) {
        // Store in L2 cache
        this.l2Cache.set(key, entry);
      }

      this.dependencies.metrics?.counter('mcp.cache.set', 1, {
        cache_level: useL1 ? 'L1' : 'L2',
        compressed: compressed.toString(),
        encrypted: encrypted.toString()
      });

      this.dependencies.metrics?.histogram('mcp.cache.set_time', Date.now() - startTime);
      this.dependencies.metrics?.histogram('mcp.cache.entry_size', size);

      // Trigger cache warming if pattern matches
      this.scheduleRelatedWarming(key);

    } catch (error) {
      this.dependencies.logger?.error('Cache set operation failed', error as Error, { key });
      this.dependencies.metrics?.counter('mcp.cache.error', 1, { operation: 'set' });
      throw error;
    }
  }

  /**
   * Delete entry from all cache levels
   */
  async delete(key: string): Promise<boolean> {
    try {
      let deleted = false;

      // Remove from L1
      const l1Entry = this.memoryCache.get(key);
      if (l1Entry) {
        this.memoryCache.delete(key);
        this.memoryUsage -= l1Entry.metadata.size;
        this.stats.entries--;
        deleted = true;
      }

      // Remove from L2
      if (this.config.tiered.enableL2Cache && this.l2Cache.has(key)) {
        this.l2Cache.delete(key);
        deleted = true;
      }

      // Remove from access history
      this.accessHistory.delete(key);

      // Invalidate related entries
      if (this.config.coherence.enableInvalidation && deleted) {
        await this.invalidateRelated(key);
      }

      this.dependencies.metrics?.counter('mcp.cache.delete', 1, { found: deleted.toString() });

      return deleted;

    } catch (error) {
      this.dependencies.logger?.error('Cache delete operation failed', error as Error, { key });
      this.dependencies.metrics?.counter('mcp.cache.error', 1, { operation: 'delete' });
      return false;
    }
  }

  /**
   * Clear entire cache
   */
  async clear(): Promise<void> {
    try {
      this.memoryCache.clear();
      this.l2Cache.clear();
      this.accessHistory.clear();
      this.warmingJobs.clear();
      
      this.memoryUsage = 0;
      this.stats = {
        hits: 0,
        misses: 0,
        entries: 0,
        memoryUsage: 0,
        hitRate: 0
      };

      this.dependencies.metrics?.counter('mcp.cache.clear', 1);

    } catch (error) {
      this.dependencies.logger?.error('Cache clear operation failed', error as Error);
      throw error;
    }
  }

  /**
   * Get comprehensive cache statistics
   */
  getStats(): CacheStats {
    return {
      ...this.stats,
      memoryUsage: this.memoryUsage,
      entries: this.memoryCache.size + (this.config.tiered.enableL2Cache ? this.l2Cache.size : 0)
    };
  }

  /**
   * Warm cache with predictive data loading
   */
  async warmCache(patterns: string[]): Promise<void> {
    for (const pattern of patterns) {
      const jobId = randomUUID();
      const job: CacheWarmingJob = {
        id: jobId,
        pattern,
        parameters: {},
        priority: 5,
        scheduled: new Date(),
        status: 'pending'
      };

      this.warmingJobs.set(jobId, job);
    }

    this.dependencies.logger?.info('Cache warming initiated', { patterns });
  }

  /**
   * Invalidate entries by pattern
   */
  async invalidateByPattern(pattern: string): Promise<number> {
    let invalidated = 0;
    const regex = new RegExp(pattern.replace('*', '.*'));

    // Invalidate from L1
    for (const [key, entry] of this.memoryCache) {
      if (regex.test(key)) {
        await this.delete(key);
        invalidated++;
      }
    }

    // Invalidate from L2
    if (this.config.tiered.enableL2Cache) {
      for (const [key, entry] of this.l2Cache) {
        if (regex.test(key)) {
          this.l2Cache.delete(key);
          invalidated++;
        }
      }
    }

    this.dependencies.logger?.info('Cache invalidation completed', { pattern, invalidated });
    this.dependencies.metrics?.counter('mcp.cache.invalidated', invalidated, { pattern });

    return invalidated;
  }

  /**
   * Get cache health and performance metrics
   */
  getHealthMetrics(): Record<string, any> {
    const memoryUtilization = this.memoryUsage / this.config.memory.maxSize;
    const entryUtilization = this.memoryCache.size / this.config.memory.maxEntries;
    
    return {
      health: {
        status: memoryUtilization > 0.9 ? 'critical' : 
                memoryUtilization > 0.7 ? 'warning' : 'healthy',
        memoryUtilization,
        entryUtilization,
        hitRate: this.stats.hitRate
      },
      performance: {
        averageEntrySize: this.memoryUsage / Math.max(this.memoryCache.size, 1),
        hotKeys: this.getHotKeys(10),
        coldKeys: this.getColdKeys(10),
        compressionRatio: this.calculateCompressionRatio()
      },
      operations: {
        totalHits: this.stats.hits,
        totalMisses: this.stats.misses,
        totalOperations: this.stats.hits + this.stats.misses
      }
    };
  }

  /**
   * Shutdown cache manager gracefully
   */
  async shutdown(): Promise<void> {
    try {
      // Stop timers
      if (this.cleanupTimer) {
        clearInterval(this.cleanupTimer);
      }
      if (this.warmingTimer) {
        clearInterval(this.warmingTimer);
      }

      // Persist important cache entries if disk persistence is enabled
      if (this.config.tiered.persistToDisk) {
        await this.persistCriticalEntries();
      }

      // Clear all caches
      await this.clear();

      this.dependencies.logger?.info('Cache manager shutdown completed');

    } catch (error) {
      this.dependencies.logger?.error('Error during cache shutdown', error as Error);
      throw error;
    }
  }

  // Private helper methods

  private shouldStoreInL1(entry: CacheEntry): boolean {
    // Store high-priority, small, frequently accessed items in L1
    const sizeFits = this.memoryUsage + entry.metadata.size <= this.config.memory.maxSize * 0.8;
    const entriesAvailable = this.memoryCache.size < this.config.memory.maxEntries;
    const highPriority = entry.metadata.priority > 5;

    return sizeFits && entriesAvailable && (highPriority || this.isEmergencyData(entry.key));
  }

  private isEmergencyData(key: string): boolean {
    const emergencyPatterns = [
      /weather_alerts.*extreme/,
      /earthquakes.*magnitude:[7-9]/,
      /evacuation_routes.*urgent/,
      /emergency_contacts/
    ];

    return emergencyPatterns.some(pattern => pattern.test(key));
  }

  private isExpired(entry: CacheEntry): boolean {
    return new Date() > entry.metadata.expiresAt;
  }

  private promoteToL1(entry: CacheEntry): void {
    // Remove from L2
    this.l2Cache.delete(entry.key);
    
    // Add to L1 if space available
    if (this.shouldStoreInL1(entry)) {
      this.memoryCache.set(entry.key, entry);
      this.memoryUsage += entry.metadata.size;
      this.stats.entries++;
    }
  }

  private removeEntry(key: string): void {
    const l1Entry = this.memoryCache.get(key);
    if (l1Entry) {
      this.memoryCache.delete(key);
      this.memoryUsage -= l1Entry.metadata.size;
      this.stats.entries--;
    }

    this.l2Cache.delete(key);
    this.accessHistory.delete(key);
  }

  private async ensureSpace(requiredSize: number): Promise<void> {
    const currentUtilization = this.memoryUsage / this.config.memory.maxSize;
    const requiredUtilization = requiredSize / this.config.memory.maxSize;
    
    if (currentUtilization + requiredUtilization > this.config.eviction.emergencyEvictionThreshold) {
      await this.performEmergencyEviction(requiredSize);
    }
  }

  private async performEmergencyEviction(requiredSize: number): Promise<void> {
    const strategy = this.config.eviction.strategy;
    const candidates: [string, CacheEntry][] = [];

    // Collect eviction candidates
    for (const [key, entry] of this.memoryCache) {
      if (!this.isEmergencyData(key)) {
        candidates.push([key, entry]);
      }
    }

    // Sort candidates based on eviction strategy
    switch (strategy) {
      case 'lru':
        candidates.sort((a, b) => 
          a[1].metadata.lastAccessed.getTime() - b[1].metadata.lastAccessed.getTime()
        );
        break;
      case 'lfu':
        candidates.sort((a, b) => a[1].metadata.accessCount - b[1].metadata.accessCount);
        break;
      case 'ttl':
        candidates.sort((a, b) => 
          a[1].metadata.expiresAt.getTime() - b[1].metadata.expiresAt.getTime()
        );
        break;
      case 'adaptive':
        candidates.sort((a, b) => this.calculateEvictionScore(a[1]) - this.calculateEvictionScore(b[1]));
        break;
    }

    // Evict entries until we have enough space
    let freedSize = 0;
    const toEvict: string[] = [];

    for (const [key, entry] of candidates) {
      toEvict.push(key);
      freedSize += entry.metadata.size;
      
      if (freedSize >= requiredSize * 1.2) { // 20% buffer
        break;
      }
    }

    // Perform evictions
    for (const key of toEvict) {
      await this.delete(key);
    }

    this.dependencies.logger?.info('Emergency eviction completed', {
      evicted: toEvict.length,
      freedSize,
      requiredSize
    });

    this.dependencies.metrics?.counter('mcp.cache.emergency_evictions', toEvict.length);
  }

  private calculateEvictionScore(entry: CacheEntry): number {
    const now = Date.now();
    const age = now - entry.metadata.createdAt.getTime();
    const lastAccessed = now - entry.metadata.lastAccessed.getTime();
    const timeToExpiry = entry.metadata.expiresAt.getTime() - now;
    
    // Lower score = higher eviction priority
    let score = 0;
    
    // Factor in access frequency
    score += entry.metadata.accessCount * 10;
    
    // Factor in recency
    score -= lastAccessed / 1000; // Seconds since last access
    
    // Factor in time to expiry
    score += Math.max(0, timeToExpiry / 1000); // Seconds until expiry
    
    // Factor in priority
    score += entry.metadata.priority * 20;
    
    // Factor in size (prefer evicting larger entries)
    score -= entry.metadata.size / 1024; // KB
    
    return score;
  }

  private recordAccess(key: string): void {
    const history = this.accessHistory.get(key) || [];
    history.push(Date.now());
    
    // Keep only last 10 access times
    if (history.length > 10) {
      history.shift();
    }
    
    this.accessHistory.set(key, history);
  }

  private updateHitRate(): void {
    const totalRequests = this.stats.hits + this.stats.misses;
    this.stats.hitRate = totalRequests > 0 ? this.stats.hits / totalRequests : 0;
  }

  private scheduleRelatedWarming(key: string): void {
    if (!this.config.warming.enablePreWarming) return;

    for (const pattern of this.config.warming.warmingPatterns) {
      if (this.matchesPattern(key, pattern)) {
        // Schedule warming for related data
        const relatedPatterns = this.getRelatedPatterns(pattern);
        for (const relatedPattern of relatedPatterns) {
          this.scheduleWarmingJob(relatedPattern);
        }
      }
    }
  }

  private async invalidateRelated(key: string): Promise<void> {
    for (const [pattern, relatedPatterns] of Object.entries(this.config.coherence.invalidationPatterns)) {
      if (this.matchesPattern(key, pattern)) {
        for (const relatedPattern of relatedPatterns) {
          await this.invalidateByPattern(relatedPattern);
        }
      }
    }
  }

  private matchesPattern(key: string, pattern: string): boolean {
    const regex = new RegExp(pattern.replace('*', '.*'));
    return regex.test(key);
  }

  private getRelatedPatterns(pattern: string): string[] {
    // This would implement intelligent pattern relationships
    // For now, return the pattern itself
    return [pattern];
  }

  private scheduleWarmingJob(pattern: string): void {
    const jobId = randomUUID();
    const job: CacheWarmingJob = {
      id: jobId,
      pattern,
      parameters: {},
      priority: 3,
      scheduled: new Date(Date.now() + 5000), // 5 seconds delay
      status: 'pending'
    };

    this.warmingJobs.set(jobId, job);
  }

  private getHotKeys(limit: number): Array<{ key: string; accessCount: number }> {
    const keyAccess: Array<{ key: string; accessCount: number }> = [];
    
    for (const [key, entry] of this.memoryCache) {
      keyAccess.push({ key, accessCount: entry.metadata.accessCount });
    }
    
    return keyAccess
      .sort((a, b) => b.accessCount - a.accessCount)
      .slice(0, limit);
  }

  private getColdKeys(limit: number): Array<{ key: string; lastAccessed: Date }> {
    const keyAccess: Array<{ key: string; lastAccessed: Date }> = [];
    
    for (const [key, entry] of this.memoryCache) {
      keyAccess.push({ key, lastAccessed: entry.metadata.lastAccessed });
    }
    
    return keyAccess
      .sort((a, b) => a.lastAccessed.getTime() - b.lastAccessed.getTime())
      .slice(0, limit);
  }

  private calculateCompressionRatio(): number {
    let totalOriginalSize = 0;
    let totalCompressedSize = 0;
    
    for (const [key, entry] of this.memoryCache) {
      if (entry.metadata.compressed) {
        totalOriginalSize += entry.metadata.size;
        totalCompressedSize += Buffer.byteLength(JSON.stringify(entry.value));
      }
    }
    
    return totalOriginalSize > 0 ? totalCompressedSize / totalOriginalSize : 1;
  }

  private startCleanupTimer(): void {
    this.cleanupTimer = setInterval(async () => {
      await this.performCleanup();
    }, this.config.eviction.cleanupInterval);
  }

  private startWarmingTimer(): void {
    this.warmingTimer = setInterval(async () => {
      await this.processWarmingJobs();
    }, 10000); // Every 10 seconds
  }

  private async performCleanup(): Promise<void> {
    const now = new Date();
    const expiredKeys: string[] = [];
    
    // Find expired entries
    for (const [key, entry] of this.memoryCache) {
      if (now > entry.metadata.expiresAt) {
        expiredKeys.push(key);
      }
    }
    
    // Remove expired entries
    for (const key of expiredKeys) {
      await this.delete(key);
    }
    
    if (expiredKeys.length > 0) {
      this.dependencies.logger?.debug('Cache cleanup completed', {
        expiredEntries: expiredKeys.length
      });
    }
  }

  private async processWarmingJobs(): Promise<void> {
    const now = new Date();
    const readyJobs = Array.from(this.warmingJobs.values())
      .filter(job => job.status === 'pending' && job.scheduled <= now)
      .sort((a, b) => b.priority - a.priority)
      .slice(0, this.config.warming.warmingConcurrency);

    for (const job of readyJobs) {
      try {
        job.status = 'running';
        await this.executeWarmingJob(job);
        job.status = 'completed';
      } catch (error) {
        job.status = 'failed';
        this.dependencies.logger?.warn('Cache warming job failed', error as Error, {
          jobId: job.id,
          pattern: job.pattern
        });
      }
    }
  }

  private async executeWarmingJob(job: CacheWarmingJob): Promise<void> {
    // This would implement actual cache warming logic
    // For now, just log the warming attempt
    this.dependencies.logger?.debug('Executing cache warming job', {
      jobId: job.id,
      pattern: job.pattern
    });
  }

  private async persistCriticalEntries(): Promise<void> {
    // This would implement disk persistence for critical cache entries
    // For now, just log the persistence attempt
    this.dependencies.logger?.info('Persisting critical cache entries');
  }

  private isSensitiveData(key: string, value: any): boolean {
    // Implement logic to identify sensitive data
    const sensitivePatterns = [
      /api_key/,
      /password/,
      /token/,
      /secret/
    ];
    
    return sensitivePatterns.some(pattern => pattern.test(key.toLowerCase()));
  }

  private compress(value: any): any {
    // Implement compression (e.g., using zlib)
    // For now, return value as-is
    return value;
  }

  private decompress(value: any): any {
    // Implement decompression
    // For now, return value as-is
    return value;
  }

  private encrypt(value: any): any {
    // Implement encryption (e.g., using crypto)
    // For now, return value as-is
    return value;
  }

  private decrypt(value: any): any {
    // Implement decryption
    // For now, return value as-is
    return value;
  }
}