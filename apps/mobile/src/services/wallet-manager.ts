// Authored by Hussain Abdullah
// Wires wallet-management.ts to the real app: the encrypted store, the
// credentials store (FR-013 invalidateCredential from P2), API-014, the IF-001
// issuer client, the device public key and FR-015 in-app authentication.
import { createWalletManager } from '../lib/wallet-management';
import { getStorage } from '../lib/storage';
import { useCredentialsStore } from '../store/credentials.store';
import { useAuthStore } from '../store/auth.store';
import { apiService } from './api.service';
import { issuerService } from './issuer.service';

export const walletManager = createWalletManager({
  storage: getStorage,
  credentials: () => useCredentialsStore.getState(),
  registerCredential: meta => apiService.registerCredentialRecord(meta),
  issuer: issuerService,
  devicePublicKey: () => useAuthStore.getState().publicKey,
  // Loaded lazily: react-native-biometrics is a native module.
  authenticate: async prompt =>
    (await import('../lib/biometric')).authenticate(prompt),
});
