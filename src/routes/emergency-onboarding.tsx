import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Navbar } from '~/components/Navbar';
import { Button } from '~/components/ui/Button';
import { Input } from '~/components/ui/Input';
import { useTRPC } from '~/trpc/react';

type StepKey =
  | 'context'
  | 'agents'
  | 'integrations'
  | 'comms'
  | 'governance'
  | 'review';

const steps: { key: StepKey; title: string; description: string }[] = [
  { key: 'context', title: 'Incident Context', description: 'Who, what, where' },
  { key: 'agents', title: 'Agents', description: 'Select roles to deploy' },
  { key: 'integrations', title: 'Data Sources', description: 'Wire up MCP integrations' },
  { key: 'comms', title: 'Comms', description: 'Channels for operations' },
  { key: 'governance', title: 'Safety', description: 'Guardrails & rules' },
  { key: 'review', title: 'Review', description: 'Confirm & launch' },
];

export const Route = createFileRoute('/emergency-onboarding')({
  component: EmergencyOnboarding,
});

function EmergencyOnboarding() {
  const navigate = useNavigate();
  const trpc = useTRPC();
  const [current, setCurrent] = useState(0);

  const [context, setContext] = useState({
    orgName: '',
    incidentType: 'Earthquake',
    severity: 'Severe',
    region: '',
    leadName: '',
    leadPhone: '',
  });

  const [agents, setAgents] = useState({
    evacuationCoordinator: true,
    resourceLogistics: true,
    intelAnalyst: true,
    commsDispatcher: true,
    fieldOpsCopilot: false,
  });

  const [integrations, setIntegrations] = useState({
    weatherApi: true,
    capAlerts: true,
    socialSignals: true,
    traffic: false,
    mapping: true,
    hospitalStatus: false,
    radioGateway: false,
    weatherApiKey: '',
    mappingApiKey: '',
  });

  const [comms, setComms] = useState({
    sms: true,
    email: true,
    slack: false,
    radio: false,
    smsNumber: '',
    emailFrom: '',
    slackWorkspace: '',
    radioNetId: '',
  });

  const [safety, setSafety] = useState({
    guardrails: true,
    piiFiltering: true,
    rateLimits: true,
    redTeamPrompts: false,
    autoEscalation: true,
  });

  const progress = useMemo(() => Math.round(((current + 1) / steps.length) * 100), [current]);

  const goNext = () => setCurrent((c) => Math.min(c + 1, steps.length - 1));
  const goPrev = () => setCurrent((c) => Math.max(c - 1, 0));

  const createMutation = useMutation(trpc.onboarding.create.mutationOptions({
    onSuccess: () => navigate({ to: '/dashboard' }),
  }));

  const onLaunch = () => {
    createMutation.mutate({ context, agents, integrations, comms, safety });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-red-50 via-white to-orange-50">
      <Navbar />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-gray-900">
              Emergency Onboarding
            </h1>
            <p className="text-gray-600">Provision AI agents and connect data for rapid response.</p>
          </div>
          <Link to="/">
            <Button variant="ghost">Back to Home</Button>
          </Link>
        </div>

        <div className="mb-8">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-700">
              Step {current + 1} of {steps.length}: {steps[current].title}
            </span>
            <span className="text-sm text-gray-500">{progress}%</span>
          </div>
          <div className="h-2 w-full rounded-full bg-gray-200 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-red-600 to-orange-600 transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="mt-4 grid grid-cols-2 md:grid-cols-6 gap-2">
            {steps.map((s, i) => (
              <button
                key={s.key}
                onClick={() => setCurrent(i)}
                className={`rounded-lg border px-3 py-2 text-left transition ${
                  i === current
                    ? 'bg-white border-red-200 shadow-sm'
                    : 'bg-white/60 border-gray-200 hover:bg-white'
                }`}
              >
                <div className="text-xs font-semibold text-gray-700">{s.title}</div>
                <div className="text-[11px] text-gray-500">{s.description}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white/70 backdrop-blur-xl rounded-2xl border border-white/20 shadow-2xl">
          <div className="p-6 md:p-8">
            {current === 0 && (
              <Section title="Incident Context" subtitle="Who, what, and where of this response.">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <Input
                    label="Organization Name"
                    placeholder="e.g., City of Redwood EMO"
                    value={context.orgName}
                    onChange={(e) => setContext({ ...context, orgName: e.target.value })}
                  />
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Incident Type</label>
                    <select
                      className="block w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      value={context.incidentType}
                      onChange={(e) => setContext({ ...context, incidentType: e.target.value })}
                    >
                      {['Earthquake', 'Wildfire', 'Flood', 'Hurricane', 'Tornado', 'Landslide', 'Industrial'].map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Severity</label>
                    <select
                      className="block w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      value={context.severity}
                      onChange={(e) => setContext({ ...context, severity: e.target.value })}
                    >
                      {['Minor', 'Moderate', 'Severe', 'Extreme'].map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </div>
                  <Input
                    label="Primary Region / AO"
                    placeholder="e.g., Bay Area, CA"
                    value={context.region}
                    onChange={(e) => setContext({ ...context, region: e.target.value })}
                  />
                  <Input
                    label="Incident Commander"
                    placeholder="Name of lead"
                    value={context.leadName}
                    onChange={(e) => setContext({ ...context, leadName: e.target.value })}
                  />
                  <Input
                    label="Lead Contact"
                    placeholder="Phone for priority alerts"
                    value={context.leadPhone}
                    onChange={(e) => setContext({ ...context, leadPhone: e.target.value })}
                  />
                </div>
              </Section>
            )}

            {current === 1 && (
              <Section title="Select Agents" subtitle="Choose the AI agents to provision for this incident.">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  <AgentTile
                    title="Evacuation Coordinator"
                    description="Plans routes, safe zones, transport orchestration."
                    enabled={agents.evacuationCoordinator}
                    onToggle={(v) => setAgents({ ...agents, evacuationCoordinator: v })}
                  />
                  <AgentTile
                    title="Resource Logistics"
                    description="Manages supplies, staging, and allocation."
                    enabled={agents.resourceLogistics}
                    onToggle={(v) => setAgents({ ...agents, resourceLogistics: v })}
                  />
                  <AgentTile
                    title="Intel Analyst"
                    description="Aggregates CAP, weather, and social signals."
                    enabled={agents.intelAnalyst}
                    onToggle={(v) => setAgents({ ...agents, intelAnalyst: v })}
                  />
                  <AgentTile
                    title="Comms Dispatcher"
                    description="Routes alerts across SMS, email, and radio."
                    enabled={agents.commsDispatcher}
                    onToggle={(v) => setAgents({ ...agents, commsDispatcher: v })}
                  />
                  <AgentTile
                    title="Field Ops Copilot"
                    description="Mobile support for teams on the ground."
                    enabled={agents.fieldOpsCopilot}
                    onToggle={(v) => setAgents({ ...agents, fieldOpsCopilot: v })}
                  />
                </div>
              </Section>
            )}

            {current === 2 && (
              <Section title="Data Sources & Integrations" subtitle="Connect real-time data for situational awareness.">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <ToggleField
                    label="Weather APIs"
                    helper="NOAA/ECMWF feeds for forecasts and nowcasts"
                    enabled={integrations.weatherApi}
                    onChange={(v) => setIntegrations({ ...integrations, weatherApi: v })}
                  />
                  <ToggleField
                    label="CAP Alerts"
                    helper="Common Alerting Protocol feeds"
                    enabled={integrations.capAlerts}
                    onChange={(v) => setIntegrations({ ...integrations, capAlerts: v })}
                  />
                  <ToggleField
                    label="Social Signals"
                    helper="X/Reddit geo-filtered SOS posts"
                    enabled={integrations.socialSignals}
                    onChange={(v) => setIntegrations({ ...integrations, socialSignals: v })}
                  />
                  <ToggleField
                    label="Traffic"
                    helper="Congestion, closures, and routing"
                    enabled={integrations.traffic}
                    onChange={(v) => setIntegrations({ ...integrations, traffic: v })}
                  />
                  <ToggleField
                    label="Mapping"
                    helper="Basemaps, isochrones, elevation"
                    enabled={integrations.mapping}
                    onChange={(v) => setIntegrations({ ...integrations, mapping: v })}
                  />
                  <ToggleField
                    label="Hospital Status"
                    helper="Beds, triage, surge capacity"
                    enabled={integrations.hospitalStatus}
                    onChange={(v) => setIntegrations({ ...integrations, hospitalStatus: v })}
                  />
                  <ToggleField
                    label="Radio Gateway"
                    helper="Dispatch integration for PTT networks"
                    enabled={integrations.radioGateway}
                    onChange={(v) => setIntegrations({ ...integrations, radioGateway: v })}
                  />
                </div>
                <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-6">
                  <Input
                    label="Weather API Key"
                    placeholder="Optional"
                    value={integrations.weatherApiKey}
                    onChange={(e) => setIntegrations({ ...integrations, weatherApiKey: e.target.value })}
                  />
                  <Input
                    label="Mapping API Key"
                    placeholder="Optional"
                    value={integrations.mappingApiKey}
                    onChange={(e) => setIntegrations({ ...integrations, mappingApiKey: e.target.value })}
                  />
                </div>
              </Section>
            )}

            {current === 3 && (
              <Section title="Communication Channels" subtitle="How alerts and updates are delivered.">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <ToggleField
                    label="SMS"
                    helper="Critical alerts to field teams"
                    enabled={comms.sms}
                    onChange={(v) => setComms({ ...comms, sms: v })}
                  />
                  <ToggleField
                    label="Email"
                    helper="Daily summaries, sitreps"
                    enabled={comms.email}
                    onChange={(v) => setComms({ ...comms, email: v })}
                  />
                  <ToggleField
                    label="Slack"
                    helper="Internal operations rooms"
                    enabled={comms.slack}
                    onChange={(v) => setComms({ ...comms, slack: v })}
                  />
                  <ToggleField
                    label="Radio"
                    helper="Dispatch coordination via gateway"
                    enabled={comms.radio}
                    onChange={(v) => setComms({ ...comms, radio: v })}
                  />
                </div>
                <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-6">
                  <Input
                    label="SMS Number"
                    placeholder="e.g., +1 555-123-4567"
                    value={comms.smsNumber}
                    onChange={(e) => setComms({ ...comms, smsNumber: e.target.value })}
                  />
                  <Input
                    label="Email From"
                    placeholder="alerts@your-org.gov"
                    value={comms.emailFrom}
                    onChange={(e) => setComms({ ...comms, emailFrom: e.target.value })}
                  />
                  <Input
                    label="Slack Workspace"
                    placeholder="your-workspace"
                    value={comms.slackWorkspace}
                    onChange={(e) => setComms({ ...comms, slackWorkspace: e.target.value })}
                  />
                  <Input
                    label="Radio Net ID"
                    placeholder="Optional"
                    value={comms.radioNetId}
                    onChange={(e) => setComms({ ...comms, radioNetId: e.target.value })}
                  />
                </div>
              </Section>
            )}

            {current === 4 && (
              <Section title="Safety & Governance" subtitle="Operational guardrails for responsible deployment.">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <ToggleField
                    label="Safety Guardrails"
                    helper="Action approval thresholds and geo-fences"
                    enabled={safety.guardrails}
                    onChange={(v) => setSafety({ ...safety, guardrails: v })}
                  />
                  <ToggleField
                    label="PII Filtering"
                    helper="Automatic redaction & minimization"
                    enabled={safety.piiFiltering}
                    onChange={(v) => setSafety({ ...safety, piiFiltering: v })}
                  />
                  <ToggleField
                    label="Rate Limits"
                    helper="Protect partner APIs and channels"
                    enabled={safety.rateLimits}
                    onChange={(v) => setSafety({ ...safety, rateLimits: v })}
                  />
                  <ToggleField
                    label="Red-Team Prompts"
                    helper="Periodic stress tests of agent plans"
                    enabled={safety.redTeamPrompts}
                    onChange={(v) => setSafety({ ...safety, redTeamPrompts: v })}
                  />
                  <ToggleField
                    label="Auto-Escalation"
                    helper="Escalate high-severity events to human lead"
                    enabled={safety.autoEscalation}
                    onChange={(v) => setSafety({ ...safety, autoEscalation: v })}
                  />
                </div>
              </Section>
            )}

            {current === 5 && (
              <Section title="Review & Launch" subtitle="Confirm selections and provision agents.">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <SummaryCard title="Context" items={{
                    Organization: context.orgName || '—',
                    Incident: context.incidentType,
                    Severity: context.severity,
                    Region: context.region || '—',
                    'Incident Commander': context.leadName || '—',
                    'Lead Contact': context.leadPhone || '—',
                  }} />
                  <SummaryCard title="Agents" items={formatBooleanMap(agents)} />
                  <SummaryCard title="Integrations" items={formatBooleanMap({
                    weatherApi: integrations.weatherApi,
                    capAlerts: integrations.capAlerts,
                    socialSignals: integrations.socialSignals,
                    traffic: integrations.traffic,
                    mapping: integrations.mapping,
                    hospitalStatus: integrations.hospitalStatus,
                    radioGateway: integrations.radioGateway,
                  })} />
                  <SummaryCard title="Comms" items={formatBooleanMap({
                    sms: comms.sms,
                    email: comms.email,
                    slack: comms.slack,
                    radio: comms.radio,
                  })} />
                  <SummaryCard title="Safety" items={formatBooleanMap(safety)} />
                </div>
                <div className="mt-6 bg-yellow-50 border border-yellow-200 rounded-xl p-4 text-sm text-yellow-900">
                  The app will create an initial deployment plan and recommended MCP tool composition. You can refine and save as a template after launch.
                </div>
              </Section>
            )}
          </div>

          {/* Footer actions */}
          <div className="px-6 md:px-8 py-4 border-t bg-white/60 rounded-b-2xl flex items-center justify-between">
            <div className="text-sm text-gray-600">
              Need help? See the <Link to="/" className="text-red-600 hover:text-red-700 font-semibold">quickstart</Link>
            </div>
            <div className="flex items-center gap-3">
              <Button variant="secondary" onClick={goPrev} disabled={current === 0}>
                Back
              </Button>
              {current < steps.length - 1 ? (
                <Button onClick={goNext}>Continue</Button>
              ) : (
                <Button onClick={onLaunch} loading={createMutation.isPending}>Launch Response</Button>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

function Section({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <div className="mb-6">
        <h2 className="text-xl font-bold text-gray-900">{title}</h2>
        {subtitle && <p className="text-gray-600">{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}

function AgentTile({
  title,
  description,
  enabled,
  onToggle,
}: {
  title: string;
  description: string;
  enabled: boolean;
  onToggle: (v: boolean) => void;
}) {
  return (
    <div
      className={`rounded-xl border p-5 transition shadow-sm ${
        enabled ? 'border-red-200 bg-white' : 'border-gray-200 bg-white/60'
      }`}
    >
      <div className="flex items-start justify-between">
        <div>
          <h3 className="font-semibold text-gray-900">{title}</h3>
          <p className="text-sm text-gray-600">{description}</p>
        </div>
        <Switch checked={enabled} onChange={onToggle} />
      </div>
    </div>
  );
}

function ToggleField({
  label,
  helper,
  enabled,
  onChange,
}: {
  label: string;
  helper?: string;
  enabled: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white/60 p-4 flex items-center justify-between">
      <div>
        <div className="text-sm font-medium text-gray-900">{label}</div>
        {helper && <div className="text-xs text-gray-600">{helper}</div>}
      </div>
      <Switch checked={enabled} onChange={onChange} />
    </div>
  );
}

function Switch({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${
        checked ? 'bg-red-600' : 'bg-gray-300'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full bg-white transition ${
          checked ? 'translate-x-5' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

function SummaryCard({ title, items }: { title: string; items: Record<string, string> }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5">
      <h3 className="font-semibold text-gray-900 mb-3">{title}</h3>
      <ul className="space-y-2">
        {Object.entries(items).map(([k, v]) => (
          <li key={k} className="flex items-center justify-between text-sm">
            <span className="text-gray-600">{prettyKey(k)}</span>
            <span className="font-medium text-gray-900">{v}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function prettyKey(k: string) {
  return k
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (m) => m.toUpperCase());
}

function formatBooleanMap(obj: Record<string, boolean>): Record<string, string> {
  const entries = Object.entries(obj).map(([k, v]) => [prettyKey(k), v ? 'On' : 'Off']);
  return Object.fromEntries(entries);
}
