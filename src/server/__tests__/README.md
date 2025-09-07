# Emergency Response Agent Platform - Test Suite

This comprehensive test suite provides Test-Driven Development (TDD) guidance for implementing the Emergency Response Agent Platform MVP. The tests are designed to be written first and then guide the implementation of the actual services.

## 📁 Test Structure

```
src/server/__tests__/
├── disasters.test.ts              # Disaster API Integration Tests
├── agent-provisioning.test.ts     # Agent Provisioning & Lifecycle Tests  
├── mcp-integration.test.ts        # MCP Tool Integration Tests
├── trpc-procedures.test.ts        # tRPC API Endpoint Tests
├── example.test.ts                # Usage Examples & Patterns
├── setup.ts                       # Global Test Setup
├── utils/
│   └── test-helpers.ts           # Test Utilities & Mock Data
└── README.md                     # This file
```

## 🚀 Quick Start

### 1. Install Dependencies

```bash
# Install Vitest and required testing dependencies
npm install -D vitest @vitest/ui @types/node c8

# Or with pnpm
pnpm add -D vitest @vitest/ui @types/node c8
```

### 2. Add Scripts to package.json

```json
{
  "scripts": {
    "test": "vitest",
    "test:ui": "vitest --ui",
    "test:run": "vitest run",
    "test:coverage": "vitest run --coverage",
    "test:watch": "vitest --watch"
  }
}
```

### 3. Run Tests

```bash
# Run all tests
npm run test

# Run tests with coverage
npm run test:coverage

# Run tests with UI
npm run test:ui

# Run specific test file
npm run test disasters.test.ts
```

## 📋 Test Categories

### 1. Disaster API Integration Tests (`disasters.test.ts`)

Tests the core disaster data fetching and processing functionality:

- **USGS Earthquake Data**: Fetching, parsing, filtering by magnitude/region
- **OpenWeatherMap Alerts**: Weather alert processing, severity categorization
- **Data Transformation**: Standardization, validation, sanitization
- **Caching Logic**: TTL management, cache invalidation, fallback data
- **Rate Limiting**: Exponential backoff, quota tracking, graceful degradation
- **Error Handling**: Network timeouts, malformed responses, API failures

**Key Services to Implement:**
- `DisasterApiService`
- `DisasterDataTransformer` 
- `CacheManager`

### 2. Agent Provisioning Tests (`agent-provisioning.test.ts`)

Tests the AI agent creation and management system:

- **Natural Language Processing**: Converting user prompts to agent configurations
- **Tool Assignment**: Automatic MCP tool selection based on disaster type
- **Lifecycle Management**: Creation, activation, deactivation, health monitoring
- **Performance Tracking**: Metrics, success rates, response times
- **Error Recovery**: Circuit breakers, failover mechanisms
- **Scaling Logic**: Auto-scaling based on disaster severity

**Key Services to Implement:**
- `AgentProvisioner`
- `AgentLifecycleManager`
- `McpToolRegistry`
- `DisasterEventAnalyzer`

### 3. MCP Integration Tests (`mcp-integration.test.ts`)

Tests the Model Context Protocol tool integrations:

- **Weather-News MCP**: Weather alerts, disaster news, evacuation routes
- **Disaster Database MCP**: Earthquake queries, historical patterns, similar events
- **Tool Execution**: Parameter validation, response formatting, performance metrics
- **Error Handling**: Connection timeouts, tool failures, circuit breakers
- **Data Validation**: Schema validation, type conversion, sanitization
- **Concurrent Execution**: Load balancing, request queuing, rate limiting

**Key Services to Implement:**
- `McpClient`
- `WeatherNewsMcpServer`
- `DisasterDatabaseMcpServer`
- `McpErrorHandler`
- `DataValidator`

### 4. tRPC Procedure Tests (`trpc-procedures.test.ts`)

Tests the API endpoints and user-facing functionality:

