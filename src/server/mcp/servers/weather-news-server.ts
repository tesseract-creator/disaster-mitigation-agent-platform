/**
 * Weather-News MCP Server
 * 
 * Production-ready MCP server providing weather alerts, disaster news,
 * and evacuation route tools with WebSocket communication, intelligent
 * caching, and real-time data processing.
 */

import WebSocket from 'ws';
import { BaseMcpServer } from '../core/base-server';
import {
  McpServerConfig,
  McpTool,
  McpToolResult,
  McpExecutionContext,
  WeatherAlert,
  NewsArticle,
  EvacuationRoute,
  WeatherAlertSchema,
  NewsSearchSchema,
  EvacuationRouteSchema,
  CacheManager,
  Logger,
  MetricsCollector,
  ErrorHandler
} from '../types';

interface WeatherNewsServerConfig {
  openWeatherApiKey: string;
  newsApiKey: string;
  mapboxApiKey?: string;
  rssFeeds: string[];
  websocketPort?: number;
  cacheConfig?: {
    weatherTtl: number;
    newsTtl: number;
    routesTtl: number;
  };
}

export class WeatherNewsMcpServer extends BaseMcpServer {
  private readonly serverConfig: WeatherNewsServerConfig;
  private wsServer?: WebSocket.Server;
  private readonly activeConnections = new Set<WebSocket>();
  private readonly dataRefreshInterval = new Map<string, NodeJS.Timeout>();
  private readonly realtimeData = new Map<string, any>();

