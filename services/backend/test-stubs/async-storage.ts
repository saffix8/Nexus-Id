// Authored by Hussain Abdullah
// In-memory stand-in for @react-native-async-storage/async-storage, used when
// backend tests run the real mobile wallet modules. `__raw` exposes exactly
// what the phone would have written to disk, so a test can inspect it.
export const __raw = new Map<string, string>();

const AsyncStorage = {
  async getItem(key: string): Promise<string | null> {
    return __raw.has(key) ? (__raw.get(key) as string) : null;
  },
  async setItem(key: string, value: string): Promise<void> {
    __raw.set(key, value);
  },
  async removeItem(key: string): Promise<void> {
    __raw.delete(key);
  },
  async removeMany(keys: string[]): Promise<void> {
    for (const k of keys) __raw.delete(k);
  },
  async multiRemove(keys: string[]): Promise<void> {
    for (const k of keys) __raw.delete(k);
  },
  async getAllKeys(): Promise<string[]> {
    return [...__raw.keys()];
  },
  async clear(): Promise<void> {
    __raw.clear();
  },
};

export default AsyncStorage;
