import { z } from "zod";
import jwt from "jsonwebtoken";
import { baseProcedure } from "~/server/trpc/main";
import { db } from "~/server/db";
import { env } from "~/server/env";

function verifyToken(token: string) {
  try {
    const decoded = jwt.verify(token, env.ADMIN_PASSWORD) as { userId: number };
    return decoded.userId;
  } catch {
    throw new Error("Invalid token");
  }
}

const createProjectSchema = z.object({
  token: z.string(),
  title: z.string().min(1).max(200),
  description: z.string().max(1000).optional(),
  isPublic: z.boolean().default(false),
});

const updateProjectSchema = z.object({
  token: z.string(),
  projectId: z.number(),
  title: z.string().min(1).max(200).optional(),
  description: z.string().max(1000).optional(),
  isPublic: z.boolean().optional(),
  coverImage: z.string().url().optional(),
});

const projectListSchema = z.object({
  token: z.string(),
  cursor: z.number().optional(),
  limit: z.number().min(1).max(50).default(20),
});

export const createProject = baseProcedure
  .input(createProjectSchema)
  .mutation(async ({ input }) => {
    const userId = verifyToken(input.token);

    const project = await db.project.create({
      data: {
        title: input.title,
        description: input.description,
        isPublic: input.isPublic,
        userId,
      },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            name: true,
            avatar: true,
          },
        },
        _count: {
          select: {
            images: true,
            collaborations: true,
          },
        },
      },
    });

    return project;
  });

export const listProjects = baseProcedure
  .input(projectListSchema)
  .query(async ({ input }) => {
    const userId = verifyToken(input.token);

    const projects = await db.project.findMany({
      where: {
        OR: [
          { userId },
          { 
            collaborations: {
              some: { userId }
            }
          },
          { isPublic: true }
        ],
      },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            name: true,
            avatar: true,
          },
        },
        _count: {
          select: {
            images: true,
            collaborations: true,
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
      take: input.limit + 1,
      ...(input.cursor && {
        cursor: { id: input.cursor },
        skip: 1,
      }),
    });

    let nextCursor: number | undefined = undefined;
    if (projects.length > input.limit) {
      const nextItem = projects.pop();
      nextCursor = nextItem!.id;
    }

    return {
      projects,
      nextCursor,
    };
  });

export const getProject = baseProcedure
  .input(z.object({ 
    token: z.string(),
    projectId: z.number(),
  }))
  .query(async ({ input }) => {
    const userId = verifyToken(input.token);

    const project = await db.project.findUnique({
      where: { id: input.projectId },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            name: true,
            avatar: true,
          },
        },
        images: {
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
        collaborations: {
          include: {
            user: {
              select: {
                id: true,
                username: true,
                name: true,
                avatar: true,
              },
            },
          },
        },
        _count: {
          select: {
            images: true,
            collaborations: true,
          },
        },
      },
    });

    if (!project) {
      throw new Error("Project not found");
    }

    // Check if user has access to this project
    const hasAccess = project.isPublic || 
                     project.userId === userId || 
                     project.collaborations.some(c => c.userId === userId);

    if (!hasAccess) {
      throw new Error("Access denied");
    }

    return project;
  });

export const updateProject = baseProcedure
  .input(updateProjectSchema)
  .mutation(async ({ input }) => {
    const userId = verifyToken(input.token);

    // Check if user owns the project or is an admin collaborator
    const existingProject = await db.project.findUnique({
      where: { id: input.projectId },
      include: {
        collaborations: {
          where: { userId },
        },
      },
    });

    if (!existingProject) {
      throw new Error("Project not found");
    }

    const isOwner = existingProject.userId === userId;
    const isAdmin = existingProject.collaborations.some(c => c.role === 'admin');

    if (!isOwner && !isAdmin) {
      throw new Error("Permission denied");
    }

    const project = await db.project.update({
      where: { id: input.projectId },
      data: {
        ...(input.title && { title: input.title }),
        ...(input.description !== undefined && { description: input.description }),
        ...(input.isPublic !== undefined && { isPublic: input.isPublic }),
        ...(input.coverImage && { coverImage: input.coverImage }),
      },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            name: true,
            avatar: true,
          },
        },
        _count: {
          select: {
            images: true,
            collaborations: true,
          },
        },
      },
    });

    return project;
  });

export const deleteProject = baseProcedure
  .input(z.object({
    token: z.string(),
    projectId: z.number(),
  }))
  .mutation(async ({ input }) => {
    const userId = verifyToken(input.token);

    // Check if user owns the project
    const project = await db.project.findUnique({
      where: { id: input.projectId },
    });

    if (!project) {
      throw new Error("Project not found");
    }

    if (project.userId !== userId) {
      throw new Error("Permission denied");
    }

    await db.project.delete({
      where: { id: input.projectId },
    });

    return { success: true };
  });
