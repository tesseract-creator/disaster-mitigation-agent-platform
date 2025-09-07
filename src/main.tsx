/// <reference types="vinxi/types/client" />

import React from "react";
import ReactDOM from "react-dom/client";
import { RouterProvider } from "@tanstack/react-router";
import { ErrorBoundary } from 'react-error-boundary';

import "./styles.css";

import { createRouter } from "./router";

function AppErrorFallback({ error }: { error: Error }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="max-w-md mx-auto text-center p-8">
        <div className="mb-4">
          <svg className="w-16 h-16 text-red-500 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
          </svg>
        </div>
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Application Error</h1>
        <p className="text-gray-600 mb-4">
          There was an issue starting the application.
        </p>
        <details className="text-left bg-gray-100 p-4 rounded-lg mb-4">
          <summary className="cursor-pointer font-medium">Error Details</summary>
          <pre className="mt-2 text-sm text-red-600 overflow-auto">
            {error?.message || 'Unknown error'}
          </pre>
        </details>
        <button 
          onClick={() => window.location.reload()} 
          className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
        >
          Reload Application
        </button>
      </div>
    </div>
  );
}

// Set up a Router instance
const router = createRouter();

const rootElement = document.getElementById("root")!;
if (!rootElement.innerHTML) {
  const root = ReactDOM.createRoot(rootElement);
  
  // Add a small delay to ensure React is fully initialized
  setTimeout(() => {
    root.render(
      <ErrorBoundary FallbackComponent={AppErrorFallback}>
        <React.StrictMode>
          <RouterProvider router={router} />
        </React.StrictMode>
      </ErrorBoundary>
    );
  }, 0);
}
