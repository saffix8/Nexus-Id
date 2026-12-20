// SCR-010 Verification history (FR-028) — grouped by day, bank-transaction style.
// Shows the platform, the condition and the outcome; there are no claim values to show.
//
// ─── Module 6: Verification History and Logs (Scope v3.0) ─────────────────────
// Module owner (Scope v3.0 work division): Khuzaifa Baseer (232061)
//   FE-1  Chronological log of every past verification request  → FR-028
//   FE-2  Details per entry: platform, requested condition,      → FR-029
//         date/time and whether it was approved or declined
//   FE-3  Delete one entry, or clear the whole history           → FR-030
//
// Data flow: HistoryScreen → useHistoryStore (zustand) → apiService
//   → backend API-038 / API-039 / API-040 (/api/v1/verification/history).
// The backend only keeps outcomes, never claim values (FR-028 AC3), so this
// screen cannot leak personal data even if someone looks over the user's shoulder.
import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, RefreshControl, SectionList, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useFocusEffect } from '@react-navigation/native';
import { History as HistoryIcon, Trash2 } from 'lucide-react-native';
import { predicateLabel } from '@nexusid/types';
import type { HistoryRecordDTO } from '../services/api.service';
import { categoryMeta, categoryOfPredicate } from '../lib/category';
import { dayKey, dayLabel, formatTime } from '../lib/format';
import { outcomeStatus } from '../lib/status';
import { useHistoryStore } from '../store/history.store';
import { alpha, colors, fonts, radius, space } from '../styles/tokens';
import { errorMessage } from '../lib/wallet';
import { ConfirmDialog, EmptyState, ErrorState, IconButton, Screen, Skeleton, StatusBadge, Text, toast } from '../ui';

// FE-2: the time shown for an entry. A request the user answered uses the
// moment it was decided; one that expired unanswered has no decidedAt, so we
// fall back to when the website created the session.
function when(r: HistoryRecordDTO): string {
  return r.decidedAt ?? r.created_at;
}

/**
 * SCR-010 — the History tab (Module 6, FE-1 to FE-3).
 *
 * State:
 *  - records/loaded/loading/error come from the shared history store, so the
 *    Proof screen can refresh the same list after a new verification.
 *  - `confirm` remembers what the user is about to delete: one entry
 *    (`kind: 'one'`) or everything (`kind: 'all'`). null = dialog closed.
 *  - `busy` shows a spinner on the dialog button while the API call runs.
 */
