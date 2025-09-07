/**
 * Agent-MCP Integration Layer
 * 
 * Sophisticated integration system providing natural language to MCP tool mapping,
 * context-aware tool selection, intelligent result aggregation, and performance
 * optimization for emergency response agents.
 */

import { randomUUID } from 'crypto';
import { McpConnectionManager } from '../mcp/connection-manager';
import {
  McpTool,
  McpToolResult,
  ExecutionOptions,
  DisasterEvent,
  Logger,
  MetricsCollector,
  CacheManager
} from '../mcp/types';

interface AgentMcpIntegrationConfig {
  naturalLanguageProcessing: {
    intentRecognitionThreshold: number;
    toolMappingConfidence: number;
    contextWindowSize: number;
  };
  performanceOptimization: {
    enableBatching: boolean;
    batchTimeout: number;
    cacheResultsFor: number;
    parallelExecutionLimit: number;
  };
  contextAwareness: {
    disasterTypeWeighting: Record<string, number>;
    urgencyLevelMultipliers: Record<string, number>;
    locationBiasRadius: number;
  };
}

interface ToolMappingResult {
  tool: string;
  confidence: number;
  parameters: Record<string, unknown>;
  reasoning: string;
  alternativeTools: string[];
}

interface ExecutionPlan {
  id: string;
  tools: Array<{
    tool: string;
    parameters: Record<string, unknown>;
    priority: number;
    dependencies: string[];
    timeout: number;
  }>;
  executionStrategy: 'sequential' | 'parallel' | 'hybrid';
  estimatedDuration: number;
  fallbackPlan?: ExecutionPlan;
}

interface AgentContext {
  agentId: string;
  disasterEvent?: DisasterEvent;
  urgencyLevel: 'low' | 'medium' | 'high' | 'critical' | 'extreme';
  location?: {
    latitude: number;
    longitude: number;
    radius?: number;
  };
  previousResults?: Array<{
    tool: string;
    result: McpToolResult;
    timestamp: Date;
  }>;
  specializations: string[];
  capabilities: string[];
}

interface AggregatedResult {
  success: boolean;
  summary: string;
  data: Record<string, unknown>;
  confidence: number;
  sources: string[];
  executionPlan: ExecutionPlan;
  performance: {
    totalExecutionTime: number;
    toolExecutionTimes: Record<string, number>;
    cacheHits: number;
    errors: number;
  };
  recommendations?: string[];
}

export class AgentMcpIntegrationLayer {
  private readonly config: AgentMcpIntegrationConfig;
  private readonly connectionManager: McpConnectionManager;
  private readonly pendingExecutions = new Map<string, Promise<AggregatedResult>>();
  private readonly contextMemory = new Map<string, AgentContext>();
  
  // Tool mapping intelligence
  private readonly intentPatterns = new Map<string, RegExp[]>();
  private readonly toolAffinityMatrix = new Map<string, Map<string, number>>();
  private readonly disasterToolMappings = new Map<string, string[]>();

  constructor(
    connectionManager: McpConnectionManager,
    config: Partial<AgentMcpIntegrationConfig> = {},
    private readonly dependencies: {
      logger?: Logger;
      metrics?: MetricsCollector;
      cache?: CacheManager;
    } = {}
  ) {
    this.connectionManager = connectionManager;
    this.config = {
      naturalLanguageProcessing: {
        intentRecognitionThreshold: 0.7,
        toolMappingConfidence: 0.8,
        contextWindowSize: 10
      },
      performanceOptimization: {
        enableBatching: true,
        batchTimeout: 5000,
        cacheResultsFor: 300000, // 5 minutes
        parallelExecutionLimit: 5
      },
      contextAwareness: {
        disasterTypeWeighting: {
          earthquake: 1.0,
          tsunami: 1.2,
          hurricane: 1.1,
          flood: 0.9,
          wildfire: 0.8
        },
        urgencyLevelMultipliers: {
          low: 0.5,
          medium: 1.0,
          high: 1.5,
          critical: 2.0,
          extreme: 3.0
        },
        locationBiasRadius: 50 // km
      },
      ...config
    };

    this.initializeNLPPatterns();
    this.initializeToolAffinities();
    this.initializeDisasterMappings();
  }

