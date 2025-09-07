/**
 * Core MCP Types and Interfaces
 * 
 * Defines the foundational type system for the Model Context Protocol
 * implementation, supporting advanced patterns and enterprise-grade features.
 */

import { z } from 'zod';

// Core MCP Protocol Types
export interface McpMessage {
  id: string;
  type: 'request' | 'response' | 'notification';
  method?: string;
  params?: unknown;
  result?: unknown;
  error?: McpError;
}

export interface McpError {
  code: number;
  message: string;
  data?: unknown;
}

export interface McpTool {
  name: string;
  description: string;
  inputSchema: z.ZodSchema;
  handler: McpToolHandler;
  metadata?: McpToolMetadata;
}

export interface McpToolMetadata {
  category: string;
  tags: string[];
  priority: number;
  rateLimit?: RateLimitConfig;
  cacheable?: boolean;
  cacheTtl?: number;
  dependencies?: string[];
}

export interface RateLimitConfig {
  requests: number;
  per: number; // seconds
  burst?: number;
}

export type McpToolHandler = (params: unknown, context: McpExecutionContext) => Promise<McpToolResult>;

export interface McpExecutionContext {
  toolName: string;
  serverId: string;
  clientId?: string;
  correlationId: string;
  timestamp: Date;
  cache?: CacheManager;
  logger?: Logger;
  metrics?: MetricsCollector;
}

export interface McpToolResult {
  success: boolean;
  data?: unknown;
  error?: string;
  metadata?: {
    executionTime?: number;
    fromCache?: boolean;
    source?: string;
    confidence?: number;
    retry_count?: number;
    fallback_used?: boolean;
  };
}

// Server Configuration Types
export interface McpServerConfig {
  id: string;
  name: string;
  version: string;
  description: string;
  transport: McpTransportConfig;
  tools: McpTool[];
  capabilities?: McpServerCapabilities;
  healthCheck?: HealthCheckConfig;
  monitoring?: MonitoringConfig;
}

export interface McpTransportConfig {
  type: 'websocket' | 'http' | 'stdio';
  options: {
    host?: string;
    port?: number;
    path?: string;
    ssl?: boolean;
    timeout?: number;
    keepAlive?: boolean;
  };
}

export interface McpServerCapabilities {
  streaming: boolean;
  batching: boolean;
  cancellation: boolean;
  retries: boolean;
  compression: boolean;
  authentication: boolean;
}

export interface HealthCheckConfig {
  enabled: boolean;
  interval: number;
  timeout: number;
  retries: number;
  checks: string[];
}

export interface MonitoringConfig {
  enabled: boolean;
  metricsEndpoint?: string;
  logLevel: 'debug' | 'info' | 'warn' | 'error';
  tracing: boolean;
}

// Client Types
export interface McpClient {
  id: string;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  listTools(): Promise<McpTool[]>;
  executeTool(toolName: string, params: unknown, options?: ExecutionOptions): Promise<McpToolResult>;
  batchExecute(requests: McpRequest[]): Promise<McpToolResult[]>;
  subscribe(event: string, callback: EventCallback): void;
  unsubscribe(event: string, callback?: EventCallback): void;
}

export interface ExecutionOptions {
  timeout?: number;
  retries?: number;
  priority?: number;
  correlationId?: string;
  cacheKey?: string;
  skipCache?: boolean;
}

export interface McpRequest {
  toolName: string;
  params: unknown;
  options?: ExecutionOptions;
}

export type EventCallback = (event: McpEvent) => void;

export interface McpEvent {
  type: string;
  data: unknown;
  timestamp: Date;
  serverId?: string;
}

// Connection Management Types
export interface ConnectionPool {
  getConnection(serverId: string): Promise<McpConnection>;
  releaseConnection(serverId: string, connection: McpConnection): void;
  createConnection(config: McpServerConfig): Promise<McpConnection>;
  removeConnection(serverId: string): Promise<void>;
  getStats(): ConnectionPoolStats;
}

export interface McpConnection {
  id: string;
  serverId: string;
  status: ConnectionStatus;
  lastUsed: Date;
  send(message: McpMessage): Promise<McpMessage>;
  close(): Promise<void>;
  ping(): Promise<boolean>;
}

export type ConnectionStatus = 
  | 'connecting' 
  | 'connected' 
  | 'disconnected' 
  | 'error' 
  | 'reconnecting';

export interface ConnectionPoolStats {
  totalConnections: number;
  activeConnections: number;
  idleConnections: number;
  failedConnections: number;
  totalRequests: number;
  averageResponseTime: number;
}

// Cache Management Types
export interface CacheManager {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, options?: CacheOptions): Promise<void>;
  delete(key: string): Promise<boolean>;
  clear(): Promise<void>;
  getStats(): CacheStats;
}

export interface CacheOptions {
  ttl?: number; // seconds
  tags?: string[];
  priority?: number;
}

export interface CacheStats {
  hits: number;
  misses: number;
  entries: number;
  memoryUsage: number;
  hitRate: number;
}

