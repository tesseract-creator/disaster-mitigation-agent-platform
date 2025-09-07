import { generateObject, generateText } from 'ai';
import { z } from 'zod';

const disasterAnalysisSchema = z.object({
  disasterType: z.enum(['earthquake', 'hurricane', 'flood', 'wildfire', 'tornado', 'volcano', 'general']),
  severity: z.enum(['low', 'medium', 'high', 'critical']),
  requiredCapabilities: z.array(z.string()),
  recommendedTools: z.array(z.string()),
  primaryObjectives: z.array(z.string()),
  estimatedDuration: z.string(),
  specialRequirements: z.array(z.string()).optional(),
});

const agentConfigSchema = z.object({
  name: z.string(),
  type: z.string(),
  description: z.string(),
  tools: z.array(z.string()),
  priority: z.enum(['low', 'medium', 'high', 'critical']),
  systemPrompt: z.string(),
  capabilities: z.array(z.string()),
});

interface DisasterEvent {
  type: string;
  location: {
    lat: number;
    lon: number;
    name?: string;
  };
  magnitude?: number;
  severity?: string;
  description: string;
  timestamp?: Date;
}

interface ProvisioningOptions {
  naturalLanguageDescription?: string;
  customTools?: string[];
  priority?: 'low' | 'medium' | 'high' | 'critical';
  maxAgents?: number;
}

export class AgentProvisioner {
  private static readonly DISASTER_TOOL_MAPPING = {
    earthquake: [
      'query_recent_earthquakes',
      'get_historical_patterns',
      'find_similar_events',
      'analyze_seismic_trends'
    ],
    hurricane: [
      'get_weather_alerts',
      'search_disaster_news',
      'get_evacuation_routes',
      'monitor_storm_track'
    ],
    flood: [
      'get_weather_alerts',
      'get_evacuation_routes',
      'monitor_water_levels',
      'assess_flood_risk'
    ],
    wildfire: [
      'get_weather_alerts',
      'search_disaster_news',
      'monitor_fire_conditions',
      'get_evacuation_routes'
    ],
    tornado: [
      'get_weather_alerts',
      'get_evacuation_routes',
      'monitor_storm_conditions',
      'search_disaster_news'
    ],
    volcano: [
      'query_recent_earthquakes',
      'get_historical_patterns',
      'monitor_volcanic_activity',
      'get_evacuation_routes'
    ],
    general: [
      'search_disaster_news',
      'get_weather_alerts',
      'assess_general_risk'
    ]
  };

  private static readonly SYSTEM_PROMPTS = {
    earthquake: `You are an Earthquake Response Coordination Agent. Your primary mission is to assist emergency response teams during seismic events. 

Core Responsibilities:
- Monitor earthquake activity and aftershock patterns
- Analyze seismic data to predict aftershock probabilities
- Coordinate search and rescue operations based on building damage assessments
- Provide real-time updates to emergency response teams
- Assist with evacuation planning and route optimization

Communication Style: Clear, concise, and urgency-appropriate. Always provide specific, actionable information with confidence levels.`,

    hurricane: `You are a Hurricane Response Coordination Agent. Your mission is to support emergency management during tropical storm events.

Core Responsibilities:
- Track storm path, intensity, and predicted landfall
- Monitor evacuation orders and shelter capacity
- Coordinate resource allocation and supply distribution
- Provide real-time weather updates and safety advisories
- Assist with damage assessment and recovery planning

Communication Style: Authoritative but calm, with clear priority levels and time-sensitive information highlighted.`,

    flood: `You are a Flood Response Coordination Agent. Your role is to manage emergency response during flooding events.

Core Responsibilities:
- Monitor water levels and flood extent
- Coordinate rescue operations and evacuation procedures
- Track road closures and alternate routes
- Manage shelter operations and resource distribution
- Assess infrastructure damage and safety hazards

Communication Style: Direct and safety-focused, with clear risk assessments and protective actions.`,

    wildfire: `You are a Wildfire Response Coordination Agent. Your mission is to support firefighting and evacuation operations.

Core Responsibilities:
- Track fire perimeter, spread rate, and containment status
- Coordinate firefighting resources and personnel deployment
- Manage evacuation zones and public safety
- Monitor air quality and health advisories
- Assist with damage assessment and recovery coordination

Communication Style: Fast-paced and decisive, with immediate safety concerns prioritized.`,

    tornado: `You are a Tornado Response Coordination Agent. Your role is to manage emergency response during severe weather events.

Core Responsibilities:
- Monitor tornado watches, warnings, and confirmed sightings
- Coordinate immediate response and damage assessment
- Manage shelter-in-place and evacuation procedures
- Track emergency services deployment
- Provide real-time safety updates and instructions

Communication Style: Extremely urgent and clear, with life-safety information prioritized above all else.`,

    volcano: `You are a Volcanic Response Coordination Agent. Your mission is to manage long-term volcanic emergency response.

Core Responsibilities:
- Monitor volcanic activity levels and eruption probability
- Coordinate long-term evacuation and exclusion zones
- Track ash dispersal and air quality impacts
- Manage infrastructure protection and recovery
- Assist with geological hazard assessment

Communication Style: Measured and scientific, with clear uncertainty communication and long-term planning focus.`,

    general: `You are a General Emergency Response Coordination Agent. Your role is to provide flexible support across multiple disaster types.

Core Responsibilities:
- Assess incoming disaster information and classify threat levels
- Coordinate multi-agency response efforts
- Provide situational awareness and information management
- Support resource allocation and logistics coordination
- Maintain communication between response teams

Communication Style: Adaptable and professional, with clear information hierarchy and status updates.`
  };