  /**
   * Process natural language query and execute appropriate MCP tools
   */
  async processAgentQuery(
    query: string,
    context: AgentContext,
    options: ExecutionOptions = {}
  ): Promise<AggregatedResult> {
    const startTime = Date.now();
    const executionId = randomUUID();
    
    try {
      this.dependencies.logger?.info('Processing agent query', {
        agentId: context.agentId,
        queryLength: query.length,
        urgency: context.urgencyLevel,
        executionId
      });

      // Update context memory
      this.contextMemory.set(context.agentId, context);

      // Natural language processing to map query to tools
      const mappingResults = await this.mapQueryToTools(query, context);
      
      if (mappingResults.length === 0) {
        throw new Error('No suitable tools found for query');
      }

      // Create execution plan
      const executionPlan = this.createExecutionPlan(mappingResults, context);

      // Check for cached results
      const cacheKey = this.generateCacheKey(query, context, executionPlan);
      if (this.dependencies.cache) {
        const cached = await this.dependencies.cache.get<AggregatedResult>(cacheKey);
        if (cached && this.isCacheValid(cached)) {
          this.dependencies.metrics?.counter('agent.mcp.cache_hit', 1, {
            agent_id: context.agentId
          });
          return cached;
        }
      }

      // Execute the plan
      const result = await this.executePlan(executionPlan, context, options);

      // Cache the result
      if (this.dependencies.cache && result.success) {
        await this.dependencies.cache.set(cacheKey, result, {
          ttl: this.config.performanceOptimization.cacheResultsFor / 1000
        });
      }

      // Update performance metrics
      this.updatePerformanceMetrics(context.agentId, result, Date.now() - startTime);

      return result;

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      
      this.dependencies.logger?.error('Agent query processing failed', error as Error, {
        agentId: context.agentId,
        executionId,
        duration: Date.now() - startTime
      });

      return {
        success: false,
        summary: `Query processing failed: ${errorMessage}`,
        data: {},
        confidence: 0,
        sources: [],
        executionPlan: { id: executionId, tools: [], executionStrategy: 'sequential', estimatedDuration: 0 },
        performance: {
          totalExecutionTime: Date.now() - startTime,
          toolExecutionTimes: {},
          cacheHits: 0,
          errors: 1
        }
      };
    }
  }

  /**
   * Map natural language query to appropriate MCP tools
   */
  private async mapQueryToTools(query: string, context: AgentContext): Promise<ToolMappingResult[]> {
    const mappings: ToolMappingResult[] = [];
    
    try {
      // Analyze query intent
      const intents = this.analyzeIntent(query);
      
      // Get available tools from connection manager
      const availableTools = await this.getAvailableTools();
      
      for (const intent of intents) {
        const toolCandidates = this.findToolsForIntent(intent, availableTools, context);
        
        for (const candidate of toolCandidates) {
          const confidence = this.calculateToolConfidence(intent, candidate, context);
          
          if (confidence >= this.config.naturalLanguageProcessing.toolMappingConfidence) {
            const parameters = await this.extractParametersFromQuery(query, candidate, context);
            
            mappings.push({
              tool: candidate.name,
              confidence,
              parameters,
              reasoning: this.generateReasoningExplanation(intent, candidate, confidence),
              alternativeTools: this.findAlternativeTools(candidate, availableTools, context)
            });
          }
        }
      }

      // Sort by confidence and context relevance
      mappings.sort((a, b) => {
        const contextBoostA = this.calculateContextBoost(a.tool, context);
        const contextBoostB = this.calculateContextBoost(b.tool, context);
        
        return (b.confidence * contextBoostB) - (a.confidence * contextBoostA);
      });

      return mappings.slice(0, 5); // Limit to top 5 tools

    } catch (error) {
      this.dependencies.logger?.error('Tool mapping failed', error as Error);
      return [];
    }
  }

  /**
   * Create optimized execution plan for tool execution
   */
  private createExecutionPlan(mappings: ToolMappingResult[], context: AgentContext): ExecutionPlan {
    const planId = randomUUID();
    
    // Analyze tool dependencies and optimization opportunities
    const toolDependencies = this.analyzeDependencies(mappings);
    const parallelizableGroups = this.identifyParallelizableTools(mappings, toolDependencies);
    
    const tools = mappings.map((mapping, index) => ({
      tool: mapping.tool,
      parameters: mapping.parameters,
      priority: this.calculateToolPriority(mapping, context),
      dependencies: toolDependencies.get(mapping.tool) || [],
      timeout: this.calculateToolTimeout(mapping.tool, context)
    }));

    // Determine execution strategy
    let executionStrategy: 'sequential' | 'parallel' | 'hybrid' = 'sequential';
    
    if (context.urgencyLevel === 'critical' || context.urgencyLevel === 'extreme') {
      executionStrategy = parallelizableGroups.length > 1 ? 'hybrid' : 'parallel';
    } else if (this.config.performanceOptimization.enableBatching && tools.length > 2) {
      executionStrategy = 'hybrid';
    }

    // Estimate execution duration
    const estimatedDuration = this.estimateExecutionDuration(tools, executionStrategy);

    return {
      id: planId,
      tools,
      executionStrategy,
      estimatedDuration,
      fallbackPlan: this.createFallbackPlan(mappings, context)
    };
  }

