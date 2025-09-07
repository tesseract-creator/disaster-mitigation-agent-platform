import EventEmitter from 'events';
import { WebSocket } from 'ws';

export interface MCPServer {
  id: string;
  name: string;
  url: string;
  status: 'connected' | 'connecting' | 'disconnected' | 'error';
  tools: string[];
  lastHeartbeat: Date;
  errorCount: number;
  responseTime: number;
}

export interface MCPTool {
  name: string;
  serverId: string;
  description: string;
  parameters: Record<string, any>;
}

export interface MCPMessage {
  id: string;
  method: string;
  params?: Record<string, any>;
  result?: any;
  error?: {
    code: number;
    message: string;
    data?: any;
  };
}

export class MCPConnectionManager extends EventEmitter {
  private servers: Map<string, MCPServer> = new Map();
  private connections: Map<string, WebSocket> = new Map();
  private tools: Map<string, MCPTool> = new Map();
  private healthCheckInterval: NodeJS.Timeout | null = null;
  private reconnectIntervals: Map<string, NodeJS.Timeout> = new Map();

  constructor() {
    super();
    this.startHealthCheck();
  }

  async registerServer(serverConfig: {
    id: string;
    name: string;
    url: string;
    tools: string[];
  }): Promise<boolean> {
    try {
      const server: MCPServer = {
        id: serverConfig.id,
        name: serverConfig.name,
        url: serverConfig.url,
        status: 'disconnected',
        tools: serverConfig.tools,
        lastHeartbeat: new Date(),
        errorCount: 0,
        responseTime: 0,
      };

      this.servers.set(server.id, server);
      
      serverConfig.tools.forEach(toolName => {
        const tool: MCPTool = {
          name: toolName,
          serverId: server.id,
          description: `Tool ${toolName} provided by ${server.name}`,
          parameters: {},
        };
        this.tools.set(toolName, tool);
      });

      await this.connectToServer(server.id);
      
      console.log(`MCP Server registered: ${server.name} with ${serverConfig.tools.length} tools`);
      this.emit('serverRegistered', server);
      
      return true;
    } catch (error) {
      console.error('Failed to register MCP server:', error);
      return false;
    }
  }

  private async connectToServer(serverId: string): Promise<void> {
    const server = this.servers.get(serverId);
    if (!server) return;

    try {
      server.status = 'connecting';
      this.emit('serverStatusChange', server);

      if (server.url.startsWith('ws://') || server.url.startsWith('wss://')) {
        const ws = new WebSocket(server.url);
        
        ws.on('open', () => {
          server.status = 'connected';
          server.errorCount = 0;
          server.lastHeartbeat = new Date();
          this.connections.set(serverId, ws);
          
          console.log(`Connected to MCP server: ${server.name}`);
          this.emit('serverConnected', server);
        });

        ws.on('message', (data) => {
          try {
            const message: MCPMessage = JSON.parse(data.toString());
            this.handleServerMessage(serverId, message);
          } catch (error) {
            console.error(`Invalid message from server ${server.name}:`, error);
          }
        });

        ws.on('error', (error) => {
          console.error(`WebSocket error for server ${server.name}:`, error);
          this.handleServerError(serverId, error);
        });

        ws.on('close', () => {
          console.log(`Connection closed for server: ${server.name}`);
          this.handleServerDisconnect(serverId);
        });
      } else {
        server.status = 'connected';
        console.log(`HTTP MCP server ready: ${server.name}`);
        this.emit('serverConnected', server);
      }
    } catch (error) {
      console.error(`Failed to connect to server ${server.name}:`, error);
      this.handleServerError(serverId, error);
    }
  }

  private handleServerMessage(serverId: string, message: MCPMessage): void {
    const server = this.servers.get(serverId);
    if (!server) return;

    server.lastHeartbeat = new Date();
    
    if (message.method === 'heartbeat') {
      this.sendMessage(serverId, {
        id: message.id,
        result: { status: 'alive' }
      });
    }
    
    this.emit('serverMessage', { serverId, message });
  }

  private handleServerError(serverId: string, error: any): void {
    const server = this.servers.get(serverId);
    if (!server) return;

    server.status = 'error';
    server.errorCount += 1;
    
    this.emit('serverError', { server, error });
    
    if (server.errorCount < 5) {
      const delay = Math.min(1000 * Math.pow(2, server.errorCount), 30000);
      console.log(`Scheduling reconnect for ${server.name} in ${delay}ms`);
      
      const reconnectTimer = setTimeout(() => {
        this.connectToServer(serverId);
      }, delay);
      
      this.reconnectIntervals.set(serverId, reconnectTimer);
    } else {
      console.error(`Server ${server.name} exceeded max error count, disabling`);
    }
  }

  private handleServerDisconnect(serverId: string): void {
    const server = this.servers.get(serverId);
    if (!server) return;

    server.status = 'disconnected';
    this.connections.delete(serverId);
    
    this.emit('serverDisconnected', server);
    
    if (server.errorCount < 5) {
      setTimeout(() => {
        this.connectToServer(serverId);
      }, 5000);
    }
  }

  async executeTool(toolName: string, parameters: Record<string, any>): Promise<any> {
    const tool = this.tools.get(toolName);
    if (!tool) {
      throw new Error(`Tool ${toolName} not found`);
    }

    const server = this.servers.get(tool.serverId);
    if (!server) {
      throw new Error(`Server for tool ${toolName} not found`);
    }

    if (server.status !== 'connected') {
      throw new Error(`Server ${server.name} is not connected (status: ${server.status})`);
    }

    const startTime = Date.now();
    
    try {
      let result;
      
      if (server.url.startsWith('ws://') || server.url.startsWith('wss://')) {
        result = await this.executeWebSocketTool(server.id, toolName, parameters);
      } else {
        result = await this.executeHttpTool(server, toolName, parameters);
      }
      
      const responseTime = Date.now() - startTime;
      server.responseTime = responseTime;
      
      return result;
    } catch (error) {
      this.handleServerError(server.id, error);
      throw error;
    }
  }

