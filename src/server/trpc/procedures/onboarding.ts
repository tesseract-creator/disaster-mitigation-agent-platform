import { z } from 'zod';
import { baseProcedure } from '~/server/trpc/main';
import { db } from '~/server/db';

const contextSchema = z.object({
  orgName: z.string().optional().default(''),
  incidentType: z.string(),
  severity: z.string(),
  region: z.string().optional().default(''),
  leadName: z.string().optional().default(''),
  leadPhone: z.string().optional().default(''),
});

const agentsSchema = z.object({
  evacuationCoordinator: z.boolean(),
  resourceLogistics: z.boolean(),
  intelAnalyst: z.boolean(),
  commsDispatcher: z.boolean(),
  fieldOpsCopilot: z.boolean(),
});

const integrationsSchema = z.object({
  weatherApi: z.boolean(),
  capAlerts: z.boolean(),
  socialSignals: z.boolean(),
  traffic: z.boolean(),
  mapping: z.boolean(),
  hospitalStatus: z.boolean(),
  radioGateway: z.boolean(),
  weatherApiKey: z.string().optional().default(''),
  mappingApiKey: z.string().optional().default(''),
});

const commsSchema = z.object({
  sms: z.boolean(),
  email: z.boolean(),
  slack: z.boolean(),
  radio: z.boolean(),
  smsNumber: z.string().optional().default(''),
  emailFrom: z.string().optional().default(''),
  slackWorkspace: z.string().optional().default(''),
  radioNetId: z.string().optional().default(''),
});

const safetySchema = z.object({
  guardrails: z.boolean(),
  piiFiltering: z.boolean(),
  rateLimits: z.boolean(),
  redTeamPrompts: z.boolean(),
  autoEscalation: z.boolean(),
});

export const createOnboarding = baseProcedure
  .input(z.object({
    context: contextSchema,
    agents: agentsSchema,
    integrations: integrationsSchema,
    comms: commsSchema,
    safety: safetySchema,
  }))
  .mutation(async ({ input }) => {
    const { context, agents, integrations, comms, safety } = input;

    const record = await db.emergencyOnboarding.create({
      data: {
        orgName: nullIfBlank(context.orgName),
        incidentType: context.incidentType,
        severity: context.severity,
        region: nullIfBlank(context.region),
        leadName: nullIfBlank(context.leadName),
        leadPhone: nullIfBlank(context.leadPhone),

        evacuationCoordinator: agents.evacuationCoordinator,
        resourceLogistics: agents.resourceLogistics,
        intelAnalyst: agents.intelAnalyst,
        commsDispatcher: agents.commsDispatcher,
        fieldOpsCopilot: agents.fieldOpsCopilot,

        weatherApi: integrations.weatherApi,
        capAlerts: integrations.capAlerts,
        socialSignals: integrations.socialSignals,
        traffic: integrations.traffic,
        mapping: integrations.mapping,
        hospitalStatus: integrations.hospitalStatus,
        radioGateway: integrations.radioGateway,
        weatherApiKey: nullIfBlank(integrations.weatherApiKey),
        mappingApiKey: nullIfBlank(integrations.mappingApiKey),

        sms: comms.sms,
        email: comms.email,
        slack: comms.slack,
        radio: comms.radio,
        smsNumber: nullIfBlank(comms.smsNumber),
        emailFrom: nullIfBlank(comms.emailFrom),
        slackWorkspace: nullIfBlank(comms.slackWorkspace),
        radioNetId: nullIfBlank(comms.radioNetId),

        guardrails: safety.guardrails,
        piiFiltering: safety.piiFiltering,
        rateLimits: safety.rateLimits,
        redTeamPrompts: safety.redTeamPrompts,
        autoEscalation: safety.autoEscalation,
      },
      select: {
        id: true,
        createdAt: true,
      },
    });

    return {
      id: record.id,
      createdAt: record.createdAt,
    };
  });

export const listOnboardings = baseProcedure
  .input(z.object({ limit: z.number().min(1).max(100).default(20) }).optional())
  .query(async ({ input }) => {
    const limit = input?.limit ?? 20;
  const rows = await db.emergencyOnboarding.findMany({
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: { id: true, createdAt: true, orgName: true, incidentType: true, severity: true, region: true },
    });
    return rows;
  });

function nullIfBlank(v?: string | null) {
  if (!v) return null;
  const x = v.trim();
  return x.length ? x : null;
}
