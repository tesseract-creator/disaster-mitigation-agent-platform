/**
 * Example Test Suite Usage
 * 
 * This file demonstrates how to use the comprehensive test utilities
 * and serves as a reference for developers.
 */

import { describe, it, expect } from 'vitest';
import testHelpers from './utils/test-helpers';

const {
  mockDataGenerators,
  authHelpers,
  validationHelpers,
  timeHelpers,
  assertionHelpers,
  testSetupHelpers
} = testHelpers;

describe('Test Utilities Example Usage', () => {
  describe('Mock Data Generation', () => {
    it('should generate realistic earthquake data', () => {
      const earthquake = mockDataGenerators.createEarthquake({
        magnitude: 7.5,
        alertLevel: 'red',
        tsunami: true
      });

      assertionHelpers.expectValidEarthquake(earthquake);
      expect(earthquake.magnitude).toBe(7.5);
      expect(earthquake.alertLevel).toBe('red');
      expect(earthquake.tsunami).toBe(true);
    });

    it('should generate batch of earthquakes with variety', () => {
      const earthquakes = mockDataGenerators.createEarthquakeBatch(5);

      expect(earthquakes).toHaveLength(5);
      earthquakes.forEach(earthquake => {
        assertionHelpers.expectValidEarthquake(earthquake);
      });

      // Should have different magnitudes and alert levels
      const magnitudes = earthquakes.map(eq => eq.magnitude);
      const uniqueMagnitudes = new Set(magnitudes);
      expect(uniqueMagnitudes.size).toBeGreaterThan(1);
    });

    it('should generate disaster agent with configuration', () => {
      const agent = mockDataGenerators.createAgent({
        agent_type: 'earthquake_response',
        tools: ['query_recent_earthquakes', 'get_historical_patterns'],
        configuration: {
          specialization: 'high_magnitude_earthquake',
          urgency: 'critical'
        }
      });

      assertionHelpers.expectValidAgent(agent);
      expect(agent.agent_type).toBe('earthquake_response');
      expect(agent.tools).toContain('query_recent_earthquakes');
      expect(agent.configuration.urgency).toBe('critical');
    });
  });

  describe('Authentication Helpers', () => {
    it('should create and validate JWT tokens', () => {
      const userId = 123;
      const token = authHelpers.createValidToken(userId, '2h');

      expect(token).toBeTruthy();
      expect(typeof token).toBe('string');

      const decoded = authHelpers.decodeToken(token);
      expect(decoded.userId).toBe(userId);
    });

    it('should handle expired tokens', () => {
      const expiredToken = authHelpers.createExpiredToken(123);
      
      expect(() => authHelpers.decodeToken(expiredToken))
        .toThrow('Invalid token');
    });
  });

  describe('Validation Helpers', () => {
    it('should validate earthquake data structure', () => {
      const validEarthquake = mockDataGenerators.createEarthquake();
      const validation = validationHelpers.validateEarthquake(validEarthquake);

      expect(validation.valid).toBe(true);
      expect(validation.missing_fields).toHaveLength(0);
      expect(validation.has_coordinates).toBe(true);
      expect(validation.magnitude_valid).toBe(true);
    });

    it('should detect invalid earthquake data', () => {
      const invalidEarthquake = {
        id: 'test',
        magnitude: -1, // Invalid magnitude
        location: {} // Missing coordinates
      };

      const validation = validationHelpers.validateEarthquake(invalidEarthquake);

      expect(validation.valid).toBe(false);
      expect(validation.missing_fields).toContain('type');
      expect(validation.magnitude_valid).toBe(false);
      expect(validation.has_coordinates).toBe(false);
    });

    it('should validate coordinates', () => {
      const validCoords = validationHelpers.validateCoordinates(37.7749, -122.4194);
      expect(validCoords.valid).toBe(true);

      const invalidCoords = validationHelpers.validateCoordinates(91, -200);
      expect(invalidCoords.valid).toBe(false);
      expect(invalidCoords.latitude_valid).toBe(false);
      expect(invalidCoords.longitude_valid).toBe(false);
    });
  });

  describe('Time Helpers', () => {
    it('should create relative dates', () => {
      const oneHourAgo = timeHelpers.relativeDate('-1h');
      const twoHoursFromNow = timeHelpers.relativeDate('+2h');

      expect(oneHourAgo).toBeInstanceOf(Date);
      expect(twoHoursFromNow).toBeInstanceOf(Date);
      expect(twoHoursFromNow > oneHourAgo).toBe(true);
    });

    it('should create time ranges', () => {
      const range = timeHelpers.createTimeRange('-1d', '+1d');

      expect(range.start).toBeInstanceOf(Date);
      expect(range.end).toBeInstanceOf(Date);
      expect(range.end > range.start).toBe(true);

      const now = new Date();
      expect(timeHelpers.isInTimeRange(now, range.start, range.end)).toBe(true);
    });
  });

  describe('Complete Test Environment Setup', () => {
    it('should setup complete test environment', () => {
      const env = testSetupHelpers.setupTestEnvironment();

      expect(env.user).toBeDefined();
      expect(env.earthquakes).toHaveLength(3);
      expect(env.agents).toHaveLength(3);
      expect(env.token).toBeTruthy();
      expect(env.dbMocks).toBeDefined();
      expect(env.mcpMocks).toBeDefined();

      // Verify user can be decoded from token
      const decoded = authHelpers.decodeToken(env.token);
      expect(decoded.userId).toBe(env.user.id);

      // Verify earthquakes are valid
      env.earthquakes.forEach(earthquake => {
        assertionHelpers.expectValidEarthquake(earthquake);
      });

      // Verify agents are valid
      env.agents.forEach(agent => {
        assertionHelpers.expectValidAgent(agent);
      });

      testSetupHelpers.cleanupTestEnvironment();
    });
  });

  describe('Performance Testing Example', () => {
    it('should demonstrate performance measurement', async () => {
      const simulatedApiCall = async () => {
        await new Promise(resolve => setTimeout(resolve, 100));
        return mockDataGenerators.createEarthquake();
      };

      const { result, duration } = await testHelpers.performanceHelpers.measureTime(simulatedApiCall);

      expect(result).toBeDefined();
      assertionHelpers.expectValidEarthquake(result);
      
      // Should take approximately 100ms
      testHelpers.performanceHelpers.expectPerformance(duration).toBeGreaterThan(90);
      testHelpers.performanceHelpers.expectPerformance(duration).toBeLessThan(200);
    });
  });
});