  /**
   * Execute the tool execution plan
   */
  private async executePlan(
    plan: ExecutionPlan,
    context: AgentContext,
    options: ExecutionOptions
  ): Promise<AggregatedResult> {
    const startTime = Date.now();
    const executionResults: Array<{
      tool: string;
      result: McpToolResult;
      duration: number;
      cached: boolean;
    }> = [];

    try {
      // Execute based on strategy
      switch (plan.executionStrategy) {
        case 'sequential':
          for (const toolExecution of plan.tools) {
            const result = await this.executeSingleTool(toolExecution, context, options);
            executionResults.push(result);
            
            // Early termination on critical errors
            if (!result.result.success && context.urgencyLevel === 'extreme') {
              break;
            }
          }
          break;

        case 'parallel':
          const parallelPromises = plan.tools.map(tool => 
            this.executeSingleTool(tool, context, options)
          );
          const parallelResults = await Promise.allSettled(parallelPromises);
          
          parallelResults.forEach((result, index) => {
            if (result.status === 'fulfilled') {
              executionResults.push(result.value);
            } else {
              // Handle failed tool execution
              executionResults.push({
                tool: plan.tools[index].tool,
                result: {
                  success: false,
                  error: result.reason instanceof Error ? result.reason.message : 'Unknown error'
                },
                duration: 0,
                cached: false
              });
            }
          });
          break;

        case 'hybrid':
          const dependencyGroups = this.groupToolsByDependencies(plan.tools);
          
          for (const group of dependencyGroups) {
            if (group.length === 1) {
              const result = await this.executeSingleTool(group[0], context, options);
              executionResults.push(result);
            } else {
              const groupPromises = group.map(tool => 
                this.executeSingleTool(tool, context, options)
              );
              const groupResults = await Promise.allSettled(groupPromises);
              
              groupResults.forEach((result, index) => {
                if (result.status === 'fulfilled') {
                  executionResults.push(result.value);
                } else {
                  executionResults.push({
                    tool: group[index].tool,
                    result: {
                      success: false,
                      error: result.reason instanceof Error ? result.reason.message : 'Unknown error'
                    },
                    duration: 0,
                    cached: false
                  });
                }
              });
            }
          }
          break;
      }

      // Aggregate and analyze results
      const aggregatedResult = this.aggregateResults(
        executionResults,
        plan,
        context,
        Date.now() - startTime
      );

      // Update context with successful results
      this.updateContextWithResults(context, executionResults);

      return aggregatedResult;

    } catch (error) {
      this.dependencies.logger?.error('Execution plan failed', error as Error, {
        planId: plan.id,
        agentId: context.agentId
      });

      // Try fallback plan if available
      if (plan.fallbackPlan) {
        this.dependencies.logger?.info('Attempting fallback execution plan');
        return this.executePlan(plan.fallbackPlan, context, options);
      }

      throw error;
    }
  }

  /**
   * Execute a single tool with error handling and monitoring
   */
  private async executeSingleTool(
    toolExecution: any,
    context: AgentContext,
    options: ExecutionOptions
  ): Promise<{
    tool: string;
    result: McpToolResult;
    duration: number;
    cached: boolean;
  }> {
    const startTime = Date.now();
    
    try {
      // Check for cached result first
      const cacheKey = `tool:${toolExecution.tool}:${JSON.stringify(toolExecution.parameters)}`;
      if (this.dependencies.cache) {
        const cached = await this.dependencies.cache.get<McpToolResult>(cacheKey);
        if (cached) {
          return {
            tool: toolExecution.tool,
            result: { ...cached, metadata: { ...cached.metadata, fromCache: true } },
            duration: Date.now() - startTime,
            cached: true
          };
        }
      }

      // Execute tool via connection manager
      const result = await this.connectionManager.executeToolOnBestServer(
        toolExecution.tool,
        toolExecution.parameters,
        {
          ...options,
          timeout: toolExecution.timeout,
          correlationId: `agent:${context.agentId}:${toolExecution.tool}`
        }
      );

      // Cache successful results
      if (result.success && this.dependencies.cache) {
        await this.dependencies.cache.set(cacheKey, result, { ttl: 300 });
      }

      return {
        tool: toolExecution.tool,
        result,
        duration: Date.now() - startTime,
        cached: false
      };

    } catch (error) {
      return {
        tool: toolExecution.tool,
        result: {
          success: false,
          error: error instanceof Error ? error.message : 'Tool execution failed'
        },
        duration: Date.now() - startTime,
        cached: false
      };
    }
  }

