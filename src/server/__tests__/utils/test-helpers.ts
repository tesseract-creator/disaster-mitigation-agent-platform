/**
 * Test Utilities and Mock Data Helpers
 * 
 * Provides reusable mock data, test utilities, and helper functions
 * for comprehensive testing across the Emergency Response Agent Platform.
 */

import { vi } from 'vitest';
import jwt from 'jsonwebtoken';
import { env } from '../../env';

// ===== MOCK DATA GENERATORS =====

export const mockDataGenerators = {
  /**
   * Generate mock earthquake event data
   */
  createEarthquake: (overrides: Partial<any> = {}) => ({
    id: `earthquake-${Date.now()}`,
    type: 'earthquake',
    magnitude: 6.5,
    location: {
      name: 'Central California',
      coordinates: {
        longitude: -120.0,
        latitude: 36.0,
        depth: 10.5
      }
    },
    timestamp: new Date(),
    status: 'active',
    alertLevel: 'orange',
    tsunami: false,
    significance: 750,
    source: 'usgs',
    metadata: {
      felt: 125,
      cdi: 5.2,
      mmi: 6.1,
      gap: 45,
      dmin: 0.12,
      rms: 0.08,
      net: 'nc',
      code: '73000001'
    },
    ...overrides
  }),

  /**
   * Generate mock weather alert data
   */
  createWeatherAlert: (overrides: Partial<any> = {}) => ({
    id: `alert-${Date.now()}`,
    type: 'weather_alert',
    event: 'Severe Thunderstorm Warning',
    severity: 'moderate',
    senderName: 'National Weather Service',
    area: 'San Francisco Bay Area',
    startTime: new Date(),
    endTime: new Date(Date.now() + 3600000 * 4), // 4 hours
    description: 'Severe thunderstorms with damaging winds and large hail possible.',
    tags: ['thunderstorm', 'wind', 'hail'],
    source: 'openweather',
    coordinates: {
      latitude: 37.7749,
      longitude: -122.4194
    },
    ...overrides
  }),

  /**
   * Generate mock disaster agent data
   */
  createAgent: (overrides: Partial<any> = {}) => ({
    id: `agent-${Date.now()}`,
    disaster_id: 'disaster-001',
    agent_type: 'general_response',
    tools: ['get_weather_alerts', 'query_recent_earthquakes'],
    status: 'active',
    created_at: new Date(),
    updated_at: new Date(),
    configuration: {
      specialization: 'general_disaster_response',
      priority_level: 'medium',
      response_protocols: ['data_collection', 'analysis', 'reporting'],
      natural_language_prompt: 'General disaster response coordination',
      urgency: 'medium'
    },
    performance_metrics: {
      responses_generated: 0,
      success_rate: 1.0,
      average_response_time: 1000,
      total_queries: 0,
      error_count: 0,
      uptime: 1.0
    },
    health_status: {
      status: 'healthy',
      last_heartbeat: new Date(),
      error_count: 0,
      warning_count: 0
    },
    resource_allocation: {
      cpu_limit: 1.0,
      memory_limit: '512MB',
      network_priority: 'normal',
      storage_quota: '1GB'
    },
    ...overrides
  }),

  /**
   * Generate mock user data
   */
  createUser: (overrides: Partial<any> = {}) => ({
    id: Math.floor(Math.random() * 10000),
    email: 'test@example.com',
    username: 'testuser',
    name: 'Test User',
    avatar: null,
    bio: null,
    passwordHash: '$2b$12$mockhashedpassword',
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides
  }),

  /**
   * Generate mock MCP tool response
   */
  createMcpResponse: (data: any, overrides: Partial<any> = {}) => ({
    success: true,
    data,
    metadata: {
      timestamp: new Date(),
      execution_time: Math.floor(Math.random() * 1000) + 100,
      server: 'test-server',
      tool: 'test-tool',
      version: '1.0.0'
    },
    performance: {
      response_time: Math.floor(Math.random() * 500) + 50,
      data_processing_time: Math.floor(Math.random() * 200) + 20,
      cache_hit: Math.random() > 0.5
    },
    ...overrides
  }),

  /**
   * Generate mock API error response
   */
  createApiError: (code = 500, message = 'Internal Server Error') => ({
    success: false,
    error: {
      code,
      message,
      timestamp: new Date(),
      request_id: `req-${Date.now()}-${Math.floor(Math.random() * 1000)}`
    }
  }),

  /**
   * Generate batch of mock earthquakes with different characteristics
   */
  createEarthquakeBatch: (count = 5) => {
    const magnitudeRanges = [
      { min: 3.0, max: 4.0, alert: 'green' },
      { min: 4.0, max: 5.0, alert: 'yellow' },
      { min: 5.0, max: 6.0, alert: 'orange' },
      { min: 6.0, max: 7.0, alert: 'red' },
      { min: 7.0, max: 8.0, alert: 'red', tsunami: true }
    ];

    const locations = [
      { name: 'Northern California', lat: 37.7, lon: -122.4 },
      { name: 'Southern California', lat: 34.0, lon: -118.2 },
      { name: 'Central Valley', lat: 36.7, lon: -119.8 },
      { name: 'Bay Area', lat: 37.8, lon: -122.3 },
      { name: 'Los Angeles', lat: 34.1, lon: -118.3 }
    ];

    return Array.from({ length: count }, (_, i) => {
      const range = magnitudeRanges[i % magnitudeRanges.length];
      const location = locations[i % locations.length];
      const magnitude = range.min + Math.random() * (range.max - range.min);

      return mockDataGenerators.createEarthquake({
        id: `earthquake-batch-${i + 1}`,
        magnitude: Math.round(magnitude * 10) / 10,
        alertLevel: range.alert,
        tsunami: range.tsunami || false,
        location: {
          name: location.name,
          coordinates: {
            longitude: location.lon + (Math.random() - 0.5) * 0.5,
            latitude: location.lat + (Math.random() - 0.5) * 0.5,
            depth: Math.random() * 20 + 1
          }
        },
        timestamp: new Date(Date.now() - Math.random() * 86400000), // Within last 24 hours
        significance: Math.floor(magnitude * 200 + Math.random() * 300)
      });
    });
  }
};