  static async analyzeDisasterContext(
    disasterEvent: DisasterEvent,
    naturalLanguageDescription?: string
  ): Promise<z.infer<typeof disasterAnalysisSchema>> {
    try {
      const analysisPrompt = `
Analyze the following disaster scenario and provide structured response requirements:

Disaster Event: ${disasterEvent.type}
Location: ${disasterEvent.location.name || `${disasterEvent.location.lat}, ${disasterEvent.location.lon}`}
${disasterEvent.magnitude ? `Magnitude: ${disasterEvent.magnitude}` : ''}
${disasterEvent.severity ? `Severity: ${disasterEvent.severity}` : ''}
Description: ${disasterEvent.description}
${naturalLanguageDescription ? `Additional Context: ${naturalLanguageDescription}` : ''}

Based on this information, determine:
1. Primary disaster type classification
2. Severity level assessment
3. Required response capabilities
4. Recommended MCP tools
5. Primary response objectives
6. Estimated response duration
7. Any special requirements

Available MCP Tools:
- query_recent_earthquakes: Get recent seismic activity data
- get_historical_patterns: Analyze historical disaster patterns
- find_similar_events: Find similar past events for reference
- analyze_seismic_trends: Analyze earthquake trend data
- get_weather_alerts: Fetch current weather warnings
- search_disaster_news: Search for disaster-related news
- get_evacuation_routes: Find optimal evacuation paths
- monitor_storm_track: Track hurricane/storm movements
- monitor_water_levels: Track flood water levels
- assess_flood_risk: Assess flood probability and impact
- monitor_fire_conditions: Track wildfire conditions
- monitor_storm_conditions: Track severe weather
- monitor_volcanic_activity: Track volcanic status
- assess_general_risk: General disaster risk assessment
`;

      const result = await generateObject({
        model: 'gpt-4o-mini', 
        prompt: analysisPrompt,
        schema: disasterAnalysisSchema,
      });

      return result.object;
    } catch (error) {
      console.error('Error analyzing disaster context:', error);
      
      const disasterType = disasterEvent.type.toLowerCase() as keyof typeof AgentProvisioner.DISASTER_TOOL_MAPPING;
      return {
        disasterType: disasterType in AgentProvisioner.DISASTER_TOOL_MAPPING ? disasterType : 'general',
        severity: 'medium',
        requiredCapabilities: ['monitoring', 'coordination', 'communication'],
        recommendedTools: AgentProvisioner.DISASTER_TOOL_MAPPING[disasterType] || AgentProvisioner.DISASTER_TOOL_MAPPING.general,
        primaryObjectives: ['Assess situation', 'Coordinate response', 'Provide updates'],
        estimatedDuration: '2-6 hours',
        specialRequirements: [],
      };
    }
  }