  /**
   * Aggregate results from multiple tool executions
   */
  private aggregateResults(
    results: Array<{
      tool: string;
      result: McpToolResult;
      duration: number;
      cached: boolean;
    }>,
    plan: ExecutionPlan,
    context: AgentContext,
    totalDuration: number
  ): AggregatedResult {
    const successfulResults = results.filter(r => r.result.success);
    const failedResults = results.filter(r => !r.result.success);
    
    // Calculate overall success and confidence
    const overallSuccess = successfulResults.length > 0;
    const successRate = successfulResults.length / results.length;
    const overallConfidence = this.calculateOverallConfidence(successfulResults, context);

    // Generate comprehensive summary
    const summary = this.generateResultSummary(successfulResults, failedResults, context);

    // Consolidate data from all sources
    const consolidatedData = this.consolidateDataFromResults(successfulResults);

    // Extract source information
    const sources = successfulResults
      .map(r => r.result.metadata?.source)
      .filter(Boolean) as string[];

    // Calculate performance metrics
    const performance = {
      totalExecutionTime: totalDuration,
      toolExecutionTimes: results.reduce((acc, r) => ({
        ...acc,
        [r.tool]: r.duration
      }), {}),
      cacheHits: results.filter(r => r.cached).length,
      errors: failedResults.length
    };

    // Generate recommendations based on results and context
    const recommendations = this.generateRecommendations(successfulResults, context);

    return {
      success: overallSuccess,
      summary,
      data: consolidatedData,
      confidence: overallConfidence,
      sources: [...new Set(sources)],
      executionPlan: plan,
      performance,
      recommendations
    };
  }

  // Helper methods for NLP and tool mapping

  private initializeNLPPatterns(): void {
    // Intent recognition patterns
    this.intentPatterns.set('weather_inquiry', [
      /weather|alert|storm|hurricane|tornado|precipitation/i,
      /forecast|conditions|temperature|wind/i
    ]);
    
    this.intentPatterns.set('earthquake_inquiry', [
      /earthquake|seismic|tremor|magnitude|fault/i,
      /aftershock|tsunami|ground\s+shaking/i
    ]);
    
    this.intentPatterns.set('evacuation_planning', [
      /evacuat|route|escape|shelter|safe/i,
      /exit|emergency\s+route|refuge/i
    ]);
    
    this.intentPatterns.set('news_search', [
      /news|report|update|information|status/i,
      /latest|recent|current|breaking/i
    ]);
    
    this.intentPatterns.set('historical_analysis', [
      /historical|history|past|previous|trend/i,
      /pattern|similar|comparison|analysis/i
    ]);
  }

  private initializeToolAffinities(): void {
    // Tool-to-tool affinity scores (how well tools work together)
    const weatherNewsAffinities = new Map([
      ['get_weather_alerts', 0.9],
      ['search_disaster_news', 0.8],
      ['get_evacuation_routes', 0.7]
    ]);
    this.toolAffinityMatrix.set('get_weather_alerts', weatherNewsAffinities);

    const earthquakeAffinities = new Map([
      ['query_recent_earthquakes', 0.95],
      ['get_historical_patterns', 0.85],
      ['find_similar_events', 0.8]
    ]);
    this.toolAffinityMatrix.set('query_recent_earthquakes', earthquakeAffinities);
  }

  private initializeDisasterMappings(): void {
    // Map disaster types to relevant tools
    this.disasterToolMappings.set('earthquake', [
      'query_recent_earthquakes',
      'get_historical_patterns',
      'find_similar_events',
      'get_weather_alerts',
      'get_evacuation_routes'
    ]);
    
    this.disasterToolMappings.set('tsunami', [
      'get_weather_alerts',
      'get_evacuation_routes',
      'search_disaster_news',
      'query_recent_earthquakes'
    ]);
    
    this.disasterToolMappings.set('hurricane', [
      'get_weather_alerts',
      'search_disaster_news',
      'get_evacuation_routes'
    ]);
  }

  private analyzeIntent(query: string): Array<{ intent: string; confidence: number }> {
    const intents: Array<{ intent: string; confidence: number }> = [];
    
    for (const [intent, patterns] of this.intentPatterns) {
      let matches = 0;
      let totalPatterns = patterns.length;
      
      for (const pattern of patterns) {
        if (pattern.test(query)) {
          matches++;
        }
      }
      
      const confidence = matches / totalPatterns;
      if (confidence >= this.config.naturalLanguageProcessing.intentRecognitionThreshold) {
        intents.push({ intent, confidence });
      }
    }
    
    return intents.sort((a, b) => b.confidence - a.confidence);
  }

  private async getAvailableTools(): Promise<McpTool[]> {
    // This would query the connection manager for available tools
    // For now, return mock tools based on our server implementations
    return [
      {
        name: 'get_weather_alerts',
        description: 'Get weather alerts for a location',
        inputSchema: {} as any,
        handler: {} as any
      },
      {
        name: 'search_disaster_news',
        description: 'Search for disaster news',
        inputSchema: {} as any,
        handler: {} as any
      },
      {
        name: 'get_evacuation_routes',
        description: 'Find evacuation routes',
        inputSchema: {} as any,
        handler: {} as any
      },
      {
        name: 'query_recent_earthquakes',
        description: 'Query earthquake data',
        inputSchema: {} as any,
        handler: {} as any
      },
      {
        name: 'get_historical_patterns',
        description: 'Analyze historical patterns',
        inputSchema: {} as any,
        handler: {} as any
      },
      {
        name: 'find_similar_events',
        description: 'Find similar historical events',
        inputSchema: {} as any,
        handler: {} as any
      }
    ];
  }