// ===== JWT AND AUTHENTICATION HELPERS =====

export const authHelpers = {
  /**
   * Create a valid JWT token for testing
   */
  createValidToken: (userId = 1, expiresIn = '1h') => {
    return jwt.sign({ userId }, env.ADMIN_PASSWORD, { expiresIn });
  },

  /**
   * Create an expired JWT token for testing
   */
  createExpiredToken: (userId = 1) => {
    return jwt.sign({ userId }, env.ADMIN_PASSWORD, { expiresIn: '-1h' });
  },

  /**
   * Create a token with invalid signature
   */
  createInvalidToken: (userId = 1) => {
    return jwt.sign({ userId }, 'wrong-secret', { expiresIn: '1h' });
  },

  /**
   * Decode token for testing purposes
   */
  decodeToken: (token: string) => {
    try {
      return jwt.verify(token, env.ADMIN_PASSWORD) as { userId: number };
    } catch (error) {
      throw new Error('Invalid token');
    }
  }
};

// ===== DATABASE MOCK HELPERS =====

export const dbMockHelpers = {
  /**
   * Create database mock with common patterns
   */
  createDbMocks: () => {
    return {
      user: {
        findUnique: vi.fn(),
        findFirst: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn()
      },
      disasters: {
        findUnique: vi.fn(),
        findFirst: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn()
      },
      disaster_agents: {
        findUnique: vi.fn(),
        findFirst: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn()
      },
      agent_interactions: {
        findUnique: vi.fn(),
        findFirst: vi.fn(),
        findMany: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        delete: vi.fn()
      }
    };
  },

  /**
   * Setup default successful responses for database operations
   */
  setupSuccessfulDbMocks: (mocks: any, user: any, disasters: any[] = [], agents: any[] = []) => {
    // User operations
    mocks.user.findUnique.mockResolvedValue(user);
    mocks.user.findFirst.mockResolvedValue(user);
    mocks.user.create.mockResolvedValue(user);
    mocks.user.update.mockResolvedValue(user);

    // Disaster operations
    mocks.disasters.findMany.mockResolvedValue(disasters);
    mocks.disasters.findUnique.mockResolvedValue(disasters[0] || null);
    mocks.disasters.create.mockResolvedValue(disasters[0] || mockDataGenerators.createEarthquake());

    // Agent operations
    mocks.disaster_agents.findMany.mockResolvedValue(agents);
    mocks.disaster_agents.findUnique.mockResolvedValue(agents[0] || null);
    mocks.disaster_agents.create.mockResolvedValue(agents[0] || mockDataGenerators.createAgent());
    mocks.disaster_agents.update.mockResolvedValue(agents[0] || mockDataGenerators.createAgent());

    return mocks;
  },

  /**
   * Setup database error scenarios
   */
  setupDbErrors: (mocks: any, errorType = 'connection') => {
    const error = errorType === 'connection' 
      ? new Error('Database connection failed')
      : errorType === 'constraint'
      ? new Error('Constraint violation')
      : new Error('Database error');

    Object.values(mocks).forEach((table: any) => {
      Object.values(table).forEach((method: any) => {
        if (vi.isMockFunction(method)) {
          method.mockRejectedValue(error);
        }
      });
    });
  }
};