export function HistoryScreen() {
  const { records, loaded, loading, error, load, remove, clear } = useHistoryStore();
  const [confirm, setConfirm] = useState<{ kind: 'one'; record: HistoryRecordDTO } | { kind: 'all' } | null>(null);
  const [busy, setBusy] = useState(false);

  // FE-3: runs only after the user confirms in the dialog (FR-030 AC3 requires
  // confirmation before clearing). The delete is a soft delete on the backend:
  // the entry disappears for the user on phone and web portal, but the website's
  // own log and the audit log keep it (BR-023).
  async function onConfirm() {
    if (!confirm) return;
    setBusy(true);
    try {
      if (confirm.kind === 'all') {
        await clear();
        toast('History cleared');
      } else {
        await remove(confirm.record.requestId);
        toast('Entry deleted');
      }
    } catch (err) {
      toast(errorMessage(err, 'Could not delete.'), 'error');
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  }
  const bottomPad = space[8];

  // FE-1: reload the log every time the History tab gets focus, so a request
  // the user just approved/declined on another screen shows up straight away.
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  // FE-1: chronological log grouped by day ("Today", "Yesterday", a date...),
  // like a bank statement. The API already returns newest first (FR-028 AC2),
  // and a Map keeps insertion order, so the day groups stay newest first too.
  const sections = useMemo(() => {
    const groups = new Map<string, { title: string; data: HistoryRecordDTO[] }>();
    for (const r of records) {
      const k = dayKey(when(r));
      if (!groups.has(k)) groups.set(k, { title: dayLabel(when(r)), data: [] });
      groups.get(k)!.data.push(r);
    }
    return [...groups.values()];
  }, [records]);

  // Render states, in order:
  //   1. not loaded yet          → skeleton rows
  //   2. failed and nothing cached → ErrorState with a Retry button
  //   3. otherwise               → the grouped list (or EmptyState when empty)
  // The trash icon in the header (FE-3, clear all) only appears when there is
  // something to clear. A ConfirmDialog guards both delete actions.
  return (
    <Screen
      eyebrow="History"
      title="Verifications"
      noBottomInset
      right={records.length > 0 ? <IconButton Icon={Trash2} label="Clear all history" onPress={() => setConfirm({ kind: 'all' })} color={colors.textMuted} /> : undefined}
    >
      {!loaded ? (
        <View style={{ padding: space.page, gap: space[3] }}>
          <Skeleton width={90} height={14} r={4} />
          {[0, 1, 2, 3, 4].map(i => (
            <Skeleton key={i} height={68} />
          ))}
        </View>
      ) : error && records.length === 0 ? (
        <ErrorState title="Couldn't load history" message={error} onRetry={load} />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={r => r.requestId}
          stickySectionHeadersEnabled={false}
          contentContainerStyle={{ paddingHorizontal: space.page, paddingBottom: bottomPad, flexGrow: 1 }}
          refreshControl={<RefreshControl refreshing={loading && loaded} onRefresh={load} tintColor={colors.accentText} colors={[colors.accent]} progressBackgroundColor={colors.surface} />}
          renderSectionHeader={({ section }) => (
            <Text variant="eyebrow" style={{ marginTop: space[5], marginBottom: space[2] }} accessibilityRole="header">
              {section.title}
            </Text>
          )}
          renderItem={({ item, index, section }) => (
            <Row r={item} first={index === 0} last={index === section.data.length - 1} onDelete={() => setConfirm({ kind: 'one', record: item })} />
          )}
          ListFooterComponent={records.length > 0 ? <Text variant="bodySmall" align="center" style={{ marginTop: space[5] }}>Long-press an entry to delete it. The website keeps its own record.</Text> : undefined}
          ListEmptyComponent={
            <EmptyState Icon={HistoryIcon} title="No verifications yet" body="When a website asks you to confirm something, the answer you gave shows up here." />
          }
        />
      )}
      <ConfirmDialog
        visible={confirm !== null}
        title={confirm?.kind === 'all' ? 'Clear all history?' : 'Delete this entry?'}
        body={
          confirm?.kind === 'all'
            ? 'Every entry is removed from your history on this phone and the web portal. Websites keep their own logs.'
            : `The ${confirm?.kind === 'one' ? confirm.record.verifierName : ''} entry is removed from your history. The website keeps its own log.`
        }
        confirmLabel={confirm?.kind === 'all' ? 'Clear history' : 'Delete entry'}
        destructive
        loading={busy}
        onCancel={() => setConfirm(null)}
        onConfirm={onConfirm}
      />
    </Screen>
  );
}

/**
 * One history entry (FE-2, FR-029). Shows:
 *  - avatar with the first letter of the requesting platform's name
 *  - the platform name (verifierName, taken from the backend, not the page)
 *  - the requested condition as a category-coloured chip, e.g. "Over 18"
 *  - the outcome badge (Verified / Declined / Failed / Expired) and the time
 * Long-press opens the delete confirmation (FE-3). Screen-reader users get the
 * same delete action through accessibilityActions.
 * `first` / `last` round the top and bottom corners so a day group looks like
 * one card.
 */
function Row({ r, first, last, onDelete }: { r: HistoryRecordDTO; first: boolean; last: boolean; onDelete: () => void }) {
  const category = categoryOfPredicate(r.predicate);
  const catColor = category ? categoryMeta(category).color : colors.textMuted;
  const initial = r.verifierName.trim().charAt(0).toUpperCase() || '?';
  const status = outcomeStatus(r.outcome);
  return (
    <Animated.View entering={FadeIn.duration(200)}>
    <Pressable
      onLongPress={onDelete}
      accessibilityLabel={`${r.verifierName}, ${predicateLabel(r.predicate)}, ${status}, at ${formatTime(when(r))}`}
      accessibilityActions={[{ name: 'delete', label: 'Delete entry' }]}
      onAccessibilityAction={e => e.nativeEvent.actionName === 'delete' && onDelete()}
      style={({ pressed }) => [s.row, first && s.first, last && s.last, !first && { borderTopWidth: 0 }, pressed && { backgroundColor: colors.overlay }]}
    >
      <View style={s.avatar}>
        <Text style={{ fontFamily: fonts.displayBold, fontSize: 16, color: colors.text }}>{initial}</Text>
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <Text variant="label" numberOfLines={1}>
          {r.verifierName}
        </Text>
        <View style={[s.chip, { borderColor: alpha(catColor, 0.3), backgroundColor: alpha(catColor, 0.1) }]}>
          <Text variant="bodySmall" color={colors.text} style={{ fontSize: 12, lineHeight: 16 }} numberOfLines={1}>
            {predicateLabel(r.predicate)}
          </Text>
        </View>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 6 }}>
        <StatusBadge status={status} compact />
        <Text variant="mono">{formatTime(when(r))}</Text>
      </View>
    </Pressable>
    </Animated.View>
  );
}

// Styles for the history rows. Colours and spacing come from the design
// tokens (styles/tokens.ts) so this screen matches the rest of the wallet.
const s = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  first: { borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card },
  last: { borderBottomLeftRadius: radius.card, borderBottomRightRadius: radius.card },
  avatar: { width: 40, height: 40, borderRadius: 10, backgroundColor: colors.overlay, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  chip: { alignSelf: 'flex-start', borderWidth: 1, borderRadius: 999, paddingHorizontal: space[2], paddingVertical: 2 },
});