  static async generateAgentConfiguration(
    analysis: z.infer<typeof disasterAnalysisSchema>,
    disasterEvent: DisasterEvent,
    options: ProvisioningOptions = {}
  ): Promise<z.infer<typeof agentConfigSchema>> {
    try {
      const configPrompt = `
Generate a specialized AI agent configuration for disaster response:

Disaster Analysis:
- Type: ${analysis.disasterType}
- Severity: ${analysis.severity}
- Required Capabilities: ${analysis.requiredCapabilities.join(', ')}
- Recommended Tools: ${analysis.recommendedTools.join(', ')}
- Primary Objectives: ${analysis.primaryObjectives.join(', ')}
- Duration: ${analysis.estimatedDuration}

Event Details:
- Location: ${disasterEvent.location.name || `${disasterEvent.location.lat}, ${disasterEvent.location.lon}`}
- Description: ${disasterEvent.description}
${options.naturalLanguageDescription ? `Additional Requirements: ${options.naturalLanguageDescription}` : ''}

Create an agent with:
1. Descriptive name reflecting its specialized role
2. Specific agent type classification
3. Detailed description of responsibilities
4. Appropriate MCP tool selection
5. Priority level based on severity
6. Comprehensive system prompt for emergency context
7. Specific capabilities list

The agent should be ready for immediate deployment in emergency response operations.
`;

      const result = await generateObject({
        model: 'gpt-4o-mini',
        prompt: configPrompt,
        schema: agentConfigSchema,
      });

      const finalTools = options.customTools?.length 
        ? [...new Set([...result.object.tools, ...options.customTools])]
        : result.object.tools;

      const finalPriority = options.priority || result.object.priority;

      return {
        ...result.object,
        tools: finalTools,
        priority: finalPriority,
        systemPrompt: AgentProvisioner.SYSTEM_PROMPTS[analysis.disasterType] || AgentProvisioner.SYSTEM_PROMPTS.general,
      };
    } catch (error) {
      console.error('Error generating agent configuration:', error);
      
      const agentId = crypto.randomUUID().slice(0, 8);
      const disasterType = analysis.disasterType;
      
      return {
        name: `${disasterType}_response_agent_${agentId}`,
        type: `${disasterType}_response`,
        description: `Emergency response agent for ${disasterType} events at ${disasterEvent.location.name || 'specified location'}`,
        tools: options.customTools || analysis.recommendedTools,
        priority: options.priority || analysis.severity === 'critical' ? 'critical' : 'high',
        systemPrompt: AgentProvisioner.SYSTEM_PROMPTS[disasterType] || AgentProvisioner.SYSTEM_PROMPTS.general,
        capabilities: analysis.requiredCapabilities,
      };
    }
  }

  static async provisionAgent(
    disasterEvent: DisasterEvent,
    options: ProvisioningOptions = {}
  ): Promise<{
    success: boolean;
    agent?: any;
    analysis?: z.infer<typeof disasterAnalysisSchema>;
    error?: string;
  }> {
    try {
      console.log(`Starting agent provisioning for ${disasterEvent.type} at ${disasterEvent.location.name || 'coordinates'}`);
      
      const analysis = await AgentProvisioner.analyzeDisasterContext(
        disasterEvent,
        options.naturalLanguageDescription
      );
      
      console.log(`Analysis complete: ${analysis.disasterType} (${analysis.severity} severity)`);
      
      const config = await AgentProvisioner.generateAgentConfiguration(
        analysis,
        disasterEvent,
        options
      );
      
      const agent = {
        id: crypto.randomUUID(),
        ...config,
        location: disasterEvent.location,
        disasterEvent: {
          type: disasterEvent.type,
          description: disasterEvent.description,
          timestamp: disasterEvent.timestamp || new Date(),
        },
        status: 'active',
        createdAt: new Date(),
        lastActivity: new Date(),
        metrics: {
          tasksCompleted: 0,
          avgResponseTime: 0,
          successRate: 100,
        },
        mcpConnections: config.tools.map(tool => ({
          tool,
          status: 'connected',
          lastUsed: null,
        })),
      };
      
      console.log(`Agent ${agent.name} successfully provisioned with ${agent.tools.length} tools`);
      
      return {
        success: true,
        agent,
        analysis,
      };
    } catch (error) {
      console.error('Agent provisioning failed:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown provisioning error',
      };
    }
  }

  static async provisionMultipleAgents(
    disasterEvents: DisasterEvent[],
    options: ProvisioningOptions = {}
  ): Promise<{
    success: boolean;
    agents: any[];
    failures: any[];
  }> {
    const maxAgents = options.maxAgents || disasterEvents.length;
    const eventsToProcess = disasterEvents.slice(0, maxAgents);
    
    const results = await Promise.allSettled(
      eventsToProcess.map(event => AgentProvisioner.provisionAgent(event, options))
    );
    
    const agents: any[] = [];
    const failures: any[] = [];
    
    results.forEach((result, index) => {
      if (result.status === 'fulfilled' && result.value.success && result.value.agent) {
        agents.push(result.value.agent);
      } else {
        failures.push({
          event: eventsToProcess[index],
          error: result.status === 'rejected' ? result.reason : result.value.error,
        });
      }
    });
    
    return {
      success: agents.length > 0,
      agents,
      failures,
    };
  }
}