- **Disaster Data Endpoints**: Earthquake queries, weather alerts, real-time streaming
- **Agent Management**: Provisioning, status, querying, history
- **Authentication**: JWT validation, user permissions, rate limiting
- **Input Validation**: Parameter validation, error responses, sanitization
- **Performance**: Concurrent requests, response times, metadata

**Key Services to Implement:**
- Disaster tRPC procedures (`/src/server/trpc/procedures/disasters.ts`)
- Agent tRPC procedures (`/src/server/trpc/procedures/agents.ts`)
- Authentication middleware
- Rate limiting middleware

## 🛠️ Using Test Utilities

The test suite includes comprehensive utilities in `utils/test-helpers.ts`:

### Mock Data Generation

```typescript
import { mockDataGenerators } from './utils/test-helpers';

// Generate realistic earthquake data
const earthquake = mockDataGenerators.createEarthquake({
  magnitude: 7.2,
  alertLevel: 'red',
  tsunami: true
});

// Generate batch of varied earthquakes
const earthquakes = mockDataGenerators.createEarthquakeBatch(5);

// Generate disaster response agent
const agent = mockDataGenerators.createAgent({
  agent_type: 'earthquake_response',
  tools: ['query_recent_earthquakes', 'get_historical_patterns']
});
```

### Authentication Testing

```typescript
import { authHelpers } from './utils/test-helpers';

// Create valid JWT token
const token = authHelpers.createValidToken(userId, '1h');

// Create expired token for testing
const expiredToken = authHelpers.createExpiredToken(userId);

// Validate and decode tokens
const decoded = authHelpers.decodeToken(token);
```

### Database Mocking

```typescript
import { dbMockHelpers } from './utils/test-helpers';

// Setup database mocks
const dbMocks = dbMockHelpers.createDbMocks();
dbMockHelpers.setupSuccessfulDbMocks(dbMocks, user, disasters, agents);

// Setup error scenarios
dbMockHelpers.setupDbErrors(dbMocks, 'connection');
```

### API Mocking

```typescript
import { apiMockHelpers } from './utils/test-helpers';

// Mock USGS earthquake API
apiMockHelpers.mockUsgsApi(earthquakes);

// Mock OpenWeatherMap API
apiMockHelpers.mockOpenWeatherApi(alerts);

// Mock rate limiting
apiMockHelpers.mockRateLimited(60);
```

### Complete Test Environment

```typescript
import { testSetupHelpers } from './utils/test-helpers';

// Setup everything at once
const env = testSetupHelpers.setupTestEnvironment();
// env contains: user, earthquakes, agents, token, dbMocks, mcpMocks

// Cleanup after tests
testSetupHelpers.cleanupTestEnvironment();
```

## 🎯 TDD Implementation Guide

### Phase 1: Core Infrastructure (Hour 1)

1. **Start with failing tests**: Run the test suite - all tests should fail initially
2. **Implement basic models**: Create Prisma models for disasters and agents
3. **Implement disaster API service**: Make `disasters.test.ts` pass
4. **Setup basic tRPC procedures**: Make basic endpoints in `trpc-procedures.test.ts` pass

### Phase 2: Agent System (Hour 2)

1. **Implement agent provisioning**: Make `agent-provisioning.test.ts` pass
2. **Create MCP integrations**: Make `mcp-integration.test.ts` pass
3. **Complete tRPC endpoints**: Make all `trpc-procedures.test.ts` pass
4. **End-to-end integration**: Ensure all systems work together

### Phase 3: Polish & Demo (Hour 3)

1. **Performance optimization**: Ensure all performance tests pass
2. **Error handling**: Verify graceful error handling
3. **Demo preparation**: Create demo scenarios that showcase the test-driven features
4. **Documentation**: Update API documentation based on working tests

## 📊 Test Coverage Goals

Target coverage levels for MVP:

- **Overall Coverage**: 90%+
- **Critical Paths**: 100% (disaster detection, agent provisioning)
- **Error Handling**: 95% (all error scenarios covered)
- **API Endpoints**: 100% (all tRPC procedures tested)
- **MCP Tools**: 90% (core tools fully tested)

## 🔧 Running Specific Test Categories

```bash
# Run only disaster API tests
npm run test disasters.test.ts

# Run only agent provisioning tests  
npm run test agent-provisioning.test.ts

# Run only MCP integration tests
npm run test mcp-integration.test.ts

# Run only tRPC procedure tests
npm run test trpc-procedures.test.ts

# Run with specific pattern
npm run test --grep "earthquake"
```

## 🐛 Debugging Failed Tests

1. **Check mock setup**: Ensure all required services are mocked
2. **Verify data structure**: Use assertion helpers to validate data formats
3. **Check async operations**: Ensure all promises are properly awaited
4. **Review error messages**: Tests provide detailed error context
5. **Use test UI**: Run `npm run test:ui` for interactive debugging

## 📈 Performance Testing

The test suite includes performance benchmarks:

```typescript
// Measure execution time
const { result, duration } = await performanceHelpers.measureTime(apiCall);

// Assert performance requirements
performanceHelpers.expectPerformance(duration).toBeLessThan(1000);
```

## 🚨 Error Scenarios Tested

- Network timeouts and failures
- API rate limiting and quota exceeded
- Invalid authentication tokens
- Malformed data and validation errors
- Database connection failures
- MCP tool unavailability
- Circuit breaker activation
- Resource exhaustion scenarios

## 🎬 Demo Scenarios

The tests define several demo scenarios:

1. **Major Earthquake Response**: 7.2 magnitude earthquake triggers tsunami agents
2. **Multi-Hazard Event**: Earthquake + weather alerts requiring coordination
3. **Scaled Response**: Multiple agents handling large-scale disaster
4. **Recovery Mode**: System recovery after temporary service failures

These scenarios can be used during the hackathon demo to showcase functionality that's guaranteed to work due to comprehensive testing.

## 🤝 Contributing to Tests

When adding new features:

1. **Write tests first**: Add test cases for new functionality
2. **Use existing helpers**: Leverage the test utilities for consistency
3. **Cover error cases**: Include both success and failure scenarios
4. **Update documentation**: Add examples for new test patterns
5. **Maintain coverage**: Ensure new code meets coverage thresholds

## 📚 Key Testing Patterns

### Arrange-Act-Assert (AAA)

```typescript
it('should provision earthquake response agent', async () => {
  // Arrange
  const disaster = mockDataGenerators.createEarthquake({ magnitude: 7.2 });
  const user = mockDataGenerators.createUser();
  const token = authHelpers.createValidToken(user.id);

  // Act
  const result = await agentProvisioner.createAgent({ disaster, user, token });

  // Assert
  expect(result).toMatchObject({
    agent: expect.objectContaining({
      type: 'earthquake_response',
      status: 'active'
    })
  });
});
```

### Error Testing

```typescript
it('should handle API failures gracefully', async () => {
  // Arrange
  apiMockHelpers.mockTimeout(1000);

  // Act & Assert
  await expect(disasterApiService.fetchEarthquakes())
    .rejects.toThrow('Request timeout');
});
```

### Integration Testing

```typescript
it('should integrate disaster detection with agent provisioning', async () => {
  // Arrange
  const env = testSetupHelpers.setupTestEnvironment();
  
  // Act - Full integration flow
  const disasters = await disasterService.detectNew();
  const agents = await Promise.all(
    disasters.map(d => agentService.provision(d))
  );

  // Assert
  expect(agents).toHaveLength(disasters.length);
  agents.forEach(assertionHelpers.expectValidAgent);
});
```

This comprehensive test suite ensures that the Emergency Response Agent Platform MVP will be robust, well-tested, and demo-ready within the 3-hour hackathon timeframe.