// ===== API MOCK HELPERS =====

export const apiMockHelpers = {
  /**
   * Mock fetch for external API calls
   */
  mockFetch: (responses: { url: string; response: any }[]) => {
    global.fetch = vi.fn().mockImplementation((url: string) => {
      const mockResponse = responses.find(r => url.includes(r.url));
      
      if (!mockResponse) {
        return Promise.resolve({
          ok: false,
          status: 404,
          statusText: 'Not Found'
        });
      }

      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve(mockResponse.response)
      });
    });
  },

  /**
   * Mock USGS earthquake API responses
   */
  mockUsgsApi: (earthquakes = mockDataGenerators.createEarthquakeBatch(3)) => {
    const usgsResponse = {
      type: 'FeatureCollection',
      metadata: {
        generated: Date.now(),
        url: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson',
        title: 'USGS Earthquakes',
        status: 200,
        api: '1.10.3',
        count: earthquakes.length
      },
      features: earthquakes.map(eq => ({
        type: 'Feature',
        properties: {
          mag: eq.magnitude,
          place: eq.location.name,
          time: eq.timestamp.getTime(),
          updated: Date.now(),
          tz: null,
          url: `https://earthquake.usgs.gov/earthquakes/eventpage/${eq.id}`,
          felt: eq.metadata.felt,
          cdi: eq.metadata.cdi,
          mmi: eq.metadata.mmi,
          alert: eq.alertLevel,
          status: 'reviewed',
          tsunami: eq.tsunami ? 1 : 0,
          sig: eq.significance,
          net: eq.metadata.net,
          code: eq.metadata.code,
          type: 'earthquake',
          title: `M ${eq.magnitude} - ${eq.location.name}`
        },
        geometry: {
          type: 'Point',
          coordinates: [
            eq.location.coordinates.longitude,
            eq.location.coordinates.latitude,
            eq.location.coordinates.depth
          ]
        },
        id: eq.id
      }))
    };

    apiMockHelpers.mockFetch([
      { url: 'earthquake.usgs.gov', response: usgsResponse }
    ]);

    return usgsResponse;
  },

  /**
   * Mock OpenWeatherMap API responses
   */
  mockOpenWeatherApi: (alerts = [mockDataGenerators.createWeatherAlert()]) => {
    const weatherResponse = {
      alerts: alerts.map(alert => ({
        sender_name: alert.senderName,
        event: alert.event,
        start: alert.startTime.getTime() / 1000,
        end: alert.endTime.getTime() / 1000,
        description: alert.description,
        tags: alert.tags
      }))
    };

    apiMockHelpers.mockFetch([
      { url: 'api.openweathermap.org', response: weatherResponse }
    ]);

    return weatherResponse;
  },

  /**
   * Mock API rate limiting scenarios
   */
  mockRateLimited: (retryAfter = 60) => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      statusText: 'Too Many Requests',
      headers: new Map([['Retry-After', retryAfter.toString()]])
    });
  },

  /**
   * Mock API timeout scenarios
   */
  mockTimeout: (timeoutMs = 1000) => {
    global.fetch = vi.fn().mockImplementation(() => 
      new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Request timeout')), timeoutMs)
      )
    );
  }
};

// ===== MCP MOCK HELPERS =====

