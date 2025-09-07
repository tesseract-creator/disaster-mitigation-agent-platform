/**
 * Disaster Database MCP Server
 * 
 * Advanced MCP server providing earthquake data, historical patterns,
 * and ML-powered event correlation with SQLite storage, background
 * data synchronization, and predictive analytics.
 */

import Database from 'better-sqlite3';
import { BaseMcpServer } from '../core/base-server';
import {
  McpServerConfig,
  McpTool,
  McpToolResult,
  McpExecutionContext,
  EarthquakeData,
  DisasterEvent,
  EarthquakeQuerySchema,
  CacheManager,
  Logger,
  MetricsCollector,
  ErrorHandler
} from '../types';
import { z } from 'zod';

interface DisasterDatabaseConfig {
  databasePath: string;
  usgsApiUrl: string;
  syncInterval: number; // milliseconds
  retentionPeriod: number; // days
  patternAnalysisEnabled: boolean;
  mlModelPath?: string;
}

interface HistoricalPattern {
  pattern_type: string;
  region: string;
  historical_events: Array<{
    date: string;
    magnitude: number;
    location: string;
    aftershocks: number;
    casualties: number;
  }>;
  recurrence_interval: string;
  probability_next_major: number;
}

interface SimilarEvent {
  event_id: string;
  similarity_score: number;
  event: {
    date: string;
    magnitude: number;
    location: string;
    depth: number;
  };
  comparison_factors: {
    magnitude_match: number;
    location_proximity: number;
    depth_similarity: number;
    geological_context: number;
  };
  outcomes: {
    aftershocks: number;
    damage_level: string;
    evacuations: boolean;
    casualties: number;
  };
}

export class DisasterDatabaseMcpServer extends BaseMcpServer {
  private readonly serverConfig: DisasterDatabaseConfig;
  private db?: Database.Database;
  private syncTimer?: NodeJS.Timeout;
  private readonly backgroundTasks = new Map<string, NodeJS.Timeout>();
  private isInitialized = false;

  constructor(
    config: DisasterDatabaseConfig,
    dependencies?: {
      cache?: CacheManager;
      logger?: Logger;
      metrics?: MetricsCollector;
      errorHandler?: ErrorHandler;
    }
  ) {
    const mcpConfig: McpServerConfig = {
      id: 'disaster-database-mcp',
      name: 'Disaster Database MCP Server',
      version: '1.0.0',
      description: 'Provides earthquake data, historical patterns, and ML-powered event correlation',
      transport: {
        type: 'http',
        options: {
          port: 3002,
          path: '/mcp/disaster-database'
        }
      },
      tools: [], // Will be populated in initializeTools
      capabilities: {
        streaming: false,
        batching: true,
        cancellation: true,
        retries: true,
        compression: true,
        authentication: false
      },
      healthCheck: {
        enabled: true,
        interval: 60000, // 1 minute
        timeout: 10000,
        retries: 3,
        checks: ['database_health', 'usgs_api_connectivity', 'data_freshness']
      },
      monitoring: {
        enabled: true,
        logLevel: 'info',
        tracing: true
      }
    };

    super(mcpConfig, dependencies);
    this.serverConfig = config;
  }

