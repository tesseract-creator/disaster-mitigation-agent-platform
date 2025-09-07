import { MCPConnectionManager } from './connection-manager';

export class MCPSystem {
  private connectionManager: MCPConnectionManager;
  private isInitialized = false;

  constructor() {
    this.connectionManager = new MCPConnectionManager();
    this.setupEventHandlers();
  }

  async initialize(): Promise<void> {
    if (this.isInitialized) return;

    try {
      console.log('Initializing MCP System...');

      await this.registerWeatherNewsServer();
      await this.registerDisasterDatabaseServer();
      
      this.isInitialized = true;
      console.log('MCP System initialized successfully');
      
    } catch (error) {
      console.error('Failed to initialize MCP System:', error);
      throw error;
    }
  }

  private async registerWeatherNewsServer(): Promise<void> {
    const weatherNewsServer = {
      id: 'weather-news-server',
      name: 'Weather & News MCP Server',
      url: 'http://localhost:3001/mcp/weather-news',
      tools: [
        'get_weather_alerts',
        'search_disaster_news',
        'get_evacuation_routes',
        'monitor_storm_track'
      ]
    };

    await this.connectionManager.registerServer(weatherNewsServer);
    console.log('Weather & News MCP Server registered');
  }

  private async registerDisasterDatabaseServer(): Promise<void> {
    const disasterDbServer = {
      id: 'disaster-database-server', 
      name: 'Disaster Database MCP Server',
      url: 'http://localhost:3002/mcp/disaster-db',
      tools: [
        'query_recent_earthquakes',
        'get_historical_patterns',
        'find_similar_events',
        'analyze_seismic_trends'
      ]
    };

    await this.connectionManager.registerServer(disasterDbServer);
    console.log('Disaster Database MCP Server registered');
  }

  private setupEventHandlers(): void {
    this.connectionManager.on('serverConnected', (server) => {
      console.log(`MCP Server connected: ${server.name} (${server.tools.length} tools)`);
    });

    this.connectionManager.on('serverDisconnected', (server) => {
      console.warn(`MCP Server disconnected: ${server.name}`);
    });

    this.connectionManager.on('serverError', ({ server, error }) => {
      console.error(`MCP Server error in ${server.name}:`, error);
    });
  }

  async executeTool(toolName: string, parameters: Record<string, any> = {}): Promise<any> {
    if (!this.isInitialized) {
      await this.initialize();
    }

    try {
      console.log(`Executing MCP tool: ${toolName} with parameters:`, parameters);
      const result = await this.connectionManager.executeTool(toolName, parameters);
      console.log(`Tool ${toolName} executed successfully`);
      return result;
    } catch (error) {
      console.error(`Failed to execute tool ${toolName}:`, error);
      throw error;
    }
  }

  getAvailableTools(): string[] {
    return this.connectionManager.getAvailableTools().map(tool => tool.name);
  }

  getServerStatus(): any {
    return this.connectionManager.getServerStatus();
  }

  async shutdown(): Promise<void> {
    if (!this.isInitialized) return;

    console.log('Shutting down MCP System...');
    await this.connectionManager.disconnect();
    this.isInitialized = false;
    console.log('MCP System shutdown complete');
  }
}

let mcpSystemInstance: MCPSystem | null = null;

export function getMCPSystem(): MCPSystem {
  if (!mcpSystemInstance) {
    mcpSystemInstance = new MCPSystem();
  }
  return mcpSystemInstance;
}

export async function initializeMCP(): Promise<MCPSystem> {
  const mcpSystem = getMCPSystem();
  await mcpSystem.initialize();
  return mcpSystem;
}

export { MCPConnectionManager } from './connection-manager';