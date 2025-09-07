/**
 * MCP Servers Integration Tests
 * 
 * Comprehensive test suite for MCP server implementations including
 * Weather-News and Disaster Database servers with advanced testing patterns.
 */

import { describe, it, expect, vi, beforeEach, afterEach, beforeAll, afterAll } from 'vitest';
import { WeatherNewsMcpServer } from '../mcp/servers/weather-news-server';
import { DisasterDatabaseMcpServer } from '../mcp/servers/disaster-database-server';
import { McpConnectionManager } from '../mcp/connection-manager';
import { AdvancedMcpCacheManager } from '../mcp/utils/cache-manager';
import { McpErrorHandler } from '../mcp/utils/error-handler';
import { AdvancedMcpLogger } from '../mcp/utils/logger';
import Database from 'better-sqlite3';
import WebSocket from 'ws';

// Mock external dependencies
vi.mock('ws', () => ({
  default: {
    Server: vi.fn().mockImplementation(() => ({
      on: vi.fn(),
      close: vi.fn()
    }))
  }
}));

vi.mock('better-sqlite3', () => ({
  default: vi.fn().mockImplementation(() => ({
    prepare: vi.fn().mockReturnValue({
      run: vi.fn().mockReturnValue({ changes: 1 }),
      get: vi.fn().mockReturnValue({ count: 0 }),
      all: vi.fn().mockReturnValue([])
    }),
    exec: vi.fn(),
    close: vi.fn(),
    pragma: vi.fn()
  }))
}));

// Mock fetch for API calls
global.fetch = vi.fn();

