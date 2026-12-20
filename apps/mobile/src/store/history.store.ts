// Module 6 — Verification History and Logs (Scope v3.0, FE-1 to FE-3)
// Module owner (Scope v3.0 work division): Khuzaifa Baseer (232061)
//
// Global store for the verification history. Kept in zustand (not in the
// screen) so other screens, e.g. ProofScreen after an approval, can call
// useHistoryStore.getState().load() and the History tab is already fresh.
import { create } from 'zustand';
import { apiService, type HistoryRecordDTO } from '../services/api.service';
import { errorMessage } from '../lib/wallet';

interface HistoryState {
  /** FE-1: the log, newest first, exactly as the backend returned it. */
  records: HistoryRecordDTO[];
  /** True after the first load finished (success or error); hides the skeleton. */
  loaded: boolean;
  /** True while a request to API-038 is in flight (drives pull-to-refresh). */
  loading: boolean;
  /** User-facing error text from the last failed load, or null. */
  error: string | null;
  /** FE-1: fetch the log from API-038. */
  load: () => Promise<void>;
  /** FE-3: delete one entry (API-039). */
  remove: (requestId: string) => Promise<void>;
  /** FE-3: clear the whole history (API-040). */
  clear: () => Promise<void>;
}

/** SCR-010 — history from API-038 (outcomes only; no claim values exist to show). */
export const useHistoryStore = create<HistoryState>()((set, get) => ({
  records: [],
  loaded: false,
  loading: false,
  error: null,
  // FE-1: load the log. Skips if a load is already running so focusing the tab
  // and pulling to refresh at the same time don't send two requests.
  // On failure the old records are kept and only `error` is set.
  async load() {
    if (get().loading) return;
    set({ loading: true, error: null });
    try {
      const records = await apiService.getHistory();
      set({ records, loading: false, loaded: true });
    } catch (err) {
      set({ error: errorMessage(err, 'Could not load your history.'), loading: false, loaded: true });
    }
  },
  // FE-3: delete one entry. The list is only updated after the backend
  // confirms, so a failed call never hides an entry that still exists.
  // Errors are thrown to the caller (HistoryScreen shows a toast).
  async remove(requestId) {
    await apiService.deleteHistoryEntry(requestId);
    set(s => ({ records: s.records.filter(r => r.requestId !== requestId) }));
  },
  // FE-3: clear everything, again only after the backend has confirmed.
  async clear() {
    await apiService.clearHistory();
    set({ records: [] });
  },
}));
