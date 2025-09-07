/**
 * Agent Provisioning Tests
 * 
 * Tests natural language agent creation from disaster events, MCP tool assignment,
 * agent lifecycle management, and agent response validation.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AgentProvisioner } from '../agents/provisioner';
import { AgentLifecycleManager } from '../agents/lifecycle-manager';
import { McpToolRegistry } from '../mcp/tool-registry';
import { DisasterEventAnalyzer } from '../utils/disaster-analyzer';
import { db } from '../db';

// Mock disaster events for agent creation
const mockEarthquakeEvent = {
  id: 'eq-001',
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
  alertLevel: 'red',
  tsunami: true,
  timestamp: new Date(),
  significance: 1000,
  source: 'usgs',
  metadata: {
    felt: 285,
    cdi: 7.8,
    mmi: 8.0,
    gap: 51,
    dmin: 0.08
  }
};

const mockTsunamiEvent = {
  id: 'ts-001',
  type: 'weather_alert',
  event: 'Tsunami Warning',
  severity: 'extreme',
  location: {
    name: 'Northern California Coast',
    coordinates: {
      longitude: -122.4194,
      latitude: 37.7749
    }
  },
  startTime: new Date(),
  endTime: new Date(Date.now() + 86400000),
  description: 'A tsunami warning is in effect for the coastal areas of Northern California.',
  tags: ['Tsunami', 'Coastal'],
  source: 'openweather'
};

const mockMcpTools = {
  'weather-news': {
    tools: [
      {
        name: 'get_weather_alerts',
        description: 'Get weather alerts for a specific location',
        inputSchema: {
          type: 'object',
          properties: {
            lat: { type: 'number' },
            lon: { type: 'number' },
            radius: { type: 'number' }
          }
        }
      },
      {
        name: 'search_disaster_news',
        description: 'Search for disaster-related news',
        inputSchema: {
          type: 'object',
          properties: {
            keywords: { type: 'array', items: { type: 'string' } },
            timeframe: { type: 'string' }
          }
        }
      },
      {
        name: 'get_evacuation_routes',
        description: 'Get evacuation routes for a location',
        inputSchema: {
          type: 'object',
          properties: {
            location: { type: 'string' }
          }
        }
      }
    ]
  },
  'disaster-database': {
    tools: [
      {
        name: 'query_recent_earthquakes',
        description: 'Query recent earthquake data',
        inputSchema: {
          type: 'object',
          properties: {
            magnitude_min: { type: 'number' },
            region: { type: 'string' }
          }
        }
      },
      {
        name: 'get_historical_patterns',
        description: 'Get historical disaster patterns',
        inputSchema: {
          type: 'object',
          properties: {
            disaster_type: { type: 'string' },
            location: { type: 'string' }
          }
        }
      },
      {
        name: 'find_similar_events',
        description: 'Find similar historical events',
        inputSchema: {
          type: 'object',
          properties: {
            current_event: { type: 'object' }
          }
        }
      }
    ]
  }
};

// Mock database responses
const mockAgentRecord = {
  id: 'agent-001',
  disaster_id: 'eq-001',
  agent_type: 'earthquake_response',
  tools: ['get_weather_alerts', 'query_recent_earthquakes', 'get_historical_patterns'],
  status: 'active',
  created_at: new Date(),
  configuration: {
    specialization: 'high_magnitude_earthquake',
    priority_level: 'critical',
    response_protocols: ['immediate_assessment', 'tsunami_check', 'aftershock_monitoring']
  },
  performance_metrics: {
    responses_generated: 0,
    success_rate: 0,
    average_response_time: 0
  }
};

describe('Agent Provisioning System', () => {
  let agentProvisioner: AgentProvisioner;
  let lifecycleManager: AgentLifecycleManager;
  let toolRegistry: McpToolRegistry;
  let disasterAnalyzer: DisasterEventAnalyzer;

  beforeEach(() => {
    // Reset all mocks
    vi.clearAllMocks();

    // Initialize services
    toolRegistry = new McpToolRegistry();
    disasterAnalyzer = new DisasterEventAnalyzer();
    lifecycleManager = new AgentLifecycleManager(db);
    agentProvisioner = new AgentProvisioner({
      toolRegistry,
      disasterAnalyzer,
      lifecycleManager,
      database: db
    });

    // Mock tool registry
    vi.spyOn(toolRegistry, 'getAvailableTools').mockReturnValue(mockMcpTools);
    
    // Mock database operations
    vi.spyOn(db.disaster_agents, 'create').mockResolvedValue(mockAgentRecord as any);
    vi.spyOn(db.disaster_agents, 'findMany').mockResolvedValue([mockAgentRecord] as any);
    vi.spyOn(db.disaster_agents, 'findUnique').mockResolvedValue(mockAgentRecord as any);
    vi.spyOn(db.disaster_agents, 'update').mockResolvedValue(mockAgentRecord as any);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Natural Language Agent Creation', () => {
    it('should create earthquake response agent from disaster event', async () => {
      // Arrange
      const naturalLanguagePrompt = 'Create an emergency response agent for this major earthquake in California that can monitor aftershocks and assess tsunami risk';

      // Act
      const agent = await agentProvisioner.createAgentFromDisaster({
        event: mockEarthquakeEvent,
        prompt: naturalLanguagePrompt,
        urgency: 'critical'
      });

      // Assert
      expect(agent).toMatchObject({
        id: expect.any(String),
        type: 'earthquake_response',
        specialization: 'high_magnitude_earthquake',
        tools: expect.arrayContaining([
          'query_recent_earthquakes',
          'get_historical_patterns',
          'get_weather_alerts'
        ]),
        status: 'active',
        configuration: expect.objectContaining({
          priority_level: 'critical',
          response_protocols: expect.arrayContaining([
            'immediate_assessment',
            'tsunami_check',
            'aftershock_monitoring'
          ])
        })
      });

      expect(db.disaster_agents.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          disaster_id: 'eq-001',
          agent_type: 'earthquake_response',
          status: 'active',
          tools: expect.arrayContaining(['query_recent_earthquakes'])
        })
      });
    });

    it('should create tsunami response agent from weather alert', async () => {
      // Arrange
      const naturalLanguagePrompt = 'I need an agent that can coordinate tsunami evacuation efforts and provide real-time updates on wave heights and arrival times';

      // Act
      const agent = await agentProvisioner.createAgentFromDisaster({
        event: mockTsunamiEvent,
        prompt: naturalLanguagePrompt,
        urgency: 'extreme'
      });

      // Assert
      expect(agent).toMatchObject({
        type: 'tsunami_response',
        specialization: 'coastal_evacuation',
        tools: expect.arrayContaining([
          'get_evacuation_routes',
          'get_weather_alerts',
          'search_disaster_news'
        ]),
        status: 'active',
        configuration: expect.objectContaining({
          priority_level: 'extreme',
          response_protocols: expect.arrayContaining([
            'evacuation_coordination',
            'wave_monitoring',
            'public_alerting'
          ])
        })
      });
    });

    it('should parse natural language requirements into agent capabilities', async () => {
      // Arrange
      const complexPrompt = `Create a multi-purpose disaster agent that can:
        1. Monitor earthquake aftershocks in real-time
        2. Track weather conditions that might affect rescue operations  
        3. Search for news updates about the disaster response
        4. Find historical data about similar events for pattern analysis
        5. Coordinate with emergency services through evacuation route planning`;

      // Act
      const agent = await agentProvisioner.createAgentFromDisaster({
        event: mockEarthquakeEvent,
        prompt: complexPrompt,
        urgency: 'high'
      });

      // Assert
      expect(agent.capabilities).toEqual(expect.arrayContaining([
        'real_time_monitoring',
        'weather_tracking',
        'news_aggregation',
        'historical_analysis',
        'evacuation_coordination'
      ]));

      expect(agent.tools).toEqual(expect.arrayContaining([
        'query_recent_earthquakes',
        'get_weather_alerts',
        'search_disaster_news',
        'get_historical_patterns',
        'get_evacuation_routes'
      ]));
    });

    it('should handle ambiguous natural language input with clarification', async () => {
      // Arrange
      const ambiguousPrompt = 'Make an agent for the disaster';

      // Act
      const result = await agentProvisioner.createAgentFromDisaster({
        event: mockEarthquakeEvent,
        prompt: ambiguousPrompt,
        urgency: 'medium'
      });

      // Assert
      expect(result).toMatchObject({
        needsClarification: true,
        suggestedQuestions: expect.arrayContaining([
          'What specific aspects of the earthquake response should the agent focus on?',
          'Should the agent monitor aftershocks, coordinate evacuations, or provide public updates?',
          'What tools and data sources should the agent have access to?'
        ]),
        defaultConfiguration: expect.objectContaining({
          type: 'general_disaster_response',
          tools: expect.arrayContaining(['query_recent_earthquakes', 'get_weather_alerts'])
        })
      });
    });
  });

  describe('MCP Tool Assignment and Validation', () => {
    it('should assign appropriate tools based on disaster type', async () => {
      // Arrange
      const earthquakeEvent = mockEarthquakeEvent;
      const tsunamiEvent = mockTsunamiEvent;

      // Act
      const earthquakeAgent = await agentProvisioner.createAgentFromDisaster({
        event: earthquakeEvent,
        prompt: 'Standard earthquake response agent'
      });

      const tsunamiAgent = await agentProvisioner.createAgentFromDisaster({
        event: tsunamiEvent,
        prompt: 'Standard tsunami response agent'
      });

      // Assert
      // Earthquake agent should have seismic monitoring tools
      expect(earthquakeAgent.tools).toEqual(expect.arrayContaining([
        'query_recent_earthquakes',
        'get_historical_patterns'
      ]));

      // Tsunami agent should have evacuation and coastal monitoring tools  
      expect(tsunamiAgent.tools).toEqual(expect.arrayContaining([
        'get_evacuation_routes',
        'get_weather_alerts'
      ]));
    });

    it('should validate tool compatibility and dependencies', async () => {
      // Arrange
      const toolsWithDependency = ['get_evacuation_routes', 'get_weather_alerts'];
      
      vi.spyOn(toolRegistry, 'validateToolCompatibility')
        .mockResolvedValue({
          compatible: true,
          warnings: [],
          required_dependencies: ['location_service']
        });

      // Act
      const agent = await agentProvisioner.createAgentFromDisaster({
        event: mockTsunamiEvent,
        prompt: 'Agent for coastal evacuation',
        requiredTools: toolsWithDependency
      });

      // Assert
      expect(toolRegistry.validateToolCompatibility).toHaveBeenCalledWith(toolsWithDependency);
      expect(agent.dependencies).toEqual(['location_service']);
    });

    it('should handle tool assignment conflicts gracefully', async () => {
      // Arrange
      const conflictingTools = ['tool_a', 'tool_b'];
      
      vi.spyOn(toolRegistry, 'validateToolCompatibility')
        .mockResolvedValue({
          compatible: false,
          warnings: ['tool_a and tool_b cannot be used together'],
          conflicts: [{ tools: ['tool_a', 'tool_b'], reason: 'Resource conflict' }]
        });

      // Act & Assert
      await expect(agentProvisioner.createAgentFromDisaster({
        event: mockEarthquakeEvent,
        prompt: 'Agent with conflicting tools',
        requiredTools: conflictingTools
      })).rejects.toThrow('Tool compatibility conflict');
    });

    it('should dynamically adjust tool access based on urgency level', async () => {
      // Arrange & Act
      const criticalAgent = await agentProvisioner.createAgentFromDisaster({
        event: mockEarthquakeEvent,
        prompt: 'Emergency response agent',
        urgency: 'critical'
      });

      const lowPriorityAgent = await agentProvisioner.createAgentFromDisaster({
        event: { ...mockEarthquakeEvent, magnitude: 3.2, alertLevel: 'green' },
        prompt: 'Monitoring agent',
        urgency: 'low'
      });

      // Assert
      // Critical agents should have more tools and higher resource allocation
      expect(criticalAgent.tools.length).toBeGreaterThan(lowPriorityAgent.tools.length);
      expect(criticalAgent.resourceAllocation.priority).toBe('critical');
      expect(lowPriorityAgent.resourceAllocation.priority).toBe('low');
    });
  });

  describe('Agent Lifecycle Management', () => {
    it('should create agent with proper initialization', async () => {
      // Act
      const agent = await lifecycleManager.createAgent({
        disasterId: 'eq-001',
        type: 'earthquake_response',
        configuration: {
          specialization: 'high_magnitude_earthquake',
          tools: ['query_recent_earthquakes', 'get_historical_patterns']
        }
      });

      // Assert
      expect(agent).toMatchObject({
        id: expect.any(String),
        status: 'active',
        health: 'healthy',
        createdAt: expect.any(Date),
        lastHeartbeat: expect.any(Date),
        performance_metrics: {
          responses_generated: 0,
          success_rate: 0,
          average_response_time: 0
        }
      });
    });

    it('should activate agent and initialize tools', async () => {
      // Arrange
      const agentId = 'agent-001';
      
      // Act
      const result = await lifecycleManager.activateAgent(agentId);

      // Assert
      expect(result).toMatchObject({
        status: 'active',
        toolsInitialized: true,
        activationTimestamp: expect.any(Date)
      });

      expect(db.disaster_agents.update).toHaveBeenCalledWith({
        where: { id: agentId },
        data: expect.objectContaining({
          status: 'active'
        })
      });
    });

    it('should deactivate agent and cleanup resources', async () => {
      // Arrange
      const agentId = 'agent-001';

      // Act
      const result = await lifecycleManager.deactivateAgent(agentId, {
        reason: 'disaster_resolved',
        preserveData: true
      });

      // Assert
      expect(result).toMatchObject({
        status: 'inactive',
        deactivationReason: 'disaster_resolved',
        dataPreserved: true,
        deactivationTimestamp: expect.any(Date)
      });

      expect(db.disaster_agents.update).toHaveBeenCalledWith({
        where: { id: agentId },
        data: expect.objectContaining({
          status: 'inactive'
        })
      });
    });

    it('should handle agent health monitoring and recovery', async () => {
      // Arrange
      const agentId = 'agent-001';
      const unhealthyAgent = {
        ...mockAgentRecord,
        status: 'error',
        lastHeartbeat: new Date(Date.now() - 600000) // 10 minutes ago
      };

      vi.spyOn(db.disaster_agents, 'findUnique').mockResolvedValue(unhealthyAgent as any);

      // Act
      const healthCheck = await lifecycleManager.checkAgentHealth(agentId);
      const recovery = await lifecycleManager.recoverAgent(agentId);

      // Assert
      expect(healthCheck).toMatchObject({
        healthy: false,
        issues: expect.arrayContaining(['stale_heartbeat', 'error_status']),
        lastSeen: expect.any(Date)
      });

      expect(recovery).toMatchObject({
        recovered: true,
        actions_taken: expect.arrayContaining(['restart_agent', 'reinitialize_tools'])
      });
    });

    it('should manage agent scaling based on disaster severity', async () => {
      // Arrange
      const severityConfig = {
        low: { maxAgents: 2, resourceAllocation: 'minimal' },
        medium: { maxAgents: 5, resourceAllocation: 'standard' },
        high: { maxAgents: 10, resourceAllocation: 'enhanced' },
        critical: { maxAgents: 20, resourceAllocation: 'maximum' }
      };

      // Act
      const scalingPlan = await lifecycleManager.planAgentScaling({
        disasterSeverity: 'critical',
        currentAgentCount: 3,
        expectedLoad: 'high'
      });

      // Assert
      expect(scalingPlan).toMatchObject({
        targetAgentCount: 20,
        scaleUpRequired: true,
        resourceAllocation: 'maximum',
        estimatedScaleTime: expect.any(Number)
      });
    });
  });

  describe('Agent Response Validation and Error Handling', () => {
    it('should validate agent responses for accuracy and completeness', async () => {
      // Arrange
      const agentResponse = {
        agentId: 'agent-001',
        query: 'What is the current aftershock risk?',
        response: {
          riskLevel: 'moderate',
          probability: 0.65,
          timeframe: '24 hours',
          recommendations: [
            'Continue monitoring seismic activity',
            'Maintain emergency preparedness',
            'Check building integrity in affected areas'
          ],
          dataSource: 'usgs_real_time',
          confidence: 0.89,
          timestamp: new Date()
        }
      };

      // Act
      const validation = await lifecycleManager.validateAgentResponse(agentResponse);

      // Assert
      expect(validation).toMatchObject({
        valid: true,
        confidence: 0.89,
        completeness: 'high',
        accuracy_score: expect.any(Number),
        validation_checks: {
          data_freshness: 'pass',
          source_reliability: 'pass',
          response_completeness: 'pass',
          factual_consistency: 'pass'
        }
      });
    });

    it('should handle and recover from agent errors', async () => {
      // Arrange
      const errorScenario = {
        agentId: 'agent-001',
        error: 'MCP tool connection timeout',
        errorType: 'tool_unavailable',
        timestamp: new Date()
      };

      // Act
      const errorHandling = await lifecycleManager.handleAgentError(errorScenario);

      // Assert
      expect(errorHandling).toMatchObject({
        handled: true,
        recovery_action: 'retry_with_fallback',
        fallback_tools: expect.arrayContaining(['cached_data', 'alternative_api']),
        retry_count: 1,
        max_retries: 3
      });
    });

    it('should implement circuit breaker for failing agents', async () => {
      // Arrange
      const failingAgentId = 'agent-002';
      
      // Simulate multiple failures
      for (let i = 0; i < 5; i++) {
        await lifecycleManager.recordAgentFailure(failingAgentId, {
          error: 'Repeated API timeout',
          timestamp: new Date()
        });
      }

      // Act
      const circuitState = await lifecycleManager.checkCircuitBreaker(failingAgentId);

      // Assert
      expect(circuitState).toMatchObject({
        state: 'open',
        failure_count: 5,
        failure_threshold: 5,
        recovery_timeout: expect.any(Number),
        next_attempt: expect.any(Date)
      });
    });

    it('should provide detailed agent performance metrics', async () => {
      // Arrange
      const agentId = 'agent-001';
      
      // Mock performance data
      vi.spyOn(lifecycleManager, 'getPerformanceMetrics').mockResolvedValue({
        responses_generated: 42,
        success_rate: 0.95,
        average_response_time: 1250,
        error_rate: 0.05,
        tool_usage_stats: {
          'query_recent_earthquakes': 15,
          'get_historical_patterns': 12,
          'get_weather_alerts': 8
        },
        uptime: 0.98,
        resource_utilization: {
          cpu: 0.35,
          memory: 0.42,
          network: 0.12
        }
      });

      // Act
      const metrics = await lifecycleManager.getPerformanceMetrics(agentId);

      // Assert
      expect(metrics).toMatchObject({
        responses_generated: 42,
        success_rate: 0.95,
        average_response_time: 1250,
        error_rate: 0.05,
        uptime: 0.98,
        tool_usage_stats: expect.objectContaining({
          'query_recent_earthquakes': 15
        }),
        resource_utilization: expect.objectContaining({
          cpu: expect.any(Number),
          memory: expect.any(Number)
        })
      });
    });

    it('should handle agent communication and coordination', async () => {
      // Arrange
      const primaryAgentId = 'agent-001';
      const secondaryAgentId = 'agent-002';
      
      const coordinationMessage = {
        from: primaryAgentId,
        to: secondaryAgentId,
        type: 'data_share',
        payload: {
          earthquake_data: mockEarthquakeEvent,
          analysis_results: {
            aftershock_probability: 0.78,
            affected_population: 25000
          }
        }
      };

      // Act
      const coordination = await lifecycleManager.coordinateAgents(coordinationMessage);

      // Assert
      expect(coordination).toMatchObject({
        delivered: true,
        acknowledged: true,
        response_time: expect.any(Number),
        coordination_success: true
      });
    });
  });

  describe('Integration with Disaster Events', () => {
    it('should automatically provision agents for high-severity disasters', async () => {
      // Arrange
      const criticalEarthquake = {
        ...mockEarthquakeEvent,
        magnitude: 8.1,
        alertLevel: 'red',
        tsunami: true,
        significance: 2000
      };

      // Act
      const autoProvisionedAgents = await agentProvisioner.autoProvisionForDisaster(criticalEarthquake);

      // Assert
      expect(autoProvisionedAgents).toHaveLength(3); // Should create multiple specialized agents
      
      const agentTypes = autoProvisionedAgents.map(agent => agent.type);
      expect(agentTypes).toEqual(expect.arrayContaining([
        'earthquake_response',
        'tsunami_response',
        'public_safety_coordinator'
      ]));
    });

    it('should adapt agent configuration based on disaster evolution', async () => {
      // Arrange
      const initialEvent = mockEarthquakeEvent;
      const evolvedEvent = {
        ...mockEarthquakeEvent,
        severity_increased: true,
        new_alerts: ['landslide_risk', 'infrastructure_damage'],
        affected_population: 50000
      };

      const agentId = 'agent-001';

      // Act
      await agentProvisioner.adaptAgentToEventEvolution(agentId, {
        originalEvent: initialEvent,
        evolvedEvent: evolvedEvent
      });

      // Assert
      expect(db.disaster_agents.update).toHaveBeenCalledWith({
        where: { id: agentId },
        data: expect.objectContaining({
          tools: expect.arrayContaining(['assess_infrastructure_damage', 'coordinate_landslide_response']),
          configuration: expect.objectContaining({
            priority_level: 'critical',
            additional_protocols: expect.arrayContaining(['landslide_monitoring'])
          })
        })
      });
    });
  });
});