describe('Integration Test Pattern Examples', () => {
  it('should demonstrate testing pattern for disaster API integration', () => {
    const earthquakes = mockDataGenerators.createEarthquakeBatch(2);
    
    // Mock API response
    testHelpers.apiMockHelpers.mockUsgsApi(earthquakes);

    // The test would then call the actual service and verify the response
    expect(global.fetch).toBeDefined();
  });

  it('should demonstrate testing pattern for agent provisioning', () => {
    const disaster = mockDataGenerators.createEarthquake({ magnitude: 7.0 });
    const user = mockDataGenerators.createUser();
    const token = authHelpers.createValidToken(user.id);

    // This demonstrates the setup for testing agent provisioning
    expect(disaster.magnitude).toBe(7.0);
    expect(token).toBeTruthy();
    
    // The actual test would then test the provisioning service
  });

  it('should demonstrate testing pattern for MCP integration', () => {
    const mcpMocks = testHelpers.mcpMockHelpers.createMcpServerMocks();
    testHelpers.mcpMockHelpers.setupSuccessfulMcpResponses(mcpMocks);

    // Verify the mocks are set up correctly
    expect(mcpMocks['weather-news'].executeTool).toBeDefined();
    expect(mcpMocks['disaster-database'].executeTool).toBeDefined();

    // The actual test would then test the MCP client
  });
});