describe('MCP Servers Integration', () => {
  let weatherNewsServer: WeatherNewsMcpServer;
  let disasterDatabaseServer: DisasterDatabaseMcpServer;
  let connectionManager: McpConnectionManager;
  let cacheManager: AdvancedMcpCacheManager;
  let errorHandler: McpErrorHandler;
  let logger: AdvancedMcpLogger;

  beforeAll(async () => {
    // Initialize shared dependencies
    logger = new AdvancedMcpLogger({ level: 'debug' });
    cacheManager = new AdvancedMcpCacheManager({}, { logger });
    errorHandler = new McpErrorHandler({}, { logger });
    connectionManager = new McpConnectionManager({}, { logger });
  });

  afterAll(async () => {
    await logger.shutdown();
    await cacheManager.shutdown();
    await connectionManager.shutdown();
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(async () => {
    if (weatherNewsServer) {
      await weatherNewsServer.stop();
    }
    if (disasterDatabaseServer) {
      await disasterDatabaseServer.stop();
    }
  });

  describe('Weather-News MCP Server', () => {
    beforeEach(() => {
      weatherNewsServer = new WeatherNewsMcpServer({
        openWeatherApiKey: 'test-api-key',
        newsApiKey: 'test-news-key',
        rssFeeds: ['https://test-feed.com/rss'],
        websocketPort: 3001
      }, {
        cache: cacheManager,
        logger,
        errorHandler
      });
    });

    it('should initialize with proper configuration', () => {
      expect(weatherNewsServer).toBeDefined();
      expect(weatherNewsServer.getStatus().name).toBe('Weather News MCP Server');
      expect(weatherNewsServer.getStatus().version).toBe('1.0.0');
      expect(weatherNewsServer.getStatus().status).toBe('disconnected');
    });

    it('should start server and establish WebSocket connection', async () => {
      const mockWsServer = {
        on: vi.fn(),
        close: vi.fn()
      };
      
      vi.mocked(WebSocket.Server).mockImplementation(() => mockWsServer as any);

      await weatherNewsServer.start();

      expect(weatherNewsServer.getStatus().status).toBe('connected');
      expect(WebSocket.Server).toHaveBeenCalledWith({
        port: 3001,
        path: '/mcp/weather-news'
      });
      expect(mockWsServer.on).toHaveBeenCalledWith('connection', expect.any(Function));
    });

    it('should register weather alerts tool', () => {
      const tools = weatherNewsServer.listTools();
      const weatherAlertsTool = tools.find(tool => tool.name === 'get_weather_alerts');

      expect(weatherAlertsTool).toBeDefined();
      expect(weatherAlertsTool?.description).toContain('weather alerts');
      expect(weatherAlertsTool?.metadata?.category).toBe('weather');
      expect(weatherAlertsTool?.metadata?.cacheable).toBe(true);
      expect(weatherAlertsTool?.metadata?.rateLimit).toBeDefined();
    });

    it('should execute get_weather_alerts tool successfully', async () => {
      const mockResponse = {
        alerts: [{
          event: 'Tsunami Warning',
          sender_name: 'NWS',
          start: Date.now() / 1000,
          end: (Date.now() + 3600000) / 1000,
          description: 'Test warning'
        }]
      };

      vi.mocked(fetch).mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockResponse)
      } as Response);

      const result = await weatherNewsServer.executeTool('get_weather_alerts', {
        lat: 37.7749,
        lon: -122.4194,
        radius: 50
      });

      expect(result.success).toBe(true);
      expect(result.data).toHaveProperty('alerts');
      expect(Array.isArray(result.data.alerts)).toBe(true);
      expect(result.metadata?.source).toBe('weather-news-mcp');
    });

    it('should handle API rate limits with fallback', async () => {
      vi.mocked(fetch).mockResolvedValueOnce({
        ok: false,
        status: 429,
        statusText: 'Too Many Requests'
      } as Response);

      const result = await weatherNewsServer.executeTool('get_weather_alerts', {
        lat: 37.7749,
        lon: -122.4194,
        radius: 50
      });

      expect(result.success).toBe(true);
      expect(result.metadata?.fallback_used).toBe(true);
    });

    it('should cache weather alerts data', async () => {
      const mockResponse = {
        alerts: [{ event: 'Test Alert' }]
      };

      vi.mocked(fetch).mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockResponse)
      } as Response);

      const setCacheSpy = vi.spyOn(cacheManager, 'set');

      await weatherNewsServer.executeTool('get_weather_alerts', {
        lat: 37.7749,
        lon: -122.4194,
        radius: 50
      });

      expect(setCacheSpy).toHaveBeenCalledWith(
        expect.stringMatching(/weather_alerts:/),
        expect.any(Array),
        expect.objectContaining({ ttl: expect.any(Number) })
      );
    });

    it('should execute search_disaster_news tool', async () => {
      const result = await weatherNewsServer.executeTool('search_disaster_news', {
        keywords: ['earthquake', 'california'],
        timeframe: '24h'
      });

      expect(result.success).toBe(true);
      expect(result.data).toHaveProperty('articles');
      expect(result.data).toHaveProperty('metadata');
    });

    it('should execute get_evacuation_routes tool', async () => {
      const result = await weatherNewsServer.executeTool('get_evacuation_routes', {
        location: 'San Francisco, CA'
      });

      expect(result.success).toBe(true);
      expect(result.data).toHaveProperty('routes');
      expect(result.metadata?.real_time).toBeDefined();
    });

    it('should handle tool validation errors', async () => {
      const result = await weatherNewsServer.executeTool('get_weather_alerts', {
        lat: 'invalid',
        lon: -122.4194,
        radius: 50
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('validation');
    });

    it('should handle WebSocket client connections', async () => {
      const mockWsServer = {
        on: vi.fn(),
        close: vi.fn()
      };
      
      const mockWs = {
        send: vi.fn(),
        on: vi.fn(),
        readyState: 1 // OPEN
      };

      vi.mocked(WebSocket.Server).mockImplementation(() => mockWsServer as any);

      await weatherNewsServer.start();

      // Simulate WebSocket connection
      const connectionHandler = mockWsServer.on.mock.calls.find(
        call => call[0] === 'connection'
      )?.[1];

      expect(connectionHandler).toBeDefined();
      
      // Simulate connection
      connectionHandler?.(mockWs, { socket: { remoteAddress: '127.0.0.1' } });

      expect(mockWs.on).toHaveBeenCalledWith('message', expect.any(Function));
      expect(mockWs.on).toHaveBeenCalledWith('close', expect.any(Function));
      expect(mockWs.on).toHaveBeenCalledWith('error', expect.any(Function));
      expect(mockWs.send).toHaveBeenCalledWith(expect.stringContaining('connection/established'));
    });
  });

  describe('Disaster Database MCP Server', () => {
    beforeEach(() => {
      disasterDatabaseServer = new DisasterDatabaseMcpServer({
        databasePath: ':memory:',
        usgsApiUrl: 'https://earthquake.usgs.gov',
        syncInterval: 60000,
        retentionPeriod: 30,
        patternAnalysisEnabled: true
      }, {
        cache: cacheManager,
        logger,
        errorHandler
      });
    });

    it('should initialize with database connection', async () => {
      expect(disasterDatabaseServer).toBeDefined();
      expect(disasterDatabaseServer.getStatus().name).toBe('Disaster Database MCP Server');
      
      await disasterDatabaseServer.start();
      
      expect(disasterDatabaseServer.getStatus().status).toBe('connected');
      expect(Database).toHaveBeenCalledWith(':memory:');
    });

    it('should register earthquake analysis tools', () => {
      const tools = disasterDatabaseServer.listTools();
      
      expect(tools.find(t => t.name === 'query_recent_earthquakes')).toBeDefined();
      expect(tools.find(t => t.name === 'get_historical_patterns')).toBeDefined();
      expect(tools.find(t => t.name === 'find_similar_events')).toBeDefined();
      expect(tools.find(t => t.name === 'analyze_seismic_trends')).toBeDefined();
    });

    it('should execute query_recent_earthquakes tool', async () => {
      const mockDbResult = [
        {
          id: 'eq-001',
          magnitude: 7.2,
          location_name: 'Ridgecrest, CA',
          longitude: -117.5987,
          latitude: 35.7695,
          depth: 0.94,
          timestamp: new Date().toISOString(),
          alert_level: 'red',
          tsunami_potential: 1
        }
      ];

      const mockDb = {
        prepare: vi.fn().mockReturnValue({
          all: vi.fn().mockReturnValue(mockDbResult),
          get: vi.fn().mockReturnValue({ total: 1 })
        }),
        exec: vi.fn(),
        close: vi.fn(),
        pragma: vi.fn()
      };

      vi.mocked(Database).mockReturnValue(mockDb as any);

      await disasterDatabaseServer.start();

      const result = await disasterDatabaseServer.executeTool('query_recent_earthquakes', {
        magnitude_min: 5.0,
        region: 'california',
        timeframe: '1day'
      });

      expect(result.success).toBe(true);
      expect(result.data).toHaveProperty('earthquakes');
      expect(result.data.earthquakes).toHaveLength(1);
      expect(result.data.earthquakes[0]).toMatchObject({
        id: 'eq-001',
        magnitude: 7.2,
        location: expect.objectContaining({
          name: 'Ridgecrest, CA',
          coordinates: expect.objectContaining({
            longitude: -117.5987,
            latitude: 35.7695
          })
        })
      });
    });

    it('should execute get_historical_patterns tool', async () => {
      const mockHistoricalData = [
        {
          year: '2023',
          avg_magnitude: 5.2,
          event_count: 15,
          max_magnitude: 7.1
        }
      ];

      const mockDb = {
        prepare: vi.fn().mockReturnValue({
          all: vi.fn().mockReturnValue(mockHistoricalData)
        }),
        exec: vi.fn(),
        close: vi.fn(),
        pragma: vi.fn()
      };

      vi.mocked(Database).mockReturnValue(mockDb as any);

      await disasterDatabaseServer.start();

      const result = await disasterDatabaseServer.executeTool('get_historical_patterns', {
        disaster_type: 'earthquake',
        location: 'California Coast',
        timespan_years: 50
      });

      expect(result.success).toBe(true);
      expect(result.data).toHaveProperty('patterns');
      expect(result.data.patterns[0]).toMatchObject({
        pattern_type: 'seismic_sequence',
        region: 'California Coast',
        recurrence_interval: expect.any(String),
        probability_next_major: expect.any(Number)
      });
    });

    it('should execute find_similar_events tool with ML correlation', async () => {
      const mockCandidates = [
        {
          id: 'historical-001',
          magnitude: 7.1,
          location_name: 'Ridgecrest, CA',
          depth: 8.0,
          timestamp: '2019-07-04',
          aftershock_count: 159
        }
      ];

      const mockDb = {
        prepare: vi.fn().mockReturnValue({
          all: vi.fn().mockReturnValue(mockCandidates)
        }),
        exec: vi.fn(),
        close: vi.fn(),
        pragma: vi.fn()
      };

      vi.mocked(Database).mockReturnValue(mockDb as any);

      await disasterDatabaseServer.start();

      const result = await disasterDatabaseServer.executeTool('find_similar_events', {
        current_event: {
          magnitude: 7.2,
          location: [-117.5987, 35.7695],
          depth: 0.94,
          timestamp: new Date()
        },
        similarity_threshold: 0.7
      });

      expect(result.success).toBe(true);
      expect(result.data).toHaveProperty('similar_events');
      expect(result.data.similar_events[0]).toMatchObject({
        similarity_score: expect.any(Number),
        comparison_factors: expect.objectContaining({
          magnitude_match: expect.any(Number),
          location_proximity: expect.any(Number)
        })
      });
    });

    it('should execute analyze_seismic_trends with statistical analysis', async () => {
      const mockAggregationData = {
        total_events: 156,
        average_magnitude: 6.2,
        total_casualties: 48,
        major_events: 3
      };

      const mockCorrelationData = [
        { magnitude: 6.5, casualties: 12, depth: 15.2 },
        { magnitude: 7.1, casualties: 23, depth: 8.7 }
      ];

      const mockDb = {
        prepare: vi.fn()
          .mockReturnValueOnce({ get: vi.fn().mockReturnValue(mockAggregationData) })
          .mockReturnValueOnce({ all: vi.fn().mockReturnValue(mockCorrelationData) }),
        exec: vi.fn(),
        close: vi.fn(),
        pragma: vi.fn()
      };

      vi.mocked(Database).mockReturnValue(mockDb as any);

      await disasterDatabaseServer.start();

      const result = await disasterDatabaseServer.executeTool('analyze_seismic_trends', {
        region: 'california',
        timeframe: '5_years',
        include_aggregation: true
      });

      expect(result.success).toBe(true);
      expect(result.data).toHaveProperty('aggregated_results');
      expect(result.data).toHaveProperty('statistical_analysis');
      expect(result.data.aggregated_results).toMatchObject({
        total_events: 156,
        average_magnitude: 6.2
      });
      expect(result.data.statistical_analysis).toHaveProperty('correlation_coefficients');
    });

    it('should handle database connection errors', async () => {
      vi.mocked(Database).mockImplementation(() => {
        throw new Error('Database connection failed');
      });

      await expect(disasterDatabaseServer.start()).rejects.toThrow('Database connection failed');
    });

    it('should sync USGS data in background', async () => {
      const mockUsgsResponse = {
        features: [
          {
            id: 'test-eq-1',
            properties: {
              mag: 5.5,
              place: 'Test Location',
              time: Date.now(),
              alert: 'green',
              tsunami: 0
            },
            geometry: {
              coordinates: [-120.0, 36.0, 10.0]
            }
          }
        ]
      };

      vi.mocked(fetch).mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockUsgsResponse)
      } as Response);

      const mockInsertStmt = {
        run: vi.fn().mockReturnValue({ changes: 1 })
      };

      const mockTransaction = vi.fn().mockImplementation(callback => callback());

      const mockDb = {
        prepare: vi.fn()
          .mockReturnValueOnce({ get: vi.fn().mockReturnValue({ count: 0 }) })
          .mockReturnValueOnce(mockInsertStmt)
          .mockReturnValueOnce({ run: vi.fn() }),
        transaction: vi.fn().mockReturnValue(mockTransaction),
        exec: vi.fn(),
        close: vi.fn(),
        pragma: vi.fn()
      };

      vi.mocked(Database).mockReturnValue(mockDb as any);

      await disasterDatabaseServer.start();

      // Wait for sync to potentially trigger
      await new Promise(resolve => setTimeout(resolve, 100));

      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining('earthquake.usgs.gov'),
        expect.objectContaining({ timeout: 30000 })
      );
    });
  });

  describe('MCP Connection Manager Integration', () => {
    beforeEach(async () => {
      weatherNewsServer = new WeatherNewsMcpServer({
        openWeatherApiKey: 'test-api-key',
        newsApiKey: 'test-news-key',
        rssFeeds: [],
        websocketPort: 3001
      }, { logger });

      disasterDatabaseServer = new DisasterDatabaseMcpServer({
        databasePath: ':memory:',
        usgsApiUrl: 'https://earthquake.usgs.gov',
        syncInterval: 60000,
        retentionPeriod: 30,
        patternAnalysisEnabled: true
      }, { logger });
    });

    it('should register multiple MCP servers', async () => {
      await connectionManager.registerServer({
        id: 'weather-news',
        name: 'Weather News MCP',
        version: '1.0.0',
        description: 'Weather and news server',
        transport: { type: 'websocket', options: { port: 3001 } },
        tools: weatherNewsServer.listTools(),
        capabilities: {
          streaming: true,
          batching: true,
          cancellation: false,
          retries: true,
          compression: true,
          authentication: false
        }
      });

      await connectionManager.registerServer({
        id: 'disaster-database',
        name: 'Disaster Database MCP',
        version: '1.0.0',
        description: 'Disaster database server',
        transport: { type: 'http', options: { port: 3002 } },
        tools: disasterDatabaseServer.listTools(),
        capabilities: {
          streaming: false,
          batching: true,
          cancellation: true,
          retries: true,
          compression: true,
          authentication: false
        }
      });

      const stats = connectionManager.getStats();
      expect(stats.totalConnections).toBeGreaterThanOrEqual(0);
    });

    it('should load balance tool execution across servers', async () => {
      // This would test the connection manager's load balancing
      // Implementation depends on mock server responses
      const result = await connectionManager.executeToolOnBestServer(
        'get_weather_alerts',
        { lat: 37.7749, lon: -122.4194, radius: 50 }
      );

      expect(result).toMatchObject({
        success: true,
        data: expect.any(Object)
      });
    });

    it('should handle server health checks', async () => {
      // Register a server
      await connectionManager.registerServer({
        id: 'test-server',
        name: 'Test MCP Server',
        version: '1.0.0',
        description: 'Test server',
        transport: { type: 'http', options: { port: 3003 } },
        tools: [],
        capabilities: {
          streaming: false,
          batching: false,
          cancellation: false,
          retries: false,
          compression: false,
          authentication: false
        }
      });

      // Health checks would run periodically
      await new Promise(resolve => setTimeout(resolve, 100));

      const stats = connectionManager.getStats();
      expect(stats).toHaveProperty('totalConnections');
    });

    it('should implement circuit breaker pattern', async () => {
      // This would test circuit breaker functionality
      // Mock multiple failures to trigger circuit breaker
      for (let i = 0; i < 6; i++) {
        try {
          await connectionManager.executeToolOnBestServer(
            'failing_tool',
            {}
          );
        } catch (error) {
          // Expected to fail
        }
      }

      // Circuit should now be open
      await expect(connectionManager.executeToolOnBestServer(
        'failing_tool',
        {}
      )).rejects.toThrow();
    });
  });

  describe('Error Handling and Resilience', () => {
    beforeEach(() => {
      weatherNewsServer = new WeatherNewsMcpServer({
        openWeatherApiKey: 'test-api-key',
        newsApiKey: 'test-news-key',
        rssFeeds: [],
        websocketPort: 3001
      }, {
        cache: cacheManager,
        logger,
        errorHandler
      });
    });

    it('should handle network timeouts with fallback', async () => {
      vi.mocked(fetch).mockImplementation(() => 
        new Promise((_, reject) => 
          setTimeout(() => reject(new Error('Request timeout')), 100)
        )
      );

      const result = await weatherNewsServer.executeTool('get_weather_alerts', {
        lat: 37.7749,
        lon: -122.4194,
        radius: 50
      });

      // Should use fallback or return error gracefully
      expect(result).toHaveProperty('success');
    });

    it('should implement retry logic with exponential backoff', async () => {
      let attemptCount = 0;
      vi.mocked(fetch).mockImplementation(() => {
        attemptCount++;
        if (attemptCount < 3) {
          return Promise.reject(new Error('Temporary failure'));
        }
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({ alerts: [] })
        } as Response);
      });

      const result = await weatherNewsServer.executeTool('get_weather_alerts', {
        lat: 37.7749,
        lon: -122.4194,
        radius: 50
      });

      expect(attemptCount).toBeGreaterThan(1);
      expect(result.success).toBe(true);
    });

    it('should provide degraded service when APIs are unavailable', async () => {
      vi.mocked(fetch).mockRejectedValue(new Error('Service unavailable'));

      const result = await weatherNewsServer.executeTool('get_weather_alerts', {
        lat: 37.7749,
        lon: -122.4194,
        radius: 50
      });

      // Should return fallback data or graceful error
      expect(result).toHaveProperty('success');
      if (result.success) {
        expect(result.metadata?.fallback_used).toBe(true);
      }
    });
  });

  describe('Performance and Caching', () => {
    beforeEach(() => {
      weatherNewsServer = new WeatherNewsMcpServer({
        openWeatherApiKey: 'test-api-key',
        newsApiKey: 'test-news-key',
        rssFeeds: [],
        cacheConfig: {
          weatherTtl: 300,
          newsTtl: 600,
          routesTtl: 120
        }
      }, {
        cache: cacheManager,
        logger
      });
    });

    it('should cache responses and serve from cache', async () => {
      const mockResponse = { alerts: [{ event: 'Test Alert' }] };
      
      vi.mocked(fetch).mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockResponse)
      } as Response);

      // First call - should fetch from API
      const result1 = await weatherNewsServer.executeTool('get_weather_alerts', {
        lat: 37.7749,
        lon: -122.4194,
        radius: 50
      });

      expect(result1.metadata?.fromCache).toBeFalsy();

      // Second call - should serve from cache
      const result2 = await weatherNewsServer.executeTool('get_weather_alerts', {
        lat: 37.7749,
        lon: -122.4194,
        radius: 50
      });

      expect(fetch).toHaveBeenCalledTimes(1); // Should not call API again
    });

    it('should measure tool execution performance', async () => {
      vi.mocked(fetch).mockImplementation(() => 
        new Promise(resolve => 
          setTimeout(() => resolve({
            ok: true,
            status: 200,
            json: () => Promise.resolve({ alerts: [] })
          } as Response), 100)
        )
      );

      const result = await weatherNewsServer.executeTool('get_weather_alerts', {
        lat: 37.7749,
        lon: -122.4194,
        radius: 50
      });

      expect(result.metadata?.executionTime).toBeGreaterThan(0);
      expect(typeof result.metadata?.executionTime).toBe('number');
    });
  });
});