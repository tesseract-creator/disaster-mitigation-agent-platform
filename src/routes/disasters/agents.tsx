import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '~/stores/auth';
import { Button } from '~/components/ui/Button';
import { Input } from '~/components/ui/Input';
import { useEffect, useState } from 'react';

export const Route = createFileRoute('/disasters/agents')({
  component: AgentManagementPage,
});

// Mock agent data
const mockAgents = [
  {
    id: '1',
    name: 'Hurricane Response Coordinator',
    type: 'Hurricane Response',
    status: 'active',
    location: 'Florida Gulf Coast',
    description: 'Monitoring Category 4 hurricane approach, coordinating evacuation efforts and resource allocation.',
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 2), // 2 hours ago
    lastActivity: new Date(Date.now() - 1000 * 60 * 2), // 2 minutes ago
    tasksCompleted: 8,
    priority: 'critical',
    tools: ['weather-api', 'evacuation-routes', 'emergency-contacts', 'resource-tracker'],
    metrics: {
      responseTime: '45s avg',
      accuracy: '94%',
      resourcesAllocated: 12,
      peopleEvacuated: 1500
    },
    currentActions: [
      'Monitoring wind speeds and storm trajectory',
      'Coordinating with emergency services',
      'Updating evacuation zone recommendations'
    ],
    logs: [
      { time: new Date(Date.now() - 1000 * 60 * 2), message: 'Updated evacuation zone C recommendations', type: 'info' },
      { time: new Date(Date.now() - 1000 * 60 * 5), message: 'Coordinated with Red Cross for shelter capacity', type: 'success' },
      { time: new Date(Date.now() - 1000 * 60 * 8), message: 'WARNING: Storm intensified to Category 4', type: 'warning' },
    ]
  },
  {
    id: '2',
    name: 'Earthquake Assessment Agent',
    type: 'Earthquake Analysis',
    status: 'monitoring',
    location: 'Northern California',
    description: 'Analyzing seismic activity patterns and assessing infrastructure damage risks.',
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 4), // 4 hours ago
    lastActivity: new Date(Date.now() - 1000 * 60 * 10), // 10 minutes ago
    tasksCompleted: 12,
    priority: 'high',
    tools: ['usgs-api', 'infrastructure-db', 'damage-assessment', 'geological-data'],
    metrics: {
      responseTime: '23s avg',
      accuracy: '97%',
      assessmentsCompleted: 45,
      criticalStructures: 8
    },
    currentActions: [
      'Monitoring aftershock patterns',
      'Assessing bridge structural integrity',
      'Analyzing liquefaction risk zones'
    ],
    logs: [
      { time: new Date(Date.now() - 1000 * 60 * 10), message: 'Completed assessment of Highway 101 overpass', type: 'success' },
      { time: new Date(Date.now() - 1000 * 60 * 15), message: 'Detected minor aftershock (M3.2)', type: 'info' },
      { time: new Date(Date.now() - 1000 * 60 * 20), message: 'Updated seismic risk model for Bay Area', type: 'info' },
    ]
  },
  {
    id: '3',
    name: 'Flood Warning System',
    type: 'Flood Monitoring',
    status: 'standby',
    location: 'Austin, Texas',
    description: 'Monitoring water levels and precipitation data for flash flood early warning.',
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 6), // 6 hours ago
    lastActivity: new Date(Date.now() - 1000 * 60 * 30), // 30 minutes ago
    tasksCompleted: 5,
    priority: 'medium',
    tools: ['noaa-weather', 'river-gauges', 'precipitation-radar', 'drainage-maps'],
    metrics: {
      responseTime: '12s avg',
      accuracy: '89%',
      warningsIssued: 3,
      areasMonitored: 15
    },
    currentActions: [
      'Monitoring Colorado River levels',
      'Tracking storm cell movement',
      'Updating flood risk assessments'
    ],
    logs: [
      { time: new Date(Date.now() - 1000 * 60 * 30), message: 'River levels stable - within normal range', type: 'success' },
      { time: new Date(Date.now() - 1000 * 60 * 45), message: 'Updated precipitation forecast models', type: 'info' },
      { time: new Date(Date.now() - 1000 * 60 * 60), message: 'Cleared flash flood watch for downstream areas', type: 'success' },
    ]
  },
  {
    id: '4',
    name: 'Wildfire Risk Analyzer',
    type: 'Wildfire Prevention',
    status: 'paused',
    location: 'Southern California',
    description: 'Analyzing fire weather conditions and vegetation moisture levels for wildfire risk assessment.',
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 8), // 8 hours ago
    lastActivity: new Date(Date.now() - 1000 * 60 * 60 * 2), // 2 hours ago
    tasksCompleted: 15,
    priority: 'low',
    tools: ['fire-weather-api', 'satellite-imagery', 'vegetation-index', 'wind-patterns'],
    metrics: {
      responseTime: '18s avg',
      accuracy: '91%',
      riskAssessments: 28,
      alertsGenerated: 6
    },
    currentActions: [
      'System paused - low fire danger conditions',
      'Scheduled to resume monitoring at 06:00 PT'
    ],
    logs: [
      { time: new Date(Date.now() - 1000 * 60 * 120), message: 'Paused monitoring - humidity levels acceptable', type: 'info' },
      { time: new Date(Date.now() - 1000 * 60 * 180), message: 'Red flag warning expired for Ventura County', type: 'success' },
      { time: new Date(Date.now() - 1000 * 60 * 240), message: 'Updated fuel moisture content analysis', type: 'info' },
    ]
  }
];