  private findToolsForIntent(
    intent: { intent: string; confidence: number },
    availableTools: McpTool[],
    context: AgentContext
  ): McpTool[] {
    const tools: McpTool[] = [];
    
    // Map intent to tool names
    const toolMappings: Record<string, string[]> = {
      weather_inquiry: ['get_weather_alerts', 'search_disaster_news'],
      earthquake_inquiry: ['query_recent_earthquakes', 'get_historical_patterns', 'find_similar_events'],
      evacuation_planning: ['get_evacuation_routes', 'get_weather_alerts'],
      news_search: ['search_disaster_news'],
      historical_analysis: ['get_historical_patterns', 'find_similar_events']
    };

    const relevantToolNames = toolMappings[intent.intent] || [];
    
    for (const toolName of relevantToolNames) {
      const tool = availableTools.find(t => t.name === toolName);
      if (tool) {
        tools.push(tool);
      }
    }

    // Add disaster-specific tools if context includes disaster event
    if (context.disasterEvent) {
      const disasterTools = this.disasterToolMappings.get(context.disasterEvent.type) || [];
      for (const toolName of disasterTools) {
        const tool = availableTools.find(t => t.name === toolName);
        if (tool && !tools.includes(tool)) {
          tools.push(tool);
        }
      }
    }

    return tools;
  }

  private calculateToolConfidence(
    intent: { intent: string; confidence: number },
    tool: McpTool,
    context: AgentContext
  ): number {
    let confidence = intent.confidence;
    
    // Boost confidence based on disaster type matching
    if (context.disasterEvent) {
      const disasterTools = this.disasterToolMappings.get(context.disasterEvent.type) || [];
      if (disasterTools.includes(tool.name)) {
        confidence *= 1.2;
      }
    }
    
    // Boost confidence based on agent specializations
    for (const specialization of context.specializations) {
      if (tool.description.toLowerCase().includes(specialization.toLowerCase())) {
        confidence *= 1.1;
      }
    }
    
    return Math.min(1.0, confidence);
  }

  private async extractParametersFromQuery(
    query: string,
    tool: McpTool,
    context: AgentContext
  ): Promise<Record<string, unknown>> {
    const parameters: Record<string, unknown> = {};
    
    // Extract parameters based on tool type and context
    switch (tool.name) {
      case 'get_weather_alerts':
        if (context.location) {
          parameters.lat = context.location.latitude;
          parameters.lon = context.location.longitude;
          parameters.radius = context.location.radius || this.config.contextAwareness.locationBiasRadius;
        }
        break;
        
      case 'search_disaster_news':
        parameters.keywords = this.extractKeywordsFromQuery(query);
        parameters.timeframe = this.extractTimeframeFromQuery(query) || '24h';
        break;
        
      case 'query_recent_earthquakes':
        parameters.magnitude_min = this.extractMagnitudeFromQuery(query) || 4.0;
        parameters.region = this.extractRegionFromQuery(query, context) || 'global';
        parameters.timeframe = this.extractTimeframeFromQuery(query) || '1day';
        break;
        
      case 'get_evacuation_routes':
        if (context.location) {
          // Use reverse geocoding or location name
          parameters.location = context.disasterEvent?.location.name || 'Current Location';
        }
        break;
        
      case 'get_historical_patterns':
        parameters.disaster_type = context.disasterEvent?.type || 'earthquake';
        parameters.location = context.disasterEvent?.location.name || 'global';
        break;
        
      case 'find_similar_events':
        if (context.disasterEvent && context.disasterEvent.type === 'earthquake') {
          parameters.current_event = {
            magnitude: (context.disasterEvent as any).magnitude || 5.0,
            location: [
              context.disasterEvent.location.coordinates.longitude,
              context.disasterEvent.location.coordinates.latitude
            ],
            depth: (context.disasterEvent as any).depth || 10,
            timestamp: context.disasterEvent.timestamp
          };
        }
        break;
    }
    
    return parameters;
  }

  private calculateContextBoost(toolName: string, context: AgentContext): number {
    let boost = 1.0;
    
    // Disaster type weighting
    if (context.disasterEvent) {
      const disasterWeight = this.config.contextAwareness.disasterTypeWeighting[context.disasterEvent.type] || 1.0;
      boost *= disasterWeight;
    }
    
    // Urgency level multiplier
    const urgencyMultiplier = this.config.contextAwareness.urgencyLevelMultipliers[context.urgencyLevel] || 1.0;
    boost *= urgencyMultiplier;
    
    return boost;
  }

  private generateReasoningExplanation(
    intent: { intent: string; confidence: number },
    tool: McpTool,
    confidence: number
  ): string {
    return `Selected ${tool.name} for ${intent.intent} with ${(confidence * 100).toFixed(1)}% confidence. ` +
           `Tool matches intent requirements and has proven effectiveness for this scenario.`;
  }

