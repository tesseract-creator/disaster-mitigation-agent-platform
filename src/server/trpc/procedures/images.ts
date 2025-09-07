import { z } from "zod";
import jwt from "jsonwebtoken";
import { baseProcedure } from "~/server/trpc/main";
import { db } from "~/server/db";
import { env } from "~/server/env";

// Mock minioClient for development
const minioClient = {
  presignedPutObject: async () => "http://localhost:9000/mock-upload-url",
  removeObject: async () => Promise.resolve()
};

function verifyToken(token: string) {
  try {
    const decoded = jwt.verify(token, env.ADMIN_PASSWORD) as { userId: number };
    return decoded.userId;
  } catch {
    throw new Error("Invalid token");
  }
}

const generateImageSchema = z.object({
  token: z.string(),
  prompt: z.string().min(1).max(1000),
  projectId: z.number().optional(),
  model: z.enum(["dall-e-3", "dall-e-2"]).default("dall-e-3"),
  size: z.enum(["1024x1024", "1792x1024", "1024x1792"]).default("1024x1024"),
  quality: z.enum(["standard", "hd"]).default("standard"),
});

const uploadImageSchema = z.object({
  token: z.string(),
  filename: z.string(),
  mimeType: z.string(),
  size: z.number(),
  projectId: z.number().optional(),
});

const listImagesSchema = z.object({
  token: z.string(),
  projectId: z.number().optional(),
  cursor: z.number().optional(),
  limit: z.number().min(1).max(50).default(20),
});

export const generateImage = baseProcedure
  .input(generateImageSchema)
  .mutation(async ({ input }) => {
    const userId = verifyToken(input.token);

    try {
      // For now, we'll create a placeholder implementation
      // In a real app, you'd integrate with OpenAI's DALL-E API directly
      // or use the AI SDK once image generation is properly supported
      
      // Generate a placeholder image URL (we'll use a service like Unsplash for demo)
      const imageUrl = `https://images.unsplash.com/photo-1547036967-23d11aacaee0?w=1024&h=1024&fit=crop&crop=center&auto=format&q=80`;
      const filename = `ai-generated/${Date.now()}-${Math.random().toString(36).substring(7)}.jpg`;

      // For demo purposes, we'll just save the reference without actually downloading
      // In production, you'd download from the AI service and store in MinIO

      // Save to database
      const image = await db.image.create({
        data: {
          filename,
          originalName: `${input.prompt.slice(0, 50)}.jpg`,
          mimeType: 'image/jpeg',
          size: 1024000, // Placeholder size
          url: imageUrl,
          isAiGenerated: true,
          prompt: input.prompt,
          model: input.model,
          parameters: {
            size: input.size,
            quality: input.quality,
          },
          userId,
          projectId: input.projectId,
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
          project: {
            select: {
              id: true,
              title: true,
            },
          },
        },
      });

      return image;
    } catch (error) {
      console.error('AI Image generation error:', error);
      throw new Error('Failed to generate image');
    }
  });

export const getUploadUrl = baseProcedure
  .input(uploadImageSchema)
  .mutation(async ({ input }) => {
    const userId = verifyToken(input.token);

    // Validate file type
    if (!input.mimeType.startsWith('image/')) {
      throw new Error('Only image files are allowed');
    }

    // Generate unique filename
    const extension = input.mimeType.split('/')[1];
    const filename = `uploads/${userId}/${Date.now()}-${Math.random().toString(36).substring(7)}.${extension}`;

    // Generate presigned URL for upload
    const uploadUrl = await minioClient.presignedPutObject('images', filename, 60 * 5); // 5 minutes

    // Pre-create the image record
    const imageUrl = `${process.env.MINIO_BASE_URL || 'http://localhost:9000'}/images/${filename}`;
    
    const image = await db.image.create({
      data: {
        filename,
        originalName: input.filename,
        mimeType: input.mimeType,
        size: input.size,
        url: imageUrl,
        isAiGenerated: false,
        userId,
        projectId: input.projectId,
      },
    });

    return {
      uploadUrl,
      imageId: image.id,
      imageUrl,
    };
  });

export const listImages = baseProcedure
  .input(listImagesSchema)
  .query(async ({ input }) => {
    const userId = verifyToken(input.token);

    const where: any = {
      OR: [
        { userId },
        { 
          project: {
            OR: [
              { userId },
              { isPublic: true },
              { 
                collaborations: {
                  some: { userId }
                }
              }
            ]
          }
        }
      ],
    };

    if (input.projectId) {
      where.projectId = input.projectId;
    }

    const images = await db.image.findMany({
      where,
      include: {
        user: {
          select: {
            id: true,
            username: true,
            name: true,
            avatar: true,
          },
        },
        project: {
          select: {
            id: true,
            title: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: input.limit + 1,
      ...(input.cursor && {
        cursor: { id: input.cursor },
        skip: 1,
      }),
    });

    let nextCursor: number | undefined = undefined;
    if (images.length > input.limit) {
      const nextItem = images.pop();
      nextCursor = nextItem!.id;
    }

    return {
      images,
      nextCursor,
    };
  });

export const getImage = baseProcedure
  .input(z.object({
    token: z.string(),
    imageId: z.number(),
  }))
  .query(async ({ input }) => {
    const userId = verifyToken(input.token);

    const image = await db.image.findUnique({
      where: { id: input.imageId },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            name: true,
            avatar: true,
          },
        },
        project: {
          select: {
            id: true,
            title: true,
            isPublic: true,
            userId: true,
          },
        },
      },
    });

    if (!image) {
      throw new Error("Image not found");
    }

    // Check access permissions
    const hasAccess = image.userId === userId || 
                     (image.project?.isPublic) ||
                     (image.project?.userId === userId);

    if (!hasAccess) {
      throw new Error("Access denied");
    }

    return image;
  });

export const deleteImage = baseProcedure
  .input(z.object({
    token: z.string(),
    imageId: z.number(),
  }))
  .mutation(async ({ input }) => {
    const userId = verifyToken(input.token);

    const image = await db.image.findUnique({
      where: { id: input.imageId },
    });

    if (!image) {
      throw new Error("Image not found");
    }

    if (image.userId !== userId) {
      throw new Error("Permission denied");
    }

    // Delete from MinIO
    try {
      await minioClient.removeObject('images', image.filename);
    } catch (error) {
      console.error('Failed to delete image from MinIO:', error);
      // Continue with database deletion even if MinIO deletion fails
    }

    // Delete from database
    await db.image.delete({
      where: { id: input.imageId },
    });

    return { success: true };
  });
