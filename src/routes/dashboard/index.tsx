import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/dashboard/')({
  component: DashboardPage,
});

function DashboardPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-indigo-50 p-8">
      <header className="text-center mb-8">
        <h1 className="text-4xl font-bold text-indigo-600 mb-2">
          📊 Dashboard
        </h1>
        <p className="text-lg text-gray-600">
          Welcome to your emergency response dashboard
        </p>
      </header>

      <main className="max-w-4xl mx-auto">
        <div className="bg-white/70 backdrop-blur-xl rounded-2xl p-8 border border-white/20 shadow-2xl">
          <div className="text-center">
            <h2 className="text-2xl font-bold text-gray-900 mb-4">
              System Status: ✅ Operational
            </h2>
            <p className="text-gray-600 mb-6">
              All emergency response systems are functioning normally.
            </p>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-green-50 p-4 rounded-lg border border-green-200">
                <h3 className="font-semibold text-green-800">Active Agents</h3>
                <p className="text-2xl font-bold text-green-600">3</p>
              </div>
              <div className="bg-blue-50 p-4 rounded-lg border border-blue-200">
                <h3 className="font-semibold text-blue-800">Incidents</h3>
                <p className="text-2xl font-bold text-blue-600">0</p>
              </div>
              <div className="bg-orange-50 p-4 rounded-lg border border-orange-200">
                <h3 className="font-semibold text-orange-800">Response Time</h3>
                <p className="text-2xl font-bold text-orange-600">2.3s</p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}