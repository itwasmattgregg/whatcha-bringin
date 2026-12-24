import { Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { authService } from './auth';

const FILE_NAME = 'whatcha-bringin-backup.json';
const MAX_FILE_BYTES = 10_000;

/** Create a recovery key and let the user save it as a file. */
export async function shareBackup(replaceExisting: boolean): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error("Saving files isn't available on this device.");
  }

  const recoveryKey = await authService.createRecoveryKey(replaceExisting);
  const file = new File(Paths.cache, FILE_NAME);
  file.create({ overwrite: true });
  await file.write(
    JSON.stringify({ app: 'whatcha-bringin', version: 1, recoveryKey })
  );

  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
    UTI: 'public.json',
    dialogTitle: 'Save your backup',
  });
  // On Android the other app may still be reading it, so it goes at next launch
  if (Platform.OS === 'ios') {
    deleteSharedBackup();
  }
}

/** The file unlocks the account, so don't leave a copy in the app's cache. */
export function deleteSharedBackup(): void {
  if (Platform.OS === 'web') {
    return;
  }
  try {
    const file = new File(Paths.cache, FILE_NAME);
    if (file.exists) {
      file.delete();
    }
  } catch (error) {
    console.error('Error deleting shared backup:', error);
  }
}

/** Let the user pick a backup file. Returns null if they cancel. */
export async function pickRecoveryKey(): Promise<string | null> {
  // Cloud drives don't always report .json files as JSON, so allow any type
  const result = await DocumentPicker.getDocumentAsync({ type: '*/*' });
  if (result.canceled) {
    return null;
  }

  const asset = result.assets[0];
  let recoveryKey: unknown;
  try {
    if ((asset.size ?? 0) <= MAX_FILE_BYTES) {
      recoveryKey = JSON.parse(await readAndDiscard(asset))?.recoveryKey;
    }
  } catch {
    // Not JSON; reported below
  }
  if (typeof recoveryKey !== 'string') {
    throw new Error("That file isn't a Whatcha Bringin backup.");
  }
  return recoveryKey;
}

async function readAndDiscard(
  asset: DocumentPicker.DocumentPickerAsset
): Promise<string> {
  if (asset.file) {
    return asset.file.text(); // web
  }
  // The picker gives us a copy in the app's cache
  const copy = new File(asset.uri);
  try {
    return await copy.text();
  } finally {
    copy.delete();
  }
}