export const mcpMockHelpers = {
  /**
   * Create mock MCP server responses
   */
  createMcpServerMocks: () => ({
    'weather-news': {
      executeTool: vi.fn(),
      getAvailableTools: vi.fn().mockReturnValue([
        'get_weather_alerts',
        'search_disaster_news',
        'get_evacuation_routes'
      ])
    },
    'disaster-database': {
      executeTool: vi.fn(),
      getAvailableTools: vi.fn().mockReturnValue([
        'query_recent_earthquakes',
        'get_historical_patterns',
        'find_similar_events'
      ])
    }
  }),

  /**
   * Setup successful MCP tool responses
   */
  setupSuccessfulMcpResponses: (serverMocks: any) => {
    // Weather-News server responses
    serverMocks['weather-news'].executeTool.mockImplementation((tool: string, params: any) => {
      switch (tool) {
        case 'get_weather_alerts':
          return Promise.resolve(mockDataGenerators.createMcpResponse({
            alerts: [mockDataGenerators.createWeatherAlert()]
          }));
        case 'search_disaster_news':
          return Promise.resolve(mockDataGenerators.createMcpResponse({
            articles: [
              {
                title: 'Breaking: Major Earthquake Hits California',
                url: 'https://news.example.com/earthquake',
                source: 'Reuters',
                published: new Date().toISOString(),
                summary: 'A significant earthquake has struck...',
                keywords: ['earthquake', 'california', 'breaking']
              }
            ]
          }));
        case 'get_evacuation_routes':
          return Promise.resolve(mockDataGenerators.createMcpResponse({
            routes: [
              {
                id: 'route-001',
                name: 'Highway 101 North',
                status: 'open',
                capacity: 50000,
                current_load: 0.15
              }
            ]
          }));
        default:
          return Promise.reject(new Error(`Unknown tool: ${tool}`));
      }
    });

    // Disaster-Database server responses
    serverMocks['disaster-database'].executeTool.mockImplementation((tool: string, params: any) => {
      switch (tool) {
        case 'query_recent_earthquakes':
          return Promise.resolve(mockDataGenerators.createMcpResponse({
            earthquakes: mockDataGenerators.createEarthquakeBatch(2)
          }));
        case 'get_historical_patterns':
          return Promise.resolve(mockDataGenerators.createMcpResponse({
            patterns: [
              {
                pattern_type: 'seismic_sequence',
                region: 'California',
                recurrence_interval: '50-100 years',
                probability_next_major: 0.72
              }
            ]
          }));
        case 'find_similar_events':
          return Promise.resolve(mockDataGenerators.createMcpResponse({
            similar_events: [
              {
                event_id: 'historical-001',
                similarity_score: 0.89,
                event: mockDataGenerators.createEarthquake(),
                outcomes: {
                  casualties: 0,
                  damage_level: 'moderate'
                }
              }
            ]
          }));
        default:
          return Promise.reject(new Error(`Unknown tool: ${tool}`));
      }
    });

    return serverMocks;
  },

  /**
   * Setup MCP error scenarios
   */
  setupMcpErrors: (serverMocks: any, errorType = 'timeout') => {
    const error = errorType === 'timeout'
      ? new Error('Connection timeout')
      : errorType === 'not_found'
      ? new Error('Tool not found')
      : errorType === 'rate_limit'
      ? new Error('Rate limit exceeded')
      : new Error('MCP server error');

    Object.values(serverMocks).forEach((server: any) => {
      server.executeTool.mockRejectedValue(error);
    });
  }
};

// ===== VALIDATION HELPERS =====

export const validationHelpers = {
  /**
   * Validate earthquake data structure
   */
  validateEarthquake: (earthquake: any) => {
    const required = ['id', 'type', 'magnitude', 'location', 'timestamp'];
    const missing = required.filter(field => !earthquake[field]);
    
    return {
      valid: missing.length === 0,
      missing_fields: missing,
      has_coordinates: !!(earthquake.location?.coordinates?.latitude && earthquake.location?.coordinates?.longitude),
      magnitude_valid: typeof earthquake.magnitude === 'number' && earthquake.magnitude >= 0 && earthquake.magnitude <= 10
    };
  },

  /**
   * Validate agent configuration
   */
  validateAgentConfig: (config: any) => {
    const requiredFields = ['specialization', 'urgency'];
    const validUrgencyLevels = ['low', 'medium', 'high', 'critical', 'extreme'];
    
    return {
      valid: requiredFields.every(field => config[field]),
      urgency_valid: validUrgencyLevels.includes(config.urgency),
      has_tools: Array.isArray(config.tools) && config.tools.length > 0
    };
  },

  /**
   * Validate coordinates
   */
  validateCoordinates: (lat: number, lon: number) => {
    return {
      valid: lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180,
      latitude_valid: lat >= -90 && lat <= 90,
      longitude_valid: lon >= -180 && lon <= 180
    };
  }
};

// ===== TIME AND DATE HELPERS =====

export const timeHelpers = {
  /**
   * Create dates relative to now
   */
  relativeDate: (offset: string) => {
    const now = new Date();
    const match = offset.match(/^([+-]?\d+)(s|m|h|d)$/);
    
    if (!match) throw new Error('Invalid offset format. Use format like "+1h", "-30m", "5d"');
    
    const [, amount, unit] = match;
    const num = parseInt(amount);
    
    switch (unit) {
      case 's': return new Date(now.getTime() + num * 1000);
      case 'm': return new Date(now.getTime() + num * 60000);
      case 'h': return new Date(now.getTime() + num * 3600000);
      case 'd': return new Date(now.getTime() + num * 86400000);
      default: return now;
    }
  },

  /**
   * Create time ranges for testing
   */
  createTimeRange: (start: string, end: string) => ({
    start: timeHelpers.relativeDate(start),
    end: timeHelpers.relativeDate(end)
  }),

  /**
   * Check if date is within range
   */
  isInTimeRange: (date: Date, start: Date, end: Date) => {
    return date >= start && date <= end;
  }
};

