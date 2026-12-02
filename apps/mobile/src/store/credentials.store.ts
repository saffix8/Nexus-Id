// Authored by Hussain Abdullah
import { create } from 'zustand';
import type { SDJWTCredential } from '@nexusid/types';
import { getStorage } from '../lib/storage';
import { credentialJti, errorMessage } from '../lib/wallet';

interface CredentialsState {
  credentials: SDJWTCredential[];
  /**
   * Wallet credential ids that are revoked (FR-018). Built from the revocations
   * stored on the device, so it is right even when the app opens offline, and
   * brought up to date from API-015 when a connection exists (ALG-004).
   */
  revoked: ReadonlySet<string>;
  loaded: boolean;
  loading: boolean;
  error: string | null;
}

interface CredentialsActions {
  loadCredentials: () => Promise<void>;
  addCredential: (credential: SDJWTCredential) => Promise<void>;
  removeCredential: (id: string) => Promise<void>;
  refreshRevocation: () => Promise<void>;
  /** Record revocations (jti → revoked_at) from API-015 or a push, on the device first. */
  applyRevocations: (entries: Record<string, string>) => Promise<void>;
  /** FR-013: the attribute behind this credential changed — invalidate it (API-016). */
  invalidateCredential: (id: string) => Promise<void>;
}

/** Wallet ids whose jti is in the stored revocations. */
function revokedIds(
  credentials: SDJWTCredential[],
  revocations: Record<string, string>,
): Set<string> {
  const ids = new Set<string>();
  for (const c of credentials) {
    const jti = credentialJti(c);
    if (jti && revocations[jti]) ids.add(c.id);
  }
  return ids;
}

export const useCredentialsStore = create<
  CredentialsState & CredentialsActions
>()((set, get) => ({
  credentials: [],
  revoked: new Set<string>(),
  loaded: false,
  loading: false,
  error: null,

  async loadCredentials() {
    if (get().loading) return;
    set({ loading: true, error: null });
    try {
      const db = await getStorage();
      const credentials = await db.getAllCredentials();
      // Local data first (FR-018 AC4): no network needed to show Revoked.
      const revoked = revokedIds(credentials, await db.getRevocations());
      set({ credentials, revoked, loading: false, loaded: true });
      void get().refreshRevocation();
    } catch (err) {
      set({
        error: errorMessage(
          err,
          'Could not open the encrypted wallet on this device.',
        ),
        loading: false,
        loaded: true,
      });
    }
  },

  async addCredential(credential) {
    const db = await getStorage();
    await db.saveCredential(credential);
    set(state => ({
      credentials: [
        ...state.credentials.filter(c => c.id !== credential.id),
        credential,
      ],
    }));
  },

  async removeCredential(id) {
    const db = await getStorage();
    await db.deleteCredential(id);
    set(state => ({ credentials: state.credentials.filter(c => c.id !== id) }));
  },

  /**
   * ALG-004 refreshWallet: one API-015 call for the credentials not yet known
   * to be revoked. On failure the stored data is kept and no error is shown;
   * the revocation appears after the next successful refresh.
   */
  async refreshRevocation() {
    const { credentials, revoked } = get();
    const pending = credentials
      .filter(c => !revoked.has(c.id))
      .map(credentialJti)
      .filter((jti): jti is string => jti !== null);
    if (pending.length === 0) return;

    try {
      const { apiService } = await import('../services/api.service');
      const found: Record<string, string> = {};
      for (let i = 0; i < pending.length; i += 100) {
        const rows = await apiService.revocationStatus(
          pending.slice(i, i + 100),
        );
        for (const r of rows) found[r.credential_id] = r.revoked_at;
      }
      await get().applyRevocations(found);
    } catch {
      // Offline or backend unavailable — keep showing the stored status.
    }
  },

  async applyRevocations(entries) {
    if (Object.keys(entries).length === 0) return;
    const db = await getStorage();
    const all = await db.addRevocations(entries);
    set({ revoked: revokedIds(get().credentials, all) });
  },

  async invalidateCredential(id) {
    const credential = get().credentials.find(c => c.id === id);
    const jti = credential ? credentialJti(credential) : null;
    if (!jti)
      throw new Error('This credential has no ID the backend can invalidate.');

    const { apiService } = await import('../services/api.service');
    const { revoked_at } = await apiService.invalidateCredential(jti);
    await get().applyRevocations({ [jti]: revoked_at });
  },
}));
