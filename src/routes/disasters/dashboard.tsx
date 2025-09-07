import { createFileRoute } from '@tanstack/react-router';
import { useState, useEffect } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useTRPC } from '~/trpc/react';
import { Button } from '~/components/ui/Button';
import { toast } from 'react-hot-toast';
import {
  AlertTriangle,
  Activity,
  MapPin,
  Users,
  Zap,
  RefreshCw,
  Plus,
  Clock,
  TrendingUp,
  Radio
} from 'lucide-react';

export const Route = createFileRoute('/disasters/dashboard')({
  component: DisasterDashboard,
});

interface DisasterEvent {
  id: string;
  type: 'earthquake' | 'hurricane' | 'flood' | 'wildfire' | 'tornado';
  magnitude: number;
  location: string;
  time: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  affected: number;
}

interface Agent {
  id: string;
  name: string;
  type: string;
  status: 'active' | 'monitoring' | 'standby' | 'paused';
  location: string;
  uptime: string;
  tasksCompleted: number;
  tools: string[];
}

function DisasterDashboard() {
  const [refreshing, setRefreshing] = useState(false);
  const [agentInput, setAgentInput] = useState('');
  const [showAgentForm, setShowAgentForm] = useState(false);

  const trpc = useTRPC();

  const earthquakesQuery = useQuery(
    trpc.disasters.getEarthquakes.queryOptions({
      limit: 10,
      minMagnitude: 4.0
    })
  );

  const provisionAgentMutation = useMutation(
    trpc.disasters.provisionAgent.mutationOptions({
      onSuccess: (result) => {
        console.log('Agent provisioned successfully:', result);
        toast.success(`Agent ${result.agent.name} deployed successfully!`);
        
        setAgentInput('');
        setShowAgentForm(false);
        
        // Refresh any relevant data
        earthquakesQuery.refetch();
      },
      onError: (error) => {
        console.error('Failed to provision agent:', error);
        
        // Extract error message for user display
        let errorMessage = 'Failed to deploy agent. Please try again.';
        if (error instanceof Error) {
          errorMessage = error.message;
        } else if (typeof error === 'object' && error !== null && 'message' in error) {
          errorMessage = String(error.message);
        }
        
        toast.error(errorMessage);
      },
    })
  );

  const mockDisasterEvents: DisasterEvent[] = [
    {
      id: '1',
      type: 'earthquake',
      magnitude: 7.2,
      location: 'San Francisco Bay Area, CA',
      time: '2 min ago',
      severity: 'critical',
      affected: 2500000
    },
    {
      id: '2', 
      type: 'wildfire',
      magnitude: 85,
      location: 'Los Angeles County, CA',
      time: '15 min ago',
      severity: 'high',
      affected: 45000
    },
    {
      id: '3',
      type: 'hurricane',
      magnitude: 150,
      location: 'Miami-Dade County, FL',
      time: '1 hour ago',
      severity: 'high',
      affected: 680000
    }
  ];

  const mockActiveAgents: Agent[] = [
    {
      id: '1',
      name: 'earthquake_response_agent_a1b2c3d4',
      type: 'Earthquake Response',
      status: 'active',
      location: 'San Francisco Bay Area',
      uptime: '2m 15s',
      tasksCompleted: 12,
      tools: ['query_recent_earthquakes', 'get_historical_patterns']
    },
    {
      id: '2',
      name: 'wildfire_monitor_agent_e5f6g7h8',
      type: 'Wildfire Monitoring',
      status: 'monitoring',
      location: 'Los Angeles County',
      uptime: '15m 42s',
      tasksCompleted: 8,
      tools: ['get_weather_alerts', 'search_disaster_news']
    }
  ];

  const handleRefresh = async () => {
    setRefreshing(true);
    await earthquakesQuery.refetch();
    setTimeout(() => setRefreshing(false), 1000);
  };

  const handleProvisionAgent = async () => {
    if (!agentInput.trim()) {
      toast.error('Please provide a description for the agent');
      return;
    }

    console.log('Provisioning agent with input:', {
      disasterType: 'earthquake',
      description: agentInput,
      location: {
        lat: 37.7749,
        lon: -122.4194,
        name: 'San Francisco Bay Area'
      },
      priority: 'high'
    });

    provisionAgentMutation.mutate({
      disasterType: 'earthquake',
      description: agentInput,
      location: {
        lat: 37.7749,
        lon: -122.4194,
        name: 'San Francisco Bay Area'
      },
      priority: 'high'
    });
  };

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical': return 'bg-red-500';
      case 'high': return 'bg-orange-500';
      case 'medium': return 'bg-yellow-500';
      default: return 'bg-blue-500';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'bg-green-500';
      case 'monitoring': return 'bg-blue-500';
      case 'standby': return 'bg-gray-500';
      default: return 'bg-yellow-500';
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 text-white">
      {/* Header */}
      <header className="bg-slate-800 border-b border-slate-700 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center space-x-4">
              <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-gradient-to-br from-red-600 to-orange-600">
                <AlertTriangle className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-bold">Emergency Command Center</h1>
                <p className="text-sm text-slate-400">Real-time disaster response coordination</p>
              </div>
            </div>

            <div className="flex items-center space-x-4">
              <Button
                variant="outline"
                size="sm"
                onClick={handleRefresh}
                disabled={refreshing}
                className="border-slate-600 text-slate-300 hover:bg-slate-700"
              >
                <RefreshCw className={`w-4 h-4 mr-2 ${refreshing ? 'animate-spin' : ''}`} />
                Refresh
              </Button>
              
              <Button
                onClick={() => setShowAgentForm(true)}
                className="bg-red-600 hover:bg-red-700"
              >
                <Plus className="w-4 h-4 mr-2" />
                Deploy Agent
              </Button>
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Stats Overview */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <div className="bg-slate-800 rounded-lg p-6 border border-slate-700">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-slate-400">Active Events</p>
                <p className="text-3xl font-bold text-white">3</p>
              </div>
              <div className="w-12 h-12 bg-red-500/20 rounded-lg flex items-center justify-center">
                <AlertTriangle className="w-6 h-6 text-red-400" />
              </div>
            </div>
          </div>
          
          <div className="bg-slate-800 rounded-lg p-6 border border-slate-700">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-slate-400">AI Agents</p>
                <p className="text-3xl font-bold text-white">2</p>
              </div>
              <div className="w-12 h-12 bg-blue-500/20 rounded-lg flex items-center justify-center">
                <Activity className="w-6 h-6 text-blue-400" />
              </div>
            </div>
          </div>
          
          <div className="bg-slate-800 rounded-lg p-6 border border-slate-700">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-slate-400">People Affected</p>
                <p className="text-3xl font-bold text-white">3.2M</p>
              </div>
              <div className="w-12 h-12 bg-orange-500/20 rounded-lg flex items-center justify-center">
                <Users className="w-6 h-6 text-orange-400" />
              </div>
            </div>
          </div>
          
          <div className="bg-slate-800 rounded-lg p-6 border border-slate-700">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-slate-400">Avg Response</p>
                <p className="text-3xl font-bold text-white">127ms</p>
              </div>
              <div className="w-12 h-12 bg-green-500/20 rounded-lg flex items-center justify-center">
                <Zap className="w-6 h-6 text-green-400" />
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Active Disaster Events */}
          <div className="bg-slate-800 rounded-lg border border-slate-700">
            <div className="p-6 border-b border-slate-700">
              <h3 className="text-lg font-semibold flex items-center">
                <AlertTriangle className="w-5 h-5 mr-2 text-red-400" />
                Active Disaster Events
              </h3>
            </div>
            <div className="p-6">
              <div className="space-y-4">
                {mockDisasterEvents.map((event) => (
                  <div key={event.id} className="bg-slate-900/50 rounded-lg p-4 border border-slate-700">
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center space-x-3">
                        <div className={`w-3 h-3 rounded-full ${getSeverityColor(event.severity)} animate-pulse`} />
                        <div>
                          <p className="font-medium capitalize">
                            {event.type} {event.type === 'earthquake' ? `M${event.magnitude}` : 
                            event.type === 'hurricane' ? `${event.magnitude}mph` : `${event.magnitude}% contained`}
                          </p>
                          <p className="text-sm text-slate-400 flex items-center">
                            <MapPin className="w-3 h-3 mr-1" />
                            {event.location}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs text-slate-400 flex items-center">
                        <Clock className="w-3 h-3 mr-1" />
                        {event.time}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-slate-400">
                        {event.affected.toLocaleString()} people affected
                      </span>
                      <span className={`px-2 py-1 rounded text-xs font-medium ${
                        event.severity === 'critical' ? 'bg-red-500/20 text-red-300' :
                        event.severity === 'high' ? 'bg-orange-500/20 text-orange-300' :
                        'bg-yellow-500/20 text-yellow-300'
                      }`}>
                        {event.severity.toUpperCase()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Active AI Agents */}
          <div className="bg-slate-800 rounded-lg border border-slate-700">
            <div className="p-6 border-b border-slate-700">
              <h3 className="text-lg font-semibold flex items-center">
                <Activity className="w-5 h-5 mr-2 text-blue-400" />
                Active AI Agents
              </h3>
            </div>
            <div className="p-6">
              <div className="space-y-4">
                {mockActiveAgents.map((agent) => (
                  <div key={agent.id} className="bg-slate-900/50 rounded-lg p-4 border border-slate-700">
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center space-x-3">
                        <div className={`w-3 h-3 rounded-full ${getStatusColor(agent.status)} animate-pulse`} />
                        <div>
                          <p className="font-medium text-sm">{agent.name}</p>
                          <p className="text-xs text-slate-400">{agent.type}</p>
                        </div>
                      </div>
                      <span className="text-xs text-slate-400">
                        Uptime: {agent.uptime}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-sm mb-2">
                      <span className="text-slate-400 flex items-center">
                        <MapPin className="w-3 h-3 mr-1" />
                        {agent.location}
                      </span>
                      <span className="text-slate-400 flex items-center">
                        <TrendingUp className="w-3 h-3 mr-1" />
                        {agent.tasksCompleted} tasks
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {agent.tools.map((tool, idx) => (
                        <span key={idx} className="px-2 py-1 bg-slate-700 text-xs rounded">
                          {tool}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Recent USGS Earthquakes */}
        {earthquakesQuery.data && (
          <div className="mt-8 bg-slate-800 rounded-lg border border-slate-700">
            <div className="p-6 border-b border-slate-700">
              <h3 className="text-lg font-semibold flex items-center">
                <Radio className="w-5 h-5 mr-2 text-green-400" />
                Live USGS Earthquake Feed
              </h3>
            </div>
            <div className="p-6">
              <div className="space-y-3">
                {earthquakesQuery.data.earthquakes.slice(0, 5).map((earthquake) => (
                  <div key={earthquake.id} className="flex items-center justify-between p-3 bg-slate-900/50 rounded border border-slate-700">
                    <div>
                      <p className="font-medium">M{earthquake.magnitude} - {earthquake.location}</p>
                      <p className="text-sm text-slate-400">
                        {earthquake.coordinates.lat.toFixed(3)}, {earthquake.coordinates.lon.toFixed(3)} | 
                        Depth: {earthquake.coordinates.depth}km
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm text-slate-400">
                        {new Date(earthquake.time).toLocaleString()}
                      </p>
                      {earthquake.tsunami && (
                        <span className="text-xs bg-red-500/20 text-red-300 px-2 py-1 rounded">
                          TSUNAMI
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Agent Provisioning Modal */}
      {showAgentForm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-slate-800 rounded-lg border border-slate-700 w-full max-w-md mx-4">
            <div className="p-6 border-b border-slate-700">
              <h3 className="text-lg font-semibold">Deploy Emergency Agent</h3>
            </div>
            <div className="p-6">
              <label className="block text-sm font-medium text-slate-300 mb-2">
                Natural Language Description
              </label>
              <textarea
                value={agentInput}
                onChange={(e) => setAgentInput(e.target.value)}
                placeholder="Describe the agent you need: 'Create an evacuation coordinator for the earthquake in San Francisco that can monitor aftershocks and coordinate rescue efforts...'"
                className="w-full p-3 bg-slate-900 border border-slate-600 rounded-lg text-white placeholder-slate-400 resize-none focus:border-red-500 focus:ring-1 focus:ring-red-500 transition-colors"
                rows={4}
                minLength={10}
                maxLength={500}
              />
              <div className="text-right text-xs text-slate-400 mt-1">
                {agentInput.length}/500 characters {agentInput.length < 10 && agentInput.length > 0 && '(minimum 10)'}
              </div>
            </div>
            <div className="p-6 border-t border-slate-700 flex justify-end space-x-3">
              <Button
                variant="outline"
                onClick={() => setShowAgentForm(false)}
                className="border-slate-600 text-slate-300 hover:bg-slate-700"
              >
                Cancel
              </Button>
              <Button
                onClick={handleProvisionAgent}
                disabled={!agentInput.trim() || agentInput.length < 10 || provisionAgentMutation.isPending}
                className="bg-red-600 hover:bg-red-700 disabled:bg-slate-600 disabled:cursor-not-allowed"
              >
                {provisionAgentMutation.isPending ? (
                  <>
                    <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                    Deploying...
                  </>
                ) : (
                  'Deploy Agent'
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
