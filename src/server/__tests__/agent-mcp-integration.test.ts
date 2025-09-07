/**
 * Agent-MCP Integration Tests
 * 
 * Comprehensive test suite for the Agent-MCP Integration Layer including
 * natural language processing, intelligent tool mapping, and result aggregation.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AgentMcpIntegrationLayer } from '../agents/mcp-integration';
import { McpConnectionManager } from '../mcp/connection-manager';
import { AdvancedMcpCacheManager } from '../mcp/utils/cache-manager';
import { AdvancedMcpLogger } from '../mcp/utils/logger';
import {
  DisasterEvent,
  AgentContext,
  ExecutionOptions,
  McpToolResult
} from '../mcp/types';

describe('Agent-MCP Integration Layer', () => {
  let integrationLayer: AgentMcpIntegrationLayer;
  let mockConnectionManager: McpConnectionManager;
  let mockCacheManager: AdvancedMcpCacheManager;
  let mockLogger: AdvancedMcpLogger;

  beforeEach(() => {
    // Create mock dependencies
    mockLogger = {
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn()
    } as any;

    mockCacheManager = {
      get: vi.fn(),
      set: vi.fn(),
      delete: vi.fn(),
      clear: vi.fn(),
      getStats: vi.fn().mockReturnValue({ hits: 0, misses: 0 })
    } as any;

    mockConnectionManager = {
      executeToolOnBestServer: vi.fn(),
      getStats: vi.fn(),
      registerServer: vi.fn(),
      shutdown: vi.fn()
    } as any;

    integrationLayer = new AgentMcpIntegrationLayer(
      mockConnectionManager,
      {
        naturalLanguageProcessing: {
          intentRecognitionThreshold: 0.7,
          toolMappingConfidence: 0.8,
          contextWindowSize: 10
        },
        performanceOptimization: {
          enableBatching: true,
          batchTimeout: 5000,
          cacheResultsFor: 300000,
          parallelExecutionLimit: 5
        }
      },
      {
        logger: mockLogger,
        cache: mockCacheManager
      }
    );
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('Natural Language Query Processing', () => {
    const mockEarthquakeEvent: DisasterEvent = {
      id: 'eq-001',
      type: 'earthquake',
      severity: 'critical',
      location: {
        name: 'Ridgecrest, CA',
        coordinates: {
          latitude: 35.7695,
          longitude: -117.5986667
        }
      },
      timestamp: new Date(),
      metadata: {
        magnitude: 7.2,
        depth: 0.94
      }
    };

    const mockAgentContext: AgentContext = {
      agentId: 'agent-001',
      disasterEvent: mockEarthquakeEvent,
      urgencyLevel: 'critical',
      location: {
        latitude: 35.7695,
        longitude: -117.5986667,
        radius: 50
      },
      specializations: ['earthquake_response', 'tsunami_monitoring'],
      capabilities: ['real_time_monitoring', 'historical_analysis']
    };

    it('should process earthquake-related queries and map to appropriate tools', async () => {
      const query = 'What recent earthquakes have occurred in California with magnitude greater than 5.0?';

      vi.mocked(mockConnectionManager.executeToolOnBestServer)
        .mockResolvedValue({
          success: true,
          data: {
            earthquakes: [
              {
                id: 'eq-001',
                magnitude: 7.2,
                location: { name: 'Ridgecrest, CA' },
                timestamp: new Date()
              }
            ]
          },
          metadata: { source: 'usgs', executionTime: 150 }
        });

      const result = await integrationLayer.processAgentQuery(query, mockAgentContext);

      expect(result.success).toBe(true);
      expect(result.data).toHaveProperty('query_recent_earthquakes');
      expect(result.summary).toContain('executed');
      expect(mockConnectionManager.executeToolOnBestServer).toHaveBeenCalledWith(
        'query_recent_earthquakes',
        expect.objectContaining({
          magnitude_min: expect.any(Number),
          region: expect.any(String)
        }),
        expect.any(Object)
      );
    });

    it('should process weather alert queries', async () => {
      const query = 'Are there any severe weather warnings for the San Francisco Bay Area?';

      vi.mocked(mockConnectionManager.executeToolOnBestServer)
        .mockResolvedValue({
          success: true,
          data: {
            alerts: [
              {
                id: 'alert-001',
                event: 'Severe Thunderstorm Warning',
                severity: 'severe',
                area: 'San Francisco Bay Area'
              }
            ]
          },
          metadata: { source: 'openweather' }
        });

      const result = await integrationLayer.processAgentQuery(query, mockAgentContext);

      expect(result.success).toBe(true);
      expect(mockConnectionManager.executeToolOnBestServer).toHaveBeenCalledWith(
        'get_weather_alerts',
        expect.objectContaining({
          lat: expect.any(Number),
          lon: expect.any(Number),
          radius: expect.any(Number)
        }),
        expect.any(Object)
      );
    });

    it('should process evacuation route queries', async () => {
      const query = 'What are the best evacuation routes from downtown San Francisco?';

      vi.mocked(mockConnectionManager.executeToolOnBestServer)
        .mockResolvedValue({
          success: true,
          data: {
            routes: [
              {
                id: 'route-001',
                name: 'Highway 101 North',
                status: 'open',
                current_load: 0.25
              }
            ]
          }
        });

      const result = await integrationLayer.processAgentQuery(query, mockAgentContext);

      expect(result.success).toBe(true);
      expect(mockConnectionManager.executeToolOnBestServer).toHaveBeenCalledWith(
        'get_evacuation_routes',
        expect.objectContaining({
          location: expect.any(String)
        }),
        expect.any(Object)
      );
    });

    it('should handle news search queries', async () => {
      const query = 'Find recent news about the California earthquake and any tsunami warnings';

      vi.mocked(mockConnectionManager.executeToolOnBestServer)
        .mockResolvedValue({
          success: true,
          data: {
            articles: [
              {
                title: 'Major Earthquake Strikes California',
                source: 'Reuters',
                published: new Date(),
                summary: '7.2 magnitude earthquake...'
              }
            ]
          }
        });

      const result = await integrationLayer.processAgentQuery(query, mockAgentContext);

      expect(result.success).toBe(true);
      expect(mockConnectionManager.executeToolOnBestServer).toHaveBeenCalledWith(
        'search_disaster_news',
        expect.objectContaining({
          keywords: expect.arrayContaining(['earthquake']),
          timeframe: expect.any(String)
        }),
        expect.any(Object)
      );
    });

    it('should handle historical analysis queries', async () => {
      const query = 'Show me historical earthquake patterns for this region and find similar events';

      vi.mocked(mockConnectionManager.executeToolOnBestServer)
        .mockResolvedValueOnce({
          success: true,
          data: {
            patterns: [
              {
                pattern_type: 'seismic_sequence',
                recurrence_interval: '100-150 years',
                probability_next_major: 0.72
              }
            ]
          }
        })
        .mockResolvedValueOnce({
          success: true,
          data: {
            similar_events: [
              {
                event_id: 'historical-001',
                similarity_score: 0.91,
                event: { date: '2019-07-04', magnitude: 7.1 }
              }
            ]
          }
        });

      const result = await integrationLayer.processAgentQuery(query, mockAgentContext);

      expect(result.success).toBe(true);
      expect(mockConnectionManager.executeToolOnBestServer).toHaveBeenCalledWith(
        'get_historical_patterns',
        expect.any(Object),
        expect.any(Object)
      );
      expect(mockConnectionManager.executeToolOnBestServer).toHaveBeenCalledWith(
        'find_similar_events',
        expect.any(Object),
        expect.any(Object)
      );
    });
  });

  describe('Intent Recognition and Tool Mapping', () => {
    const basicContext: AgentContext = {
      agentId: 'agent-test',
      urgencyLevel: 'medium',
      specializations: [],
      capabilities: []
    };

    it('should recognize weather inquiry intents', async () => {
      const queries = [
        'Check weather alerts for this area',
        'Are there any storm warnings?',
        'What are the current weather conditions?',
        'Show me tornado alerts'
      ];

      for (const query of queries) {
        vi.mocked(mockConnectionManager.executeToolOnBestServer)
          .mockResolvedValue({ success: true, data: { alerts: [] } });

        const result = await integrationLayer.processAgentQuery(query, basicContext);

        expect(result.success).toBe(true);
        expect(mockConnectionManager.executeToolOnBestServer).toHaveBeenCalledWith(
          'get_weather_alerts',
          expect.any(Object),
          expect.any(Object)
        );
      }
    });

    it('should recognize earthquake inquiry intents', async () => {
      const queries = [
        'What earthquakes happened recently?',
        'Show seismic activity in the area',
        'Check for aftershocks',
        'Find tremor data'
      ];

      for (const query of queries) {
        vi.mocked(mockConnectionManager.executeToolOnBestServer)
          .mockResolvedValue({ success: true, data: { earthquakes: [] } });

        const result = await integrationLayer.processAgentQuery(query, basicContext);

        expect(result.success).toBe(true);
        expect(mockConnectionManager.executeToolOnBestServer).toHaveBeenCalledWith(
          'query_recent_earthquakes',
          expect.any(Object),
          expect.any(Object)
        );
      }
    });

    it('should handle ambiguous queries with clarification', async () => {
      const ambiguousQuery = 'Tell me about the disaster';

      const result = await integrationLayer.processAgentQuery(ambiguousQuery, basicContext);

      // Should either ask for clarification or use default tools
      expect(result).toHaveProperty('success');
      if (!result.success) {
        expect(result.summary).toContain('No suitable tools found');
      }
    });

    it('should adjust tool selection based on urgency level', async () => {
      const query = 'Get weather alerts for this location';

      const extremeUrgencyContext: AgentContext = {
        ...basicContext,
        urgencyLevel: 'extreme'
      };

      vi.mocked(mockConnectionManager.executeToolOnBestServer)
        .mockResolvedValue({ success: true, data: { alerts: [] } });

      const result = await integrationLayer.processAgentQuery(query, extremeUrgencyContext);

      expect(result.success).toBe(true);
      // Should prioritize faster execution for extreme urgency
      expect(result.performance.totalExecutionTime).toBeDefined();
    });
  });

  describe('Execution Strategy and Performance', () => {
    const testContext: AgentContext = {
      agentId: 'agent-perf-test',
      urgencyLevel: 'high',
      specializations: ['multi_source_analysis'],
      capabilities: ['parallel_processing']
    };

    it('should execute tools in parallel for urgent queries', async () => {
      const complexQuery = 'Get weather alerts, recent earthquakes, and evacuation routes for California';

      const mockResults = [
        { success: true, data: { alerts: [] } },
        { success: true, data: { earthquakes: [] } },
        { success: true, data: { routes: [] } }
      ];

      vi.mocked(mockConnectionManager.executeToolOnBestServer)
        .mockResolvedValueOnce(mockResults[0])
        .mockResolvedValueOnce(mockResults[1])
        .mockResolvedValueOnce(mockResults[2]);

      const startTime = Date.now();
      const result = await integrationLayer.processAgentQuery(complexQuery, testContext);
      const executionTime = Date.now() - startTime;

      expect(result.success).toBe(true);
      expect(result.executionPlan.executionStrategy).toBe('hybrid');
      expect(mockConnectionManager.executeToolOnBestServer).toHaveBeenCalledTimes(3);
      
      // Parallel execution should be faster than sequential
      expect(executionTime).toBeLessThan(1000);
    });

    it('should use sequential execution for low urgency queries', async () => {
      const lowUrgencyContext: AgentContext = {
        ...testContext,
        urgencyLevel: 'low'
      };

      const query = 'Get weather data and earthquake data';

      vi.mocked(mockConnectionManager.executeToolOnBestServer)
        .mockResolvedValueOnce({ success: true, data: { alerts: [] } })
        .mockResolvedValueOnce({ success: true, data: { earthquakes: [] } });

      const result = await integrationLayer.processAgentQuery(query, lowUrgencyContext);

      expect(result.success).toBe(true);
      expect(result.executionPlan.executionStrategy).toBe('sequential');
    });

    it('should implement caching for repeated queries', async () => {
      const query = 'Get weather alerts for San Francisco';
      const cacheKey = 'test-cache-key';

      // First call - miss cache
      vi.mocked(mockCacheManager.get).mockResolvedValueOnce(null);
      vi.mocked(mockConnectionManager.executeToolOnBestServer)
        .mockResolvedValue({ success: true, data: { alerts: [] } });

      const result1 = await integrationLayer.processAgentQuery(query, testContext);

      expect(result1.success).toBe(true);
      expect(mockCacheManager.set).toHaveBeenCalled();

      // Second call - hit cache
      vi.mocked(mockCacheManager.get).mockResolvedValueOnce({
        success: true,
        data: { alerts: [] },
        summary: 'Cached result',
        confidence: 0.9,
        sources: [],
        executionPlan: { id: 'cached', tools: [], executionStrategy: 'sequential', estimatedDuration: 0 },
        performance: { totalExecutionTime: 50, toolExecutionTimes: {}, cacheHits: 1, errors: 0 }
      });

      const result2 = await integrationLayer.processAgentQuery(query, testContext);

      expect(result2.success).toBe(true);
      expect(result2.performance.cacheHits).toBe(1);
    });

    it('should handle tool execution failures gracefully', async () => {
      const query = 'Get weather alerts and earthquake data';

      vi.mocked(mockConnectionManager.executeToolOnBestServer)
        .mockResolvedValueOnce({ success: true, data: { alerts: [] } })
        .mockRejectedValueOnce(new Error('Tool execution failed'));

      const result = await integrationLayer.processAgentQuery(query, testContext);

      expect(result.success).toBe(true); // Should succeed with partial results
      expect(result.performance.errors).toBe(1);
      expect(result.summary).toContain('1 tools failed');
    });

    it('should implement fallback execution plans', async () => {
      const query = 'Get comprehensive disaster information';

      // Mock primary tools failing
      vi.mocked(mockConnectionManager.executeToolOnBestServer)
        .mockRejectedValueOnce(new Error('Primary tool failed'))
        .mockRejectedValueOnce(new Error('Secondary tool failed'))
        .mockResolvedValueOnce({ success: true, data: { fallback: 'data' } });

      const result = await integrationLayer.processAgentQuery(query, testContext);

      // Should execute fallback plan
      expect(result.success).toBe(true);
      expect(result.performance.errors).toBeGreaterThan(0);
    });
  });

  describe('Result Aggregation and Analysis', () => {
    const analysisContext: AgentContext = {
      agentId: 'agent-analysis',
      urgencyLevel: 'medium',
      specializations: ['data_correlation', 'risk_assessment'],
      capabilities: ['pattern_recognition', 'predictive_analysis']
    };

    it('should aggregate results from multiple tools', async () => {
      const query = 'Provide comprehensive earthquake and weather analysis';

      const earthquakeData = {
        success: true,
        data: {
          earthquakes: [
            { id: 'eq-001', magnitude: 7.2, location: { name: 'California' } }
          ]
        },
        metadata: { source: 'usgs' }
      };

      const weatherData = {
        success: true,
        data: {
          alerts: [
            { id: 'alert-001', event: 'Tsunami Warning', severity: 'extreme' }
          ]
        },
        metadata: { source: 'openweather' }
      };

      vi.mocked(mockConnectionManager.executeToolOnBestServer)
        .mockResolvedValueOnce(earthquakeData)
        .mockResolvedValueOnce(weatherData);

      const result = await integrationLayer.processAgentQuery(query, analysisContext);

      expect(result.success).toBe(true);
      expect(result.data).toHaveProperty('query_recent_earthquakes');
      expect(result.data).toHaveProperty('get_weather_alerts');
      expect(result.sources).toContain('usgs');
      expect(result.sources).toContain('openweather');
    });

    it('should generate intelligent recommendations', async () => {
      const query = 'Analyze the current earthquake situation';

      const majorEarthquakeData = {
        success: true,
        data: {
          earthquakes: [
            { id: 'eq-001', magnitude: 8.1, location: { name: 'California Coast' } }
          ]
        }
      };

      vi.mocked(mockConnectionManager.executeToolOnBestServer)
        .mockResolvedValue(majorEarthquakeData);

      const result = await integrationLayer.processAgentQuery(query, analysisContext);

      expect(result.success).toBe(true);
      expect(result.recommendations).toBeDefined();
      expect(result.recommendations).toContain('Monitor for aftershocks and potential tsunami warnings');
    });

    it('should calculate confidence scores', async () => {
      const query = 'Get weather and earthquake data';

      vi.mocked(mockConnectionManager.executeToolOnBestServer)
        .mockResolvedValueOnce({
          success: true,
          data: { alerts: [] },
          metadata: { confidence: 0.95 }
        })
        .mockResolvedValueOnce({
          success: true,
          data: { earthquakes: [] },
          metadata: { confidence: 0.87 }
        });

      const result = await integrationLayer.processAgentQuery(query, analysisContext);

      expect(result.success).toBe(true);
      expect(result.confidence).toBeGreaterThan(0);
      expect(result.confidence).toBeLessThanOrEqual(1);
    });

    it('should provide execution performance metrics', async () => {
      const query = 'Get weather alerts';

      vi.mocked(mockConnectionManager.executeToolOnBestServer)
        .mockImplementation(() => 
          new Promise(resolve => 
            setTimeout(() => resolve({
              success: true,
              data: { alerts: [] }
            }), 100)
          )
        );

      const result = await integrationLayer.processAgentQuery(query, analysisContext);

      expect(result.success).toBe(true);
      expect(result.performance).toBeDefined();
      expect(result.performance.totalExecutionTime).toBeGreaterThan(0);
      expect(result.performance.toolExecutionTimes).toBeDefined();
    });
  });

  describe('Context Awareness and Learning', () => {
    it('should adapt tool selection based on disaster type', async () => {
      const earthquakeContext: AgentContext = {
        agentId: 'agent-earthquake',
        disasterEvent: {
          id: 'eq-001',
          type: 'earthquake',
          severity: 'critical',
          location: { name: 'California', coordinates: { latitude: 36, longitude: -118 } },
          timestamp: new Date()
        },
        urgencyLevel: 'critical',
        specializations: ['seismic_monitoring'],
        capabilities: []
      };

      const query = 'Analyze the current situation';

      vi.mocked(mockConnectionManager.executeToolOnBestServer)
        .mockResolvedValue({ success: true, data: { earthquakes: [] } });

      const result = await integrationLayer.processAgentQuery(query, earthquakeContext);

      expect(result.success).toBe(true);
      // Should prefer earthquake-related tools for earthquake disasters
      expect(mockConnectionManager.executeToolOnBestServer).toHaveBeenCalledWith(
        'query_recent_earthquakes',
        expect.any(Object),
        expect.any(Object)
      );
    });

    it('should learn from previous query results', async () => {
      const contextWithHistory: AgentContext = {
        agentId: 'agent-learning',
        urgencyLevel: 'medium',
        specializations: [],
        capabilities: [],
        previousResults: [
          {
            tool: 'query_recent_earthquakes',
            result: { success: true, data: { earthquakes: [] } },
            timestamp: new Date()
          }
        ]
      };

      const query = 'Get more information about the earthquake situation';

      vi.mocked(mockConnectionManager.executeToolOnBestServer)
        .mockResolvedValue({ success: true, data: { patterns: [] } });

      const result = await integrationLayer.processAgentQuery(query, contextWithHistory);

      expect(result.success).toBe(true);
      // Should consider previous results when selecting tools
    });

    it('should handle location-based context', async () => {
      const locationContext: AgentContext = {
        agentId: 'agent-location',
        urgencyLevel: 'medium',
        location: {
          latitude: 37.7749,
          longitude: -122.4194,
          radius: 25
        },
        specializations: [],
        capabilities: []
      };

      const query = 'Check for local alerts';

      vi.mocked(mockConnectionManager.executeToolOnBestServer)
        .mockResolvedValue({ success: true, data: { alerts: [] } });

      const result = await integrationLayer.processAgentQuery(query, locationContext);

      expect(result.success).toBe(true);
      expect(mockConnectionManager.executeToolOnBestServer).toHaveBeenCalledWith(
        'get_weather_alerts',
        expect.objectContaining({
          lat: 37.7749,
          lon: -122.4194,
          radius: 25
        }),
        expect.any(Object)
      );
    });
  });

  describe('Error Scenarios and Edge Cases', () => {
    const errorContext: AgentContext = {
      agentId: 'agent-error-test',
      urgencyLevel: 'medium',
      specializations: [],
      capabilities: []
    };

    it('should handle no matching tools scenario', async () => {
      const query = 'Execute some unknown operation that has no matching tools';

      const result = await integrationLayer.processAgentQuery(query, errorContext);

      expect(result.success).toBe(false);
      expect(result.summary).toContain('No suitable tools found');
    });

    it('should handle all tools failing scenario', async () => {
      const query = 'Get weather and earthquake data';

      vi.mocked(mockConnectionManager.executeToolOnBestServer)
        .mockRejectedValueOnce(new Error('Weather tool failed'))
        .mockRejectedValueOnce(new Error('Earthquake tool failed'));

      const result = await integrationLayer.processAgentQuery(query, errorContext);

      expect(result.success).toBe(false);
      expect(result.performance.errors).toBe(2);
    });

    it('should handle malformed tool responses', async () => {
      const query = 'Get weather alerts';

      vi.mocked(mockConnectionManager.executeToolOnBestServer)
        .mockResolvedValue({
          success: true,
          data: null // Malformed response
        });

      const result = await integrationLayer.processAgentQuery(query, errorContext);

      expect(result).toHaveProperty('success');
      // Should handle gracefully without crashing
    });

    it('should handle empty or malformed queries', async () => {
      const emptyQuery = '';
      const malformedQuery = '   ';

      const result1 = await integrationLayer.processAgentQuery(emptyQuery, errorContext);
      const result2 = await integrationLayer.processAgentQuery(malformedQuery, errorContext);

      expect(result1.success).toBe(false);
      expect(result2.success).toBe(false);
    });
  });
});