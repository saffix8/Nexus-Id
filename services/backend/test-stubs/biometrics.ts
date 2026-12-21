// Authored by Hussain Abdullah
// Stand-in for react-native-biometrics (FR-015 in-app authentication).
// Tests set `__next` to make the next prompt succeed, fail or be cancelled.
export const __prompt: {
  next: { success: boolean; error?: string };
  calls: number;
} = { next: { success: true }, calls: 0 };

export default class ReactNativeBiometrics {
  constructor(_opts?: unknown) {}
  async isSensorAvailable() {
    return { available: true, biometryType: "Biometrics" };
  }
  async simplePrompt(_opts: { promptMessage: string }) {
    __prompt.calls += 1;
    return __prompt.next;
  }
}
