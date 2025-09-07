import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useTRPC } from '~/trpc/react';
import { Button } from '~/components/ui/Button';

export function TRPCTest() {
  const [testResults, setTestResults] = useState<string[]>([]);
  const trpc = useTRPC();

  const addResult = (message: string) => {
    console.log('TRPCTest:', message);
    setTestResults(prev => [...prev, `${new Date().toLocaleTimeString()}: ${message}`]);
  };

  const testRegisterMutation = useMutation(
    trpc.auth.register.mutationOptions({
      onSuccess: (data) => {
        addResult(`✅ Register success: User ${data.user.email} created with ID ${data.user.id}`);
      },
      onError: (error) => {
        addResult(`❌ Register error: ${error.message}`);
        console.error('Register error details:', error);
      },
    })
  );

  const testProvisionAgentMutation = useMutation(
    trpc.disasters.provisionAgent.mutationOptions({
      onSuccess: (data) => {
        addResult(`✅ Provision Agent success: ${data.agent.name} created`);
      },
      onError: (error) => {
        addResult(`❌ Provision Agent error: ${error.message}`);
        console.error('Provision Agent error details:', error);
      },
    })
  );

  const testRegister = () => {
    addResult('🚀 Testing auth.register...');
    const testData = {
      email: `test-${Date.now()}@example.com`,
      username: `testuser${Date.now()}`,
      name: 'Test User',
      password: 'TestPass123',
    };
    
    addResult(`📤 Sending data: ${JSON.stringify(testData, null, 2)}`);
    testRegisterMutation.mutate(testData);
  };

  const testProvisionAgent = () => {
    addResult('🚀 Testing disasters.provisionAgent...');
    const testData = {
      disasterType: 'earthquake' as const,
      description: 'Test agent for earthquake response coordination and monitoring',
      location: {
        lat: 37.7749,
        lon: -122.4194,
        name: 'San Francisco Bay Area'
      },
      priority: 'high' as const
    };
    
    addResult(`📤 Sending data: ${JSON.stringify(testData, null, 2)}`);
    testProvisionAgentMutation.mutate(testData);
  };

  const clearResults = () => {
    setTestResults([]);
  };

  return (
    <div className="max-w-4xl mx-auto p-6 bg-white rounded-lg shadow-lg">
      <h2 className="text-2xl font-bold mb-4">tRPC Connection Test</h2>
      
      <div className="flex gap-4 mb-6">
        <Button 
          onClick={testRegister}
          disabled={testRegisterMutation.isPending}
          className="bg-blue-600 hover:bg-blue-700"
        >
          {testRegisterMutation.isPending ? 'Testing Register...' : 'Test Register'}
        </Button>
        
        <Button 
          onClick={testProvisionAgent}
          disabled={testProvisionAgentMutation.isPending}
          className="bg-green-600 hover:bg-green-700"
        >
          {testProvisionAgentMutation.isPending ? 'Testing Agent...' : 'Test Provision Agent'}
        </Button>
        
        <Button 
          onClick={clearResults}
          variant="outline"
        >
          Clear Results
        </Button>
      </div>
      
      <div className="bg-gray-900 text-green-400 p-4 rounded-lg font-mono text-sm max-h-96 overflow-y-auto">
        <div className="mb-2 text-gray-400">Test Results:</div>
        {testResults.length === 0 ? (
          <div className="text-gray-500">No tests run yet. Click a test button above.</div>
        ) : (
          testResults.map((result, index) => (
            <div key={index} className="mb-1">
              {result}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
