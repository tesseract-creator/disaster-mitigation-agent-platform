import { PrismaClient } from "@prisma/client";
import { env } from "~/server/env";

const createPrismaClient = () =>
  new PrismaClient({
    log:
      env.NODE_ENV === "development" ? ["query", "error", "warn"] : ["error"],
    errorFormat: "pretty",
  });

const globalForPrisma = globalThis as unknown as {
  prisma: ReturnType<typeof createPrismaClient> | undefined;
};

export const db = globalForPrisma.prisma ?? createPrismaClient();

if (env.NODE_ENV !== "production") globalForPrisma.prisma = db;

// Test database connection and handle errors gracefully
export async function testDatabaseConnection() {
  try {
    await db.$connect();
    console.log('Database connection successful');
    return true;
  } catch (error) {
    console.error('Database connection failed:', error);
    return false;
  }
}

// Graceful database operation wrapper
export async function safeDatabaseOperation<T>(
  operation: () => Promise<T>,
  errorMessage: string = 'Database operation failed'
): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    console.error('Database operation error:', error);
    
    // Check if it's a connection error
    if (error instanceof Error) {
      if (error.message.includes('connect') || 
          error.message.includes('ECONNREFUSED') || 
          error.message.includes('timeout')) {
        throw new Error('Database connection failed. Please ensure the database is running.');
      }
    }
    
    throw new Error(errorMessage);
  }
}
