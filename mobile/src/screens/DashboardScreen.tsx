import React, { useEffect, useRef, useState } from "react";
import { Alert, Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import HoldToSpeak from "../components/HoldToSpeak";
import LedgerRow from "../components/LedgerRow";
import { Button, Field, IconButton, Link, Page, Sheet, Txt, ui, useUi } from "../components/ui";
import { mobileApi } from "../lib/api";
import { speakWithSarvamNative, startNativeRecording, stopNativeRecording } from "../lib/audio";
import { formatINR, REGIONAL_VOICE_HINTS } from "../lib/format";
import { useI18n } from "../lib/i18n";
import {
  enqueueOfflineExpense,
  flushOfflineQueue,
  listOfflineQueue,
  newOfflineRequestId,
  OfflineQueuedExpense,
} from "../lib/offlineQueue";
import { RADIUS, SPACE, TABULAR } from "../theme/tokens";
import type { DashboardSummary, Expense, Nudge, UserProfile } from "../types/api";

interface Props {
  user: UserProfile;
  dashboard: DashboardSummary | null;
  expenses: Expense[];
  onRefresh: () => Promise<void>;
}

const UNDO_MS = 8000;
const EARLIER_DAYS = 7;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const NO_AMOUNT = "No amount found. Try: Blinkit 240 doodh aur chips";
const MIC_OFF = "Microphone is off. Type instead, or allow it in settings.";

const pad = (n: number) => String(n).padStart(2, "0");

function groupByDay(expenses: Expense[]): Array<{ key: string; date: Date; rows: Expense[] }> {
  const days = new Map<string, { key: string; date: Date; rows: Expense[] }>();
  [...expenses]
    .sort((a, b) => Date.parse(b.occurred_at) - Date.parse(a.occurred_at))
    .forEach((expense) => {
      const date = new Date(expense.occurred_at);
      const key = date.toDateString();
      if (!days.has(key)) days.set(key, { key, date, rows: [] });
      days.get(key)?.rows.push(expense);
    });
  return [...days.values()];
}

const total = (rows: Expense[]) => rows.reduce((sum, row) => sum + row.user_share_amount, 0);

export default function DashboardScreen({ user, dashboard, expenses, onRefresh }: Props) {
  const { t } = useI18n();
  const { tokens } = useUi();
  const [text, setText] = useState("");
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [heard, setHeard] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fresh, setFresh] = useState<string[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [queued, setQueued] = useState<OfflineQueuedExpense[]>([]);
  const undoTimer = useRef<ReturnType<typeof setTimeout>>();

  const budget = dashboard?.budget;

  useEffect(() => {
    listOfflineQueue()
      .then(setQueued)
      .catch(() => {});
    return () => clearTimeout(undoTimer.current);
  }, []);

  function clearMessages() {
    setError(null);
    setStatus(null);
    setHeard(null);
  }

  /** Marks the rows just saved so they show Undo until the timer or the next entry. */
  async function filed(saved: unknown[]) {
    if (saved.length === 0) {
      setError(NO_AMOUNT);
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setStatus("Filed");
    clearTimeout(undoTimer.current);
    setFresh(saved.map((row) => String((row as { id?: unknown }).id)));
    undoTimer.current = setTimeout(() => setFresh([]), UNDO_MS);
    // A refresh failure after a successful save must not look like a failed save.
    await onRefresh().catch(() => setError("Saved. Pull down to refresh the ledger."));
  }

  async function undo(id: string) {
    try {
      await mobileApi.deleteExpense(id);
      setFresh((ids) => ids.filter((x) => x !== id));
      setStatus(null);
      await onRefresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function handleFlushOffline() {
    clearMessages();
    setBusy("Syncing");
    try {
      const { synced, remaining } = await flushOfflineQueue();
      setQueued(await listOfflineQueue());
      if (synced > 0) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        setStatus(`Synced ${synced}. Waiting: ${remaining}.`);
        await onRefresh();
      } else if (remaining > 0) {
        setStatus("Still offline. Entries are saved on this phone.");
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function handleTextLog() {
    if (!text.trim() || busy) return;
    const raw = text.trim();
    // One idempotency id per entry, reused if it is queued and retried, so it can never be saved twice.
    const requestId = newOfflineRequestId();
    clearMessages();
    setBusy("Reading");
    let res: Awaited<ReturnType<typeof mobileApi.parseText>> | null = null;
    try {
      res = await mobileApi.parseText(raw, "manual", true, requestId);
    } catch (e) {
      if (e instanceof TypeError) {
        // fetch itself failed (no network): queue it. HTTP errors are shown, not queued.
        setQueued(await enqueueOfflineExpense(raw, "manual", requestId));
        setText("");
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      } else {
        setError((e as Error).message || "Could not log that. Try again.");
      }
    } finally {
      setBusy(null);
    }
    if (!res) return;
    setText("");
    await filed(res.saved_expenses);
  }

  async function startVoice(): Promise<boolean> {
    clearMessages();
    try {
      await startNativeRecording();
      setRecording(true);
      return true;
    } catch (e) {
      const message = (e as Error).message;
      setError(/permission/i.test(message) ? MIC_OFF : message);
      return false;
    }
  }

  async function stopVoice() {
    setRecording(false);
    setBusy("Reading");
    try {
      const uri = await stopNativeRecording();
      const res = await mobileApi.uploadVoiceExpense(uri, user.preferred_language);
      setHeard(res.transcript);
      await filed(res.parse_result.saved_expenses);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function handleScanReceipt(useCamera: boolean) {
    clearMessages();
    try {
      const perm = useCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert("Permission needed", "Allow camera or photos to read bills and UPI screenshots.");
        return;
      }
      const picked = useCamera
        ? await ImagePicker.launchCameraAsync({ quality: 0.7 })
        : await ImagePicker.launchImageLibraryAsync({ quality: 0.7 });
      if (picked.canceled || !picked.assets[0]?.uri) return;

      setBusy("Reading");
      const res = await mobileApi.scanReceipt(picked.assets[0].uri);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      setStatus(`Filed ${res.candidate.merchant || "bill"}, ${formatINR(Number(res.candidate.amount || 0))}`);
      await onRefresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function handleClaimNudge(n: Nudge) {
    const amt = Math.max(20, Math.round(n.potential_savings_inr || 50));
    try {
      const res = await mobileApi.claimSavings(amt, n.title, n.id);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setStatus(`Put ${formatINR(res.claimed_inr)} into ${res.goal_jar.title}.`);
      await onRefresh();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const regionalHint = REGIONAL_VOICE_HINTS[user.preferred_language] || REGIONAL_VOICE_HINTS["en-IN"];
  const days = groupByDay(expenses);
  const now = new Date();
  const todayKey = now.toDateString();
  const yesterdayKey = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).toDateString();
  const today = days.find((day) => day.key === todayKey)?.rows ?? [];
  const earlier = days.filter((day) => day.key !== todayKey).slice(0, EARLIER_DAYS);
  const nudge = dashboard?.pending_nudges[0];
  const pct = budget ? Math.min(100, Math.max(0, budget.pct_used_today)) : 0;
  const tierLabel = (tier: Expense["intent_tier"]) => t(`filter_${tier}`);

  function expenseRow(expense: Expense) {
    const at = new Date(expense.occurred_at);
    const isFresh = fresh.includes(expense.id);
    const parts = expense.line_items.length;
    return (
      <LedgerRow
        key={expense.id}
        title={expense.description ? `${expense.merchant}, ${expense.description}` : expense.merchant}
        meta={`${pad(at.getHours())}:${pad(at.getMinutes())}, ${parts > 1 ? `${parts} parts` : tierLabel(expense.intent_tier)}`}
        amount={formatINR(expense.user_share_amount)}
        fresh={isFresh}
      >
        {/* Split entries carry udhaar, so only plain ones can be undone here. */}
        {isFresh && !expense.is_split && <Link label={t("btn_undo", "Undo")} onPress={() => undo(expense.id)} />}
      </LedgerRow>
    );
  }

  return (
    <View style={[ui.flex, { backgroundColor: tokens.paper }]}>
      {queued.length > 0 && (
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Tries to sync now"
          onPress={handleFlushOffline}
          style={[styles.banner, { backgroundColor: tokens.raised }]}
        >
          <Feather name="wifi-off" size={16} color={tokens.ink2} />
          <Txt variant="caption" tone="ink2" style={ui.flex}>
            {t("offline_entries", "Offline. {n} will sync later.").replace(
              "{n}",
              queued.length === 1 ? "1 entry" : `${queued.length} entries`
            )}
          </Txt>
        </Pressable>
      )}

      <Page
        refreshControl={
          <RefreshControl
            tintColor={tokens.accent}
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await onRefresh().catch(() => setError("Could not refresh. Check your connection."));
              setRefreshing(false);
            }}
          />
        }
      >
        <View style={ui.inset}>
          <Txt variant="caption" tone="ink3">
            {t("left_today")}
          </Txt>
          <Txt variant="figure" tone={budget ? "ink1" : "ink3"} style={TABULAR}>
            {budget ? formatINR(budget.left_today) : "₹..."}
          </Txt>
          <View style={[styles.meter, { backgroundColor: tokens.raised }]}>
            <View
              style={[styles.meterFill, { width: `${pct}%`, backgroundColor: budget?.status === "over" ? tokens.spent : tokens.ink2 }]}
            />
          </View>
          {budget && (
            <Txt variant="meta" tone="ink3">
              {formatINR(budget.spent_today)} of {formatINR(budget.daily_limit)}, {budget.days_remaining_inclusive} {t("days_left")}
            </Txt>
          )}
        </View>

        <View style={[ui.inset, styles.capture]}>
          <Field
            value={text}
            onChangeText={setText}
            placeholder={regionalHint}
            returnKeyType="done"
            onSubmitEditing={handleTextLog}
            style={ui.flex}
          />
          <Button label={t("btn_log")} onPress={handleTextLog} disabled={!text.trim()} />
        </View>
        <View style={[ui.inset, ui.row]}>
          <IconButton name="camera" label={t("btn_scan_bill")} onPress={() => handleScanReceipt(true)} />
          <IconButton name="image" label="Read a UPI screenshot" onPress={() => handleScanReceipt(false)} />
          <Link label="Try a sample" onPress={() => setText(regionalHint)} />
        </View>

        <View accessibilityLiveRegion="polite" style={ui.inset}>
          {recording && (
            <View style={[styles.heard, { borderColor: tokens.ruleStrong, backgroundColor: tokens.sheet }]}>
              <View style={styles.bars}>
                {[8, 14, 22, 12, 28, 18, 30, 16, 24, 10, 14, 6].map((height, i) => (
                  <View key={i} style={[styles.bar, { height, backgroundColor: tokens.accent }]} />
                ))}
              </View>
              <Txt variant="caption" tone="ink2">Listening</Txt>
            </View>
          )}
          {busy && <Txt variant="caption" tone="ink2">{busy}</Txt>}
          {heard && <Txt>“{heard}”</Txt>}
          {status && <Txt variant="caption" tone="ink2">{status}</Txt>}
          {error && (
            <View style={ui.row}>
              <Feather name="alert-circle" size={16} color={tokens.spent} />
              <Txt variant="caption" style={ui.flex}>{error}</Txt>
            </View>
          )}
        </View>

        <Sheet flush>
          <LedgerRow head title="Today" amount={dashboard ? formatINR(total(today)) : ""} />
          {queued.map((item) => (
            <LedgerRow key={item.id} title={item.text} meta="Waiting to sync" />
          ))}
          {!dashboard &&
            [0, 1, 2].map((i) => (
              <View key={i} style={[styles.skeleton, { borderColor: tokens.rule }]}>
                <View style={[styles.skeletonLine, { backgroundColor: tokens.raised }]} />
              </View>
            ))}
          {dashboard && today.map(expenseRow)}
          {dashboard && today.length === 0 && queued.length === 0 && (
            <View style={styles.empty}>
              <View style={[styles.drawing, { borderColor: tokens.edge }]}>
                {[0, 1, 2].map((i) => (
                  <View key={i} style={[styles.drawingLine, { borderColor: tokens.edge }]} />
                ))}
                <View style={[styles.drawingColumn, { borderColor: tokens.edge }]} />
              </View>
              <Txt tone="ink2" style={ui.center}>
                {t("empty_ledger", "Nothing logged today. Hold the button and say what you spent.")}
              </Txt>
            </View>
          )}
        </Sheet>

        {earlier.map((day) => (
          <Sheet key={day.key} flush>
            <LedgerRow
              head
              title={day.key === yesterdayKey ? "Yesterday" : `${day.date.getDate()} ${MONTHS[day.date.getMonth()]}`}
              amount={formatINR(total(day.rows))}
            />
            {day.rows.map(expenseRow)}
          </Sheet>
        ))}

        {nudge && (
          <Sheet style={[styles.nudge, { borderLeftColor: tokens.accent }]}>
            <View style={ui.between}>
              <Txt strong style={ui.flex}>{nudge.title}</Txt>
              <IconButton
                name="volume-2"
                label={`Play: ${nudge.title}`}
                onPress={() => {
                  speakWithSarvamNative(nudge.message_localized || nudge.message, user.preferred_language, user.persona).catch(
                    (e) => setError((e as Error).message)
                  );
                }}
              />
            </View>
            <Txt variant="caption" tone="ink2">{nudge.message_localized || nudge.message}</Txt>
            <View style={ui.row}>
              {nudge.potential_savings_inr > 0 && (
                <Link label={`Save ${formatINR(nudge.potential_savings_inr)} with this`} onPress={() => handleClaimNudge(nudge)} />
              )}
              <Link
                label={t("btn_worth_it")}
                onPress={async () => {
                  try {
                    await mobileApi.actNudge(nudge.id, "dismissed");
                    await onRefresh();
                  } catch (e) {
                    setError((e as Error).message);
                  }
                }}
              />
            </View>
          </Sheet>
        )}

        {dashboard && dashboard.goal_jars.length > 0 && (
          <Sheet flush>
            <LedgerRow head title={t("goal_jars")} amount="Saved" />
            {dashboard.goal_jars.map((jar) => (
              <LedgerRow
                key={jar.id}
                title={jar.title}
                meta={`${jar.progress_pct}% of ${formatINR(jar.target_amount)}`}
                amount={formatINR(jar.current_saved)}
              />
            ))}
          </Sheet>
        )}

        {budget && (
          <Sheet flush>
            <LedgerRow head title="This month" />
            <LedgerRow title={t("convenience_tax")} amount={formatINR(budget.convenience_tax_month)} />
            <LedgerRow title={t("impulse_spend")} amount={formatINR(budget.impulse_spend_month)} />
            <LedgerRow title={t("real_saved")} amount={formatINR(dashboard?.total_claimed_savings || 0)} />
          </Sheet>
        )}
      </Page>

      <View style={[styles.footer, { backgroundColor: tokens.sheet, borderColor: tokens.rule }]}>
        <HoldToSpeak recording={recording} busy={busy !== null} onStart={startVoice} onStop={stopVoice} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: SPACE[2], paddingHorizontal: SPACE[4] },
  meter: { height: 6, borderRadius: RADIUS.sm, overflow: "hidden", marginVertical: SPACE[2] },
  meterFill: { height: "100%" },
  capture: { flexDirection: "row", gap: SPACE[2] },
  heard: { borderWidth: 1, borderRadius: RADIUS.lg, padding: SPACE[4], gap: SPACE[2] },
  bars: { flexDirection: "row", alignItems: "center", gap: SPACE[1], height: 32 },
  bar: { width: 3 },
  skeleton: { height: 64, justifyContent: "center", paddingHorizontal: SPACE[4], borderBottomWidth: StyleSheet.hairlineWidth },
  skeletonLine: { height: 12, width: "60%", borderRadius: RADIUS.sm },
  empty: { alignItems: "center", gap: SPACE[4], padding: SPACE[6] },
  drawing: { width: 160, borderWidth: 1 },
  drawingLine: { height: 24, borderBottomWidth: 1 },
  drawingColumn: { position: "absolute", top: 0, bottom: 0, right: 40, width: 3, borderLeftWidth: 1, borderRightWidth: 1 },
  nudge: { borderLeftWidth: 3 },
  footer: { paddingHorizontal: SPACE[4], paddingVertical: SPACE[3], borderTopWidth: StyleSheet.hairlineWidth },
});