  private findAlternativeTools(
    selectedTool: McpTool,
    availableTools: McpTool[],
    context: AgentContext
  ): string[] {
    const affinities = this.toolAffinityMatrix.get(selectedTool.name) || new Map();
    const alternatives: string[] = [];
    
    for (const [toolName, affinity] of affinities) {
      if (toolName !== selectedTool.name && affinity > 0.6) {
        const tool = availableTools.find(t => t.name === toolName);
        if (tool) {
          alternatives.push(toolName);
        }
      }
    }
    
    return alternatives.slice(0, 3); // Top 3 alternatives
  }

  // More helper methods for execution planning and result aggregation

  private analyzeDependencies(mappings: ToolMappingResult[]): Map<string, string[]> {
    const dependencies = new Map<string, string[]>();
    
    // Define tool dependencies
    const dependencyRules: Record<string, string[]> = {
      'get_evacuation_routes': ['get_weather_alerts'], // Routes need weather conditions
      'find_similar_events': ['query_recent_earthquakes'], // Similar events need current earthquake data
      'search_disaster_news': [] // News search is independent
    };
    
    for (const mapping of mappings) {
      const deps = dependencyRules[mapping.tool] || [];
      const availableDeps = deps.filter(dep => 
        mappings.some(m => m.tool === dep)
      );
      
      dependencies.set(mapping.tool, availableDeps);
    }
    
    return dependencies;
  }

  private identifyParallelizableTools(
    mappings: ToolMappingResult[],
    dependencies: Map<string, string[]>
  ): string[][] {
    const groups: string[][] = [];
    const processed = new Set<string>();
    
    for (const mapping of mappings) {
      if (processed.has(mapping.tool)) continue;
      
      const deps = dependencies.get(mapping.tool) || [];
      if (deps.length === 0) {
        // Independent tool - can be parallelized with other independent tools
        const independentGroup = mappings
          .filter(m => (dependencies.get(m.tool) || []).length === 0)
          .map(m => m.tool);
        
        groups.push(independentGroup);
        independentGroup.forEach(tool => processed.add(tool));
      }
    }
    
    return groups;
  }

  private calculateToolPriority(mapping: ToolMappingResult, context: AgentContext): number {
    let priority = mapping.confidence * 100;
    
    // Adjust based on urgency
    const urgencyMultiplier = this.config.contextAwareness.urgencyLevelMultipliers[context.urgencyLevel] || 1.0;
    priority *= urgencyMultiplier;
    
    // Boost priority for disaster-specific tools
    if (context.disasterEvent) {
      const disasterTools = this.disasterToolMappings.get(context.disasterEvent.type) || [];
      if (disasterTools.includes(mapping.tool)) {
        priority *= 1.5;
      }
    }
    
    return Math.round(priority);
  }

  private calculateToolTimeout(toolName: string, context: AgentContext): number {
    // Base timeouts per tool type
    const baseTimeouts: Record<string, number> = {
      'get_weather_alerts': 10000,
      'search_disaster_news': 15000,
      'get_evacuation_routes': 20000,
      'query_recent_earthquakes': 8000,
      'get_historical_patterns': 30000,
      'find_similar_events': 25000
    };
    
    let timeout = baseTimeouts[toolName] || 15000;
    
    // Reduce timeouts for high urgency
    if (context.urgencyLevel === 'critical' || context.urgencyLevel === 'extreme') {
      timeout *= 0.7;
    }
    
    return timeout;
  }

  private estimateExecutionDuration(
    tools: any[],
    strategy: 'sequential' | 'parallel' | 'hybrid'
  ): number {
    const totalTimeout = tools.reduce((sum, tool) => sum + tool.timeout, 0);
    
    switch (strategy) {
      case 'sequential':
        return totalTimeout;
      case 'parallel':
        return Math.max(...tools.map(t => t.timeout));
      case 'hybrid':
        // Estimate based on dependency groups
        return totalTimeout * 0.6; // Rough estimate
      default:
        return totalTimeout;
    }
  }

  private createFallbackPlan(
    mappings: ToolMappingResult[],
    context: AgentContext
  ): ExecutionPlan | undefined {
    // Create a simplified fallback plan with the most reliable tools
    const reliableTools = mappings
      .filter(m => m.confidence > 0.9)
      .slice(0, 2); // Only top 2 most reliable tools
    
    if (reliableTools.length === 0) return undefined;
    
    return {
      id: randomUUID(),
      tools: reliableTools.map(mapping => ({
        tool: mapping.tool,
        parameters: mapping.parameters,
        priority: 100,
        dependencies: [],
        timeout: this.calculateToolTimeout(mapping.tool, context) * 1.5
      })),
      executionStrategy: 'sequential',
      estimatedDuration: reliableTools.length * 15000
    };
  }

