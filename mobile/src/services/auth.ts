import apiClient from './api';
import { AuthResponse, User } from '../types';

export const authService = {
  createAccount: async (): Promise<AuthResponse> => {
    const response = await apiClient.post('/auth/device');
    return response.data;
  },

  getUser: async (): Promise<User> => {
    const response = await apiClient.get('/auth/session', { timeout: 10000 });
    return response.data.user;
  },

  /** Swap a token from phone number sign-in for one that doesn't expire. */
  upgradeSession: async (): Promise<AuthResponse> => {
    const response = await apiClient.post('/auth/session', undefined, {
      timeout: 10000,
    });
    return response.data;
  },

  createRecoveryKey: async (replaceExisting: boolean): Promise<string> => {
    const response = await apiClient.post('/auth/backup', { replaceExisting });
    return response.data.recoveryKey;
  },

  restoreAccount: async (recoveryKey: string): Promise<AuthResponse> => {
    const response = await apiClient.post('/auth/restore', { recoveryKey });
    return response.data;
  },

  deleteAccount: async (): Promise<void> => {
    await apiClient.delete('/auth/delete-account');
  },
};