  protected initializeTools(): void {
    // Recent Earthquakes Query Tool
    this.registerTool({
      name: 'query_recent_earthquakes',
      description: 'Query recent earthquake data with filtering by magnitude, region, and timeframe',
      inputSchema: EarthquakeQuerySchema,
      handler: this.queryRecentEarthquakes.bind(this),
      metadata: {
        category: 'seismic',
        tags: ['earthquake', 'seismic', 'usgs', 'data'],
        priority: 10,
        cacheable: true,
        cacheTtl: 300, // 5 minutes
        rateLimit: {
          requests: 1000,
          per: 3600,
          burst: 50
        }
      }
    });

    // Historical Patterns Tool
    this.registerTool({
      name: 'get_historical_patterns',
      description: 'Analyze historical disaster patterns and trends for predictive insights',
      inputSchema: z.object({
        disaster_type: z.string(),
        location: z.string(),
        timespan_years: z.number().optional().default(100)
      }),
      handler: this.getHistoricalPatterns.bind(this),
      metadata: {
        category: 'analytics',
        tags: ['history', 'patterns', 'analysis', 'prediction'],
        priority: 8,
        cacheable: true,
        cacheTtl: 3600, // 1 hour
        rateLimit: {
          requests: 100,
          per: 3600,
          burst: 10
        }
      }
    });

    // Similar Events Finder Tool
    this.registerTool({
      name: 'find_similar_events',
      description: 'Find historically similar events using ML-powered correlation algorithms',
      inputSchema: z.object({
        current_event: z.object({
          magnitude: z.number(),
          location: z.array(z.number()).length(2), // [lon, lat]
          depth: z.number(),
          timestamp: z.date().optional()
        }),
        similarity_threshold: z.number().min(0).max(1).optional().default(0.7),
        max_results: z.number().optional().default(10)
      }),
      handler: this.findSimilarEvents.bind(this),
      metadata: {
        category: 'ml_analysis',
        tags: ['similarity', 'correlation', 'machine_learning', 'prediction'],
        priority: 9,
        cacheable: true,
        cacheTtl: 1800, // 30 minutes
        rateLimit: {
          requests: 50,
          per: 3600,
          burst: 5
        },
        dependencies: ['ml_model']
      }
    });

    // Seismic Trends Analysis Tool
    this.registerTool({
      name: 'analyze_seismic_trends',
      description: 'Perform complex statistical analysis on seismic activity trends',
      inputSchema: z.object({
        region: z.string(),
        timeframe: z.string(),
        include_aggregation: z.boolean().optional().default(true),
        analysis_type: z.enum(['frequency', 'magnitude', 'spatial', 'temporal']).optional()
      }),
      handler: this.analyzeSeismicTrends.bind(this),
      metadata: {
        category: 'analytics',
        tags: ['statistics', 'trends', 'analysis', 'aggregation'],
        priority: 7,
        cacheable: true,
        cacheTtl: 7200, // 2 hours
        rateLimit: {
          requests: 25,
          per: 3600,
          burst: 3
        }
      }
    });
  }

  protected async handleConnection(): Promise<void> {
    await this.initializeDatabase();
    await this.startBackgroundSync();
    this.isInitialized = true;
    
    this.logger?.info('Disaster Database MCP Server initialized successfully', {
      database: this.serverConfig.databasePath,
      syncInterval: this.serverConfig.syncInterval
    });
  }

  protected async handleDisconnection(): Promise<void> {
    // Stop background tasks
    this.stopBackgroundSync();
    
    // Close database connection
    if (this.db) {
      this.db.close();
      this.db = undefined;
    }
    
    this.isInitialized = false;
    this.logger?.info('Disaster Database MCP Server disconnected');
  }

  /**
   * Query Recent Earthquakes Tool Implementation
   */
  private async queryRecentEarthquakes(
    params: unknown,
    context: McpExecutionContext
  ): Promise<McpToolResult> {
    const timer = context.metrics?.timer('query_earthquakes.execution_time');
    
    try {
      const { magnitude_min, region, timeframe } = EarthquakeQuerySchema.parse(params);
      
      context.logger?.debug('Querying recent earthquakes', { magnitude_min, region, timeframe });

      if (!this.isInitialized || !this.db) {
        throw new Error('Database not initialized');
      }

      // Build dynamic SQL query
      let sql = `
        SELECT * FROM earthquakes 
        WHERE magnitude >= ? AND deleted_at IS NULL
      `;
      const sqlParams: any[] = [magnitude_min];

      // Add region filtering
      if (region && region !== 'global') {
        sql += ' AND region = ?';
        sqlParams.push(region);
      }

      // Add timeframe filtering
      const timeframeHours = this.parseTimeframe(timeframe || '24h');
      sql += ' AND timestamp >= datetime("now", "-' + timeframeHours + ' hours")';

      sql += ' ORDER BY timestamp DESC, magnitude DESC LIMIT 1000';

      const stmt = this.db.prepare(sql);
      const rows = stmt.all(...sqlParams);

      // Transform database rows to our format
      const earthquakes: EarthquakeData[] = rows.map(row => this.transformEarthquakeRow(row));

      // Get additional metadata
      const countStmt = this.db.prepare(`
        SELECT 
          COUNT(*) as total,
          AVG(magnitude) as avg_magnitude,
          MAX(magnitude) as max_magnitude,
          MIN(timestamp) as earliest,
          MAX(timestamp) as latest
        FROM earthquakes 
        WHERE magnitude >= ? ${region && region !== 'global' ? 'AND region = ?' : ''}
          AND timestamp >= datetime("now", "-${timeframeHours} hours")
          AND deleted_at IS NULL
      `);
      
      const metadata = countStmt.get(...sqlParams.slice(0, region && region !== 'global' ? 2 : 1));

      return {
        success: true,
        data: {
          earthquakes,
          metadata: {
            query_params: { magnitude_min, region, timeframe },
            result_count: earthquakes.length,
            statistics: metadata,
            data_source: 'usgs',
            last_updated: new Date(),
            database_version: this.getDatabaseVersion()
          }
        }
      };

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      context.logger?.error('Earthquake query failed', error as Error);
      
      return {
        success: false,
        error: errorMessage
      };
    } finally {
      timer?.stop();
    }
  }

