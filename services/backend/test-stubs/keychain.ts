// Authored by Hussain Abdullah
// In-memory stand-in for react-native-keychain (Android Keystore-backed on
// the phone). Holds only the AES key of the encrypted wallet store.
export const __raw = new Map<string, { username: string; password: string }>();

export const ACCESSIBLE = {
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: "AccessibleWhenUnlockedThisDeviceOnly",
} as const;

export async function getGenericPassword(opts: { service: string }) {
  return __raw.get(opts.service) ?? false;
}

export async function setGenericPassword(
  username: string,
  password: string,
  opts: { service: string },
) {
  __raw.set(opts.service, { username, password });
  return true;
}

export async function resetGenericPassword(opts: { service: string }) {
  return __raw.delete(opts.service);
}