const mcpTools = [
  {
    id: 'weather-api',
    name: 'Weather Data API',
    description: 'Access to real-time weather data and forecasts',
    category: 'Weather'
  },
  {
    id: 'usgs-api',
    name: 'USGS Earthquake API',
    description: 'Real-time earthquake data and seismic monitoring',
    category: 'Geological'
  },
  {
    id: 'evacuation-routes',
    name: 'Evacuation Route Planner',
    description: 'Calculate optimal evacuation paths and traffic management',
    category: 'Transportation'
  },
  {
    id: 'emergency-contacts',
    name: 'Emergency Services Directory',
    description: 'Access to emergency service contact information and capabilities',
    category: 'Communications'
  },
  {
    id: 'resource-tracker',
    name: 'Resource Allocation Tracker',
    description: 'Track and manage emergency response resources',
    category: 'Logistics'
  },
  {
    id: 'infrastructure-db',
    name: 'Infrastructure Database',
    description: 'Critical infrastructure information and vulnerability data',
    category: 'Infrastructure'
  },
  {
    id: 'damage-assessment',
    name: 'Damage Assessment Tools',
    description: 'Tools for assessing and documenting disaster damage',
    category: 'Assessment'
  }
];

const disasterTypes = [
  'Hurricane Response',
  'Earthquake Analysis',
  'Flood Monitoring',
  'Wildfire Prevention',
  'Tornado Tracking',
  'Tsunami Warning',
  'Volcanic Activity',
  'Severe Weather'
];

function getStatusColor(status: string) {
  switch (status) {
    case 'active': return 'bg-green-100 text-green-800 border-green-200';
    case 'monitoring': return 'bg-blue-100 text-blue-800 border-blue-200';
    case 'standby': return 'bg-yellow-100 text-yellow-800 border-yellow-200';
    case 'paused': return 'bg-gray-100 text-gray-800 border-gray-200';
    case 'error': return 'bg-red-100 text-red-800 border-red-200';
    default: return 'bg-gray-100 text-gray-800 border-gray-200';
  }
}

function getPriorityColor(priority: string) {
  switch (priority) {
    case 'critical': return 'bg-red-500';
    case 'high': return 'bg-orange-500';
    case 'medium': return 'bg-yellow-500';
    case 'low': return 'bg-green-500';
    default: return 'bg-gray-500';
  }
}

function getLogTypeColor(type: string) {
  switch (type) {
    case 'success': return 'text-green-400';
    case 'warning': return 'text-yellow-400';
    case 'error': return 'text-red-400';
    case 'info': return 'text-blue-400';
    default: return 'text-slate-400';
  }
}