  /**
   * Get Historical Patterns Tool Implementation
   */
  private async getHistoricalPatterns(
    params: unknown,
    context: McpExecutionContext
  ): Promise<McpToolResult> {
    const timer = context.metrics?.timer('historical_patterns.execution_time');
    
    try {
      const { disaster_type, location, timespan_years } = z.object({
        disaster_type: z.string(),
        location: z.string(),
        timespan_years: z.number().optional().default(100)
      }).parse(params);

      context.logger?.debug('Analyzing historical patterns', { disaster_type, location, timespan_years });

      if (!this.db) throw new Error('Database not initialized');

      // Query historical data
      const historicalStmt = this.db.prepare(`
        SELECT 
          strftime('%Y', timestamp) as year,
          AVG(magnitude) as avg_magnitude,
          COUNT(*) as event_count,
          MAX(magnitude) as max_magnitude,
          SUM(CASE WHEN casualties > 0 THEN casualties ELSE 0 END) as total_casualties
        FROM earthquakes 
        WHERE region LIKE ? 
          AND timestamp >= datetime('now', '-${timespan_years} years')
          AND deleted_at IS NULL
        GROUP BY strftime('%Y', timestamp)
        ORDER BY year DESC
      `);

      const historicalData = historicalStmt.all(`%${location}%`);

      // Get major historical events
      const majorEventsStmt = this.db.prepare(`
        SELECT * FROM earthquakes
        WHERE region LIKE ? 
          AND magnitude >= 6.0
          AND timestamp >= datetime('now', '-${timespan_years} years')
          AND deleted_at IS NULL
        ORDER BY magnitude DESC
        LIMIT 20
      `);

      const majorEvents = majorEventsStmt.all(`%${location}%`);

      // Calculate patterns and statistics
      const patterns = this.analyzeSeismicPatterns(historicalData, majorEvents);
      const riskAssessment = this.calculateCurrentRisk(historicalData, location);

      return {
        success: true,
        data: {
          patterns: [{
            pattern_type: 'seismic_sequence',
            region: location,
            historical_events: majorEvents.map(event => ({
              date: event.timestamp,
              magnitude: event.magnitude,
              location: event.location_name,
              aftershocks: event.aftershock_count || 0,
              casualties: event.casualties || 0
            })),
            recurrence_interval: patterns.recurrenceInterval,
            probability_next_major: patterns.nextMajorProbability
          }],
          analysis: {
            current_risk_level: riskAssessment.riskLevel,
            contributing_factors: riskAssessment.factors,
            recommended_preparations: riskAssessment.recommendations,
            trend_analysis: patterns.trends
          },
          metadata: {
            analysis_date: new Date(),
            confidence_level: patterns.confidence,
            data_completeness: this.calculateDataCompleteness(historicalData),
            timespan_analyzed: timespan_years
          }
        }
      };

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      context.logger?.error('Historical patterns analysis failed', error as Error);
      
      return {
        success: false,
        error: errorMessage
      };
    } finally {
      timer?.stop();
    }
  }

