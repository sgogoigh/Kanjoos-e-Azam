import React, { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Linking, StyleSheet, Switch, View } from "react-native";
import * as Haptics from "expo-haptics";
import LedgerRow from "../components/LedgerRow";
import Segmented from "../components/Segmented";
import { Button, Chips, Field, Link, Page, Sheet, Txt, ui, useUi } from "../components/ui";
import { mobileApi } from "../lib/api";
import { playBase64AudioNative, startNativeRecording, stopNativeRecording } from "../lib/audio";
import { formatINR } from "../lib/format";
import { useI18n } from "../lib/i18n";
import {
  DailyReminderState,
  getDailyReminderState,
  scheduleCoolOffCheckinNotification,
  scheduleDailyKanjoosReminders,
  triggerTestBriefingNotification,
} from "../lib/notifications";
import type { ToolId } from "../lib/routes";
import { SPACE } from "../theme/tokens";
import type { UserProfile } from "../types/api";

/** The tools this screen renders; dining, commute and coach have their own screens. */
type ToolPanel = Exclude<ToolId, "food" | "commute" | "coach">;

interface Props {
  tool: ToolPanel;
  user: UserProfile;
  onRefreshWorkspace: () => Promise<void>;
}

export default function ToolsScreen({ tool: subTab, user, onRefreshWorkspace }: Props) {
  const { t } = useI18n();
  const { tokens } = useUi();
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
        morningTitle: `8:30 AM ${t("coach_briefing")}`,
        nightlyTitle: `9:30 PM ${t("nightly_triage")}`,
      });
      setReminders(updated);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (e) {
      Alert.alert("Reminders", (e as Error).message);
    }
  }

  const switchColors = { true: tokens.accent, false: tokens.edge };

  function switchRow(label: string, detail: string, value: boolean, onChange: (next: boolean) => void) {
    return (
      <View style={ui.between}>
        <View style={ui.flex}>
          <Txt>{label}</Txt>
          {detail ? <Txt variant="caption" tone="ink3">{detail}</Txt> : null}
        </View>
        <Switch accessibilityLabel={label} value={value} onValueChange={onChange} trackColor={switchColors} />
      </View>
    );
  }

  const otherLanguage = user.preferred_language === "en-IN" ? "hi-IN" : "en-IN";
  const coolItems = (cooloff?.items as Array<Record<string, unknown>>) || [];

  return (
    <Page>
      {busy && <ActivityIndicator color={tokens.accent} />}

      {subTab === "cooloff" && (
        <>
          <Sheet>
            <Txt variant="caption" tone="ink3">Saved by waiting</Txt>
            <Txt variant="title">{formatINR(Number(cooloff?.total_resisted_inr || 0))}</Txt>
            <Txt variant="caption" tone="ink2">
              Parked {formatINR(Number(cooloff?.active_parked_inr || 0))}, ready to check: {String(cooloff?.ready_count || 0)}
            </Txt>
          </Sheet>

          <Sheet>
            <Txt tone="ink2">Park a tempting buy here. You get a reminder at 10 AM to decide again.</Txt>
            <Field value={coName} onChangeText={setCoName} placeholder="Item, for example Puma sneakers" />
            <View style={styles.inputs}>
              <Field value={coMerchant} onChangeText={setCoMerchant} placeholder="Shop" style={ui.flex} />
              <Field value={coAmt} onChangeText={setCoAmt} keyboardType="numeric" placeholder="₹" style={styles.amount} />
            </View>
            <Field value={coReason} onChangeText={setCoReason} placeholder="Why right now?" />
            <Button
              primary
              label="Park until 10 AM tomorrow"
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
                    "Parked",
                    `${String((res.risk_analysis as Record<string, unknown>)?.explanation || "")}${
                      scheduled ? "\n\nReminder set for 10:00 AM." : ""
                    }`
                  );
                  setCoName("");
                } finally {
                  setBusy(false);
                }
              }}
            />
          </Sheet>

          {coolItems.length > 0 && (
            <Sheet flush>
              {coolItems.map((item) => {
                const id = String(item.id);
                return (
                  <LedgerRow
                    key={id}
                    title={String(item.item_name)}
                    meta={`${String(item.merchant)}, ${String(item.countdown_label)}, ${Math.round(Number(item.impulse_regret_score || 0) * 100)}% regret risk`}
                    amount={formatINR(Number(item.amount || 0))}
                  >
                    {item.status === "cooling" && (
                      <View style={styles.links}>
                        <Link
                          label="Play check-in"
                          onPress={async () => {
                            setBusy(true);
                            try {
                              const v = await mobileApi.coolOffCheckinVoice(id);
                              if (v.audio?.audio_base64) {
                                await playBase64AudioNative(v.audio.audio_base64, v.audio.mime_type);
                              } else {
                                Alert.alert("Check-in", v.message);
                              }
                            } finally {
                              setBusy(false);
                            }
                          }}
                        />
                        <Link
                          label="Skip it"
                          onPress={async () => {
                            const r = await mobileApi.resolveCoolOff(id, "resisted");
                            setCooloff(r.summary as Record<string, unknown>);
                            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                            await onRefreshWorkspace();
                            Alert.alert("Skipped", String(r.message));
                          }}
                        />
                        <Link
                          label="Buy it"
                          onPress={async () => {
                            const r = await mobileApi.resolveCoolOff(id, "bought");
                            setCooloff(r.summary as Record<string, unknown>);
                            await onRefreshWorkspace();
                            Alert.alert("Logged", String(r.message));
                          }}
                        />
                      </View>
                    )}
                  </LedgerRow>
                );
              })}
            </Sheet>
          )}
        </>
      )}

      {subTab === "reminders" && (
        <Sheet>
          <Txt tone="ink2">Reminders run on this phone.</Txt>
          {switchRow("Daily reminders", "Turns on the two below", reminders.enabled, (v) => toggleReminders({ enabled: v }))}
          {switchRow(`8:30 AM, ${t("coach_briefing")}`, "Today's spending limit, spoken", reminders.morningEnabled, (v) =>
            toggleReminders({ enabled: true, morningEnabled: v })
          )}
          {switchRow(`9:30 PM, ${t("nightly_triage")}`, "Sort today's spends", reminders.nightlyEnabled, (v) =>
            toggleReminders({ enabled: true, nightlyEnabled: v })
          )}
          <Button
            primary
            label="Send a preview in 2 seconds"
            onPress={async () => {
              try {
                await triggerTestBriefingNotification();
                Alert.alert("Scheduled", "The preview appears in 2 seconds.");
              } catch (e) {
                Alert.alert("Notifications", (e as Error).message);
              }
            }}
          />
        </Sheet>
      )}

      {subTab === "splitwise" && (
        <>
          <Sheet>
            <Txt tone="ink2">Bring in shared expenses, count only your share, and settle by UPI.</Txt>
            <Link
              label={swMode === "sandbox" ? "Using sample data. Switch to live" : "Using live data. Switch to sample"}
              onPress={async () => {
                const next = swMode === "sandbox" ? "live" : "sandbox";
                await mobileApi.updateSplitwiseConfig(next);
                setSwMode(next);
              }}
            />
            <Button
              primary
              label="Sync to my budget"
              onPress={async () => {
                setBusy(true);
                try {
                  const res = await mobileApi.syncSplitwise(swMode);
                  const refreshed = await mobileApi.listSplitwiseGroups();
                  setGroups(refreshed.groups);
                  await onRefreshWorkspace();
                  Alert.alert(
                    "Synced",
                    `Imported ${res.imported_count}. Your share added: ${formatINR(Number(res.total_personal_share_synced_inr || 0))}`
                  );
                } finally {
                  setBusy(false);
                }
              }}
            />
          </Sheet>

          {groups.map((g) => {
            const settlement = (g.settlement as Record<string, unknown>) || {};
            const transfers = (settlement.minimal_transfers as Array<Record<string, unknown>>) || [];
            return (
              <Sheet key={String(g.id)} flush>
                <LedgerRow head title={String(g.name)} amount={formatINR(Number(settlement.total_group_spend || 0))} />
                {transfers.map((tr, i) => (
                  <LedgerRow key={i} title={`${String(tr.from)} to ${String(tr.to)}`} amount={formatINR(Number(tr.amount_inr || 0))}>
                    <Link
                      label="Pay by UPI"
                      onPress={() => Linking.openURL(String(tr.upi_link)).catch(() => Alert.alert("UPI", String(tr.upi_link)))}
                    />
                  </LedgerRow>
                ))}
              </Sheet>
            );
          })}
        </>
      )}

      {subTab === "subs" && subAudit && (
        <>
          <Sheet>
            <Txt variant="caption" tone="ink3">You could save each year</Txt>
            <Txt variant="title">{formatINR(Number(subAudit.potential_annual_savings_inr || 0))}</Txt>
            <Txt variant="caption" tone="ink2">
              Monthly auto-pay {formatINR(Number(subAudit.monthly_total_inr || 0))}, {String(subAudit.kill_candidates_count)} to cancel
            </Txt>
          </Sheet>
          <Sheet flush>
            <LedgerRow head title="Subscription" amount="Monthly" />
            {((subAudit.subscriptions as Array<Record<string, unknown>>) || []).map((sub) => (
              <LedgerRow
                key={String(sub.id)}
                title={String(sub.name)}
                meta={`Verdict: ${String(sub.verdict)}. ${String(sub.roi_reason)}`}
                amount={formatINR(Number(sub.monthly_cost_inr || 0))}
              >
                <View style={styles.links}>
                  <Link
                    label={`Used it (${String(sub.logged_uses_this_month)})`}
                    onPress={async () => setSubAudit(await mobileApi.logSubscriptionUse(String(sub.id), 40))}
                  />
                  <Link
                    label={sub.status === "active" ? "Pause" : "Resume"}
                    onPress={async () =>
                      setSubAudit(
                        await mobileApi.updateSubscriptionStatus(String(sub.id), sub.status === "active" ? "paused" : "active")
                      )
                    }
                  />
                </View>
              </LedgerRow>
            ))}
          </Sheet>
        </>
      )}

      {subTab === "statement" && (
        <Sheet>
          <Txt tone="ink2">Email yourself every spend with its purpose, item splits and a 60 second spoken summary.</Txt>
          <Field value={emailTo} onChangeText={setEmailTo} keyboardType="email-address" autoCapitalize="none" placeholder="Email address" />
          <Button
            primary
            label="Email my statement"
            onPress={async () => {
              setBusy(true);
              try {
                const res = await mobileApi.emailStatement(emailTo, true);
                setStmtResult(res);
                Alert.alert("Statement ready", `Status: ${String(res.delivery_mode)} (${String(res.recipient_email)})`);
              } finally {
                setBusy(false);
              }
            }}
          />
          {stmtResult && (
            <>
              <Txt tone="ink2">“{String(stmtResult.roast_script || "")}”</Txt>
              {Boolean((stmtResult.audio_roast as Record<string, unknown>)?.audio_base64) && (
                <Button
                  label="Play the spoken summary"
                  onPress={() => {
                    const a = stmtResult.audio_roast as { audio_base64: string; mime_type: string };
                    playBase64AudioNative(a.audio_base64, a.mime_type);
                  }}
                />
              )}
            </>
          )}
        </Sheet>
      )}

      {subTab === "chillar" && chillar && (
        <>
          <Sheet>
            <Txt variant="caption" tone="ink3">Small change set aside</Txt>
            <Txt variant="title">{formatINR(Number(chillar.chillar_total_swept || 0))}</Txt>
            <Txt variant="caption" tone="ink3">Round each spend up to</Txt>
            <Chips
              options={[10, 50, 100].map((tier) => ({ id: String(tier), label: `₹${tier}` }))}
              value={String(chillar.chillar_round_to)}
              onChange={async (tier) =>
                setChillar(await mobileApi.updateChillarSettings({ chillar_enabled: true, chillar_round_to: Number(tier) }))
              }
            />
          </Sheet>
          <Sheet>
            <Txt>Log a sale purchase</Txt>
            <Field value={saleAmt} onChangeText={setSaleAmt} keyboardType="numeric" placeholder="Amount in ₹" />
            <Button
              primary
              label="Log sale buy"
              onPress={async () => {
                const r = await mobileApi.logSaleSpend("Flipkart / Amazon", Number(saleAmt) || 0);
                setChillar(await mobileApi.getChillarStatus());
                await onRefreshWorkspace();
                Alert.alert("Logged", `Set aside: ${formatINR(Number(r.chillar_swept_inr || 0))}`);
              }}
            />
          </Sheet>
        </>
      )}

      {subTab === "clone" && (
        <Sheet>
          {switchRow("I consent", "This voice belongs to me or to a family member who agrees.", cloneConsent, setCloneConsent)}
          <Field value={cloneName} onChangeText={setCloneName} placeholder="Voice label" />
          <Button
            label={cloneRecording ? "Stop recording" : "Record a 10 second sample"}
            onPress={async () => {
              if (cloneRecording) {
                setCloneRecording(false);
                setCloneUri(await stopNativeRecording());
              } else {
                await startNativeRecording();
                setCloneRecording(true);
              }
            }}
          />
          <Button
            primary
            label="Create voice"
            onPress={async () => {
              if (!cloneConsent || !cloneUri) {
                Alert.alert("Needed first", "Give consent and record a 10 second sample.");
                return;
              }
              setBusy(true);
              try {
                await mobileApi.createVoiceCloneNative(cloneUri, cloneName, true, "male", user.preferred_language);
                setCloneStatus(await mobileApi.voiceCloneStatus());
                Alert.alert("Voice created", "Your voice is ready.");
              } catch (e) {
                Alert.alert("Voice", (e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          />
          {Boolean(cloneStatus?.has_cloned_voice) && (
            <Link
              label={`Test ${String(cloneStatus?.cloned_voice_name)}`}
              onPress={async () => {
                const res = await mobileApi.speakClonedVoice(
                  "Was that really necessary? Save ₹200 for your goal jar!",
                  user.preferred_language
                );
                await playBase64AudioNative(res.audio_base64, res.mime_type);
              }}
            />
          )}
        </Sheet>
      )}

      {subTab === "vault" && (
        <Sheet flush>
          <LedgerRow head title="Document" amount="Amount" />
          {vaultDocs.map((d) => (
            <LedgerRow
              key={String(d.id)}
              title={String(d.title)}
              meta={String(d.extracted_text || "")}
              amount={formatINR(Number(d.amount || 0))}
            >
              {Boolean(d.translated_text) && (
                <Txt variant="caption" tone="ink2">
                  {String(d.translated_language)}: {String(d.translated_text)}
                </Txt>
              )}
              <Link
                label={`Translate to ${otherLanguage}`}
                onPress={async () => {
                  setBusy(true);
                  try {
                    await mobileApi.translateVaultDoc(String(d.id), otherLanguage);
                    setVaultDocs((await mobileApi.listVaultDocs()).documents);
                  } finally {
                    setBusy(false);
                  }
                }}
              />
            </LedgerRow>
          ))}
        </Sheet>
      )}

      {subTab === "bots" && (
        <Sheet>
          <Segmented
            options={[
              { id: "whatsapp", label: "WhatsApp" },
              { id: "telegram", label: "Telegram" },
            ]}
            value={botChannel}
            onChange={setBotChannel}
          />
          <Field value={botMsg} onChangeText={setBotMsg} placeholder="Type a message in any Indian language" />
          <Button
            primary
            label="Send test message"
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
          />
          {botReply && <Txt tone="ink2">{botReply}</Txt>}
        </Sheet>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  inputs: { flexDirection: "row", gap: SPACE[2] },
  amount: { width: 96, textAlign: "right" },
  links: { flexDirection: "row", flexWrap: "wrap", columnGap: SPACE[4] },
});