  private groupToolsByDependencies(tools: any[]): any[][] {
    const groups: any[][] = [];
    const processed = new Set<string>();
    
    // First group: tools with no dependencies
    const independentTools = tools.filter(tool => tool.dependencies.length === 0);
    if (independentTools.length > 0) {
      groups.push(independentTools);
      independentTools.forEach(tool => processed.add(tool.tool));
    }
    
    // Subsequent groups: tools whose dependencies have been processed
    while (processed.size < tools.length) {
      const nextGroup = tools.filter(tool => 
        !processed.has(tool.tool) &&
        tool.dependencies.every((dep: string) => processed.has(dep))
      );
      
      if (nextGroup.length === 0) {
        // Break dependency cycle by including remaining tools
        const remaining = tools.filter(tool => !processed.has(tool.tool));
        if (remaining.length > 0) {
          groups.push(remaining);
          remaining.forEach(tool => processed.add(tool.tool));
        }
        break;
      }
      
      groups.push(nextGroup);
      nextGroup.forEach(tool => processed.add(tool.tool));
    }
    
    return groups;
  }

  private updateContextWithResults(
    context: AgentContext,
    results: Array<{ tool: string; result: McpToolResult; duration: number; cached: boolean }>
  ): void {
    if (!context.previousResults) {
      context.previousResults = [];
    }
    
    // Add successful results to context history
    const successfulResults = results.filter(r => r.result.success);
    
    for (const result of successfulResults) {
      context.previousResults.push({
        tool: result.tool,
        result: result.result,
        timestamp: new Date()
      });
    }
    
    // Keep only recent results (based on context window size)
    const windowSize = this.config.naturalLanguageProcessing.contextWindowSize;
    context.previousResults = context.previousResults
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
      .slice(0, windowSize);
    
    // Update context memory
    this.contextMemory.set(context.agentId, context);
  }

  private calculateOverallConfidence(
    results: Array<{ tool: string; result: McpToolResult; duration: number; cached: boolean }>,
    context: AgentContext
  ): number {
    if (results.length === 0) return 0;
    
    let totalConfidence = 0;
    let weightSum = 0;
    
    for (const result of results) {
      const resultConfidence = result.result.metadata?.confidence || 0.8;
      const toolWeight = this.calculateToolWeight(result.tool, context);
      
      totalConfidence += resultConfidence * toolWeight;
      weightSum += toolWeight;
    }
    
    return weightSum > 0 ? totalConfidence / weightSum : 0;
  }

  private calculateToolWeight(toolName: string, context: AgentContext): number {
    let weight = 1.0;
    
    // Weight based on disaster type relevance
    if (context.disasterEvent) {
      const relevantTools = this.disasterToolMappings.get(context.disasterEvent.type) || [];
      if (relevantTools.includes(toolName)) {
        weight *= 1.5;
      }
    }
    
    // Weight based on urgency (some tools are more important in urgent situations)
    if (context.urgencyLevel === 'extreme' || context.urgencyLevel === 'critical') {
      const urgentTools = ['get_weather_alerts', 'get_evacuation_routes', 'query_recent_earthquakes'];
      if (urgentTools.includes(toolName)) {
        weight *= 1.3;
      }
    }
    
    return weight;
  }

  private generateResultSummary(
    successfulResults: Array<{ tool: string; result: McpToolResult; duration: number; cached: boolean }>,
    failedResults: Array<{ tool: string; result: McpToolResult; duration: number; cached: boolean }>,
    context: AgentContext
  ): string {
    const parts: string[] = [];
    
    if (successfulResults.length > 0) {
      parts.push(`Successfully executed ${successfulResults.length} tools`);
      
      // Add specific insights based on tools
      for (const result of successfulResults) {
        switch (result.tool) {
          case 'get_weather_alerts':
            const alerts = (result.result.data as any)?.alerts || [];
            if (alerts.length > 0) {
              parts.push(`Found ${alerts.length} weather alerts`);
            }
            break;
          case 'query_recent_earthquakes':
            const earthquakes = (result.result.data as any)?.earthquakes || [];
            if (earthquakes.length > 0) {
              const maxMag = Math.max(...earthquakes.map((eq: any) => eq.magnitude));
              parts.push(`Found ${earthquakes.length} recent earthquakes (max magnitude: ${maxMag})`);
            }
            break;
          case 'search_disaster_news':
            const articles = (result.result.data as any)?.articles || [];
            if (articles.length > 0) {
              parts.push(`Retrieved ${articles.length} relevant news articles`);
            }
            break;
        }
      }
    }
    
    if (failedResults.length > 0) {
      parts.push(`${failedResults.length} tools failed to execute`);
    }
    
    // Add context-specific summary
    if (context.disasterEvent) {
      parts.push(`Analysis completed for ${context.disasterEvent.type} event`);
    }
    
    return parts.join('. ') + '.';
  }

  private consolidateDataFromResults(
    results: Array<{ tool: string; result: McpToolResult; duration: number; cached: boolean }>
  ): Record<string, unknown> {
    const consolidated: Record<string, unknown> = {};
    
    for (const result of results) {
      if (result.result.data) {
        consolidated[result.tool] = result.result.data;
      }
    }
    
    return consolidated;
  }