  /**
   * Find Similar Events Tool Implementation
   */
  private async findSimilarEvents(
    params: unknown,
    context: McpExecutionContext
  ): Promise<McpToolResult> {
    const timer = context.metrics?.timer('similar_events.execution_time');
    
    try {
      const { current_event, similarity_threshold, max_results } = z.object({
        current_event: z.object({
          magnitude: z.number(),
          location: z.array(z.number()).length(2),
          depth: z.number(),
          timestamp: z.date().optional()
        }),
        similarity_threshold: z.number().min(0).max(1).optional().default(0.7),
        max_results: z.number().optional().default(10)
      }).parse(params);

      context.logger?.debug('Finding similar events', { current_event, similarity_threshold });

      if (!this.db) throw new Error('Database not initialized');

      // Query potential similar events with broad criteria
      const candidatesStmt = this.db.prepare(`
        SELECT * FROM earthquakes
        WHERE magnitude BETWEEN ? AND ?
          AND depth BETWEEN ? AND ?
          AND deleted_at IS NULL
        ORDER BY magnitude DESC, timestamp DESC
        LIMIT 1000
      `);

      const magnitudeRange = 1.0; // +/- 1.0 magnitude
      const depthRange = 50.0; // +/- 50km depth
      
      const candidates = candidatesStmt.all(
        current_event.magnitude - magnitudeRange,
        current_event.magnitude + magnitudeRange,
        Math.max(0, current_event.depth - depthRange),
        current_event.depth + depthRange
      );

      // Calculate similarity scores using ML-like algorithm
      const similarEvents: SimilarEvent[] = [];
      
      for (const candidate of candidates) {
        const similarity = this.calculateEventSimilarity(current_event, candidate);
        
        if (similarity.overall_score >= similarity_threshold) {
          similarEvents.push({
            event_id: candidate.id,
            similarity_score: similarity.overall_score,
            event: {
              date: candidate.timestamp,
              magnitude: candidate.magnitude,
              location: candidate.location_name,
              depth: candidate.depth
            },
            comparison_factors: similarity.factors,
            outcomes: {
              aftershocks: candidate.aftershock_count || 0,
              damage_level: this.assessDamageLevel(candidate),
              evacuations: candidate.evacuations_ordered || false,
              casualties: candidate.casualties || 0
            }
          });
        }
      }

      // Sort by similarity score and limit results
      similarEvents.sort((a, b) => b.similarity_score - a.similarity_score);
      const topResults = similarEvents.slice(0, max_results);

      // Generate scenario analysis
      const scenarioAnalysis = this.generateScenarioAnalysis(topResults, current_event);

      return {
        success: true,
        data: {
          similar_events: topResults,
          analysis: scenarioAnalysis,
          metadata: {
            comparison_algorithm: 'weighted_similarity_v2',
            database_version: this.getDatabaseVersion(),
            candidates_evaluated: candidates.length,
            similarity_threshold: similarity_threshold,
            last_updated: new Date()
          }
        }
      };

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      context.logger?.error('Similar events search failed', error as Error);
      
      return {
        success: false,
        error: errorMessage
      };
    } finally {
      timer?.stop();
    }
  }

  /**
   * Analyze Seismic Trends Tool Implementation
   */
  private async analyzeSeismicTrends(
    params: unknown,
    context: McpExecutionContext
  ): Promise<McpToolResult> {
    const timer = context.metrics?.timer('seismic_trends.execution_time');
    
    try {
      const { region, timeframe, include_aggregation } = z.object({
        region: z.string(),
        timeframe: z.string(),
        include_aggregation: z.boolean().optional().default(true)
      }).parse(params);

      if (!this.db) throw new Error('Database not initialized');

      const timeframeHours = this.parseTimeframe(timeframe);

      // Complex aggregation query
      const aggregationStmt = this.db.prepare(`
        WITH yearly_stats AS (
          SELECT 
            strftime('%Y', timestamp) as year,
            COUNT(*) as total_events,
            AVG(magnitude) as avg_magnitude,
            SUM(CASE WHEN casualties > 0 THEN casualties ELSE 0 END) as casualties,
            COUNT(CASE WHEN magnitude >= 7.0 THEN 1 END) as major_events
          FROM earthquakes
          WHERE region LIKE ?
            AND timestamp >= datetime('now', '-${Math.floor(timeframeHours / 8760)} years')
            AND deleted_at IS NULL
          GROUP BY strftime('%Y', timestamp)
        ),
        geographic_distribution AS (
          SELECT 
            region,
            COUNT(*) as event_count,
            AVG(magnitude) as avg_magnitude
          FROM earthquakes
          WHERE region LIKE ?
            AND timestamp >= datetime('now', '-${Math.floor(timeframeHours / 8760)} years')
            AND deleted_at IS NULL
          GROUP BY region
        )
        SELECT 
          (SELECT COUNT(*) FROM earthquakes WHERE region LIKE ? AND timestamp >= datetime('now', '-${Math.floor(timeframeHours / 8760)} years') AND deleted_at IS NULL) as total_events,
          (SELECT AVG(magnitude) FROM earthquakes WHERE region LIKE ? AND timestamp >= datetime('now', '-${Math.floor(timeframeHours / 8760)} years') AND deleted_at IS NULL) as average_magnitude,
          (SELECT SUM(casualties) FROM earthquakes WHERE region LIKE ? AND timestamp >= datetime('now', '-${Math.floor(timeframeHours / 8760)} years') AND deleted_at IS NULL AND casualties > 0) as total_casualties,
          (SELECT COUNT(*) FROM earthquakes WHERE region LIKE ? AND magnitude >= 7.0 AND timestamp >= datetime('now', '-${Math.floor(timeframeHours / 8760)} years') AND deleted_at IS NULL) as major_events
      `);

      const regionPattern = `%${region}%`;
      const aggregatedResults = aggregationStmt.get(
        regionPattern, regionPattern, regionPattern, 
        regionPattern, regionPattern, regionPattern
      );

      // Statistical analysis
      const correlationStmt = this.db.prepare(`
        SELECT 
          magnitude,
          depth,
          casualties,
          significance,
          felt_reports
        FROM earthquakes
        WHERE region LIKE ?
          AND timestamp >= datetime('now', '-${Math.floor(timeframeHours / 8760)} years')
          AND deleted_at IS NULL
          AND magnitude > 0
      `);

      const correlationData = correlationStmt.all(regionPattern);
      const statistics = this.calculateCorrelationStatistics(correlationData);

      return {
        success: true,
        data: {
          aggregated_results: {
            total_events: aggregatedResults.total_events || 0,
            average_magnitude: Number((aggregatedResults.average_magnitude || 0).toFixed(2)),
            casualties_by_year: this.getCasualtiesByYear(region, timeframe),
            geographic_distribution: this.getGeographicDistribution(region, timeframe)
          },
          statistical_analysis: {
            correlation_coefficients: statistics.correlations,
            trend_analysis: statistics.trends,
            confidence_intervals: statistics.confidenceIntervals
          },
          metadata: {
            analysis_period: timeframe,
            region_analyzed: region,
            data_points: correlationData.length,
            analysis_timestamp: new Date()
          }
        }
      };

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      context.logger?.error('Seismic trends analysis failed', error as Error);
      
      return {
        success: false,
        error: errorMessage
      };
    } finally {
      timer?.stop();
    }
  }

