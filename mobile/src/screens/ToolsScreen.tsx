import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import * as Haptics from "expo-haptics";
import { mobileApi } from "../lib/api";
import { playBase64AudioNative, startNativeRecording, stopNativeRecording } from "../lib/audio";
import { formatINR } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { useMobileTheme } from "../lib/theme";
import {
  DailyReminderState,
  getDailyReminderState,
  scheduleCoolOffCheckinNotification,
  scheduleDailyKanjoosReminders,
  triggerTestBriefingNotification,
} from "../lib/notifications";
import { COLORS } from "../theme/colors";
import type { UserProfile } from "../types/api";

type ToolTab = "cooloff" | "reminders" | "splitwise" | "subs" | "statement" | "chillar" | "clone" | "vault" | "bots" | "account";

interface Props {
  user: UserProfile;
  onRefreshWorkspace: () => Promise<void>;
}

export default function ToolsScreen({ user, onRefreshWorkspace }: Props) {
  const { t } = useI18n();
  const { mode, colors, toggleMode } = useMobileTheme();
  const [subTab, setSubTab] = useState<ToolTab>("cooloff");
  const [busy, setBusy] = useState(false);

  // F1: 24-Hour Cool-Off Vault
  const [cooloff, setCooloff] = useState<Record<string, unknown> | null>(null);
  const [coName, setCoName] = useState("");
  const [coMerchant, setCoMerchant] = useState("Myntra");
  const [coAmt, setCoAmt] = useState("2499");
  const [coReason, setCoReason] = useState("Midnight sale craving");

  // Push Notifications (8:30 AM & 9:30 PM)
  const [reminders, setReminders] = useState<DailyReminderState>({
    enabled: false,
    morningEnabled: true,
    nightlyEnabled: true,
  });

  // F2: Splitwise
  const [swMode, setSwMode] = useState<"live" | "sandbox">("sandbox");
  const [groups, setGroups] = useState<Array<Record<string, unknown>>>([]);

  // F3: Subscriptions
  const [subAudit, setSubAudit] = useState<Record<string, unknown> | null>(null);

  // F4: Email Annotated Statement
  const [emailTo, setEmailTo] = useState(user.email || "");
  const [stmtResult, setStmtResult] = useState<Record<string, unknown> | null>(null);

  // F5: Chillar & Sale Shield
  const [chillar, setChillar] = useState<Record<string, unknown> | null>(null);
  const [saleAmt, setSaleAmt] = useState("1250");

  // F6: Voice Cloning
  const [cloneStatus, setCloneStatus] = useState<Record<string, unknown> | null>(null);
  const [cloneConsent, setCloneConsent] = useState(false);
  const [cloneName, setCloneName] = useState("My Voice");
  const [cloneRecording, setCloneRecording] = useState(false);
  const [cloneUri, setCloneUri] = useState<string | null>(null);

  // F7: Bilingual Vault
  const [vaultDocs, setVaultDocs] = useState<Array<Record<string, unknown>>>([]);

  // F8: Bot Simulator
  const [botChannel, setBotChannel] = useState<"whatsapp" | "telegram">("whatsapp");
  const [botMsg, setBotMsg] = useState("Auto 140, Chai 25");
  const [botReply, setBotReply] = useState<string | null>(null);

  useEffect(() => {
    mobileApi.listCoolOff().then(setCooloff).catch(() => {});
    getDailyReminderState().then(setReminders).catch(() => {});
    mobileApi
      .listSplitwiseGroups()
      .then((r) => {
        setSwMode(r.splitwise_mode);
        setGroups(r.groups);
      })
      .catch(() => {});
    mobileApi.auditSubscriptions().then(setSubAudit).catch(() => {});
    mobileApi.getChillarStatus().then(setChillar).catch(() => {});
    mobileApi.voiceCloneStatus().then(setCloneStatus).catch(() => {});
    mobileApi
      .listVaultDocs()
      .then((v) => setVaultDocs(v.documents))
      .catch(() => {});
  }, []);

  async function toggleReminders(patch: Partial<DailyReminderState>) {
    try {
      const updated = await scheduleDailyKanjoosReminders({
        ...reminders,
        ...patch,
        morningTitle: `🌅 8:30 AM ${t("coach_briefing")}`,
        nightlyTitle: `🧾 9:30 PM ${t("nightly_triage")}`,
      });
      setReminders(updated);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (e) {
      Alert.alert("Reminders", (e as Error).message);
    }
  }

  const PILLS: Array<{ id: ToolTab; label: string }> = [
    { id: "cooloff", label: `🧊 ${t("tool_cooloff")}` },
    { id: "reminders", label: "🔔 8:30/9:30 Alerts" },
    { id: "splitwise", label: `🤝 ${t("tool_splitwise")}` },
    { id: "subs", label: `🔪 ${t("tool_subscriptions")}` },
    { id: "statement", label: `📧 ${t("tool_email_statement")}` },
    { id: "chillar", label: `🪙 ${t("tool_chillar_shield")}` },
    { id: "clone", label: `🎙️ ${t("tool_voice_clone")}` },
    { id: "vault", label: `🛡️ ${t("tool_vault")}` },
    { id: "bots", label: `💬 ${t("tool_bots")}` },
    { id: "account", label: "⚙️ Theme & Reset" },
  ];

  return (
    <View style={styles.screen}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.pillBar} contentContainerStyle={styles.pillBarContent}>
        {PILLS.map((p) => {
          const active = subTab === p.id;
          return (
            <TouchableOpacity key={p.id} onPress={() => setSubTab(p.id)} style={[styles.pill, active && styles.pillActive]}>
              <Text style={[styles.pillText, active && { color: "#fff" }]}>{p.label}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.container}>
        {busy && <ActivityIndicator color={COLORS.emerald} />}

        {/* ── F1: 24-HOUR "PAUSE & COOL-OFF" VAULT (ANTI-IMPULSE CART BLOCKER) ── */}
        {subTab === "cooloff" && (
          <View style={{ gap: 12 }}>
            <View style={styles.darkCard}>
              <Text style={styles.darkLabel}>24H COOL-OFF VAULT · SAVED BY RESISTING</Text>
              <Text style={styles.darkVal}>{formatINR(Number(cooloff?.total_resisted_inr || 0))}</Text>
              <Text style={styles.darkSub}>
                Parked: {formatINR(Number(cooloff?.active_parked_inr || 0))} · Ready for 10 AM Check-In:{" "}
                {String(cooloff?.ready_count || 0)}
              </Text>
            </View>

            <View style={styles.card}>
              <Text style={styles.title}>🧊 {t("tool_cooloff")}</Text>
              <Text style={styles.muted}>
                Park tempting midnight buys here — Sarvam Prism scores regret risk and schedules a 10 AM push reminder so you can drop skipped rupees into your Goal Jar!
              </Text>
              <TextInput
                value={coName}
                onChangeText={setCoName}
                placeholder="Item (e.g. Puma RS-X Sneakers)"
                style={styles.input}
              />
              <View style={styles.row}>
                <TextInput value={coMerchant} onChangeText={setCoMerchant} placeholder="Myntra / Amazon" style={[styles.input, { flex: 1 }]} />
                <TextInput value={coAmt} onChangeText={setCoAmt} keyboardType="numeric" placeholder="₹" style={[styles.input, { width: 92 }]} />
              </View>
              <TextInput value={coReason} onChangeText={setCoReason} placeholder="Why right now?" style={styles.input} />
              <TouchableOpacity
                style={[styles.primaryBtn, { backgroundColor: COLORS.saffron }]}
                onPress={async () => {
                  const amt = Number(coAmt);
                  if (!coName.trim() || !amt) return;
                  setBusy(true);
                  try {
                    const res = await mobileApi.parkCoolOff({
                      item_name: coName.trim(),
                      merchant: coMerchant.trim() || "Online Store",
                      amount: amt,
                      reason: coReason.trim(),
                      next_10am_ist: true,
                    });
                    setCooloff(res.summary as Record<string, unknown>);
                    const parkedItem = res.item as Record<string, unknown>;
                    const scheduled = await scheduleCoolOffCheckinNotification(
                      String(parkedItem.item_name),
                      String(parkedItem.merchant),
                      amt,
                      String(parkedItem.unlock_at)
                    );
                    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                    Alert.alert(
                      "Parked in Cool-Off Vault!",
                      `${String((res.risk_analysis as Record<string, unknown>)?.explanation || "")}${
                        scheduled ? "\n\n🔔 Push check-in scheduled for 10:00 AM!" : ""
                      }`
                    );
                    setCoName("");
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <Text style={styles.primaryBtnText}>🧊 Park Until Tomorrow 10 AM</Text>
              </TouchableOpacity>
            </View>

            {((cooloff?.items as Array<Record<string, unknown>>) || []).map((item) => {
              const id = String(item.id);
              const isCooling = item.status === "cooling";
              return (
                <View key={id} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.label}>{String(item.item_name)}</Text>
                    <Text style={styles.amount}>{formatINR(Number(item.amount || 0))}</Text>
                  </View>
                  <Text style={styles.muted}>
                    {String(item.merchant)} · {String(item.countdown_label)} ·{" "}
                    {Math.round(Number(item.impulse_regret_score || 0) * 100)}% Regret ({String(item.prism_model)})
                  </Text>
                  {isCooling && (
                    <View style={styles.row}>
                      <TouchableOpacity
                        style={styles.chipBtn}
                        onPress={async () => {
                          setBusy(true);
                          try {
                            const v = await mobileApi.coolOffCheckinVoice(id);
                            if (v.audio?.audio_base64) {
                              await playBase64AudioNative(v.audio.audio_base64, v.audio.mime_type);
                            } else {
                              Alert.alert("10 AM Check-In", v.message);
                            }
                          } finally {
                            setBusy(false);
                          }
                        }}
                      >
                        <Text style={styles.chipBtnText}>🔊 Check-In Voice</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.chipBtn, { backgroundColor: COLORS.emeraldSoft }]}
                        onPress={async () => {
                          const r = await mobileApi.resolveCoolOff(id, "resisted");
                          setCooloff(r.summary as Record<string, unknown>);
                          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                          await onRefreshWorkspace();
                          Alert.alert("Willpower Win!", String(r.message));
                        }}
                      >
                        <Text style={{ fontSize: 11, fontWeight: "800", color: COLORS.emerald }}>🎉 Skip → Jar (+50 XP)</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.chipBtn}
                        onPress={async () => {
                          const r = await mobileApi.resolveCoolOff(id, "bought");
                          setCooloff(r.summary as Record<string, unknown>);
                          await onRefreshWorkspace();
                          Alert.alert("Logged!", String(r.message));
                        }}
                      >
                        <Text style={styles.chipBtnText}>🛒 Still Buy</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        )}

        {/* ── SCHEDULED DAILY LOCAL PUSH NOTIFICATIONS (8:30 AM & 9:30 PM) ── */}
        {subTab === "reminders" && (
          <View style={styles.card}>
            <Text style={styles.title}>🔔 Scheduled Daily Push Notifications</Text>
            <Text style={styles.muted}>
              Native on-device reminders that never miss a beat — no server spam, instant local wakeups.
            </Text>

            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Enable Daily Kanjoos Reminders</Text>
                <Text style={styles.muted}>Schedules both morning & nightly alerts below</Text>
              </View>
              <Switch
                value={reminders.enabled}
                onValueChange={(v) => toggleReminders({ enabled: v })}
                trackColor={{ true: COLORS.emerald, false: COLORS.border }}
              />
            </View>

            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>🌅 8:30 AM — {t("coach_briefing")}</Text>
                <Text style={styles.muted}>Tap notification to open Munim-ji & hear today&apos;s Safe-to-Spend limit</Text>
              </View>
              <Switch
                value={reminders.morningEnabled}
                onValueChange={(v) => toggleReminders({ enabled: true, morningEnabled: v })}
                trackColor={{ true: COLORS.emerald, false: COLORS.border }}
              />
            </View>

            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>🧾 9:30 PM — {t("nightly_triage")}</Text>
                <Text style={styles.muted}>60-second Worth It vs Impulse check (+10 XP)</Text>
              </View>
              <Switch
                value={reminders.nightlyEnabled}
                onValueChange={(v) => toggleReminders({ enabled: true, nightlyEnabled: v })}
                trackColor={{ true: COLORS.emerald, false: COLORS.border }}
              />
            </View>

            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={async () => {
                try {
                  await triggerTestBriefingNotification();
                  Alert.alert("Scheduled!", "Preview notification will appear in 2 seconds!");
                } catch (e) {
                  Alert.alert("Notifications", (e as Error).message);
                }
              }}
            >
              <Text style={styles.primaryBtnText}>Send 2-Second Preview Alert</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* ── F2: SPLITWISE & FLATMATES (WITH NATIVE UPI://PAY DEEP LINKS) ── */}
        {subTab === "splitwise" && (
          <View style={{ gap: 12 }}>
            <View style={styles.card}>
              <Text style={styles.title}>🤝 {t("tool_splitwise")}</Text>
              <Text style={styles.muted}>
                Pull shared expenses via Splitwise API v3.0 (or Sandbox), sync ONLY your share into Daily Safe-to-Spend, and pay in minimal UPI transfers.
              </Text>
              <View style={styles.row}>
                <TouchableOpacity
                  style={styles.chipBtn}
                  onPress={async () => {
                    const next = swMode === "sandbox" ? "live" : "sandbox";
                    await mobileApi.updateSplitwiseConfig(next);
                    setSwMode(next);
                  }}
                >
                  <Text style={styles.chipBtnText}>Mode: {swMode.toUpperCase()}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.primaryBtn}
                  onPress={async () => {
                    setBusy(true);
                    try {
                      const res = await mobileApi.syncSplitwise(swMode);
                      const refreshed = await mobileApi.listSplitwiseGroups();
                      setGroups(refreshed.groups);
                      await onRefreshWorkspace();
                      Alert.alert(
                        "Splitwise Synced!",
                        `Imported ${res.imported_count} expense(s). Personal share added: ${formatINR(
                          Number(res.total_personal_share_synced_inr || 0)
                        )}`
                      );
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <Text style={styles.primaryBtnText}>Sync Splitwise → Budget</Text>
                </TouchableOpacity>
              </View>
            </View>

            {groups.map((g) => {
              const settlement = (g.settlement as Record<string, unknown>) || {};
              const transfers = (settlement.minimal_transfers as Array<Record<string, unknown>>) || [];
              return (
                <View key={String(g.id)} style={styles.card}>
                  <Text style={styles.label}>{String(g.name)}</Text>
                  <Text style={styles.muted}>
                    Group Total: {formatINR(Number(settlement.total_group_spend || 0))} · {transfers.length} transfer(s)
                  </Text>
                  {transfers.map((tr, i) => (
                    <View key={i} style={styles.upiRow}>
                      <Text style={{ flex: 1, fontSize: 12, fontWeight: "700", color: COLORS.pine }}>
                        {String(tr.from)} → {String(tr.to)}: {formatINR(Number(tr.amount_inr || 0))}
                      </Text>
                      <TouchableOpacity
                        style={styles.upiBtn}
                        onPress={() => Linking.openURL(String(tr.upi_link)).catch(() => Alert.alert("UPI", String(tr.upi_link)))}
                      >
                        <Text style={styles.upiBtnText}>UPI Pay ↗</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              );
            })}
          </View>
        )}

        {/* ── F3: SUBSCRIPTION ASSASSIN ── */}
        {subTab === "subs" && subAudit && (
          <View style={{ gap: 10 }}>
            <View style={styles.darkCard}>
              <Text style={styles.darkLabel}>POTENTIAL ANNUAL SAVINGS</Text>
              <Text style={styles.darkVal}>{formatINR(Number(subAudit.potential_annual_savings_inr || 0))}/yr</Text>
              <Text style={styles.darkSub}>
                Monthly Auto-Pay: {formatINR(Number(subAudit.monthly_total_inr || 0))} · {String(subAudit.kill_candidates_count)} Kill
              </Text>
            </View>
            {((subAudit.subscriptions as Array<Record<string, unknown>>) || []).map((s) => (
              <View key={String(s.id)} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.label}>{String(s.name)}</Text>
                  <Text style={styles.amount}>{formatINR(Number(s.monthly_cost_inr || 0))}/mo</Text>
                </View>
                <Text style={styles.muted}>
                  [{String(s.verdict).toUpperCase()}] {String(s.roi_reason)}
                </Text>
                <View style={styles.row}>
                  <TouchableOpacity
                    style={styles.chipBtn}
                    onPress={async () => setSubAudit(await mobileApi.logSubscriptionUse(String(s.id), 40))}
                  >
                    <Text style={styles.chipBtnText}>+1 Use ({String(s.logged_uses_this_month)})</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.chipBtn, { backgroundColor: COLORS.roseSoft }]}
                    onPress={async () =>
                      setSubAudit(
                        await mobileApi.updateSubscriptionStatus(String(s.id), s.status === "active" ? "paused" : "active")
                      )
                    }
                  >
                    <Text style={{ fontSize: 11, fontWeight: "800", color: COLORS.rose }}>
                      {s.status === "active" ? "Pause / Kill (+25 XP)" : "Reactivate"}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* ── F4: EMAIL PURPOSE-ANNOTATED SPENDING STATEMENT ── */}
        {subTab === "statement" && (
          <View style={styles.card}>
            <Text style={styles.title}>📧 {t("tool_email_statement")}</Text>
            <Text style={styles.muted}>
              Bank statements only show cryptic UPI IDs — email yourself a full purpose-annotated statement with descriptions, item splits & a 60s spoken Sarvam Money Roast!
            </Text>
            <TextInput
              value={emailTo}
              onChangeText={setEmailTo}
              keyboardType="email-address"
              placeholder="your.email@gmail.com"
              style={styles.input}
            />
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={async () => {
                setBusy(true);
                try {
                  const res = await mobileApi.emailStatement(emailTo, true);
                  setStmtResult(res);
                  Alert.alert("Statement Ready!", `Status: ${String(res.delivery_mode)} (${String(res.recipient_email)})`);
                } finally {
                  setBusy(false);
                }
              }}
            >
              <Text style={styles.primaryBtnText}>Generate & Email Annotated Report</Text>
            </TouchableOpacity>
            {stmtResult && (
              <View style={{ gap: 8, marginTop: 6 }}>
                <Text style={styles.muted}>&ldquo;{String(stmtResult.roast_script || "")}&rdquo;</Text>
                {Boolean((stmtResult.audio_roast as Record<string, unknown>)?.audio_base64) && (
                  <TouchableOpacity
                    style={[styles.primaryBtn, { backgroundColor: COLORS.saffron }]}
                    onPress={() => {
                      const a = stmtResult.audio_roast as { audio_base64: string; mime_type: string };
                      playBase64AudioNative(a.audio_base64, a.mime_type);
                    }}
                  >
                    <Text style={styles.primaryBtnText}>🔊 Play 60s Spoken Money Roast</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
          </View>
        )}

        {/* ── F5: CHILLAR SWEEP & FESTIVAL SALE SHIELD ── */}
        {subTab === "chillar" && chillar && (
          <View style={styles.card}>
            <Text style={styles.title}>🪙 {t("tool_chillar_shield")}</Text>
            <Text style={styles.label}>Total Chillar Swept: {formatINR(Number(chillar.chillar_total_swept || 0))}</Text>
            <View style={styles.row}>
              {[10, 50, 100].map((tier) => (
                <TouchableOpacity
                  key={tier}
                  style={[styles.chipBtn, Number(chillar.chillar_round_to) === tier && { backgroundColor: COLORS.emerald }]}
                  onPress={async () => setChillar(await mobileApi.updateChillarSettings({ chillar_enabled: true, chillar_round_to: tier }))}
                >
                  <Text style={[styles.chipBtnText, Number(chillar.chillar_round_to) === tier && { color: "#fff" }]}>
                    Round ₹{tier}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.label}>Festival / Sale Shield</Text>
            <View style={styles.row}>
              <TextInput value={saleAmt} onChangeText={setSaleAmt} keyboardType="numeric" style={[styles.input, { flex: 1 }]} />
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={async () => {
                  const r = await mobileApi.logSaleSpend("Flipkart / Amazon", Number(saleAmt) || 0);
                  setChillar(await mobileApi.getChillarStatus());
                  await onRefreshWorkspace();
                  Alert.alert("Sale Spend Logged", `Chillar swept: ${formatINR(Number(r.chillar_swept_inr || 0))}`);
                }}
              >
                <Text style={styles.primaryBtnText}>Log Sale Buy</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* ── F6: CONSENT VOICE CLONING ── */}
        {subTab === "clone" && (
          <View style={styles.card}>
            <Text style={styles.title}>🎙️ {t("tool_voice_clone")}</Text>
            <View style={styles.switchRow}>
              <Text style={[styles.muted, { flex: 1 }]}>
                Explicit Consent: I confirm this voice belongs to me or a consenting family member.
              </Text>
              <Switch value={cloneConsent} onValueChange={setCloneConsent} />
            </View>
            <TextInput value={cloneName} onChangeText={setCloneName} style={styles.input} placeholder="Voice label" />
            <View style={styles.row}>
              <TouchableOpacity
                style={[styles.primaryBtn, { backgroundColor: cloneRecording ? COLORS.rose : COLORS.saffron, flex: 1 }]}
                onPress={async () => {
                  if (cloneRecording) {
                    setCloneRecording(false);
                    setCloneUri(await stopNativeRecording());
                  } else {
                    await startNativeRecording();
                    setCloneRecording(true);
                  }
                }}
              >
                <Text style={styles.primaryBtnText}>{cloneRecording ? "⏹ Stop Sample" : "🎙️ Record 10s Sample"}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, { flex: 1 }]}
                onPress={async () => {
                  if (!cloneConsent || !cloneUri) {
                    Alert.alert("Required", "Confirm explicit consent and record a 10s voice sample first.");
                    return;
                  }
                  setBusy(true);
                  try {
                    await mobileApi.createVoiceCloneNative(cloneUri, cloneName, true, "male", user.preferred_language);
                    setCloneStatus(await mobileApi.voiceCloneStatus());
                    Alert.alert("Cloned!", "Your custom Sarvam Voice Clone is active!");
                  } catch (e) {
                    Alert.alert("Voice Clone", (e as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <Text style={styles.primaryBtnText}>Create Voice</Text>
              </TouchableOpacity>
            </View>
            {Boolean(cloneStatus?.has_cloned_voice) && (
              <TouchableOpacity
                style={[styles.primaryBtn, { backgroundColor: COLORS.emerald }]}
                onPress={async () => {
                  const res = await mobileApi.speakClonedVoice(
                    "Was that really necessary? Save ₹200 for your goal jar!",
                    user.preferred_language
                  );
                  await playBase64AudioNative(res.audio_base64, res.mime_type);
                }}
              >
                <Text style={styles.primaryBtnText}>🔊 Test Cloned Nudge ({String(cloneStatus?.cloned_voice_name)})</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* ── F7: BILINGUAL WARRANTY & TAX VAULT ── */}
        {subTab === "vault" && (
          <View style={{ gap: 10 }}>
            {vaultDocs.map((d) => (
              <View key={String(d.id)} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.label}>{String(d.title)}</Text>
                  <Text style={styles.amount}>{formatINR(Number(d.amount || 0))}</Text>
                </View>
                <Text style={styles.muted}>{String(d.extracted_text || "")}</Text>
                {Boolean(d.translated_text) && (
                  <Text style={{ fontSize: 12, color: COLORS.emerald, fontWeight: "700" }}>
                    Translated ({String(d.translated_language)}): {String(d.translated_text)}
                  </Text>
                )}
                <TouchableOpacity
                  style={styles.chipBtn}
                  onPress={async () => {
                    setBusy(true);
                    try {
                      await mobileApi.translateVaultDoc(String(d.id), user.preferred_language === "en-IN" ? "hi-IN" : "en-IN");
                      setVaultDocs((await mobileApi.listVaultDocs()).documents);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <Text style={styles.chipBtnText}>
                    🌐 Translate via Sarvam → {user.preferred_language === "en-IN" ? "hi-IN" : "en-IN"}
                  </Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}

        {/* ── F8: WHATSAPP & TELEGRAM BOT SIMULATOR ── */}
        {subTab === "bots" && (
          <View style={styles.card}>
            <Text style={styles.title}>💬 {t("tool_bots")}</Text>
            <View style={styles.row}>
              {(["whatsapp", "telegram"] as const).map((ch) => (
                <TouchableOpacity
                  key={ch}
                  style={[styles.chipBtn, botChannel === ch && { backgroundColor: COLORS.pine }]}
                  onPress={() => setBotChannel(ch)}
                >
                  <Text style={[styles.chipBtnText, botChannel === ch && { color: "#fff" }]}>{ch.toUpperCase()}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput value={botMsg} onChangeText={setBotMsg} style={styles.input} placeholder="Type message in any Indian language..." />
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={async () => {
                setBusy(true);
                try {
                  const res = await mobileApi.simulateBot(botChannel, botMsg);
                  setBotReply(String(res.bot_reply || ""));
                  await onRefreshWorkspace();
                } finally {
                  setBusy(false);
                }
              }}
            >
              <Text style={styles.primaryBtnText}>Send to {botChannel.toUpperCase()} Bot</Text>
            </TouchableOpacity>
            {botReply && <Text style={{ fontSize: 12, color: COLORS.emerald, fontWeight: "700" }}>{botReply}</Text>}
          </View>
        )}

        {/* ── DARK MODE & SEGREGATED PREFERENCE / DATA RESETS ── */}
        {subTab === "account" && (
          <View style={{ gap: 12 }}>
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.title, { color: colors.text }]}>🌓 Appearance (Dark / Light Mode)</Text>
              <View style={styles.switchRow}>
                <Text style={[styles.muted, { flex: 1, color: colors.muted }]}>
                  Current theme: {mode === "dark" ? "Midnight Obsidian (Dark)" : "Bahi-Khata Paper (Light)"}
                </Text>
                <Switch value={mode === "dark"} onValueChange={toggleMode} />
              </View>
            </View>
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.title, { color: colors.text }]}>♻️ Segregated Resets</Text>
              <TouchableOpacity
                style={styles.chipBtn}
                onPress={async () => {
                  await mobileApi.resetAccount("preferences");
                  await onRefreshWorkspace();
                  Alert.alert("Preferences Reset", "Language, city, transit & Chillar defaults restored. Expenses preserved.");
                }}
              >
                <Text style={styles.chipBtnText}>Reset Preferences Only (Safe)</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.chipBtn, { backgroundColor: COLORS.roseSoft }]}
                onPress={async () => {
                  await mobileApi.resetAccount("expenses");
                  await onRefreshWorkspace();
                  Alert.alert("Ledger Cleared", "Expenses & nudges cleared. Preferences & goals preserved.");
                }}
              >
                <Text style={{ fontSize: 11, fontWeight: "800", color: COLORS.rose }}>Clear Expenses &amp; Ledger</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.canvas },
  pillBar: { maxHeight: 54, borderBottomWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface },
  pillBarContent: { paddingHorizontal: 12, paddingVertical: 10, gap: 8, alignItems: "center" },
  pill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 99, backgroundColor: COLORS.canvas, borderWidth: 1, borderColor: COLORS.border },
  pillActive: { backgroundColor: COLORS.pine, borderColor: COLORS.pine },
  pillText: { fontSize: 11, fontWeight: "800", color: COLORS.muted },
  container: { padding: 16, gap: 12, paddingBottom: 32 },
  card: { backgroundColor: COLORS.surface, borderRadius: 20, borderWidth: 1, borderColor: COLORS.border, padding: 15, gap: 10 },
  darkCard: { backgroundColor: COLORS.pine, borderRadius: 22, padding: 16, gap: 4 },
  darkLabel: { color: "#A7F3D0", fontSize: 10, fontWeight: "800", letterSpacing: 1 },
  darkVal: { color: "#FBBF24", fontSize: 28, fontWeight: "800" },
  darkSub: { color: "#D1FAE5", fontSize: 12 },
  title: { fontSize: 15, fontWeight: "800", color: COLORS.pine },
  label: { fontSize: 13, fontWeight: "800", color: COLORS.text },
  amount: { fontSize: 14, fontWeight: "800", color: COLORS.pine },
  muted: { fontSize: 12, color: COLORS.muted, lineHeight: 17 },
  switchRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 4 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  input: { backgroundColor: COLORS.canvas, borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 13 },
  primaryBtn: { backgroundColor: COLORS.pine, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, alignItems: "center" },
  primaryBtnText: { color: "#fff", fontSize: 12, fontWeight: "800" },
  chipBtn: { backgroundColor: COLORS.canvas, borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, paddingHorizontal: 11, paddingVertical: 7 },
  chipBtnText: { fontSize: 11, fontWeight: "800", color: COLORS.pine },
  upiRow: { flexDirection: "row", alignItems: "center", backgroundColor: COLORS.emeraldSoft, padding: 10, borderRadius: 12, gap: 8 },
  upiBtn: { backgroundColor: COLORS.pine, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  upiBtnText: { color: "#fff", fontSize: 11, fontWeight: "800" },
});
