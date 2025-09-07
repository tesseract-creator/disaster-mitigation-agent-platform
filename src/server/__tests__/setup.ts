/**
 * Test Setup Configuration
 * 
 * Global test setup for the Emergency Response Agent Platform test suite.
 * This file runs before all tests and sets up the testing environment.
 */

import { beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { testSetupHelpers } from './utils/test-helpers';

// Mock environment variables for testing
process.env.NODE_ENV = 'test';
process.env.ADMIN_PASSWORD = 'test-secret-key-for-jwt';
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test_db';

// Global test setup
beforeAll(async () => {
  // Initialize test environment
  console.log('🧪 Setting up test environment...');
  
  // Mock global fetch if not already mocked
  if (!global.fetch) {
    global.fetch = vi.fn();
  }
});

// Global test cleanup
afterAll(async () => {
  console.log('🧪 Cleaning up test environment...');
  testSetupHelpers.cleanupTestEnvironment();
});

// Per-test setup
beforeEach(() => {
  // Clear all mocks before each test
  vi.clearAllMocks();
  
  // Reset modules to ensure clean state
  vi.resetModules();
});

// Per-test cleanup
afterEach(() => {
  // Restore all mocks after each test
  vi.restoreAllMocks();
});