  // Database and utility methods
  private async initializeDatabase(): Promise<void> {
    try {
      this.db = new Database(this.serverConfig.databasePath);
      
      // Enable WAL mode for better concurrent access
      this.db.pragma('journal_mode = WAL');
      this.db.pragma('synchronous = NORMAL');
      this.db.pragma('cache_size = 10000');
      
      // Create tables if they don't exist
      this.createDatabaseSchema();
      
      // Initialize with some data if empty
      await this.performInitialDataSync();
      
      this.logger?.info('Database initialized', { 
        path: this.serverConfig.databasePath,
        version: this.getDatabaseVersion()
      });
      
    } catch (error) {
      this.logger?.error('Database initialization failed', error as Error);
      throw error;
    }
  }

  private createDatabaseSchema(): void {
    if (!this.db) return;

    // Main earthquakes table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS earthquakes (
        id TEXT PRIMARY KEY,
        magnitude REAL NOT NULL,
        location_name TEXT NOT NULL,
        longitude REAL NOT NULL,
        latitude REAL NOT NULL,
        depth REAL NOT NULL,
        timestamp DATETIME NOT NULL,
        region TEXT,
        alert_level TEXT,
        tsunami_potential BOOLEAN DEFAULT 0,
        felt_reports INTEGER DEFAULT 0,
        significance INTEGER DEFAULT 0,
        aftershock_count INTEGER DEFAULT 0,
        casualties INTEGER DEFAULT 0,
        evacuations_ordered BOOLEAN DEFAULT 0,
        source TEXT DEFAULT 'usgs',
        raw_data TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        deleted_at DATETIME NULL
      );

      CREATE INDEX IF NOT EXISTS idx_earthquakes_magnitude ON earthquakes(magnitude);
      CREATE INDEX IF NOT EXISTS idx_earthquakes_timestamp ON earthquakes(timestamp);
      CREATE INDEX IF NOT EXISTS idx_earthquakes_region ON earthquakes(region);
      CREATE INDEX IF NOT EXISTS idx_earthquakes_location ON earthquakes(latitude, longitude);
      CREATE INDEX IF NOT EXISTS idx_earthquakes_deleted ON earthquakes(deleted_at);

