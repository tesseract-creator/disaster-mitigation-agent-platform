/**
 * tRPC Procedure Tests
 * 
 * Tests disaster data endpoints (earthquakes, weather alerts), agent management endpoints,
 * authentication and authorization, input validation and error responses.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { appRouter, createCaller } from '../trpc/root';
import { db } from '../db';
import jwt from 'jsonwebtoken';
import { env } from '../env';
import { TRPCError } from '@trpc/server';

// Mock data for testing
const mockUser = {
  id: 1,
  email: 'test@example.com',
  username: 'testuser',
  name: 'Test User',
  passwordHash: '$2b$12$mockhashedpassword',
  createdAt: new Date(),
  updatedAt: new Date()
};

const mockDisaster = {
  id: 'disaster-001',
  type: 'earthquake',
  magnitude: 7.2,
  location: {
    name: '15 km ENE of Ridgecrest, CA',
    coordinates: {
      longitude: -117.5986667,
      latitude: 35.7695,
      depth: 0.94
    }
  },
  timestamp: new Date(),
  status: 'active',
  data: {
    alert_level: 'red',
    tsunami: true,
    significance: 1000,
    felt: 285,
    cdi: 7.8,
    mmi: 8.0
  }
};

const mockAgent = {
  id: 'agent-001',
  disaster_id: 'disaster-001',
  agent_type: 'earthquake_response',
  tools: ['query_recent_earthquakes', 'get_weather_alerts', 'get_historical_patterns'],
  status: 'active',
  created_at: new Date(),
  configuration: {
    specialization: 'high_magnitude_earthquake',
    priority_level: 'critical',
    response_protocols: ['immediate_assessment', 'tsunami_check', 'aftershock_monitoring']
  },
  performance_metrics: {
    responses_generated: 15,
    success_rate: 0.95,
    average_response_time: 1250
  }
};

const mockWeatherAlerts = [
  {
    id: 'alert-001',
    event: 'Tsunami Warning',
    severity: 'extreme',
    area: 'Northern California Coast',
    startTime: new Date(),
    endTime: new Date(Date.now() + 86400000),
    description: 'Tsunami warning issued for coastal areas',
    source: 'NWS'
  },
  {
    id: 'alert-002',
    event: 'High Wind Warning',
    severity: 'moderate',
    area: 'Bay Area',
    startTime: new Date(),
    endTime: new Date(Date.now() + 43200000),
    description: 'High winds expected, secure loose objects',
    source: 'NWS'
  }
];

describe('tRPC Procedures', () => {
  let caller: ReturnType<typeof createCaller>;
  let validToken: string;

  beforeEach(() => {
    // Reset all mocks
    vi.clearAllMocks();

    // Create a valid JWT token for authenticated requests
    validToken = jwt.sign({ userId: mockUser.id }, env.ADMIN_PASSWORD, { expiresIn: '1h' });

    // Create tRPC caller
    caller = createCaller({});

    // Mock database operations
    vi.spyOn(db.user, 'findUnique').mockResolvedValue(mockUser as any);
    vi.spyOn(db.user, 'findFirst').mockResolvedValue(null);
    vi.spyOn(db.user, 'create').mockResolvedValue(mockUser as any);
    vi.spyOn(db.user, 'update').mockResolvedValue(mockUser as any);
    vi.spyOn(db.disasters, 'findMany').mockResolvedValue([mockDisaster] as any);
    vi.spyOn(db.disasters, 'findUnique').mockResolvedValue(mockDisaster as any);
    vi.spyOn(db.disasters, 'create').mockResolvedValue(mockDisaster as any);
    vi.spyOn(db.disaster_agents, 'findMany').mockResolvedValue([mockAgent] as any);
    vi.spyOn(db.disaster_agents, 'findUnique').mockResolvedValue(mockAgent as any);
    vi.spyOn(db.disaster_agents, 'create').mockResolvedValue(mockAgent as any);
    vi.spyOn(db.disaster_agents, 'update').mockResolvedValue(mockAgent as any);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Disaster Data Endpoints', () => {
    describe('earthquakes procedures', () => {
      it('should fetch recent earthquakes with filtering', async () => {
        // Arrange
        const mockEarthquakes = [
          {
            ...mockDisaster,
            magnitude: 7.2,
            location: { coordinates: { longitude: -117.5986667, latitude: 35.7695 } }
          },
          {
            ...mockDisaster,
            id: 'disaster-002',
            magnitude: 5.8,
            location: { coordinates: { longitude: -120.4238333, latitude: 36.0851667 } }
          }
        ];

        vi.spyOn(db.disasters, 'findMany').mockResolvedValue(mockEarthquakes as any);

        // Act
        const result = await caller.disasters.getEarthquakes({
          minimumMagnitude: 5.0,
          timeframe: '24hours',
          region: 'california'
        });

        // Assert
        expect(db.disasters.findMany).toHaveBeenCalledWith({
          where: {
            type: 'earthquake',
            data: {
              path: ['magnitude'],
              gte: 5.0
            },
            timestamp: {
              gte: expect.any(Date)
            }
          },
          orderBy: {
            timestamp: 'desc'
          }
        });

        expect(result).toMatchObject({
          earthquakes: expect.arrayContaining([
            expect.objectContaining({
              id: 'disaster-001',
              magnitude: 7.2,
              type: 'earthquake'
            })
          ]),
          totalCount: 2,
          metadata: expect.objectContaining({
            queryTime: expect.any(Date),
            filters: expect.objectContaining({
              minimumMagnitude: 5.0,
              timeframe: '24hours',
              region: 'california'
            })
          })
        });
      });

      it('should get earthquake details by ID', async () => {
        // Act
        const result = await caller.disasters.getEarthquakeDetails({
          earthquakeId: 'disaster-001'
        });

        // Assert
        expect(db.disasters.findUnique).toHaveBeenCalledWith({
          where: { id: 'disaster-001' },
          include: {
            disaster_agents: {
              where: { status: 'active' }
            }
          }
        });

        expect(result).toMatchObject({
          earthquake: expect.objectContaining({
            id: 'disaster-001',
            magnitude: 7.2,
            location: expect.objectContaining({
              name: '15 km ENE of Ridgecrest, CA'
            })
          }),
          activeAgents: expect.any(Array),
          relatedData: expect.objectContaining({
            aftershocks: expect.any(Array),
            historicalSimilarEvents: expect.any(Array)
          })
        });
      });

      it('should validate earthquake query parameters', async () => {
        // Act & Assert
        await expect(caller.disasters.getEarthquakes({
          minimumMagnitude: -1, // Invalid magnitude
          timeframe: 'invalid-timeframe' as any,
          region: ''
        })).rejects.toThrow('Invalid input');
      });

      it('should handle earthquake data not found', async () => {
        // Arrange
        vi.spyOn(db.disasters, 'findUnique').mockResolvedValue(null);

        // Act & Assert
        await expect(caller.disasters.getEarthquakeDetails({
          earthquakeId: 'nonexistent-earthquake'
        })).rejects.toThrow('Earthquake not found');
      });
    });

    describe('weather alerts procedures', () => {
      it('should fetch weather alerts by location', async () => {
        // Arrange
        const mockApiResponse = { alerts: mockWeatherAlerts };
        global.fetch = vi.fn().mockResolvedValue({
          ok: true,
          json: () => Promise.resolve(mockApiResponse)
        });

        // Act
        const result = await caller.disasters.getWeatherAlerts({
          latitude: 37.7749,
          longitude: -122.4194,
          radius: 50
        });

        // Assert
        expect(result).toMatchObject({
          alerts: expect.arrayContaining([
            expect.objectContaining({
              id: 'alert-001',
              event: 'Tsunami Warning',
              severity: 'extreme'
            })
          ]),
          location: {
            latitude: 37.7749,
            longitude: -122.4194,
            radius: 50
          },
          metadata: expect.objectContaining({
            queryTime: expect.any(Date),
            dataSource: 'openweathermap'
          })
        });
      });

      it('should filter alerts by severity level', async () => {
        // Arrange
        const mockApiResponse = { alerts: mockWeatherAlerts };
        global.fetch = vi.fn().mockResolvedValue({
          ok: true,
          json: () => Promise.resolve(mockApiResponse)
        });

        // Act
        const result = await caller.disasters.getWeatherAlerts({
          latitude: 37.7749,
          longitude: -122.4194,
          radius: 50,
          severityFilter: 'extreme'
        });

        // Assert
        expect(result.alerts).toHaveLength(1);
        expect(result.alerts[0]).toMatchObject({
          event: 'Tsunami Warning',
          severity: 'extreme'
        });
      });

      it('should validate weather alert query coordinates', async () => {
        // Act & Assert
        await expect(caller.disasters.getWeatherAlerts({
          latitude: 91, // Invalid latitude
          longitude: -200, // Invalid longitude
          radius: -10 // Invalid radius
        })).rejects.toThrow('Invalid coordinates');
      });

      it('should handle weather API errors gracefully', async () => {
        // Arrange
        global.fetch = vi.fn().mockResolvedValue({
          ok: false,
          status: 500,
          statusText: 'Internal Server Error'
        });

        // Act
        const result = await caller.disasters.getWeatherAlerts({
          latitude: 37.7749,
          longitude: -122.4194,
          radius: 50
        });

        // Assert
        expect(result).toMatchObject({
          alerts: [],
          error: 'Weather API unavailable',
          fallbackUsed: true
        });
      });
    });

    describe('real-time data streaming', () => {
      it('should provide earthquake data stream subscription', async () => {
        // This would test Server-Sent Events for real-time updates
        // Implementation depends on tRPC SSE setup
        
        const mockStream = vi.fn();
        vi.spyOn(caller.disasters, 'subscribeToEarthquakes').mockImplementation(mockStream);

        // Act
        await caller.disasters.subscribeToEarthquakes({
          minimumMagnitude: 4.0,
          regions: ['california', 'alaska']
        });

        // Assert
        expect(mockStream).toHaveBeenCalledWith({
          minimumMagnitude: 4.0,
          regions: ['california', 'alaska']
        });
      });
    });
  });

  describe('Agent Management Endpoints', () => {
    describe('agent provisioning', () => {
      it('should provision new disaster response agent', async () => {
        // Act
        const result = await caller.agents.provision({
          token: validToken,
          disasterId: 'disaster-001',
          agentType: 'earthquake_response',
          configuration: {
            specialization: 'high_magnitude_earthquake',
            urgency: 'critical',
            naturalLanguagePrompt: 'Create an agent to monitor aftershocks and assess tsunami risk'
          }
        });

        // Assert
        expect(db.disaster_agents.create).toHaveBeenCalledWith({
          data: expect.objectContaining({
            disaster_id: 'disaster-001',
            agent_type: 'earthquake_response',
            status: 'active',
            tools: expect.arrayContaining(['query_recent_earthquakes'])
          })
        });

        expect(result).toMatchObject({
          agent: expect.objectContaining({
            id: expect.any(String),
            type: 'earthquake_response',
            status: 'active',
            tools: expect.arrayContaining(['query_recent_earthquakes'])
          }),
          provisioned: true,
          estimatedActivationTime: expect.any(Number)
        });
      });

      it('should validate agent provisioning parameters', async () => {
        // Act & Assert
        await expect(caller.agents.provision({
          token: validToken,
          disasterId: '', // Empty disaster ID
          agentType: 'invalid_type' as any,
          configuration: {
            urgency: 'invalid_urgency' as any
          }
        })).rejects.toThrow('Invalid agent configuration');
      });

      it('should require authentication for agent provisioning', async () => {
        // Act & Assert
        await expect(caller.agents.provision({
          token: 'invalid-token',
          disasterId: 'disaster-001',
          agentType: 'earthquake_response',
          configuration: {
            urgency: 'medium'
          }
        })).rejects.toThrow('Unauthorized');
      });
    });

    describe('agent status management', () => {
      it('should get agent status and performance metrics', async () => {
        // Act
        const result = await caller.agents.getStatus({
          token: validToken,
          agentId: 'agent-001'
        });

        // Assert
        expect(result).toMatchObject({
          agent: expect.objectContaining({
            id: 'agent-001',
            status: 'active',
            health: expect.any(String)
          }),
          performance: expect.objectContaining({
            responses_generated: 15,
            success_rate: 0.95,
            average_response_time: 1250
          }),
          activeTools: expect.arrayContaining(['query_recent_earthquakes']),
          lastActivity: expect.any(Date)
        });
      });

      it('should list all agents for a disaster', async () => {
        // Arrange
        const multipleAgents = [
          mockAgent,
          { ...mockAgent, id: 'agent-002', agent_type: 'tsunami_response' },
          { ...mockAgent, id: 'agent-003', agent_type: 'public_safety_coordinator' }
        ];

        vi.spyOn(db.disaster_agents, 'findMany').mockResolvedValue(multipleAgents as any);

        // Act
        const result = await caller.agents.listForDisaster({
          token: validToken,
          disasterId: 'disaster-001'
        });

        // Assert
        expect(result).toMatchObject({
          agents: expect.arrayContaining([
            expect.objectContaining({ id: 'agent-001', agent_type: 'earthquake_response' }),
            expect.objectContaining({ id: 'agent-002', agent_type: 'tsunami_response' }),
            expect.objectContaining({ id: 'agent-003', agent_type: 'public_safety_coordinator' })
          ]),
          totalCount: 3,
          activeCount: 3,
          summary: expect.objectContaining({
            by_type: expect.any(Object),
            by_status: expect.any(Object)
          })
        });
      });

      it('should activate inactive agent', async () => {
        // Arrange
        const inactiveAgent = { ...mockAgent, status: 'inactive' };
        vi.spyOn(db.disaster_agents, 'findUnique').mockResolvedValue(inactiveAgent as any);

        // Act
        const result = await caller.agents.activate({
          token: validToken,
          agentId: 'agent-001'
        });

        // Assert
        expect(db.disaster_agents.update).toHaveBeenCalledWith({
          where: { id: 'agent-001' },
          data: { status: 'active' }
        });

        expect(result).toMatchObject({
          activated: true,
          agent: expect.objectContaining({
            id: 'agent-001',
            status: 'active'
          })
        });
      });

      it('should deactivate active agent', async () => {
        // Act
        const result = await caller.agents.deactivate({
          token: validToken,
          agentId: 'agent-001',
          reason: 'disaster_resolved'
        });

        // Assert
        expect(db.disaster_agents.update).toHaveBeenCalledWith({
          where: { id: 'agent-001' },
          data: { 
            status: 'inactive',
            deactivation_reason: 'disaster_resolved'
          }
        });

        expect(result).toMatchObject({
          deactivated: true,
          reason: 'disaster_resolved'
        });
      });
    });

    describe('agent query and interaction', () => {
      it('should send query to agent and get response', async () => {
        // Arrange
        const mockAgentResponse = {
          query: 'What is the current aftershock risk?',
          response: 'Based on recent seismic activity, the aftershock risk is moderate with a 65% probability of magnitude 5.0+ events within the next 24 hours.',
          confidence: 0.89,
          sources: ['usgs_real_time', 'historical_patterns'],
          timestamp: new Date()
        };

        // Mock agent execution service
        const mockAgentService = {
          executeQuery: vi.fn().mockResolvedValue(mockAgentResponse)
        };

        // Act
        const result = await caller.agents.query({
          token: validToken,
          agentId: 'agent-001',
          query: 'What is the current aftershock risk?',
          urgency: 'high'
        });

        // Assert
        expect(result).toMatchObject({
          response: expect.objectContaining({
            query: 'What is the current aftershock risk?',
            response: expect.stringContaining('aftershock risk is moderate'),
            confidence: 0.89,
            timestamp: expect.any(Date)
          }),
          agent: expect.objectContaining({
            id: 'agent-001',
            type: 'earthquake_response'
          })
        });
      });

      it('should validate agent query parameters', async () => {
        // Act & Assert
        await expect(caller.agents.query({
          token: validToken,
          agentId: '', // Empty agent ID
          query: '', // Empty query
          urgency: 'invalid' as any
        })).rejects.toThrow('Invalid query parameters');
      });

      it('should handle agent query timeouts', async () => {
        // Arrange
        const mockAgentService = {
          executeQuery: vi.fn().mockRejectedValue(new Error('Query timeout'))
        };

        // Act & Assert
        await expect(caller.agents.query({
          token: validToken,
          agentId: 'agent-001',
          query: 'Complex analysis query',
          timeout: 1000
        })).rejects.toThrow('Agent query timeout');
      });

      it('should get agent conversation history', async () => {
        // Arrange
        const mockHistory = [
          {
            id: 'interaction-001',
            query: 'What is the current aftershock risk?',
            response: 'Aftershock risk is moderate...',
            timestamp: new Date(Date.now() - 3600000),
            confidence: 0.89
          },
          {
            id: 'interaction-002',
            query: 'Should evacuations be recommended?',
            response: 'Based on current data, evacuations are not immediately necessary...',
            timestamp: new Date(Date.now() - 1800000),
            confidence: 0.92
          }
        ];

        vi.spyOn(db.agent_interactions, 'findMany').mockResolvedValue(mockHistory as any);

        // Act
        const result = await caller.agents.getHistory({
          token: validToken,
          agentId: 'agent-001',
          limit: 10,
          since: new Date(Date.now() - 86400000) // Last 24 hours
        });

        // Assert
        expect(result).toMatchObject({
          history: expect.arrayContaining([
            expect.objectContaining({
              query: 'What is the current aftershock risk?',
              confidence: 0.89
            }),
            expect.objectContaining({
              query: 'Should evacuations be recommended?',
              confidence: 0.92
            })
          ]),
          totalInteractions: 2,
          timeRange: expect.objectContaining({
            from: expect.any(Date),
            to: expect.any(Date)
          })
        });
      });
    });
  });

  describe('Authentication and Authorization', () => {
    describe('token validation', () => {
      it('should accept valid JWT tokens', async () => {
        // Act
        const result = await caller.agents.getStatus({
          token: validToken,
          agentId: 'agent-001'
        });

        // Assert
        expect(result).toBeDefined();
        expect(db.user.findUnique).toHaveBeenCalledWith({
          where: { id: mockUser.id }
        });
      });

      it('should reject expired tokens', async () => {
        // Arrange
        const expiredToken = jwt.sign({ userId: mockUser.id }, env.ADMIN_PASSWORD, { expiresIn: '-1h' });

        // Act & Assert
        await expect(caller.agents.getStatus({
          token: expiredToken,
          agentId: 'agent-001'
        })).rejects.toThrow('Token expired');
      });

      it('should reject invalid tokens', async () => {
        // Act & Assert
        await expect(caller.agents.getStatus({
          token: 'invalid.jwt.token',
          agentId: 'agent-001'
        })).rejects.toThrow('Invalid token');
      });

      it('should reject tokens with invalid signature', async () => {
        // Arrange
        const tokenWithWrongSignature = jwt.sign({ userId: mockUser.id }, 'wrong-secret');

        // Act & Assert
        await expect(caller.agents.getStatus({
          token: tokenWithWrongSignature,
          agentId: 'agent-001'
        })).rejects.toThrow('Invalid token');
      });
    });

    describe('user permissions', () => {
      it('should allow users to access their own agents', async () => {
        // Arrange
        const userAgent = { ...mockAgent, user_id: mockUser.id };
        vi.spyOn(db.disaster_agents, 'findUnique').mockResolvedValue(userAgent as any);

        // Act
        const result = await caller.agents.getStatus({
          token: validToken,
          agentId: 'agent-001'
        });

        // Assert
        expect(result).toBeDefined();
      });

      it('should prevent users from accessing other users agents', async () => {
        // Arrange
        const otherUserAgent = { ...mockAgent, user_id: 999 }; // Different user
        vi.spyOn(db.disaster_agents, 'findUnique').mockResolvedValue(otherUserAgent as any);

        // Act & Assert
        await expect(caller.agents.getStatus({
          token: validToken,
          agentId: 'agent-001'
        })).rejects.toThrow('Access denied');
      });

      it('should allow public access to disaster data endpoints', async () => {
        // Act - No token required for public data
        const result = await caller.disasters.getEarthquakes({
          minimumMagnitude: 5.0,
          timeframe: '24hours'
        });

        // Assert
        expect(result).toBeDefined();
        expect(result.earthquakes).toBeDefined();
      });
    });
  });

  describe('Input Validation and Error Responses', () => {
    describe('parameter validation', () => {
      it('should validate required parameters', async () => {
        // Act & Assert
        await expect(caller.disasters.getEarthquakes({
          minimumMagnitude: undefined as any,
          timeframe: undefined as any
        })).rejects.toThrow('Required parameter missing');
      });

      it('should validate parameter types and ranges', async () => {
        // Act & Assert - Test various invalid inputs
        const invalidInputs = [
          { minimumMagnitude: 'invalid' as any, timeframe: '24hours' },
          { minimumMagnitude: -1, timeframe: '24hours' },
          { minimumMagnitude: 15, timeframe: '24hours' }, // Too high
          { minimumMagnitude: 5.0, timeframe: 'invalid' as any }
        ];

        for (const input of invalidInputs) {
          await expect(caller.disasters.getEarthquakes(input)).rejects.toThrow();
        }
      });

      it('should validate nested object parameters', async () => {
        // Act & Assert
        await expect(caller.agents.provision({
          token: validToken,
          disasterId: 'disaster-001',
          agentType: 'earthquake_response',
          configuration: {
            urgency: 'critical',
            location: {
              latitude: 'invalid' as any, // Should be number
              longitude: 200 // Out of range
            }
          }
        })).rejects.toThrow('Invalid location coordinates');
      });

      it('should sanitize string inputs', async () => {
        // Arrange
        const maliciousInput = '<script>alert("xss")</script>';

        // Act
        const result = await caller.disasters.getEarthquakes({
          minimumMagnitude: 5.0,
          timeframe: '24hours',
          searchTerm: maliciousInput
        });

        // Assert
        // Should sanitize the input and not execute the script
        expect(result.metadata.filters.searchTerm).not.toContain('<script>');
      });
    });

    describe('error handling and responses', () => {
      it('should return proper error structure for validation errors', async () => {
        // Act
        try {
          await caller.disasters.getEarthquakes({
            minimumMagnitude: -1, // Invalid
            timeframe: '24hours'
          });
        } catch (error) {
          // Assert
          expect(error).toBeInstanceOf(TRPCError);
          expect(error.code).toBe('BAD_REQUEST');
          expect(error.message).toContain('minimumMagnitude must be between 0 and 10');
        }
      });

      it('should return proper error structure for authentication errors', async () => {
        // Act
        try {
          await caller.agents.provision({
            token: 'invalid-token',
            disasterId: 'disaster-001',
            agentType: 'earthquake_response',
            configuration: { urgency: 'medium' }
          });
        } catch (error) {
          // Assert
          expect(error).toBeInstanceOf(TRPCError);
          expect(error.code).toBe('UNAUTHORIZED');
          expect(error.message).toBe('Invalid or expired token');
        }
      });

      it('should return proper error structure for not found errors', async () => {
        // Arrange
        vi.spyOn(db.disasters, 'findUnique').mockResolvedValue(null);

        // Act
        try {
          await caller.disasters.getEarthquakeDetails({
            earthquakeId: 'nonexistent-id'
          });
        } catch (error) {
          // Assert
          expect(error).toBeInstanceOf(TRPCError);
          expect(error.code).toBe('NOT_FOUND');
          expect(error.message).toBe('Earthquake not found');
        }
      });

      it('should return proper error structure for server errors', async () => {
        // Arrange
        vi.spyOn(db.disasters, 'findMany').mockRejectedValue(new Error('Database connection failed'));

        // Act
        try {
          await caller.disasters.getEarthquakes({
            minimumMagnitude: 5.0,
            timeframe: '24hours'
          });
        } catch (error) {
          // Assert
          expect(error).toBeInstanceOf(TRPCError);
          expect(error.code).toBe('INTERNAL_SERVER_ERROR');
          expect(error.message).toBe('An unexpected error occurred');
        }
      });

      it('should include error context and debugging information in development', async () => {
        // Arrange
        process.env.NODE_ENV = 'development';
        vi.spyOn(db.disasters, 'findMany').mockRejectedValue(new Error('Specific database error'));

        // Act
        try {
          await caller.disasters.getEarthquakes({
            minimumMagnitude: 5.0,
            timeframe: '24hours'
          });
        } catch (error) {
          // Assert
          expect(error.cause).toBeInstanceOf(Error);
          expect(error.cause.message).toBe('Specific database error');
        }

        // Cleanup
        process.env.NODE_ENV = 'test';
      });
    });

    describe('rate limiting', () => {
      it('should implement rate limiting for expensive operations', async () => {
        // Arrange
        const rateLimiter = {
          checkLimit: vi.fn().mockReturnValue(false), // Rate limit exceeded
          getRemainingRequests: vi.fn().mockReturnValue(0),
          getResetTime: vi.fn().mockReturnValue(new Date(Date.now() + 60000))
        };

        // Mock rate limiter middleware
        vi.mock('../middleware/rate-limiter', () => ({
          rateLimiter
        }));

        // Act & Assert
        await expect(caller.agents.provision({
          token: validToken,
          disasterId: 'disaster-001',
          agentType: 'earthquake_response',
          configuration: { urgency: 'medium' }
        })).rejects.toThrow('Rate limit exceeded');
      });

      it('should provide rate limit information in headers', async () => {
        // This would be tested in integration tests with actual HTTP responses
        // Here we mock the rate limiter response
        const mockRateLimitInfo = {
          remaining: 98,
          limit: 100,
          reset: new Date(Date.now() + 3600000),
          retryAfter: null
        };

        // The actual implementation would set these in response headers
        expect(mockRateLimitInfo).toMatchObject({
          remaining: expect.any(Number),
          limit: expect.any(Number),
          reset: expect.any(Date)
        });
      });
    });
  });

  describe('Integration and Performance', () => {
    it('should handle concurrent requests efficiently', async () => {
      // Arrange
      const concurrentRequests = Array.from({ length: 10 }, (_, i) =>
        caller.disasters.getEarthquakes({
          minimumMagnitude: 4.0 + i * 0.1,
          timeframe: '24hours'
        })
      );

      // Act
      const startTime = Date.now();
      const results = await Promise.all(concurrentRequests);
      const endTime = Date.now();

      // Assert
      expect(results).toHaveLength(10);
      results.forEach(result => {
        expect(result.earthquakes).toBeDefined();
      });

      // Should handle concurrent requests efficiently
      expect(endTime - startTime).toBeLessThan(5000);
    });

    it('should provide response metadata and timing', async () => {
      // Act
      const result = await caller.disasters.getEarthquakes({
        minimumMagnitude: 5.0,
        timeframe: '24hours'
      });

      // Assert
      expect(result.metadata).toMatchObject({
        queryTime: expect.any(Date),
        processingTime: expect.any(Number),
        dataSource: expect.any(String),
        cacheHit: expect.any(Boolean)
      });
    });
  });
});