  private async executeWebSocketTool(serverId: string, toolName: string, parameters: Record<string, any>): Promise<any> {
    const connection = this.connections.get(serverId);
    if (!connection) {
      throw new Error('WebSocket connection not available');
    }

    const messageId = crypto.randomUUID();
    const message: MCPMessage = {
      id: messageId,
      method: 'tool.execute',
      params: {
        name: toolName,
        parameters,
      },
    };

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('Tool execution timeout'));
      }, 30000);

      const messageHandler = (data: any) => {
        try {
          const response: MCPMessage = JSON.parse(data.toString());
          if (response.id === messageId) {
            clearTimeout(timeout);
            connection.removeListener('message', messageHandler);
            
            if (response.error) {
              reject(new Error(response.error.message));
            } else {
              resolve(response.result);
            }
          }
        } catch (error) {
          // Ignore parsing errors for unrelated messages
        }
      };

      connection.on('message', messageHandler);
      connection.send(JSON.stringify(message));
    });
  }

  private async executeHttpTool(server: MCPServer, toolName: string, parameters: Record<string, any>): Promise<any> {
    if (toolName === 'get_weather_alerts') {
      return this.mockWeatherAlerts(parameters);
    } else if (toolName === 'search_disaster_news') {
      return this.mockDisasterNews(parameters);
    } else if (toolName === 'query_recent_earthquakes') {
      return this.mockRecentEarthquakes(parameters);
    } else if (toolName === 'get_historical_patterns') {
      return this.mockHistoricalPatterns(parameters);
    }
    
    throw new Error(`Tool ${toolName} not implemented in HTTP mode`);
  }

  private mockWeatherAlerts(parameters: any) {
    return {
      alerts: [
        {
          id: 'NWS-001',
          title: 'Severe Thunderstorm Warning',
          description: 'Severe thunderstorm with damaging winds and large hail approaching area',
          severity: 'severe',
          start: new Date(),
          end: new Date(Date.now() + 2 * 60 * 60 * 1000),
          area: parameters.location || 'Regional Area',
        }
      ],
      location: parameters,
      timestamp: new Date(),
    };
  }

  private mockDisasterNews(parameters: any) {
    return {
      articles: [
        {
          id: 'news-001',
          title: 'Emergency Response Teams Mobilized',
          summary: 'Local emergency response teams have been deployed to affected areas',
          source: 'Emergency Services',
          timestamp: new Date(),
          url: '#',
          relevance: 0.95,
        }
      ],
      keywords: parameters.keywords || [],
      timestamp: new Date(),
    };
  }

  private mockRecentEarthquakes(parameters: any) {
    return {
      earthquakes: [
        {
          id: 'eq-001',
          magnitude: 5.2,
          location: 'San Francisco Bay Area',
          depth: 10.5,
          timestamp: new Date(Date.now() - 30 * 60 * 1000),
          coordinates: { lat: 37.7749, lon: -122.4194 },
        }
      ],
      filters: parameters,
      timestamp: new Date(),
    };
  }

  private mockHistoricalPatterns(parameters: any) {
    return {
      patterns: [
        {
          disasterType: parameters.disaster_type || 'earthquake',
          frequency: '2-3 events per year',
          seasonality: 'No strong seasonal pattern',
          magnitude_trends: 'Consistent with historical averages',
          correlation: 0.78,
        }
      ],
      analysis_period: '2000-2024',
      location: parameters.location,
      timestamp: new Date(),
    };
  }

  private sendMessage(serverId: string, message: Partial<MCPMessage>): void {
    const connection = this.connections.get(serverId);
    if (connection && connection.readyState === WebSocket.OPEN) {
      connection.send(JSON.stringify(message));
    }
  }

  private startHealthCheck(): void {
    this.healthCheckInterval = setInterval(() => {
      for (const [serverId, server] of this.servers) {
        const timeSinceHeartbeat = Date.now() - server.lastHeartbeat.getTime();
        
        if (server.status === 'connected' && timeSinceHeartbeat > 60000) {
          console.warn(`No heartbeat from server ${server.name} for ${timeSinceHeartbeat}ms`);
          this.sendMessage(serverId, {
            id: crypto.randomUUID(),
            method: 'ping',
          });
        }
      }
    }, 30000);
  }

  getServerStatus(serverId?: string): MCPServer | MCPServer[] {
    if (serverId) {
      const server = this.servers.get(serverId);
      if (!server) throw new Error(`Server ${serverId} not found`);
      return server;
    }
    
    return Array.from(this.servers.values());
  }

  getAvailableTools(): MCPTool[] {
    return Array.from(this.tools.values()).filter(tool => {
      const server = this.servers.get(tool.serverId);
      return server && server.status === 'connected';
    });
  }

  async disconnect(): Promise<void> {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
      this.healthCheckInterval = null;
    }

    for (const [serverId, timer] of this.reconnectIntervals) {
      clearTimeout(timer);
    }
    this.reconnectIntervals.clear();

    for (const [serverId, connection] of this.connections) {
      if (connection.readyState === WebSocket.OPEN) {
        connection.close();
      }
    }
    this.connections.clear();

    console.log('MCP Connection Manager disconnected');
  }
}