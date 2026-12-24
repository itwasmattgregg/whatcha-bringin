import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQueryClient } from '@tanstack/react-query';
import { User } from '../types';
import { authService } from '../services/auth';
import { setUnauthorizedHandler } from '../services/api';
import { clearToken, getToken, saveToken } from '../services/tokenStorage';

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  setAuth: (user: User, token: string) => Promise<void>;
  logout: () => Promise<void>;
  deleteAccount: () => Promise<void>;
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
    try {
      setIsLoading(true);
      
      const [storedToken, storedUser] = await Promise.all([
        getToken(),
        AsyncStorage.getItem('user'),
      ]);
      
      if (storedToken && storedUser) {
        try {
          const parsedUser = JSON.parse(storedUser);
          // Ensure user object has correct types and sanitize it
          if (parsedUser && typeof parsedUser === 'object' && parsedUser._id) {
            // Create a clean user object with only expected fields
            const cleanUser: User = {
              _id: String(parsedUser._id),
              phoneNumber: String(parsedUser.phoneNumber || ''),
              name: parsedUser.name ? String(parsedUser.name) : undefined,
              createdAt: String(parsedUser.createdAt || ''),
            };
            setToken(String(storedToken));
            setUser(cleanUser);
          } else {
            // Invalid user data, clear it
            await clearToken();
            await AsyncStorage.removeItem('user');
          }
        } catch (parseError) {
          console.error('Error parsing user data:', parseError);
          // Clear corrupted data
          await clearToken();
          await AsyncStorage.removeItem('user');
        }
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
    setAuth,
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