// ===== PERFORMANCE HELPERS =====

export const performanceHelpers = {
  /**
   * Measure execution time of async functions
   */
  measureTime: async <T>(fn: () => Promise<T>): Promise<{ result: T; duration: number }> => {
    const start = performance.now();
    const result = await fn();
    const end = performance.now();
    
    return {
      result,
      duration: Math.round(end - start)
    };
  },

  /**
   * Create performance assertions
   */
  expectPerformance: (duration: number) => ({
    toBeLessThan: (threshold: number) => {
      if (duration >= threshold) {
        throw new Error(`Expected execution time ${duration}ms to be less than ${threshold}ms`);
      }
    },
    toBeGreaterThan: (threshold: number) => {
      if (duration <= threshold) {
        throw new Error(`Expected execution time ${duration}ms to be greater than ${threshold}ms`);
      }
    }
  })
};

// ===== TEST SETUP HELPERS =====

export const testSetupHelpers = {
  /**
   * Setup complete test environment
   */
  setupTestEnvironment: () => {
    const user = mockDataGenerators.createUser();
    const earthquakes = mockDataGenerators.createEarthquakeBatch(3);
    const agents = earthquakes.map(eq => 
      mockDataGenerators.createAgent({ disaster_id: eq.id })
    );
    const token = authHelpers.createValidToken(user.id);

    const dbMocks = dbMockHelpers.createDbMocks();
    dbMockHelpers.setupSuccessfulDbMocks(dbMocks, user, earthquakes, agents);

    const mcpMocks = mcpMockHelpers.createMcpServerMocks();
    mcpMockHelpers.setupSuccessfulMcpResponses(mcpMocks);

    return {
      user,
      earthquakes,
      agents,
      token,
      dbMocks,
      mcpMocks
    };
  },

  /**
   * Cleanup test environment
   */
  cleanupTestEnvironment: () => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
    delete (global as any).fetch;
  }
};

// ===== ASSERTION HELPERS =====

export const assertionHelpers = {
  /**
   * Assert earthquake data structure
   */
  expectValidEarthquake: (earthquake: any) => {
    expect(earthquake).toMatchObject({
      id: expect.any(String),
      type: 'earthquake',
      magnitude: expect.any(Number),
      location: expect.objectContaining({
        name: expect.any(String),
        coordinates: expect.objectContaining({
          latitude: expect.any(Number),
          longitude: expect.any(Number),
          depth: expect.any(Number)
        })
      }),
      timestamp: expect.any(Date),
      alertLevel: expect.stringMatching(/^(green|yellow|orange|red)$/),
      tsunami: expect.any(Boolean)
    });
  },

  /**
   * Assert agent data structure
   */
  expectValidAgent: (agent: any) => {
    expect(agent).toMatchObject({
      id: expect.any(String),
      disaster_id: expect.any(String),
      agent_type: expect.any(String),
      tools: expect.arrayContaining([expect.any(String)]),
      status: expect.stringMatching(/^(active|inactive|error)$/),
      created_at: expect.any(Date),
      configuration: expect.objectContaining({
        specialization: expect.any(String),
        priority_level: expect.any(String),
        urgency: expect.any(String)
      })
    });
  },

  /**
   * Assert API response structure
   */
  expectValidApiResponse: (response: any) => {
    expect(response).toMatchObject({
      success: expect.any(Boolean),
      data: expect.any(Object),
      metadata: expect.objectContaining({
        timestamp: expect.any(Date)
      })
    });
  },

  /**
   * Assert error response structure
   */
  expectValidErrorResponse: (error: any) => {
    expect(error).toMatchObject({
      success: false,
      error: expect.objectContaining({
        code: expect.any(Number),
        message: expect.any(String),
        timestamp: expect.any(Date)
      })
    });
  }
};

// Default export with all helpers
export default {
  mockDataGenerators,
  authHelpers,
  dbMockHelpers,
  apiMockHelpers,
  mcpMockHelpers,
  validationHelpers,
  timeHelpers,
  performanceHelpers,
  testSetupHelpers,
  assertionHelpers
};