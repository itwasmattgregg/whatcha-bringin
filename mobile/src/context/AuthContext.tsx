import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQueryClient } from '@tanstack/react-query';
import { User } from '../types';
import { authService } from '../services/auth';
import { setUnauthorizedHandler } from '../services/api';
import { deleteSharedBackup } from '../services/backup';
import { clearToken, getToken, saveToken } from '../services/tokenStorage';

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  start: () => Promise<void>;
  restore: (recoveryKey: string) => Promise<void>;
  logout: () => Promise<void>;
  deleteAccount: () => Promise<void>;
}

// Tokens without this are from phone number sign-in
const SESSION_PREFIX = 'wbs_';

function parseUser(json: string | null): User | null {
  try {
    const user = json && JSON.parse(json);
    return user?._id
      ? { _id: String(user._id), createdAt: String(user.createdAt || '') }
      : null;
  } catch {
    return null;
  }
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  
  useEffect(() => {
    loadAuth();
  }, []);
  
  const loadAuth = async () => {
    deleteSharedBackup();
    try {
      const storedToken = await getToken();
      if (!storedToken) {
        return;
      }

      const storedUser = parseUser(await AsyncStorage.getItem('user'));
      try {
        if (!storedToken.startsWith(SESSION_PREFIX)) {
          const session = await authService.upgradeSession();
          await setAuth(session.user, session.token);
          return;
        }
        if (!storedUser) {
          // iOS keeps the token when the app is reinstalled, but not the user
          await setAuth(await authService.getUser(), storedToken);
          return;
        }
      } catch (error) {
        console.error('Error refreshing session:', error);
        // If the token was rejected, we've been logged out and it's gone.
        // Otherwise we're probably offline, so carry on with what we have.
        if ((await getToken()) !== storedToken) {
          return;
        }
      }
      if (storedUser) {
        setToken(storedToken);
        setUser(storedUser);
      }
    } catch (error) {
      console.error('Error loading auth:', error);
    } finally {
      setIsLoading(false);
    }
  };
  
  const setAuth = async (user: User, token: string) => {
    await saveToken(token);
    await AsyncStorage.setItem('user', JSON.stringify(user));
    setUser(user);
    setToken(token);
  };
  
  /** Create an account for this phone, unless it already has one. */
  const start = async () => {
    const existingToken = await getToken();
    if (existingToken) {
      // Loading it failed earlier, probably offline. Don't overwrite the only
      // key to that account unless the server says it's no longer valid.
      try {
        await setAuth(await authService.getUser(), existingToken);
        return;
      } catch (error: any) {
        if (error.response?.status !== 401) {
          throw error;
        }
      }
    }
    const session = await authService.createAccount();
    await setAuth(session.user, session.token);
  };
  
  const restore = async (recoveryKey: string) => {
    const session = await authService.restoreAccount(recoveryKey);
    await setAuth(session.user, session.token);
  };
  
  const logout = async () => {
    await clearToken();
    await AsyncStorage.removeItem('user');
    // Don't show this user's gatherings to whoever signs in next
    queryClient.clear();
    setUser(null);
    setToken(null);
  };
  
  const deleteAccount = async () => {
    await authService.deleteAccount();
    await logout();
  };
  
  useEffect(() => {
    setUnauthorizedHandler(() => {
      logout().catch((error) => console.error('Error logging out:', error));
    });
    return () => setUnauthorizedHandler(null);
  }, []);
  
  // Ensure all values are properly typed and serialized
  // Use useMemo to prevent unnecessary re-renders and ensure stable reference
  const contextValue: AuthContextType = React.useMemo(() => ({
    user,
    token,
    isLoading: isLoading === true, // Explicit boolean conversion
    start,
    restore,
    logout,
    deleteAccount,
  }), [user, token, isLoading]);

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

