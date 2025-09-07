import { initTRPC } from "@trpc/server";
import superjson from "superjson";
import { ZodError } from "zod";

const t = initTRPC.create({
  transformer: superjson,
  sse: {
    enabled: true,
    client: {
      reconnectAfterInactivityMs: 5000,
    },
    ping: {
      enabled: true,
      intervalMs: 2500,
    },
  },
  errorFormatter({ shape, error }) {
    console.error('tRPC Error Details:', {
      code: error.code,
      message: error.message,
      cause: error.cause,
      stack: error.stack,
      input: error.input,
      path: error.path,
    });

    // Log Zod errors in detail
    if (error.cause instanceof ZodError) {
      console.error('Zod validation error:', {
        issues: error.cause.issues,
        formErrors: error.cause.formErrors,
        flatten: error.cause.flatten(),
      });
    }

    // Handle different types of errors
    let formattedMessage = error.message;
    
    // Handle database connection errors
    if (error.message.includes('connect') || 
        error.message.includes('ECONNREFUSED') || 
        error.message.includes('timeout') ||
        error.message.includes('Database connection failed')) {
      formattedMessage = 'Database connection failed. Please try again later.';
    }
    
    // Handle Prisma errors
    if (error.cause && typeof error.cause === 'object' && 'code' in error.cause) {
      const prismaError = error.cause as any;
      if (prismaError.code === 'P2002') {
        formattedMessage = 'A record with this information already exists.';
      } else if (prismaError.code === 'P2025') {
        formattedMessage = 'The requested record was not found.';
      }
    }

    return {
      ...shape,
      message: formattedMessage,
      data: {
        ...shape.data,
        zodError:
          error.cause instanceof ZodError ? error.cause.flatten() : null,
      },
    };
  },
});

export const createCallerFactory = t.createCallerFactory;
export const createTRPCRouter = t.router;
export const baseProcedure = t.procedure;