// Error Handling Types
export interface ErrorHandler {
  handleError(error: Error, context: McpExecutionContext): Promise<McpToolResult>;
  shouldRetry(error: Error, attempt: number): boolean;
  getRetryDelay(attempt: number): number;
  getFallbackData(toolName: string, params: unknown): Promise<unknown>;
  isCircuitOpen(toolName: string): boolean;
}

export interface CircuitBreakerState {
  state: 'closed' | 'open' | 'half-open';
  failureCount: number;
  lastFailureTime?: Date;
  nextAttemptTime?: Date;
  successCount?: number;
}

// Metrics and Monitoring Types
export interface MetricsCollector {
  counter(name: string, value?: number, tags?: Record<string, string>): void;
  gauge(name: string, value: number, tags?: Record<string, string>): void;
  histogram(name: string, value: number, tags?: Record<string, string>): void;
  timer(name: string): TimerHandle;
  flush(): Promise<void>;
}

export interface TimerHandle {
  stop(tags?: Record<string, string>): void;
}

export interface Logger {
  debug(message: string, meta?: unknown): void;
  info(message: string, meta?: unknown): void;
  warn(message: string, meta?: unknown): void;
  error(message: string, error?: Error, meta?: unknown): void;
}

// Tool Registry Types
export interface ToolRegistry {
  registerTool(tool: McpTool): void;
  unregisterTool(toolName: string): void;
  getTool(toolName: string): McpTool | undefined;
  listTools(): McpTool[];
  findToolsByCategory(category: string): McpTool[];
  findToolsByTags(tags: string[]): McpTool[];
  validateToolCompatibility(tools: string[]): Promise<CompatibilityResult>;
}

export interface CompatibilityResult {
  compatible: boolean;
  warnings: string[];
  conflicts?: ToolConflict[];
  required_dependencies?: string[];
}

export interface ToolConflict {
  tools: string[];
  reason: string;
  severity: 'warning' | 'error';
}

// Data Validation Types
export interface DataValidator {
  validateToolParameters(tool: McpTool, params: unknown): ValidationResult;
  validateToolResult(result: unknown, schema?: z.ZodSchema): ValidationResult;
  normalizeData(data: unknown, format: string): unknown;
  sanitizeData(data: unknown): unknown;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings?: string[];
}

// Disaster-Specific Types for MCP Tools
export interface DisasterEvent {
  id: string;
  type: 'earthquake' | 'tsunami' | 'weather_alert' | 'flood' | 'wildfire' | 'hurricane';
  severity: 'low' | 'medium' | 'high' | 'critical' | 'extreme';
  location: {
    name: string;
    coordinates: {
      latitude: number;
      longitude: number;
      depth?: number;
    };
  };
  timestamp: Date;
  metadata?: Record<string, unknown>;
}

export interface WeatherAlert {
  id: string;
  event: string;
  severity: 'minor' | 'moderate' | 'severe' | 'extreme';
  senderName: string;
  startTime: Date;
  endTime: Date;
  description: string;
  tags: string[];
  coordinates?: {
    lat: number;
    lon: number;
  };
  source: string;
}

export interface EarthquakeData {
  id: string;
  magnitude: number;
  location: {
    name: string;
    coordinates: {
      longitude: number;
      latitude: number;
      depth: number;
    };
  };
  alertLevel: 'green' | 'yellow' | 'orange' | 'red';
  tsunami: boolean;
  significance: number;
  timestamp: Date;
  source: string;
  metadata: {
    felt?: number;
    cdi?: number;
    mmi?: number;
    gap?: number;
    dmin?: number;
  };
}

export interface EvacuationRoute {
  id: string;
  name: string;
  start_location: string;
  end_location: string;
  estimated_travel_time: string;
  capacity: number;
  current_load: number;
  status: 'open' | 'congested' | 'closed' | 'emergency_only';
  alternate_routes: string[];
}

export interface NewsArticle {
  title: string;
  url: string;
  source: string;
  published: Date;
  summary: string;
  keywords: string[];
  relevance_score?: number;
}

// Configuration Schemas
export const McpServerConfigSchema = z.object({
  id: z.string(),
  name: z.string(),
  version: z.string(),
  description: z.string(),
  transport: z.object({
    type: z.enum(['websocket', 'http', 'stdio']),
    options: z.record(z.unknown())
  }),
  capabilities: z.object({
    streaming: z.boolean(),
    batching: z.boolean(),
    cancellation: z.boolean(),
    retries: z.boolean(),
    compression: z.boolean(),
    authentication: z.boolean()
  }).optional()
});

export const WeatherAlertSchema = z.object({
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  radius: z.number().positive()
});

export const EarthquakeQuerySchema = z.object({
  magnitude_min: z.number().min(0).max(10),
  region: z.string(),
  timeframe: z.string().optional()
});

export const NewsSearchSchema = z.object({
  keywords: z.array(z.string()),
  timeframe: z.string(),
  sources: z.array(z.string()).optional()
});

export const EvacuationRouteSchema = z.object({
  location: z.string(),
  destination_type: z.enum(['shelter', 'hospital', 'safe_zone']).optional(),
  include_traffic: z.boolean().optional()
});