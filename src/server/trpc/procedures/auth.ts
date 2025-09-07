import { z } from "zod";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { baseProcedure } from "~/server/trpc/main";
import { db, safeDatabaseOperation } from "~/server/db";
import { env } from "~/server/env";

const registerSchema = z.object({
  email: z.string().email(),
  username: z.string().min(3).max(50),
  name: z.string().min(1).max(100), // Remove optional() to make it required
  password: z.string().min(6),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string(),
});

const updateProfileSchema = z.object({
  token: z.string(),
  name: z.string().min(1).max(100).optional(),
  bio: z.string().max(500).optional(),
  avatar: z.string().url().optional(),
});

function verifyToken(token: string) {
  try {
    const decoded = jwt.verify(token, env.ADMIN_PASSWORD) as { userId: number };
    return decoded.userId;
  } catch {
    throw new Error("Invalid token");
  }
}

export const register = baseProcedure
  .input(registerSchema)
  .mutation(async ({ input }) => {
    console.log('=== REGISTER PROCEDURE START ===');
    console.log('Raw input received:', input);
    console.log('Input type:', typeof input);
    console.log('Input keys:', input ? Object.keys(input) : 'no keys');
    
    try {
      // Explicit validation step
      const validatedInput = registerSchema.parse(input);
      console.log('Input validation successful:', { 
        email: validatedInput.email, 
        username: validatedInput.username, 
        name: validatedInput.name 
      });

      // Check if user already exists
      const existingUser = await safeDatabaseOperation(
        () => db.user.findFirst({
          where: {
            OR: [
              { email: validatedInput.email },
              { username: validatedInput.username },
            ],
          },
        }),
        'Failed to check existing users'
      );

      if (existingUser) {
        throw new Error("User with this email or username already exists");
      }

      // Hash password
      const passwordHash = await bcrypt.hash(validatedInput.password, 12);

      // Create user
      const user = await safeDatabaseOperation(
        () => db.user.create({
          data: {
            email: validatedInput.email,
            username: validatedInput.username,
            name: validatedInput.name,
            passwordHash,
          },
          select: {
            id: true,
            email: true,
            username: true,
            name: true,
            avatar: true,
            bio: true,
            createdAt: true,
          },
        }),
        'Failed to create user account'
      );

      console.log('User created successfully:', { id: user.id, email: user.email });

      // Generate JWT token
      const token = jwt.sign({ userId: user.id }, env.ADMIN_PASSWORD, {
        expiresIn: "7d",
      });

      console.log('=== REGISTER PROCEDURE SUCCESS ===');
      return {
        user,
        token,
      };
    } catch (error) {
      console.error('=== REGISTER PROCEDURE ERROR ===');
      console.error('Error details:', error);
      
      // Re-throw known errors
      if (error instanceof Error) {
        throw error;
      }
      
      // Handle unknown errors
      throw new Error('Registration failed. Please try again.');
    }
  });

export const login = baseProcedure
  .input(loginSchema)
  .mutation(async ({ input }) => {
    try {
      // Find user by email
      const user = await safeDatabaseOperation(
        () => db.user.findUnique({
          where: { email: input.email },
        }),
        'Failed to find user'
      );

      if (!user) {
        throw new Error("Invalid email or password");
      }

      // Verify password
      const isValidPassword = await bcrypt.compare(input.password, user.passwordHash);

      if (!isValidPassword) {
        throw new Error("Invalid email or password");
      }

      // Generate JWT token
      const token = jwt.sign({ userId: user.id }, env.ADMIN_PASSWORD, {
        expiresIn: "7d",
      });

      return {
        user: {
          id: user.id,
          email: user.email,
          username: user.username,
          name: user.name,
          avatar: user.avatar,
          bio: user.bio,
          createdAt: user.createdAt,
        },
        token,
      };
    } catch (error) {
      console.error('Error in login procedure:', error);
      
      if (error instanceof Error) {
        throw error;
      }
      
      throw new Error('Login failed. Please try again.');
    }
  });

export const getProfile = baseProcedure
  .input(z.object({ token: z.string() }))
  .query(async ({ input }) => {
    const userId = verifyToken(input.token);

    const user = await safeDatabaseOperation(
      () => db.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          username: true,
          name: true,
          avatar: true,
          bio: true,
          createdAt: true,
          _count: {
            select: {
              projects: true,
              images: true,
            },
          },
        },
      }),
      'Failed to fetch user profile'
    );

    if (!user) {
      throw new Error("User not found");
    }

    return user;
  });

export const updateProfile = baseProcedure
  .input(updateProfileSchema)
  .mutation(async ({ input }) => {
    const userId = verifyToken(input.token);

    const user = await safeDatabaseOperation(
      () => db.user.update({
        where: { id: userId },
        data: {
          name: input.name,
          bio: input.bio,
          avatar: input.avatar,
        },
        select: {
          id: true,
          email: true,
          username: true,
          name: true,
          avatar: true,
          bio: true,
          createdAt: true,
        },
      }),
      'Failed to update user profile'
    );

    return user;
  });
