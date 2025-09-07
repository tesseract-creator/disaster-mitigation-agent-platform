import {
  createCallerFactory,
  createTRPCRouter,
  baseProcedure,
} from "~/server/trpc/main";
import * as auth from "./procedures/auth";
import * as projects from "./procedures/projects";
import * as images from "./procedures/images";
import * as disasters from "./procedures/disasters";
import * as onboarding from "./procedures/onboarding";

export const appRouter = createTRPCRouter({
  // Authentication procedures
  auth: createTRPCRouter({
    register: auth.register,
    login: auth.login,
    getProfile: auth.getProfile,
    updateProfile: auth.updateProfile,
  }),

  // Project management procedures
  projects: createTRPCRouter({
    create: projects.createProject,
    list: projects.listProjects,
    get: projects.getProject,
    update: projects.updateProject,
    delete: projects.deleteProject,
  }),

  // Image management procedures
  images: createTRPCRouter({
    generate: images.generateImage,
    getUploadUrl: images.getUploadUrl,
    list: images.listImages,
    get: images.getImage,
    delete: images.deleteImage,
  }),

  // Disaster response procedures
  disasters: createTRPCRouter({
    getEarthquakes: disasters.getEarthquakes,
    getWeatherAlerts: disasters.getWeatherAlerts,
    provisionAgent: disasters.provisionAgent,
    queryAgent: disasters.queryAgent,
    getAgentStatus: disasters.getAgentStatus,
    deactivateAgent: disasters.deactivateAgent,
  }),

  // Emergency onboarding procedures
  onboarding: createTRPCRouter({
    create: onboarding.createOnboarding,
    list: onboarding.listOnboardings,
  }),
});

export type AppRouter = typeof appRouter;

export const createCaller = createCallerFactory(appRouter);