function AgentManagementPage() {
  const navigate = useNavigate();
  const { user, token, isAuthenticated, logout } = useAuthStore();
  const [selectedAgent, setSelectedAgent] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [agentName, setAgentName] = useState('');
  const [agentDescription, setAgentDescription] = useState('');
  const [selectedType, setSelectedType] = useState('');
  const [selectedTools, setSelectedTools] = useState<string[]>([]);
  const [commandInput, setCommandInput] = useState('');

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!isAuthenticated || !token) {
      navigate({ to: '/auth/login' });
    }
  }, [isAuthenticated, token, navigate]);

  const handleLogout = () => {
    logout();
    navigate({ to: '/auth/login' });
  };

  const formatTimeAgo = (date: Date) => {
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    return `${Math.floor(diffHours / 24)}d ago`;
  };

  const handleCreateAgent = async () => {
    if (!agentName.trim() || !selectedType) return;
    
    // Simulate agent creation
    await new Promise(resolve => setTimeout(resolve, 1500));
    
    // Reset form
    setAgentName('');
    setAgentDescription('');
    setSelectedType('');
    setSelectedTools([]);
    setShowCreateForm(false);
    
    alert(`Agent "${agentName}" created successfully!`);
  };

  const handleSendCommand = async (agentId: string) => {
    if (!commandInput.trim()) return;
    
    // Simulate command execution
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    alert(`Command sent to agent: "${commandInput}"`);
    setCommandInput('');
  };

  const toggleToolSelection = (toolId: string) => {
    setSelectedTools(prev => 
      prev.includes(toolId) 
        ? prev.filter(id => id !== toolId)
        : [...prev, toolId]
    );
  };

  if (!isAuthenticated || !token) {
    return null; // Will redirect
  }

  const selectedAgentData = selectedAgent ? mockAgents.find(a => a.id === selectedAgent) : null;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 text-white">
      {/* Header */}
      <header className="bg-slate-900/90 backdrop-blur-xl border-b border-slate-700 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center space-x-4">
              <Link to="/disasters/dashboard" className="flex items-center space-x-4">
                <svg className="w-6 h-6 text-slate-400 hover:text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                </svg>
                <div>
                  <h1 className="text-xl font-bold text-white">Agent Management</h1>
                  <p className="text-xs text-slate-400">Deploy and monitor disaster response agents</p>
                </div>
              </Link>
            </div>

            <div className="flex items-center space-x-4">
              <div className="flex items-center space-x-3">
                <div className="flex items-center space-x-2">
                  <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse"></div>
                  <span className="text-xs text-slate-300">{mockAgents.filter(a => a.status === 'active').length} Active</span>
                </div>
                <div className="flex items-center space-x-2">
                  <div className="w-2 h-2 bg-blue-400 rounded-full animate-pulse"></div>
                  <span className="text-xs text-slate-300">{mockAgents.filter(a => a.status === 'monitoring').length} Monitoring</span>
                </div>
              </div>
              
              <Button variant="ghost" size="sm" onClick={handleLogout}>
                Sign Out
              </Button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="flex justify-between items-center mb-8">
          <div>
            <h2 className="text-2xl font-bold text-white">Disaster Response Agents</h2>
            <p className="text-slate-400 mt-1">Manage your AI agents for emergency response coordination</p>
          </div>
          <Button 
            onClick={() => setShowCreateForm(true)}
            size="lg"
            className="px-8"
          >
            Create New Agent
          </Button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Agents List */}
          <div className="lg:col-span-2 space-y-6">
            {/* Quick Stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-4">
                <div className="text-2xl font-bold text-white">{mockAgents.length}</div>
                <div className="text-slate-400 text-sm">Total Agents</div>
              </div>
              <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-4">
                <div className="text-2xl font-bold text-green-400">{mockAgents.filter(a => a.status === 'active').length}</div>
                <div className="text-slate-400 text-sm">Active Now</div>
              </div>
              <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-4">
                <div className="text-2xl font-bold text-blue-400">{mockAgents.reduce((sum, a) => sum + a.tasksCompleted, 0)}</div>
                <div className="text-slate-400 text-sm">Tasks Done</div>
              </div>
              <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-4">
                <div className="text-2xl font-bold text-orange-400">{mockAgents.filter(a => a.priority === 'critical').length}</div>
                <div className="text-slate-400 text-sm">Critical</div>
              </div>
            </div>

            {/* Agents Grid */}
            <div className="space-y-4">
              {mockAgents.map((agent) => (
                <div
                  key={agent.id}
                  className={`bg-slate-800/50 border rounded-xl p-6 cursor-pointer transition-all ${
                    selectedAgent === agent.id 
                      ? 'border-blue-500 bg-blue-950/20' 
                      : 'border-slate-700 hover:border-slate-600'
                  }`}
                  onClick={() => setSelectedAgent(agent.id)}
                >
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex items-start space-x-4">
                      <div className="flex-shrink-0">
                        <div className={`w-4 h-4 rounded-full ${getPriorityColor(agent.priority)} mt-1`}></div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="font-bold text-white text-lg">{agent.name}</h3>
                        <p className="text-slate-400 text-sm mb-2">{agent.type} • {agent.location}</p>
                        <p className="text-slate-300 text-sm line-clamp-2">{agent.description}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className={`px-3 py-1 text-xs font-medium rounded-full border ${getStatusColor(agent.status)}`}>
                        {agent.status}
                      </span>
                      <div className="text-slate-400 text-xs mt-2">
                        {formatTimeAgo(agent.lastActivity)}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                    <div>
                      <div className="text-slate-400">Tasks</div>
                      <div className="text-white font-semibold">{agent.tasksCompleted}</div>
                    </div>
                    <div>
                      <div className="text-slate-400">Response Time</div>
                      <div className="text-white font-semibold">{agent.metrics.responseTime}</div>
                    </div>
                    <div>
                      <div className="text-slate-400">Accuracy</div>
                      <div className="text-white font-semibold">{agent.metrics.accuracy}</div>
                    </div>
                    <div>
                      <div className="text-slate-400">Tools</div>
                      <div className="text-white font-semibold">{agent.tools.length}</div>
                    </div>
                  </div>

                  {agent.status === 'active' && (
                    <div className="mt-4 pt-4 border-t border-slate-700">
                      <div className="text-slate-400 text-xs mb-2">Current Actions:</div>
                      <div className="space-y-1">
                        {agent.currentActions.map((action, index) => (
                          <div key={index} className="text-slate-300 text-sm flex items-center space-x-2">
                            <div className="w-1.5 h-1.5 bg-green-400 rounded-full animate-pulse"></div>
                            <span>{action}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Agent Details Panel */}
          <div className="lg:col-span-1">
            {selectedAgentData ? (
              <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-6 sticky top-24">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-lg font-bold text-white">Agent Details</h3>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedAgent(null)}
                  >
                    ✕
                  </Button>
                </div>

                <div className="space-y-6">
                  {/* Agent Info */}
                  <div>
                    <h4 className="font-semibold text-white mb-2">{selectedAgentData.name}</h4>
                    <p className="text-slate-400 text-sm mb-4">{selectedAgentData.description}</p>
                    
                    <div className="grid grid-cols-2 gap-3 text-sm">
                      <div>
                        <div className="text-slate-400">Created</div>
                        <div className="text-white">{formatTimeAgo(selectedAgentData.createdAt)}</div>
                      </div>
                      <div>
                        <div className="text-slate-400">Priority</div>
                        <div className="text-white capitalize">{selectedAgentData.priority}</div>
                      </div>
                    </div>
                  </div>

                  {/* Tools */}
                  <div>
                    <h4 className="font-semibold text-white mb-3">MCP Tools</h4>
                    <div className="space-y-2">
                      {selectedAgentData.tools.map((toolId) => {
                        const tool = mcpTools.find(t => t.id === toolId);
                        return tool ? (
                          <div key={toolId} className="bg-slate-700/50 rounded-lg p-3">
                            <div className="text-white text-sm font-medium">{tool.name}</div>
                            <div className="text-slate-400 text-xs">{tool.description}</div>
                          </div>
                        ) : null;
                      })}
                    </div>
                  </div>

                  {/* Command Interface */}
                  <div>
                    <h4 className="font-semibold text-white mb-3">Send Command</h4>
                    <div className="space-y-3">
                      <Input
                        placeholder="Enter natural language command..."
                        value={commandInput}
                        onChange={(e) => setCommandInput(e.target.value)}
                        className="bg-slate-700 border-slate-600 text-white placeholder-slate-400"
                      />
                      <Button
                        onClick={() => handleSendCommand(selectedAgentData.id)}
                        disabled={!commandInput.trim()}
                        size="sm"
                        className="w-full"
                      >
                        Execute Command
                      </Button>
                    </div>
                  </div>

                  {/* Activity Logs */}
                  <div>
                    <h4 className="font-semibold text-white mb-3">Recent Activity</h4>
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {selectedAgentData.logs.map((log, index) => (
                        <div key={index} className="bg-slate-700/30 rounded-lg p-3 text-sm">
                          <div className="flex items-center justify-between mb-1">
                            <span className={`text-xs ${getLogTypeColor(log.type)}`}>
                              {log.type.toUpperCase()}
                            </span>
                            <span className="text-slate-400 text-xs">
                              {formatTimeAgo(log.time)}
                            </span>
                          </div>
                          <div className="text-slate-300">{log.message}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="space-y-2">
                    {selectedAgentData.status === 'active' && (
                      <Button variant="outline" size="sm" className="w-full">
                        Pause Agent
                      </Button>
                    )}
                    {selectedAgentData.status === 'paused' && (
                      <Button variant="primary" size="sm" className="w-full">
                        Resume Agent
                      </Button>
                    )}
                    <Button variant="danger" size="sm" className="w-full">
                      Deactivate Agent
                    </Button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-6 text-center">
                <div className="text-slate-400 mb-4">
                  <svg className="w-16 h-16 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                  </svg>
                  <p className="text-lg">Select an agent to view details</p>
                  <p className="text-sm">Click on any agent card to see more information and controls</p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Create Agent Modal */}
        {showCreateForm && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <div className="bg-slate-800 border border-slate-700 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
              <div className="p-6">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-xl font-bold text-white">Create New Agent</h3>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowCreateForm(false)}
                  >
                    ✕
                  </Button>
                </div>

                <div className="space-y-6">
                  <div>
                    <Input
                      label="Agent Name"
                      placeholder="e.g., Wildfire Response Coordinator"
                      value={agentName}
                      onChange={(e) => setAgentName(e.target.value)}
                      className="bg-slate-700 border-slate-600 text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-300 mb-2">
                      Disaster Type
                    </label>
                    <select
                      value={selectedType}
                      onChange={(e) => setSelectedType(e.target.value)}
                      className="w-full bg-slate-700 border border-slate-600 rounded-lg px-4 py-2.5 text-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    >
                      <option value="">Select disaster type...</option>
                      {disasterTypes.map((type) => (
                        <option key={type} value={type}>{type}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <Input
                      label="Description"
                      placeholder="Describe what this agent will do..."
                      value={agentDescription}
                      onChange={(e) => setAgentDescription(e.target.value)}
                      className="bg-slate-700 border-slate-600 text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-300 mb-3">
                      MCP Tools ({selectedTools.length} selected)
                    </label>
                    <div className="grid grid-cols-1 gap-2 max-h-48 overflow-y-auto">
                      {mcpTools.map((tool) => (
                        <label
                          key={tool.id}
                          className="flex items-center space-x-3 bg-slate-700/50 rounded-lg p-3 cursor-pointer hover:bg-slate-700/70"
                        >
                          <input
                            type="checkbox"
                            checked={selectedTools.includes(tool.id)}
                            onChange={() => toggleToolSelection(tool.id)}
                            className="rounded border-slate-600 bg-slate-700 text-blue-600"
                          />
                          <div className="flex-1">
                            <div className="text-white text-sm font-medium">{tool.name}</div>
                            <div className="text-slate-400 text-xs">{tool.description}</div>
                          </div>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="flex space-x-3 pt-4">
                    <Button
                      variant="outline"
                      onClick={() => setShowCreateForm(false)}
                      className="flex-1"
                    >
                      Cancel
                    </Button>
                    <Button
                      onClick={handleCreateAgent}
                      disabled={!agentName.trim() || !selectedType}
                      className="flex-1"
                    >
                      Create Agent
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