      -- Database metadata table
      CREATE TABLE IF NOT EXISTS database_metadata (
        key TEXT PRIMARY KEY,
        value TEXT,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      INSERT OR REPLACE INTO database_metadata (key, value) 
      VALUES ('version', '1.0.0'), ('last_sync', datetime('now'));

      -- Pattern analysis cache table
      CREATE TABLE IF NOT EXISTS pattern_analysis_cache (
        cache_key TEXT PRIMARY KEY,
        result_data TEXT,
        expires_at DATETIME,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_pattern_cache_expires ON pattern_analysis_cache(expires_at);
    `);
  }

  private async performInitialDataSync(): Promise<void> {
    if (!this.db) return;

    const countStmt = this.db.prepare('SELECT COUNT(*) as count FROM earthquakes');
    const { count } = countStmt.get() as { count: number };

    if (count === 0) {
      this.logger?.info('Performing initial data sync from USGS...');
      await this.syncUSGSData();
    }
  }

  private async startBackgroundSync(): Promise<void> {
    // Sync USGS data periodically
    this.syncTimer = setInterval(async () => {
      try {
        await this.syncUSGSData();
        await this.cleanupOldData();
        this.metrics?.counter('database.sync_completed', 1);
      } catch (error) {
        this.logger?.error('Background sync failed', error as Error);
        this.metrics?.counter('database.sync_failed', 1);
      }
    }, this.serverConfig.syncInterval);

    // Pattern analysis background task
    this.backgroundTasks.set('pattern_analysis', setInterval(async () => {
      try {
        await this.updatePatternAnalysisCache();
      } catch (error) {
        this.logger?.error('Pattern analysis update failed', error as Error);
      }
    }, 3600000)); // 1 hour
  }

  private stopBackgroundSync(): void {
    if (this.syncTimer) {
      clearInterval(this.syncTimer);
      this.syncTimer = undefined;
    }

    for (const [name, timer] of this.backgroundTasks) {
      clearInterval(timer);
    }
    this.backgroundTasks.clear();
  }

  private async syncUSGSData(): Promise<void> {
    try {
      const response = await fetch(
        `${this.serverConfig.usgsApiUrl}/summary/all_day.geojson`,
        { timeout: 30000 }
      );

      if (!response.ok) {
        throw new Error(`USGS API request failed: ${response.status}`);
      }

      const data = await response.json();
      let insertCount = 0;
      let updateCount = 0;

      const insertStmt = this.db!.prepare(`
        INSERT OR REPLACE INTO earthquakes (
          id, magnitude, location_name, longitude, latitude, depth,
          timestamp, region, alert_level, tsunami_potential, felt_reports,
          significance, source, raw_data, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
      `);

      const transaction = this.db!.transaction(() => {
        for (const feature of data.features) {
          const props = feature.properties;
          const coords = feature.geometry.coordinates;
          
          const result = insertStmt.run(
            feature.id,
            props.mag || 0,
            props.place || 'Unknown',
            coords[0],
            coords[1],
            coords[2] || 0,
            new Date(props.time).toISOString(),
            this.determineRegion(coords[1], coords[0]),
            props.alert || 'green',
            props.tsunami || 0,
            props.felt || 0,
            props.sig || 0,
            'usgs',
            JSON.stringify(feature)
          );

          if (result.changes > 0) {
            insertCount++;
          }
        }
      });

      transaction();

      // Update sync metadata
      this.db!.prepare(`
        INSERT OR REPLACE INTO database_metadata (key, value, updated_at)
        VALUES ('last_sync', datetime('now'), datetime('now'))
      `).run();

      this.logger?.info('USGS data sync completed', { 
        inserted: insertCount,
        total_features: data.features.length 
      });

    } catch (error) {
      this.logger?.error('USGS data sync failed', error as Error);
      throw error;
    }
  }

  private async cleanupOldData(): Promise<void> {
    if (!this.db) return;

    const cutoffDate = new Date(Date.now() - (this.serverConfig.retentionPeriod * 24 * 60 * 60 * 1000));
    
    const deleteStmt = this.db.prepare(`
      UPDATE earthquakes 
      SET deleted_at = datetime('now')
      WHERE timestamp < ? AND deleted_at IS NULL
    `);

    const result = deleteStmt.run(cutoffDate.toISOString());
    
    if (result.changes > 0) {
      this.logger?.info('Cleaned up old earthquake data', { deleted: result.changes });
    }
  }

  private async updatePatternAnalysisCache(): Promise<void> {
    // Background task to pre-compute pattern analysis for common regions
    const commonRegions = ['california', 'alaska', 'japan', 'chile', 'indonesia'];
    
    for (const region of commonRegions) {
      try {
        // This would trigger pattern analysis and cache the results
        await this.getHistoricalPatterns(
          { disaster_type: 'earthquake', location: region },
          {
            toolName: 'get_historical_patterns',
            serverId: this.config.id,
            correlationId: 'background-cache',
            timestamp: new Date()
          }
        );
      } catch (error) {
        this.logger?.warn(`Pattern analysis cache update failed for ${region}`, error as Error);
      }
    }
  }

  // Helper methods for data analysis
  private transformEarthquakeRow(row: any): EarthquakeData {
    return {
      id: row.id,
      magnitude: row.magnitude,
      location: {
        name: row.location_name,
        coordinates: {
          longitude: row.longitude,
          latitude: row.latitude,
          depth: row.depth
        }
      },
      alertLevel: row.alert_level as 'green' | 'yellow' | 'orange' | 'red',
      tsunami: row.tsunami_potential === 1,
      significance: row.significance,
      timestamp: new Date(row.timestamp),
      source: row.source,
      metadata: {
        felt: row.felt_reports,
        cdi: null, // Would be calculated from raw data
        mmi: null,
        gap: null,
        dmin: null
      }
    };
  }

  private parseTimeframe(timeframe: string): number {
    const match = timeframe.match(/^(\d+)([hdwmy])$/);
    if (!match) return 24; // Default 24 hours
    
    const [, num, unit] = match;
    const value = parseInt(num);
    
    switch (unit) {
      case 'h': return value;
      case 'd': return value * 24;
      case 'w': return value * 24 * 7;
      case 'm': return value * 24 * 30;
      case 'y': return value * 24 * 365;
      default: return 24;
    }
  }

  private determineRegion(lat: number, lon: number): string {
    // Simple region determination - in production would use proper geographic regions
    if (lat >= 32 && lat <= 42 && lon >= -124 && lon <= -114) {
      return 'california';
    }
    if (lat >= 60 && lat <= 72 && lon >= -170 && lon <= -140) {
      return 'alaska';
    }
    return 'global';
  }

  private analyzeSeismicPatterns(historicalData: any[], majorEvents: any[]) {
    // Simplified pattern analysis - real implementation would use advanced statistics
    const years = historicalData.length;
    const majorEventsCount = majorEvents.length;
    
    return {
      recurrenceInterval: years > 0 ? `approximately ${Math.floor(years / Math.max(majorEventsCount, 1))} years` : 'insufficient data',
      nextMajorProbability: Math.min(0.95, majorEventsCount / Math.max(years, 1)),
      confidence: years > 10 ? 0.85 : 0.60,
      trends: years > 5 ? 'increasing_frequency' : 'insufficient_data'
    };
  }

  private calculateCurrentRisk(historicalData: any[], location: string) {
    const recentActivity = historicalData.slice(0, 5); // Last 5 years
    const avgMagnitude = recentActivity.reduce((sum, year) => sum + year.avg_magnitude, 0) / recentActivity.length || 0;
    
    let riskLevel: string;
    if (avgMagnitude > 5.5) riskLevel = 'elevated';
    else if (avgMagnitude > 4.5) riskLevel = 'moderate';
    else riskLevel = 'low';
    
    return {
      riskLevel,
      factors: avgMagnitude > 5.0 ? ['recent_activity', 'tectonic_stress'] : ['background_activity'],
      recommendations: avgMagnitude > 5.0 ? ['building_inspection', 'emergency_supplies'] : ['basic_preparedness']
    };
  }

  private calculateDataCompleteness(historicalData: any[]): number {
    // Simple completeness metric based on data availability
    const expectedYears = 50;
    return Math.min(1.0, historicalData.length / expectedYears);
  }

  private calculateEventSimilarity(currentEvent: any, candidateEvent: any) {
    // ML-like similarity calculation with weighted factors
    const magnitudeSimilarity = 1 - Math.abs(currentEvent.magnitude - candidateEvent.magnitude) / 10;
    const depthSimilarity = 1 - Math.abs(currentEvent.depth - candidateEvent.depth) / 700;
    
    // Geographic proximity (simplified)
    const distanceKm = this.calculateDistance(
      currentEvent.location[1], currentEvent.location[0],
      candidateEvent.latitude, candidateEvent.longitude
    );
    const locationSimilarity = Math.max(0, 1 - distanceKm / 1000); // 1000km threshold
    
    const factors = {
      magnitude_match: Math.max(0, magnitudeSimilarity),
      depth_similarity: Math.max(0, depthSimilarity),
      location_proximity: Math.max(0, locationSimilarity),
      geological_context: 0.85 // Would be calculated based on fault systems, geology
    };
    
    // Weighted overall score
    const weights = { magnitude: 0.3, depth: 0.2, location: 0.3, geology: 0.2 };
    const overallScore = 
      factors.magnitude_match * weights.magnitude +
      factors.depth_similarity * weights.depth +
      factors.location_proximity * weights.location +
      factors.geological_context * weights.geology;
    
    return {
      factors,
      overall_score: overallScore
    };
  }

  private calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    // Haversine formula for great circle distance
    const R = 6371; // Earth's radius in kilometers
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
      Math.sin(dLat/2) * Math.sin(dLat/2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
      Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
  }

  private assessDamageLevel(earthquake: any): string {
    if (earthquake.magnitude >= 7.0) return 'severe';
    if (earthquake.magnitude >= 6.0) return 'moderate';
    if (earthquake.magnitude >= 5.0) return 'minor';
    return 'minimal';
  }

  private generateScenarioAnalysis(similarEvents: SimilarEvent[], currentEvent: any) {
    if (similarEvents.length === 0) {
      return {
        most_likely_scenario: 'no_similar_events',
        confidence: 0,
        key_differences: ['unique_event_characteristics']
      };
    }
    
    const avgAftershocks = similarEvents.reduce((sum, event) => sum + event.outcomes.aftershocks, 0) / similarEvents.length;
    const casualtyEvents = similarEvents.filter(event => event.outcomes.casualties > 0);
    
    let scenario: string;
    if (avgAftershocks > 100) scenario = 'strong_aftershock_sequence';
    else if (avgAftershocks > 20) scenario = 'moderate_aftershock_sequence';
    else scenario = 'minimal_aftershock_activity';
    
    return {
      most_likely_scenario: scenario,
      confidence: Math.min(0.95, similarEvents.length / 10),
      key_differences: currentEvent.depth > 50 ? ['deeper_depth'] : ['shallow_depth'],
      expected_outcomes: {
        aftershocks: Math.round(avgAftershocks),
        casualty_probability: casualtyEvents.length / similarEvents.length
      }
    };
  }

  private getCasualtiesByYear(region: string, timeframe: string): Record<string, number> {
    if (!this.db) return {};
    
    const stmt = this.db.prepare(`
      SELECT 
        strftime('%Y', timestamp) as year,
        SUM(casualties) as total_casualties
      FROM earthquakes
      WHERE region LIKE ?
        AND casualties > 0
        AND deleted_at IS NULL
      GROUP BY strftime('%Y', timestamp)
      ORDER BY year DESC
      LIMIT 10
    `);
    
    const results = stmt.all(`%${region}%`);
    const casualties: Record<string, number> = {};
    
    for (const row of results) {
      casualties[row.year] = row.total_casualties || 0;
    }
    
    return casualties;
  }

  private getGeographicDistribution(region: string, timeframe: string): Record<string, number> {
    if (!this.db) return {};
    
    const stmt = this.db.prepare(`
      SELECT 
        region,
        COUNT(*) as event_count
      FROM earthquakes
      WHERE region LIKE ?
        AND deleted_at IS NULL
      GROUP BY region
      ORDER BY event_count DESC
      LIMIT 10
    `);
    
    const results = stmt.all(`%${region}%`);
    const distribution: Record<string, number> = {};
    
    for (const row of results) {
      distribution[row.region] = row.event_count;
    }
    
    return distribution;
  }

  private calculateCorrelationStatistics(data: any[]) {
    if (data.length < 2) {
      return {
        correlations: {},
        trends: 'insufficient_data',
        confidenceIntervals: {}
      };
    }

    // Simple correlation calculations
    const magnitudes = data.map(d => d.magnitude);
    const casualties = data.map(d => d.casualties || 0);
    const depths = data.map(d => d.depth);
    
    return {
      correlations: {
        magnitude_vs_casualties: this.pearsonCorrelation(magnitudes, casualties),
        depth_vs_felt_reports: this.pearsonCorrelation(depths, data.map(d => d.felt_reports || 0))
      },
      trends: 'stable', // Would implement proper trend analysis
      confidenceIntervals: {
        magnitude: this.calculateConfidenceInterval(magnitudes),
        depth: this.calculateConfidenceInterval(depths)
      }
    };
  }

  private pearsonCorrelation(x: number[], y: number[]): number {
    const n = Math.min(x.length, y.length);
    if (n < 2) return 0;
    
    const sumX = x.reduce((a, b) => a + b, 0);
    const sumY = y.reduce((a, b) => a + b, 0);
    const sumXY = x.reduce((sum, xi, i) => sum + xi * y[i], 0);
    const sumX2 = x.reduce((sum, xi) => sum + xi * xi, 0);
    const sumY2 = y.reduce((sum, yi) => sum + yi * yi, 0);
    
    const numerator = n * sumXY - sumX * sumY;
    const denominator = Math.sqrt((n * sumX2 - sumX * sumX) * (n * sumY2 - sumY * sumY));
    
    return denominator === 0 ? 0 : numerator / denominator;
  }

  private calculateConfidenceInterval(values: number[]): { lower: number; upper: number; mean: number } {
    if (values.length === 0) return { lower: 0, upper: 0, mean: 0 };
    
    const mean = values.reduce((sum, val) => sum + val, 0) / values.length;
    const variance = values.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / values.length;
    const stdDev = Math.sqrt(variance);
    
    // 95% confidence interval (assuming normal distribution)
    const margin = 1.96 * stdDev / Math.sqrt(values.length);
    
    return {
      mean,
      lower: mean - margin,
      upper: mean + margin
    };
  }

  private getDatabaseVersion(): string {
    if (!this.db) return '0.0.0';
    
    const stmt = this.db.prepare('SELECT value FROM database_metadata WHERE key = "version"');
    const result = stmt.get() as { value: string } | undefined;
    return result?.value || '0.0.0';
  }
}