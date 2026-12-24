import axios from 'axios';
import { getToken } from './tokenStorage';

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000/api';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

let onUnauthorized: (() => void) | null = null;

/** Called when the API rejects our token (expired, or the account is gone). */
export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler;
}

// Add auth token to requests
apiClient.interceptors.request.use(async (config) => {
  const token = await getToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(undefined, async (error) => {
  // Signing in also returns 401 for a wrong code, but sends no token. A late
  // response to an old token must not end a newer session.
  const sentAuth = error.config?.headers?.Authorization;
  if (error.response?.status === 401 && sentAuth) {
    const token = await getToken();
    if (sentAuth === `Bearer ${token}`) {
      onUnauthorized?.();
    }
  }
  return Promise.reject(error);
});

export default apiClient;
