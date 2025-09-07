import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "~/components/ui/Button";
import { Shield } from "lucide-react";

export const Route = createFileRoute("/")({
  component: Home,
});

function Home() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-red-50 via-white to-orange-50 p-8">
      <header className="text-center mb-8">
        <h1 className="text-4xl font-bold text-red-600 mb-2">
          🚨 CodApt Emergency Response AI Platform
        </h1>
        <p className="text-lg text-gray-600">
          AI-powered disaster response coordination
        </p>
      </header>

      <main className="max-w-4xl mx-auto">
        <div className="bg-white/70 backdrop-blur-xl rounded-2xl p-8 border border-white/20 shadow-2xl">
          <div className="text-center">
            <Shield className="w-16 h-16 text-red-600 mx-auto mb-4" />
            <h2 className="text-2xl font-bold text-gray-900 mb-4">
              Emergency Command Center
            </h2>
            <p className="text-gray-600 mb-6">
              Deploy AI agents instantly when disaster strikes. Every second counts.
            </p>
            
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link to="/disasters/dashboard">
                <Button size="lg" className="min-w-[200px]">
                  Emergency Dashboard
                </Button>
              </Link>
              <Link to="/auth/register">
                <Button variant="outline" size="lg" className="min-w-[200px]">
                  Deploy Agents
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}