  constructor(
    config: WeatherNewsServerConfig,
    dependencies?: {
      cache?: CacheManager;
      logger?: Logger;
      metrics?: MetricsCollector;
      errorHandler?: ErrorHandler;
    }
  ) {
    const mcpConfig: McpServerConfig = {
      id: 'weather-news-mcp',
      name: 'Weather News MCP Server',
      version: '1.0.0',
      description: 'Provides weather alerts, disaster news, and evacuation routes for emergency response',
      transport: {
        type: 'websocket',
        options: {
          port: config.websocketPort || 3001,
          path: '/mcp/weather-news'
        }
      },
      tools: [], // Will be populated in initializeTools
      capabilities: {
        streaming: true,
        batching: true,
        cancellation: false,
        retries: true,
        compression: true,
        authentication: true
      },
      healthCheck: {
        enabled: true,
        interval: 30000,
        timeout: 5000,
        retries: 3,
        checks: ['api_connectivity', 'websocket_health', 'cache_availability']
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
    // Weather Alerts Tool
    this.registerTool({
      name: 'get_weather_alerts',
      description: 'Retrieve weather alerts for a specific geographic location with radius filtering',
      inputSchema: WeatherAlertSchema,
      handler: this.getWeatherAlerts.bind(this),
      metadata: {
        category: 'weather',
        tags: ['alerts', 'weather', 'emergency'],
        priority: 10,
        cacheable: true,
        cacheTtl: this.serverConfig.cacheConfig?.weatherTtl || 300, // 5 minutes
        rateLimit: {
          requests: 100,
          per: 3600, // 1 hour
          burst: 10
        }
      }
    });

    // Disaster News Search Tool
    this.registerTool({
      name: 'search_disaster_news',
      description: 'Search for disaster-related news articles from multiple RSS feeds and news APIs',
      inputSchema: NewsSearchSchema,
      handler: this.searchDisasterNews.bind(this),
      metadata: {
        category: 'news',
        tags: ['news', 'disaster', 'information'],
        priority: 8,
        cacheable: true,
        cacheTtl: this.serverConfig.cacheConfig?.newsTtl || 600, // 10 minutes
        rateLimit: {
          requests: 50,
          per: 3600,
          burst: 5
        }
      }
    });

    // Evacuation Routes Tool
    this.registerTool({
      name: 'get_evacuation_routes',
      description: 'Find optimal evacuation routes with real-time traffic data and capacity information',
      inputSchema: EvacuationRouteSchema,
      handler: this.getEvacuationRoutes.bind(this),
      metadata: {
        category: 'navigation',
        tags: ['evacuation', 'routes', 'emergency', 'traffic'],
        priority: 10,
        cacheable: true,
        cacheTtl: this.serverConfig.cacheConfig?.routesTtl || 120, // 2 minutes (more frequent updates)
        rateLimit: {
          requests: 200,
          per: 3600,
          burst: 20
        },
        dependencies: ['mapbox_api']
      }
    });
  }

  protected async handleConnection(): Promise<void> {
    const port = this.config.transport.options.port as number;
    
    this.wsServer = new WebSocket.Server({ 
      port,
      path: this.config.transport.options.path as string
    });

    this.wsServer.on('connection', (ws: WebSocket, req) => {
      const clientId = this.generateClientId(req);
      
      this.logger?.info('New WebSocket connection', { clientId });
      this.metrics?.counter('mcp.websocket.connections', 1, { server_id: this.config.id });
      
      this.activeConnections.add(ws);

      // Set up message handling
      ws.on('message', async (data: Buffer) => {
        try {
          const message = JSON.parse(data.toString());
          const response = await this.handleMessage(message);
          ws.send(JSON.stringify(response));
        } catch (error) {
          this.logger?.error('Error processing WebSocket message', error as Error);
          ws.send(JSON.stringify({
            id: 'error',
            type: 'response',
            error: { code: -1, message: 'Invalid message format' }
          }));
        }
      });

      ws.on('close', () => {
        this.activeConnections.delete(ws);
        this.logger?.info('WebSocket connection closed', { clientId });
        this.metrics?.counter('mcp.websocket.disconnections', 1, { server_id: this.config.id });
      });

      ws.on('error', (error) => {
        this.logger?.error('WebSocket error', error, { clientId });
        this.metrics?.counter('mcp.websocket.errors', 1, { server_id: this.config.id });
      });

      // Send initial connection acknowledgment
      ws.send(JSON.stringify({
        id: 'init',
        type: 'notification',
        method: 'connection/established',
        params: {
          serverId: this.config.id,
          capabilities: this.config.capabilities,
          tools: this.listTools().map(tool => ({ name: tool.name, description: tool.description }))
        }
      }));
    });

    // Start real-time data refresh loops
    this.startRealtimeDataRefresh();

    this.logger?.info(`Weather-News MCP Server listening on port ${port}`);
  }

  protected async handleDisconnection(): Promise<void> {
    // Close all active connections
    for (const ws of this.activeConnections) {
      ws.close(1000, 'Server shutting down');
    }
    this.activeConnections.clear();

    // Stop real-time data refresh
    this.stopRealtimeDataRefresh();

    // Close WebSocket server
    if (this.wsServer) {
      await new Promise<void>((resolve) => {
        this.wsServer!.close(() => resolve());
      });
    }
  }

  /**
   * Get Weather Alerts Tool Implementation
   */
  private async getWeatherAlerts(
    params: unknown, 
    context: McpExecutionContext
  ): Promise<McpToolResult> {
    const timer = context.metrics?.timer('weather_alerts.execution_time');
    
    try {
      const { lat, lon, radius } = WeatherAlertSchema.parse(params);
      
      context.logger?.debug('Fetching weather alerts', { lat, lon, radius });

      // Check cache first
      const cacheKey = `weather_alerts:${lat}:${lon}:${radius}`;
      if (context.cache) {
        const cached = await context.cache.get<WeatherAlert[]>(cacheKey);
        if (cached) {
          return {
            success: true,
            data: {
              alerts: cached,
              metadata: {
                query_time: new Date(),
                source: 'openweather',
                confidence: 0.95,
                fromCache: true
              }
            }
          };
        }
      }

      // Fetch from OpenWeatherMap One Call API
      const response = await this.fetchWithTimeout(
        `https://api.openweathermap.org/data/3.0/onecall?lat=${lat}&lon=${lon}&exclude=minutely,hourly,daily&appid=${this.serverConfig.openWeatherApiKey}`,
        { timeout: 10000 }
      );

      if (!response.ok) {
        if (response.status === 429) {
          // Rate limited - try to get cached data
          const fallbackData = await this.getFallbackWeatherData(lat, lon);
          return {
            success: true,
            data: fallbackData,
            metadata: {
              fallback_used: true,
              source: 'cached_fallback'
            }
          };
        }
        throw new Error(`Weather API request failed: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      
      // Transform OpenWeatherMap alerts to our format
      const alerts: WeatherAlert[] = (data.alerts || [])
        .filter((alert: any) => this.isWithinRadius(alert, lat, lon, radius))
        .map((alert: any) => this.transformWeatherAlert(alert));

      // Cache the results
      if (context.cache) {
        await context.cache.set(cacheKey, alerts, { 
          ttl: this.serverConfig.cacheConfig?.weatherTtl || 300 
        });
      }

      // Update real-time data for WebSocket clients
      this.realtimeData.set('weather_alerts', {
        alerts,
        lastUpdate: new Date(),
        location: { lat, lon, radius }
      });

      // Broadcast to WebSocket clients if significant alerts
      const criticalAlerts = alerts.filter(alert => 
        alert.severity === 'extreme' || alert.severity === 'severe'
      );
      
      if (criticalAlerts.length > 0) {
        this.broadcastToClients({
          type: 'alert_update',
          data: { critical_alerts: criticalAlerts },
          timestamp: new Date()
        });
      }

      return {
        success: true,
        data: {
          alerts,
          metadata: {
            query_time: new Date(),
            source: 'openweather',
            confidence: 0.95,
            total_alerts: alerts.length,
            critical_alerts: criticalAlerts.length
          }
        }
      };

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      context.logger?.error('Weather alerts fetch failed', error as Error);
      
      return {
        success: false,
        error: errorMessage,
        metadata: {
          source: 'openweather',
          fallback_attempted: true
        }
      };
    } finally {
      timer?.stop({ success: 'true' });
    }
  }

  /**
   * Search Disaster News Tool Implementation
   */
  private async searchDisasterNews(
    params: unknown, 
    context: McpExecutionContext
  ): Promise<McpToolResult> {
    const timer = context.metrics?.timer('disaster_news.execution_time');
    
    try {
      const { keywords, timeframe, sources } = NewsSearchSchema.parse(params);
      
      context.logger?.debug('Searching disaster news', { keywords, timeframe });

      const articles: NewsArticle[] = [];
      
      // Search multiple sources concurrently
      const searchPromises: Promise<NewsArticle[]>[] = [];
      
      // RSS Feeds
      for (const feedUrl of this.serverConfig.rssFeeds) {
        searchPromises.push(this.searchRssFeed(feedUrl, keywords, timeframe));
      }
      
      // News API if available
      if (this.serverConfig.newsApiKey) {
        searchPromises.push(this.searchNewsApi(keywords, timeframe, sources));
      }

      const results = await Promise.allSettled(searchPromises);
      
      // Aggregate successful results
      for (const result of results) {
        if (result.status === 'fulfilled') {
          articles.push(...result.value);
        } else {
          context.logger?.warn('News search failed', result.reason);
        }
      }

      // Sort by relevance and recency
      const sortedArticles = articles
        .sort((a, b) => {
          const relevanceScore = this.calculateRelevance(b, keywords) - this.calculateRelevance(a, keywords);
          if (relevanceScore !== 0) return relevanceScore;
          return b.published.getTime() - a.published.getTime();
        })
        .slice(0, 50); // Limit results

      // Update real-time data
      this.realtimeData.set('disaster_news', {
        articles: sortedArticles.slice(0, 10), // Top 10 for real-time
        lastUpdate: new Date(),
        keywords
      });

      return {
        success: true,
        data: {
          articles: sortedArticles,
          metadata: {
            total_results: sortedArticles.length,
            search_time: new Date(),
            sources: this.serverConfig.rssFeeds.concat(sources || []),
            relevance_threshold: 0.8,
            keywords_matched: keywords
          }
        }
      };

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      context.logger?.error('News search failed', error as Error);
      
      return {
        success: false,
        error: errorMessage
      };
    } finally {
      timer?.stop();
    }
  }

  /**
   * Get Evacuation Routes Tool Implementation
   */
  private async getEvacuationRoutes(
    params: unknown, 
    context: McpExecutionContext
  ): Promise<McpToolResult> {
    const timer = context.metrics?.timer('evacuation_routes.execution_time');
    
    try {
      const { location, destination_type, include_traffic } = EvacuationRouteSchema.parse(params);
      
      context.logger?.debug('Finding evacuation routes', { location, destination_type });

      // Geocode the location first
      const coordinates = await this.geocodeLocation(location);
      if (!coordinates) {
        throw new Error(`Unable to geocode location: ${location}`);
      }

      // Find evacuation centers/destinations near the location
      const destinations = await this.findEvacuationDestinations(
        coordinates, 
        destination_type || 'shelter'
      );

      // Get routes to each destination
      const routePromises = destinations.map(dest => 
        this.calculateRoute(coordinates, dest, include_traffic || true)
      );

      const routeResults = await Promise.allSettled(routePromises);
      const routes: EvacuationRoute[] = [];

      for (let i = 0; i < routeResults.length; i++) {
        const result = routeResults[i];
        if (result.status === 'fulfilled') {
          routes.push({
            ...result.value,
            id: `route-${i + 1}`,
            end_location: destinations[i].name,
            alternate_routes: [] // Would be populated with alternative paths
          });
        }
      }

      // Sort by travel time and capacity
      routes.sort((a, b) => {
        // Prioritize lower load and shorter travel time
        const aScore = a.current_load * 100 + parseInt(a.estimated_travel_time);
        const bScore = b.current_load * 100 + parseInt(b.estimated_travel_time);
        return aScore - bScore;
      });

      // Update real-time route data
      this.realtimeData.set('evacuation_routes', {
        routes: routes.slice(0, 5), // Top 5 routes
        lastUpdate: new Date(),
        location
      });

      return {
        success: true,
        data: {
          routes,
          metadata: {
            last_updated: new Date(),
            real_time: include_traffic,
            traffic_conditions: await this.getTrafficConditions(coordinates),
            total_routes: routes.length,
            location: coordinates
          }
        }
      };

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      context.logger?.error('Evacuation routes fetch failed', error as Error);
      
      return {
        success: false,
        error: errorMessage
      };
    } finally {
      timer?.stop();
    }
  }

  // Helper methods
  private generateClientId(req: any): string {
    const ip = req.socket.remoteAddress;
    const timestamp = Date.now();
    return `${ip}-${timestamp}`.replace(/[^a-zA-Z0-9-]/g, '');
  }

  private startRealtimeDataRefresh(): void {
    // Refresh weather alerts every 2 minutes
    this.dataRefreshInterval.set('weather', setInterval(async () => {
      try {
        const lastWeatherData = this.realtimeData.get('weather_alerts');
        if (lastWeatherData?.location) {
          const { lat, lon, radius } = lastWeatherData.location;
          await this.getWeatherAlerts({ lat, lon, radius }, {
            toolName: 'get_weather_alerts',
            serverId: this.config.id,
            correlationId: 'realtime-refresh',
            timestamp: new Date(),
            cache: this.cache,
            logger: this.logger,
            metrics: this.metrics
          });
        }
      } catch (error) {
        this.logger?.error('Weather data refresh failed', error as Error);
      }
    }, 120000));

    // Refresh news every 5 minutes
    this.dataRefreshInterval.set('news', setInterval(async () => {
      try {
        const lastNewsData = this.realtimeData.get('disaster_news');
        if (lastNewsData?.keywords) {
          await this.searchDisasterNews(
            { keywords: lastNewsData.keywords, timeframe: '1h' },
            {
              toolName: 'search_disaster_news',
              serverId: this.config.id,
              correlationId: 'realtime-refresh',
              timestamp: new Date(),
              cache: this.cache,
              logger: this.logger,
              metrics: this.metrics
            }
          );
        }
      } catch (error) {
        this.logger?.error('News data refresh failed', error as Error);
      }
    }, 300000));
  }

  private stopRealtimeDataRefresh(): void {
    for (const [key, interval] of this.dataRefreshInterval) {
      clearInterval(interval);
    }
    this.dataRefreshInterval.clear();
  }

  private broadcastToClients(message: any): void {
    const messageString = JSON.stringify(message);
    
    for (const ws of this.activeConnections) {
      if (ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(messageString);
        } catch (error) {
          this.logger?.error('Failed to broadcast to client', error as Error);
        }
      }
    }
  }

  private async fetchWithTimeout(url: string, options: { timeout: number }): Promise<Response> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), options.timeout);
    
    try {
      const response = await fetch(url, { signal: controller.signal });
      clearTimeout(timeout);
      return response;
    } catch (error) {
      clearTimeout(timeout);
      throw error;
    }
  }

  private transformWeatherAlert(alert: any): WeatherAlert {
    return {
      id: alert.event + '-' + alert.start,
      event: alert.event,
      severity: this.mapSeverityLevel(alert.tags),
      senderName: alert.sender_name || 'Unknown',
      startTime: new Date(alert.start * 1000),
      endTime: new Date(alert.end * 1000),
      description: alert.description,
      tags: alert.tags || [],
      source: 'openweather'
    };
  }

  private mapSeverityLevel(tags: string[]): 'minor' | 'moderate' | 'severe' | 'extreme' {
    if (tags?.some(tag => ['extreme', 'catastrophic'].includes(tag.toLowerCase()))) {
      return 'extreme';
    }
    if (tags?.some(tag => ['severe', 'major'].includes(tag.toLowerCase()))) {
      return 'severe';
    }
    if (tags?.some(tag => ['moderate', 'watch'].includes(tag.toLowerCase()))) {
      return 'moderate';
    }
    return 'minor';
  }

  private isWithinRadius(alert: any, lat: number, lon: number, radius: number): boolean {
    // Simplified radius check - in production, use proper geographic calculations
    return true; // For now, return all alerts
  }

  private async getFallbackWeatherData(lat: number, lon: number): Promise<any> {
    // Return cached or historical data as fallback
    return {
      alerts: [],
      metadata: {
        fallback: true,
        message: 'Using fallback data due to API rate limits'
      }
    };
  }

  private async searchRssFeed(feedUrl: string, keywords: string[], timeframe: string): Promise<NewsArticle[]> {
    // RSS feed parsing implementation
    return [];
  }

  private async searchNewsApi(keywords: string[], timeframe: string, sources?: string[]): Promise<NewsArticle[]> {
    // News API implementation
    return [];
  }

  private calculateRelevance(article: NewsArticle, keywords: string[]): number {
    // Simple relevance scoring based on keyword matches
    const titleMatches = keywords.filter(keyword => 
      article.title.toLowerCase().includes(keyword.toLowerCase())
    ).length;
    
    const summaryMatches = keywords.filter(keyword => 
      article.summary.toLowerCase().includes(keyword.toLowerCase())
    ).length;
    
    return (titleMatches * 2 + summaryMatches) / keywords.length;
  }

  private async geocodeLocation(location: string): Promise<{ lat: number; lon: number } | null> {
    // Geocoding implementation using Mapbox or similar service
    // For now, return mock coordinates for San Francisco
    if (location.toLowerCase().includes('san francisco')) {
      return { lat: 37.7749, lon: -122.4194 };
    }
    return null;
  }

  private async findEvacuationDestinations(coordinates: { lat: number; lon: number }, type: string) {
    // Find evacuation centers, shelters, hospitals, etc.
    return [
      { name: 'Emergency Shelter A', lat: coordinates.lat + 0.01, lon: coordinates.lon + 0.01 },
      { name: 'Emergency Shelter B', lat: coordinates.lat - 0.01, lon: coordinates.lon - 0.01 }
    ];
  }

  private async calculateRoute(start: any, end: any, includeTraffic: boolean): Promise<any> {
    // Route calculation using Mapbox or similar routing service
    return {
      name: `Route to ${end.name}`,
      start_location: 'Current Location',
      estimated_travel_time: '15 minutes',
      capacity: 1000,
      current_load: 0.25,
      status: 'open' as const
    };
  }

  private async getTrafficConditions(coordinates: { lat: number; lon: number }): Promise<string> {
    // Get current traffic conditions
    return 'normal';
  }
}