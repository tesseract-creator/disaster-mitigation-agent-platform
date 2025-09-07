/**
 * MCP Integration Tests
 * 
 * Tests Weather-News MCP tool execution, Disaster Database MCP query operations,
 * tool error handling and fallback behavior, data formatting and validation.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { McpClient } from '../mcp/client';
import { WeatherNewsMcpServer } from '../mcp/servers/weather-news';
import { DisasterDatabaseMcpServer } from '../mcp/servers/disaster-database';
import { McpToolRegistry } from '../mcp/tool-registry';
import { McpErrorHandler } from '../mcp/error-handler';
import { DataValidator } from '../utils/data-validator';

// Mock MCP server responses
const mockWeatherNewsResponses = {
  get_weather_alerts: {
    success: true,
    data: {
      alerts: [
        {
          id: 'alert-001',
          event: 'Tsunami Warning',
          severity: 'extreme',
          area: 'Northern California Coast',
          start: '2024-01-15T08:00:00Z',
          end: '2024-01-16T08:00:00Z',
          description: 'Tsunami warning issued for coastal areas',
          source: 'NWS'
        }
      ],
      metadata: {
        query_time: new Date(),
        source: 'openweather',
        confidence: 0.95
      }
    }
  },
  search_disaster_news: {
    success: true,
    data: {
      articles: [
        {
          title: 'Major Earthquake Strikes California Coast',
          url: 'https://news.example.com/earthquake-california',
          source: 'Reuters',
          published: '2024-01-15T07:30:00Z',
          summary: 'A 7.2 magnitude earthquake struck the California coast...',
          keywords: ['earthquake', 'california', 'tsunami', 'evacuation']
        },
        {
          title: 'Tsunami Warning Issued Following Major Quake',
          url: 'https://news.example.com/tsunami-warning',
          source: 'AP News',
          published: '2024-01-15T08:15:00Z',
          summary: 'Authorities have issued a tsunami warning...',
          keywords: ['tsunami', 'warning', 'california', 'coast']
        }
      ],
      metadata: {
        total_results: 2,
        search_time: new Date(),
        sources: ['reuters', 'ap_news'],
        relevance_threshold: 0.8
      }
    }
  },
  get_evacuation_routes: {
    success: true,
    data: {
      routes: [
        {
          id: 'route-001',
          name: 'Highway 101 North',
          start_location: 'San Francisco Bay Area',
          end_location: 'Inland Evacuation Centers',
          estimated_travel_time: '45 minutes',
          capacity: 50000,
          current_load: 0.15,
          status: 'open',
          alternate_routes: ['route-002', 'route-003']
        },
        {
          id: 'route-002', 
          name: 'Interstate 580 East',
          start_location: 'Oakland Area',
          end_location: 'Central Valley',
          estimated_travel_time: '60 minutes',
          capacity: 75000,
          current_load: 0.08,
          status: 'open',
          alternate_routes: ['route-001', 'route-004']
        }
      ],
      metadata: {
        last_updated: new Date(),
        real_time: true,
        traffic_conditions: 'normal'
      }
    }
  }
};

const mockDisasterDatabaseResponses = {
  query_recent_earthquakes: {
    success: true,
    data: {
      earthquakes: [
        {
          id: 'eq-001',
          magnitude: 7.2,
          location: {
            name: 'Ridgecrest, CA',
            coordinates: [-117.5987, 35.7695],
            depth: 0.94
          },
          timestamp: '2024-01-15T07:25:00Z',
          alert_level: 'red',
          tsunami_potential: true,
          felt_reports: 285,
          significance: 1000
        },
        {
          id: 'eq-002',
          magnitude: 5.8,
          location: {
            name: 'Imperial Valley, CA',
            coordinates: [-115.5631, 32.7503],
            depth: 12.3
          },
          timestamp: '2024-01-15T06:45:00Z',
          alert_level: 'orange',
          tsunami_potential: false,
          felt_reports: 124,
          significance: 680
        }
      ],
      metadata: {
        query_params: { magnitude_min: 5.0, region: 'california' },
        result_count: 2,
        data_source: 'usgs',
        last_updated: new Date()
      }
    }
  },
  get_historical_patterns: {
    success: true,
    data: {
      patterns: [
        {
          pattern_type: 'seismic_sequence',
          region: 'California Coast',
          historical_events: [
            {
              date: '1906-04-18',
              magnitude: 7.9,
              location: 'San Francisco',
              aftershocks: 52,
              casualties: 3000
            },
            {
              date: '1989-10-17',
              magnitude: 6.9,
              location: 'Loma Prieta',
              aftershocks: 28,
              casualties: 63
            }
          ],
          recurrence_interval: 'approximately 100-150 years',
          probability_next_major: 0.72
        }
      ],
      analysis: {
        current_risk_level: 'elevated',
        contributing_factors: ['recent_activity', 'tectonic_stress'],
        recommended_preparations: ['building_inspection', 'emergency_supplies']
      },
      metadata: {
        analysis_date: new Date(),
        confidence_level: 0.87,
        data_completeness: 0.93
      }
    }
  },
  find_similar_events: {
    success: true,
    data: {
      similar_events: [
        {
          event_id: 'historical-001',
          similarity_score: 0.91,
          event: {
            date: '2019-07-04',
            magnitude: 7.1,
            location: 'Ridgecrest, CA',
            depth: 8.0
          },
          comparison_factors: {
            magnitude_match: 0.95,
            location_proximity: 0.89,
            depth_similarity: 0.87,
            geological_context: 0.93
          },
          outcomes: {
            aftershocks: 159,
            damage_level: 'moderate',
            evacuations: false,
            casualties: 0
          }
        }
      ],
      analysis: {
        most_likely_scenario: 'strong_aftershock_sequence',
        confidence: 0.84,
        key_differences: ['deeper_depth', 'different_fault_system']
      },
      metadata: {
        comparison_algorithm: 'weighted_similarity_v2',
        database_version: '2024.1',
        last_updated: new Date()
      }
    }
  }
};

// Mock error responses
const mockErrorResponses = {
  connection_timeout: {
    success: false,
    error: {
      code: 'CONNECTION_TIMEOUT',
      message: 'MCP server connection timed out after 30 seconds',
      timestamp: new Date(),
      retry_after: 60
    }
  },
  tool_not_found: {
    success: false,
    error: {
      code: 'TOOL_NOT_FOUND',
      message: 'Requested tool "invalid_tool" not available on server',
      available_tools: ['get_weather_alerts', 'search_disaster_news']
    }
  },
  rate_limit_exceeded: {
    success: false,
    error: {
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'API rate limit exceeded. Try again later.',
      retry_after: 300,
      current_usage: 1000,
      limit: 1000
    }
  }
};

describe('MCP Integration System', () => {
  let mcpClient: McpClient;
  let weatherNewsServer: WeatherNewsMcpServer;
  let disasterDatabaseServer: DisasterDatabaseMcpServer;
  let toolRegistry: McpToolRegistry;
  let errorHandler: McpErrorHandler;
  let dataValidator: DataValidator;

  beforeEach(() => {
    // Reset all mocks
    vi.clearAllMocks();

    // Initialize services
    dataValidator = new DataValidator();
    errorHandler = new McpErrorHandler();
    toolRegistry = new McpToolRegistry();
    
    weatherNewsServer = new WeatherNewsMcpServer({
      openWeatherApiKey: 'test-key',
      newsApiKey: 'test-news-key',
      errorHandler,
      dataValidator
    });
    
    disasterDatabaseServer = new DisasterDatabaseMcpServer({
      usgsApiUrl: 'https://earthquake.usgs.gov',
      databaseUrl: 'test-db-url',
      errorHandler,
      dataValidator
    });

    mcpClient = new McpClient({
      servers: {
        'weather-news': weatherNewsServer,
        'disaster-database': disasterDatabaseServer
      },
      toolRegistry,
      errorHandler
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Weather-News MCP Tool Execution', () => {
    it('should execute get_weather_alerts tool successfully', async () => {
      // Arrange
      vi.spyOn(weatherNewsServer, 'executeTool').mockResolvedValue(mockWeatherNewsResponses.get_weather_alerts);

      // Act
      const result = await mcpClient.executeTool('weather-news', 'get_weather_alerts', {
        lat: 37.7749,
        lon: -122.4194,
        radius: 50
      });

      // Assert
      expect(weatherNewsServer.executeTool).toHaveBeenCalledWith('get_weather_alerts', {
        lat: 37.7749,
        lon: -122.4194,
        radius: 50
      });

      expect(result).toMatchObject({
        success: true,
        data: {
          alerts: expect.arrayContaining([
            expect.objectContaining({
              id: 'alert-001',
              event: 'Tsunami Warning',
              severity: 'extreme'
            })
          ])
        }
      });
    });

    it('should execute search_disaster_news tool with keyword filtering', async () => {
      // Arrange
      vi.spyOn(weatherNewsServer, 'executeTool').mockResolvedValue(mockWeatherNewsResponses.search_disaster_news);

      // Act
      const result = await mcpClient.executeTool('weather-news', 'search_disaster_news', {
        keywords: ['earthquake', 'california', 'tsunami'],
        timeframe: '24h'
      });

      // Assert
      expect(result).toMatchObject({
        success: true,
        data: {
          articles: expect.arrayContaining([
            expect.objectContaining({
              title: expect.stringContaining('Earthquake'),
              keywords: expect.arrayContaining(['earthquake', 'california'])
            })
          ]),
          metadata: expect.objectContaining({
            total_results: 2,
            relevance_threshold: 0.8
          })
        }
      });
    });

    it('should execute get_evacuation_routes with real-time traffic data', async () => {
      // Arrange
      vi.spyOn(weatherNewsServer, 'executeTool').mockResolvedValue(mockWeatherNewsResponses.get_evacuation_routes);

      // Act
      const result = await mcpClient.executeTool('weather-news', 'get_evacuation_routes', {
        location: 'San Francisco Bay Area'
      });

      // Assert
      expect(result).toMatchObject({
        success: true,
        data: {
          routes: expect.arrayContaining([
            expect.objectContaining({
              id: 'route-001',
              name: 'Highway 101 North',
              status: 'open',
              current_load: 0.15
            })
          ]),
          metadata: expect.objectContaining({
            real_time: true,
            traffic_conditions: 'normal'
          })
        }
      });
    });

    it('should validate weather alert data structure and content', async () => {
      // Arrange
      const malformedResponse = {
        success: true,
        data: {
          alerts: [
            {
              // Missing required fields
              event: 'Test Alert'
              // Missing severity, start, end, description
            }
          ]
        }
      };

      vi.spyOn(weatherNewsServer, 'executeTool').mockResolvedValue(malformedResponse);
      vi.spyOn(dataValidator, 'validateWeatherAlert').mockReturnValue({
        valid: false,
        errors: ['Missing required field: severity', 'Missing required field: start']
      });

      // Act & Assert
      await expect(mcpClient.executeTool('weather-news', 'get_weather_alerts', {
        lat: 37.7749,
        lon: -122.4194,
        radius: 50
      })).rejects.toThrow('Data validation failed');
    });
  });

  describe('Disaster Database MCP Query Operations', () => {
    it('should query recent earthquakes with filtering parameters', async () => {
      // Arrange
      vi.spyOn(disasterDatabaseServer, 'executeTool').mockResolvedValue(mockDisasterDatabaseResponses.query_recent_earthquakes);

      // Act
      const result = await mcpClient.executeTool('disaster-database', 'query_recent_earthquakes', {
        magnitude_min: 5.0,
        region: 'california'
      });

      // Assert
      expect(disasterDatabaseServer.executeTool).toHaveBeenCalledWith('query_recent_earthquakes', {
        magnitude_min: 5.0,
        region: 'california'
      });

      expect(result).toMatchObject({
        success: true,
        data: {
          earthquakes: expect.arrayContaining([
            expect.objectContaining({
              magnitude: 7.2,
              alert_level: 'red',
              tsunami_potential: true
            })
          ]),
          metadata: expect.objectContaining({
            result_count: 2,
            data_source: 'usgs'
          })
        }
      });
    });

    it('should retrieve historical disaster patterns with analysis', async () => {
      // Arrange
      vi.spyOn(disasterDatabaseServer, 'executeTool').mockResolvedValue(mockDisasterDatabaseResponses.get_historical_patterns);

      // Act
      const result = await mcpClient.executeTool('disaster-database', 'get_historical_patterns', {
        disaster_type: 'earthquake',
        location: 'California Coast'
      });

      // Assert
      expect(result).toMatchObject({
        success: true,
        data: {
          patterns: expect.arrayContaining([
            expect.objectContaining({
              pattern_type: 'seismic_sequence',
              recurrence_interval: expect.any(String),
              probability_next_major: expect.any(Number)
            })
          ]),
          analysis: expect.objectContaining({
            current_risk_level: 'elevated',
            contributing_factors: expect.any(Array)
          })
        }
      });
    });

    it('should find similar historical events with comparison metrics', async () => {
      // Arrange
      vi.spyOn(disasterDatabaseServer, 'executeTool').mockResolvedValue(mockDisasterDatabaseResponses.find_similar_events);

      const currentEvent = {
        magnitude: 7.2,
        location: [-117.5987, 35.7695],
        depth: 0.94,
        timestamp: new Date()
      };

      // Act
      const result = await mcpClient.executeTool('disaster-database', 'find_similar_events', {
        current_event: currentEvent
      });

      // Assert
      expect(result).toMatchObject({
        success: true,
        data: {
          similar_events: expect.arrayContaining([
            expect.objectContaining({
              similarity_score: 0.91,
              comparison_factors: expect.objectContaining({
                magnitude_match: expect.any(Number),
                location_proximity: expect.any(Number)
              })
            })
          ]),
          analysis: expect.objectContaining({
            most_likely_scenario: 'strong_aftershock_sequence',
            confidence: expect.any(Number)
          })
        }
      });
    });

    it('should handle complex database queries with joins and aggregation', async () => {
      // Arrange
      const complexQueryResponse = {
        success: true,
        data: {
          aggregated_results: {
            total_events: 156,
            average_magnitude: 6.2,
            casualties_by_year: {
              '2020': 12,
              '2021': 5,
              '2022': 8,
              '2023': 23
            },
            geographic_distribution: {
              'northern_california': 67,
              'southern_california': 89
            }
          },
          statistical_analysis: {
            correlation_coefficients: {
              magnitude_vs_casualties: 0.78,
              depth_vs_felt_reports: -0.65
            },
            trend_analysis: 'increasing_frequency'
          }
        }
      };

      vi.spyOn(disasterDatabaseServer, 'executeTool').mockResolvedValue(complexQueryResponse);

      // Act
      const result = await mcpClient.executeTool('disaster-database', 'analyze_seismic_trends', {
        region: 'california',
        timeframe: '5_years',
        include_aggregation: true
      });

      // Assert
      expect(result.data.aggregated_results).toHaveProperty('total_events', 156);
      expect(result.data.statistical_analysis).toHaveProperty('trend_analysis', 'increasing_frequency');
    });
  });

  describe('Tool Error Handling and Fallback Behavior', () => {
    it('should handle MCP server connection timeouts', async () => {
      // Arrange
      vi.spyOn(weatherNewsServer, 'executeTool').mockRejectedValue(new Error('Connection timeout'));
      vi.spyOn(errorHandler, 'handleConnectionTimeout').mockResolvedValue({
        fallback_used: true,
        cached_data: mockWeatherNewsResponses.get_weather_alerts.data,
        error_logged: true
      });

      // Act
      const result = await mcpClient.executeTool('weather-news', 'get_weather_alerts', {
        lat: 37.7749,
        lon: -122.4194,
        radius: 50
      });

      // Assert
      expect(errorHandler.handleConnectionTimeout).toHaveBeenCalled();
      expect(result).toMatchObject({
        success: true,
        data: expect.any(Object),
        fallback_used: true,
        source: 'cache'
      });
    });

    it('should implement retry logic with exponential backoff', async () => {
      // Arrange
      vi.spyOn(disasterDatabaseServer, 'executeTool')
        .mockRejectedValueOnce(new Error('Temporary server error'))
        .mockRejectedValueOnce(new Error('Temporary server error'))
        .mockResolvedValue(mockDisasterDatabaseResponses.query_recent_earthquakes);

      vi.spyOn(errorHandler, 'shouldRetry').mockReturnValue(true);
      vi.spyOn(errorHandler, 'calculateBackoffDelay').mockReturnValueOnce(1000).mockReturnValueOnce(2000);

      // Act
      const result = await mcpClient.executeTool('disaster-database', 'query_recent_earthquakes', {
        magnitude_min: 5.0,
        region: 'california'
      }, { maxRetries: 3, backoffStrategy: 'exponential' });

      // Assert
      expect(disasterDatabaseServer.executeTool).toHaveBeenCalledTimes(3);
      expect(result.success).toBe(true);
      expect(result.retry_count).toBe(2);
    });

    it('should use fallback data sources when primary tools fail', async () => {
      // Arrange
      vi.spyOn(weatherNewsServer, 'executeTool').mockRejectedValue(new Error('API rate limit exceeded'));
      
      const fallbackData = {
        success: true,
        data: {
          alerts: [{
            id: 'fallback-001',
            event: 'Cached Alert',
            severity: 'moderate',
            source: 'fallback'
          }]
        },
        fallback_used: true,
        fallback_source: 'local_cache'
      };

      vi.spyOn(errorHandler, 'getFallbackData').mockResolvedValue(fallbackData);

      // Act
      const result = await mcpClient.executeTool('weather-news', 'get_weather_alerts', {
        lat: 37.7749,
        lon: -122.4194,
        radius: 50
      });

      // Assert
      expect(result).toMatchObject({
        success: true,
        fallback_used: true,
        fallback_source: 'local_cache'
      });
    });

    it('should handle invalid tool parameters gracefully', async () => {
      // Arrange
      const invalidParameters = {
        lat: 'invalid_latitude',
        lon: null,
        radius: -50
      };

      vi.spyOn(dataValidator, 'validateToolParameters').mockReturnValue({
        valid: false,
        errors: [
          'lat must be a number between -90 and 90',
          'lon is required',
          'radius must be positive'
        ]
      });

      // Act & Assert
      await expect(mcpClient.executeTool('weather-news', 'get_weather_alerts', invalidParameters))
        .rejects.toThrow('Invalid tool parameters');
    });

    it('should implement circuit breaker pattern for failing tools', async () => {
      // Arrange
      const toolKey = 'weather-news:get_weather_alerts';
      
      // Simulate multiple failures to trigger circuit breaker
      for (let i = 0; i < 5; i++) {
        vi.spyOn(weatherNewsServer, 'executeTool').mockRejectedValue(new Error('Service unavailable'));
        try {
          await mcpClient.executeTool('weather-news', 'get_weather_alerts', {
            lat: 37.7749,
            lon: -122.4194,
            radius: 50
          });
        } catch (error) {
          // Expected to fail
        }
      }

      vi.spyOn(errorHandler, 'isCircuitOpen').mockReturnValue(true);

      // Act & Assert
      await expect(mcpClient.executeTool('weather-news', 'get_weather_alerts', {
        lat: 37.7749,
        lon: -122.4194,
        radius: 50
      })).rejects.toThrow('Circuit breaker is open for tool: get_weather_alerts');
    });
  });

  describe('Data Formatting and Validation', () => {
    it('should normalize data formats across different MCP servers', async () => {
      // Arrange
      const rawWeatherData = {
        alerts: [{
          event_type: 'tsunami_warning', // Different naming convention
          severity_level: 5, // Numeric instead of string
          coordinates: '37.7749,-122.4194', // String instead of object
          timestamp: 1642233600000 // Unix timestamp
        }]
      };

      vi.spyOn(weatherNewsServer, 'executeTool').mockResolvedValue({
        success: true,
        data: rawWeatherData
      });

      vi.spyOn(dataValidator, 'normalizeWeatherData').mockReturnValue({
        alerts: [{
          event: 'Tsunami Warning',
          severity: 'extreme',
          coordinates: { lat: 37.7749, lon: -122.4194 },
          timestamp: new Date(1642233600000)
        }]
      });

      // Act
      const result = await mcpClient.executeTool('weather-news', 'get_weather_alerts', {
        lat: 37.7749,
        lon: -122.4194,
        radius: 50
      });

      // Assert
      expect(dataValidator.normalizeWeatherData).toHaveBeenCalledWith(rawWeatherData);
      expect(result.data.alerts[0]).toMatchObject({
        event: 'Tsunami Warning',
        severity: 'extreme',
        coordinates: expect.objectContaining({ lat: 37.7749, lon: -122.4194 })
      });
    });

    it('should validate earthquake data completeness and accuracy', async () => {
      // Arrange
      const earthquakeData = mockDisasterDatabaseResponses.query_recent_earthquakes.data;
      
      vi.spyOn(disasterDatabaseServer, 'executeTool').mockResolvedValue(mockDisasterDatabaseResponses.query_recent_earthquakes);
      
      vi.spyOn(dataValidator, 'validateEarthquakeData').mockReturnValue({
        valid: true,
        completeness: 0.95,
        quality_score: 0.92,
        missing_fields: [],
        data_anomalies: []
      });

      // Act
      const result = await mcpClient.executeTool('disaster-database', 'query_recent_earthquakes', {
        magnitude_min: 5.0,
        region: 'california'
      });

      // Assert
      expect(dataValidator.validateEarthquakeData).toHaveBeenCalledWith(earthquakeData.earthquakes);
      expect(result.validation).toMatchObject({
        valid: true,
        completeness: 0.95,
        quality_score: 0.92
      });
    });

    it('should handle data type conversions and schema validation', async () => {
      // Arrange
      const mixedTypeData = {
        earthquakes: [
          {
            magnitude: '7.2', // String instead of number
            coordinates: [-117.5987, '35.7695'], // Mixed types
            timestamp: '2024-01-15T07:25:00Z', // ISO string
            felt_reports: null // Null value
          }
        ]
      };

      vi.spyOn(disasterDatabaseServer, 'executeTool').mockResolvedValue({
        success: true,
        data: mixedTypeData
      });

      vi.spyOn(dataValidator, 'convertAndValidateTypes').mockReturnValue({
        earthquakes: [
          {
            magnitude: 7.2,
            coordinates: [-117.5987, 35.7695],
            timestamp: new Date('2024-01-15T07:25:00Z'),
            felt_reports: 0
          }
        ]
      });

      // Act
      const result = await mcpClient.executeTool('disaster-database', 'query_recent_earthquakes', {
        magnitude_min: 5.0,
        region: 'california'
      });

      // Assert
      expect(dataValidator.convertAndValidateTypes).toHaveBeenCalled();
      expect(result.data.earthquakes[0]).toMatchObject({
        magnitude: 7.2,
        coordinates: expect.arrayContaining([expect.any(Number), expect.any(Number)]),
        timestamp: expect.any(Date)
      });
    });

    it('should sanitize and secure data before processing', async () => {
      // Arrange
      const potentiallyUnsafeData = {
        articles: [
          {
            title: 'Breaking News <script>alert("xss")</script>',
            summary: 'Content with potential XSS payload',
            url: 'javascript:alert("dangerous")'
          }
        ]
      };

      vi.spyOn(weatherNewsServer, 'executeTool').mockResolvedValue({
        success: true,
        data: potentiallyUnsafeData
      });

      vi.spyOn(dataValidator, 'sanitizeData').mockReturnValue({
        articles: [
          {
            title: 'Breaking News',
            summary: 'Content with potential XSS payload',
            url: ''
          }
        ]
      });

      // Act
      const result = await mcpClient.executeTool('weather-news', 'search_disaster_news', {
        keywords: ['earthquake'],
        timeframe: '24h'
      });

      // Assert
      expect(dataValidator.sanitizeData).toHaveBeenCalledWith(potentiallyUnsafeData);
      expect(result.data.articles[0].title).not.toContain('<script>');
      expect(result.data.articles[0].url).toBe('');
    });
  });

  describe('Performance and Reliability', () => {
    it('should measure and report tool execution performance', async () => {
      // Arrange
      vi.spyOn(weatherNewsServer, 'executeTool').mockImplementation(async () => {
        await new Promise(resolve => setTimeout(resolve, 250)); // Simulate delay
        return mockWeatherNewsResponses.get_weather_alerts;
      });

      // Act
      const startTime = Date.now();
      const result = await mcpClient.executeTool('weather-news', 'get_weather_alerts', {
        lat: 37.7749,
        lon: -122.4194,
        radius: 50
      });
      const endTime = Date.now();

      // Assert
      expect(result.performance).toMatchObject({
        execution_time: expect.any(Number),
        server_response_time: expect.any(Number),
        data_processing_time: expect.any(Number)
      });
      
      expect(result.performance.execution_time).toBeGreaterThan(0);
      expect(endTime - startTime).toBeGreaterThan(200);
    });

    it('should handle concurrent tool executions efficiently', async () => {
      // Arrange
      vi.spyOn(weatherNewsServer, 'executeTool').mockResolvedValue(mockWeatherNewsResponses.get_weather_alerts);
      vi.spyOn(disasterDatabaseServer, 'executeTool').mockResolvedValue(mockDisasterDatabaseResponses.query_recent_earthquakes);

      // Act
      const concurrentPromises = [
        mcpClient.executeTool('weather-news', 'get_weather_alerts', { lat: 37.7749, lon: -122.4194, radius: 50 }),
        mcpClient.executeTool('disaster-database', 'query_recent_earthquakes', { magnitude_min: 5.0, region: 'california' }),
        mcpClient.executeTool('weather-news', 'search_disaster_news', { keywords: ['earthquake'], timeframe: '24h' })
      ];

      const results = await Promise.all(concurrentPromises);

      // Assert
      expect(results).toHaveLength(3);
      results.forEach(result => {
        expect(result.success).toBe(true);
      });
    });

    it('should implement request queuing and throttling', async () => {
      // Arrange
      const rateLimitConfig = {
        maxConcurrent: 2,
        requestsPerSecond: 5,
        burstSize: 10
      };

      mcpClient.setRateLimitConfig(rateLimitConfig);

      // Simulate multiple rapid requests
      const requests = Array.from({ length: 8 }, (_, i) =>
        mcpClient.executeTool('weather-news', 'get_weather_alerts', {
          lat: 37.7749 + i * 0.01,
          lon: -122.4194 + i * 0.01,
          radius: 50
        })
      );

      // Act
      const startTime = Date.now();
      const results = await Promise.all(requests);
      const endTime = Date.now();

      // Assert
      expect(results).toHaveLength(8);
      expect(endTime - startTime).toBeGreaterThan(1000); // Should be throttled
      
      // Verify some requests were queued
      const queuedRequests = results.filter(result => result.queued === true);
      expect(queuedRequests.length).toBeGreaterThan(0);
    });
  });
});