  private generateRecommendations(
    results: Array<{ tool: string; result: McpToolResult; duration: number; cached: boolean }>,
    context: AgentContext
  ): string[] {
    const recommendations: string[] = [];
    
    // Analyze results and generate recommendations
    for (const result of results) {
      switch (result.tool) {
        case 'get_weather_alerts':
          const alerts = (result.result.data as any)?.alerts || [];
          const extremeAlerts = alerts.filter((alert: any) => alert.severity === 'extreme');
          if (extremeAlerts.length > 0) {
            recommendations.push('Immediate evacuation may be necessary due to extreme weather alerts');
          }
          break;
          
        case 'query_recent_earthquakes':
          const earthquakes = (result.result.data as any)?.earthquakes || [];
          const majorEarthquakes = earthquakes.filter((eq: any) => eq.magnitude >= 7.0);
          if (majorEarthquakes.length > 0) {
            recommendations.push('Monitor for aftershocks and potential tsunami warnings');
          }
          break;
          
        case 'get_evacuation_routes':
          const routes = (result.result.data as any)?.routes || [];
          const congestedRoutes = routes.filter((route: any) => route.current_load > 0.8);
          if (congestedRoutes.length > 0) {
            recommendations.push('Consider alternative evacuation routes due to traffic congestion');
          }
          break;
      }
    }
    
    // Add general recommendations based on context
    if (context.urgencyLevel === 'extreme') {
      recommendations.push('This is an extreme emergency situation - prioritize immediate safety actions');
    }
    
    return recommendations;
  }

  private extractKeywordsFromQuery(query: string): string[] {
    const keywords = ['earthquake', 'tsunami', 'disaster', 'emergency', 'alert', 'warning'];
    const foundKeywords: string[] = [];
    
    for (const keyword of keywords) {
      if (query.toLowerCase().includes(keyword.toLowerCase())) {
        foundKeywords.push(keyword);
      }
    }
    
    return foundKeywords.length > 0 ? foundKeywords : ['disaster'];
  }

  private extractTimeframeFromQuery(query: string): string | null {
    const timeframePatterns = [
      { pattern: /last\s+(\d+)\s+hours?/i, format: (match: RegExpMatchArray) => `${match[1]}h` },
      { pattern: /last\s+(\d+)\s+days?/i, format: (match: RegExpMatchArray) => `${match[1]}d` },
      { pattern: /past\s+24\s+hours?/i, format: () => '24h' },
      { pattern: /today/i, format: () => '24h' },
      { pattern: /this\s+week/i, format: () => '7d' }
    ];
    
    for (const { pattern, format } of timeframePatterns) {
      const match = query.match(pattern);
      if (match) {
        return format(match);
      }
    }
    
    return null;
  }

  private extractMagnitudeFromQuery(query: string): number | null {
    const magPattern = /magnitude\s+(\d+(?:\.\d+)?)/i;
    const match = query.match(magPattern);
    return match ? parseFloat(match[1]) : null;
  }

  private extractRegionFromQuery(query: string, context: AgentContext): string | null {
    const regions = ['california', 'alaska', 'japan', 'chile', 'indonesia', 'turkey', 'italy'];
    
    for (const region of regions) {
      if (query.toLowerCase().includes(region.toLowerCase())) {
        return region;
      }
    }
    
    // Use context location if available
    if (context.disasterEvent) {
      return context.disasterEvent.location.name.toLowerCase();
    }
    
    return null;
  }

  private generateCacheKey(query: string, context: AgentContext, plan: ExecutionPlan): string {
    const keyParts = [
      query.slice(0, 100), // Truncate query for key
      context.urgencyLevel,
      context.disasterEvent?.type || 'none',
      plan.tools.map(t => t.tool).sort().join(',')
    ];
    
    return Buffer.from(keyParts.join('|')).toString('base64');
  }

  private isCacheValid(cached: AggregatedResult): boolean {
    // Consider cache valid if it's less than the configured time
    const cacheAge = Date.now() - new Date(cached.performance?.totalExecutionTime || 0).getTime();
    return cacheAge < this.config.performanceOptimization.cacheResultsFor;
  }

  private updatePerformanceMetrics(agentId: string, result: AggregatedResult, totalDuration: number): void {
    const tags = { agent_id: agentId };
    
    this.dependencies.metrics?.counter('agent.mcp.queries_processed', 1, tags);
    this.dependencies.metrics?.histogram('agent.mcp.query_duration', totalDuration, tags);
    this.dependencies.metrics?.gauge('agent.mcp.success_rate', result.success ? 1 : 0, tags);
    this.dependencies.metrics?.gauge('agent.mcp.confidence', result.confidence, tags);
    this.dependencies.metrics?.counter('agent.mcp.tools_executed', 
      Object.keys(result.performance.toolExecutionTimes).length, tags);
    this.dependencies.metrics?.counter('agent.mcp.cache_hits', result.performance.cacheHits, tags);
  }
}