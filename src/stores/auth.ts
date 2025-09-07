import React from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface User {
  id: number;
  email: string;
  username: string;
  name?: string;
  avatar?: string;
  bio?: string;
  createdAt: Date;
}

interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  
  // Actions
  setAuth: (user: User, token: string) => void;
  updateUser: (user: Partial<User>) => void;
  logout: () => void;
}

// Create store with error handling for React 19 compatibility
const createAuthStore = () => {
  try {
    return create<AuthState>()(
      persist(
        (set, get) => ({
          user: null,
          token: null,
          isAuthenticated: false,

          setAuth: (user, token) => {
            set({
              user,
              token,
              isAuthenticated: true,
            });
          },

          updateUser: (userData) => {
            const currentUser = get().user;
            if (currentUser) {
              set({
                user: { ...currentUser, ...userData },
              });
            }
          },

          logout: () => {
            set({
              user: null,
              token: null,
              isAuthenticated: false,
            });
          },
        }),
        {
          name: 'auth-storage',
          partialize: (state) => ({
            user: state.user,
            token: state.token,
            isAuthenticated: state.isAuthenticated,
          }),
          onRehydrateStorage: () => (state) => {
            console.log('Auth store rehydrated:', state ? 'success' : 'failed');
          },
        }
      )
    );
  } catch (error) {
    console.error('Failed to create auth store:', error);
    // Return a fallback store that doesn't use persist
    return create<AuthState>()((set, get) => ({
      user: null,
      token: null,
      isAuthenticated: false,

      setAuth: (user, token) => {
        set({
          user,
          token,
          isAuthenticated: true,
        });
      },

      updateUser: (userData) => {
        const currentUser = get().user;
        if (currentUser) {
          set({
            user: { ...currentUser, ...userData },
          });
        }
      },

      logout: () => {
        set({
          user: null,
          token: null,
          isAuthenticated: false,
        });
      },
    }));
  }
};

export const useAuthStore = createAuthStore();

// Safe wrapper for the auth store hook
export const useSafeAuthStore = () => {
  try {
    return useAuthStore();
  } catch (error) {
    console.error('Error accessing auth store:', error);
    // Return fallback values
    return {
      user: null,
      token: null,
      isAuthenticated: false,
      setAuth: () => {},
      updateUser: () => {},
      logout: () => {},
    };
  }
};
