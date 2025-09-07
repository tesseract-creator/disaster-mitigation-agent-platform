import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { appRouter } from "./root";

export default async function handler(request: Request) {
  // Construct the full URL since Vinxi doesn't provide it properly
  const host = request.headers.get('host') || 'localhost:8000';
  const protocol = request.headers.get('x-forwarded-proto') || 'http';
  
  // Get pathname and search from the request if available, otherwise use defaults
  let pathname = '/trpc';
  let search = '';
  let procedurePath = '';
  
  if (request.url) {
    try {
      const url = new URL(request.url, `${protocol}://${host}`);
      pathname = url.pathname;
      search = url.search;
      
      // Extract procedure path from URL
      // Handle both batched and non-batched requests
      if (pathname.startsWith('/trpc/')) {
        procedurePath = pathname.substring(6); // Remove '/trpc/' prefix
      } else if (pathname === '/trpc' && search) {
        // This might be a batched request, try to extract from search params
        const searchParams = new URLSearchParams(search);
        if (searchParams.has('batch')) {
          console.log('Detected batched request - this should not happen with httpLink!');
        }
      }
      
      console.log('URL parsing results:', {
        originalUrl: request.url,
        pathname,
        search,
        procedurePath,
        isBatched: search.includes('batch=1'),
      });
      
    } catch (error) {
      console.warn('Failed to parse request.url:', request.url, error);
      // Fall back to defaults
    }
  }
  
  const fullUrl = `${protocol}://${host}${pathname}${search}`;
  
  // Create a new request with the proper URL
  const requestWithUrl = new Request(fullUrl, {
    method: request.method,
    headers: request.headers,
    body: request.body,
    // @ts-ignore - duplex is needed for streaming
    duplex: 'half',
  });

  // Log request details for debugging
  console.log('tRPC Handler - Request details:', {
    originalUrl: request.url,
    reconstructedUrl: fullUrl,
    method: request.method,
    host,
    pathname,
    search,
    procedurePath,
    headers: Object.fromEntries(request.headers.entries()),
    contentType: request.headers.get('content-type'),
    isBatched: search.includes('batch=1'),
  });

  // Log request body for POST requests
  if (request.method === 'POST') {
    try {
      const clonedRequest = requestWithUrl.clone();
      const body = await clonedRequest.text();
      console.log('tRPC Handler - Request body:', body);
      
      // Try to parse as JSON to see the structure
      try {
        const parsedBody = JSON.parse(body);
        console.log('tRPC Handler - Parsed body structure:', {
          type: typeof parsedBody,
          keys: Object.keys(parsedBody || {}),
          content: parsedBody,
        });
      } catch (parseError) {
        console.log('tRPC Handler - Body is not valid JSON');
      }
    } catch (error) {
      console.error('Failed to read request body for logging:', error);
    }
  }

  try {
    const response = await fetchRequestHandler({
      endpoint: "/trpc",
      req: requestWithUrl,
      router: appRouter,
      createContext() {
        return {};
      },
      onError({ error, path, input }) {
        console.error(`tRPC error on '${path}':`, {
          message: error.message,
          code: error.code,
          cause: error.cause,
          stack: error.stack,
          input: input,
          inputType: typeof input,
          procedurePath,
        });
        
        // Log additional details for Zod errors
        if (error.cause && typeof error.cause === 'object' && 'issues' in error.cause) {
          console.error('Zod validation issues:', error.cause.issues);
        }
        
        // Log specific error for empty path
        if (path === '') {
          console.error('EMPTY PATH ERROR - This indicates URL parsing issue:', {
            originalUrl: request.url,
            reconstructedUrl: fullUrl,
            pathname,
            search,
            procedurePath,
            isBatched: search.includes('batch=1'),
          });
        }
      },
      responseMeta() {
        return {
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization',
          },
        };
      },
    });

    // Log response details for debugging
    if (response) {
      console.log('tRPC Handler - Response details:', {
        status: response.status,
        statusText: response.statusText,
        headers: Object.fromEntries(response.headers.entries()),
        procedurePath,
      });
    }

    return response;
  } catch (error) {
    console.error('Fatal error in tRPC handler:', error);
    return new Response(
      JSON.stringify({ 
        error: 'Internal server error',
        message: 'An unexpected error occurred processing the tRPC request',
        details: error instanceof Error ? error.message : 'Unknown error',
        procedurePath,
      }), 
      { 
        status: 500,
        headers: { 
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        }
      }
    );
  }
}
