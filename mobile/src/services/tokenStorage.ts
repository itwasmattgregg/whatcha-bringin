import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

const TOKEN_KEY = 'authToken';

// SecureStore (Keychain / Keystore) isn't available on web
const useSecureStore = Platform.OS !== 'web';

export async function getToken(): Promise<string | null> {
  if (!useSecureStore) {
    return AsyncStorage.getItem(TOKEN_KEY);
  }

  const token = await SecureStore.getItemAsync(TOKEN_KEY);
  if (token) {
    return token;
  }

  // Move tokens saved by older app versions out of plain-text storage
  const legacyToken = await AsyncStorage.getItem(TOKEN_KEY);
  if (legacyToken) {
    await SecureStore.setItemAsync(TOKEN_KEY, legacyToken);
    await AsyncStorage.removeItem(TOKEN_KEY);
  }
  return legacyToken;
}

export async function saveToken(token: string): Promise<void> {
  if (useSecureStore) {
    await SecureStore.setItemAsync(TOKEN_KEY, token);
  } else {
    await AsyncStorage.setItem(TOKEN_KEY, token);
  }
}

export async function clearToken(): Promise<void> {
  if (useSecureStore) {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  }
  await AsyncStorage.removeItem(TOKEN_KEY);
}
