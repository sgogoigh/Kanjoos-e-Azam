import React, { useEffect, useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import * as Haptics from "expo-haptics";
import * as WebBrowser from "expo-web-browser";
import LedgerRow from "../components/LedgerRow";
import { Button, Chips, Field, Heading, Link, Page, Sheet, Txt, ui } from "../components/ui";
import { mobileApi } from "../lib/api";
import { speakWithSarvamNative } from "../lib/audio";
import { formatINR } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { SPACE } from "../theme/tokens";
import type { MCPConnectionInfo, UserProfile } from "../types/api";

interface Props {
  user: UserProfile;
  onClaimed: () => Promise<void>;
}

const PROVIDERS: Record<MCPConnectionInfo["provider"], string> = { zomato: "Zomato", swiggy: "Swiggy", instamart: "Instamart" };
const CRAVINGS = ["Chicken Biryani", "Paneer Butter Masala", "Masala Dosa", "Momos", "Cold Coffee"].map((c) => ({ id: c, label: c }));

export default function FoodMCPScreen({ user, onClaimed }: Props) {
  const { t } = useI18n();
  const [craving, setCraving] = useState("Chicken Biryani");
  const [conns, setConns] = useState<MCPConnectionInfo[]>([]);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    mobileApi.listMCP().then((r) => setConns(r.connections)).catch(() => {});
  }, []);

  async function search(q?: string) {
    const query = (q ?? craving).trim();
    if (!query) return;
    setLoading(true);
    try {
      const res = await mobileApi.optimizeFood({ craving: query, city: user.city, min_rating: 4.1, include_recipe: true });
      setResult(res);
    } catch (e) {
      Alert.alert(t("nav_food"), (e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function toggleMCP(c: MCPConnectionInfo) {
    const next = c.mode === "sandbox" ? "live_mcp" : "sandbox";
    await mobileApi.updateMCP(c.provider, next);
    setConns((await mobileApi.listMCP()).connections);
  }

  async function openOAuth(provider: string) {
    const res = await mobileApi.startMCPOAuth(provider);
    await WebBrowser.openBrowserAsync(res.authorize_url);
  }

  const best = result?.best_value_deal as Record<string, unknown> | undefined;
  const recipe = result?.easy_recipe as {
    title: string;
    estimated_home_cost_inr: number;
    savings_vs_delivery_inr: number;
    steps: string[];
  } | undefined;

  const swapSavings = Number(result?.delivery_swap_savings_inr || 0);

  return (
    <Page>
      <Heading>{t("food_title")}</Heading>
      <Sheet>
        <Field value={craving} onChangeText={setCraving} placeholder="Biryani, paneer roll, dosa" onSubmitEditing={() => search()} />
        <Chips
          options={CRAVINGS}
          value={craving}
          onChange={(item) => {
            setCraving(item);
            search(item);
          }}
        />
        <Button primary label={t("food_find_swap")} onPress={() => search()} loading={loading} />
      </Sheet>

      {(best || recipe) && (
        <Sheet flush>
          <LedgerRow head title="Compare" amount="Cost" />
          {best && (
            <LedgerRow
              title={String(best.dish)}
              meta={`${String(best.restaurant)} on ${String(best.platform)}, ${String(best.rating)} rating, includes ${formatINR(Number(best.convenience_tax))} fees`}
              amount={formatINR(Number(best.landed_cost_inr))}
            >
              {swapSavings > 0 && (
                <Link
                  label={`Save ${formatINR(swapSavings)} with this`}
                  onPress={async () => {
                    await mobileApi.claimSavings(swapSavings, `Swapped to ${best.restaurant}`);
                    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                    Alert.alert("Saved", `${formatINR(swapSavings)} added to your goal.`);
                    await onClaimed();
                  }}
                />
              )}
            </LedgerRow>
          )}
          {recipe && (
            <LedgerRow
              title={`Cook at home: ${recipe.title}`}
              meta={`Saves ${formatINR(recipe.savings_vs_delivery_inr)}`}
              amount={formatINR(recipe.estimated_home_cost_inr)}
            />
          )}
        </Sheet>
      )}

      {recipe && (
        <Sheet>
          <Txt strong>{t("food_cook_instead")}</Txt>
          {recipe.steps.map((step, i) => (
            <Txt key={i} tone="ink2">
              {i + 1}. {step}
            </Txt>
          ))}
          <Button
            label={t("food_cook_voice")}
            onPress={() => speakWithSarvamNative(`${recipe.title}. ${recipe.steps.join(" ")}`, user.preferred_language, user.persona)}
          />
        </Sheet>
      )}

      {conns.length > 0 && (
        <>
          <Heading>Delivery accounts</Heading>
          <Sheet>
            {conns.map((c) => (
              <View key={c.provider}>
                <Txt>
                  {PROVIDERS[c.provider] || c.provider}: {c.mode === "live_mcp" ? "live prices" : "sample prices"}
                </Txt>
                <View style={[ui.row, styles.links]}>
                  <Link label={c.mode === "sandbox" ? "Use live prices" : "Use sample prices"} onPress={() => toggleMCP(c)} />
                  <Link label="Sign in" onPress={() => openOAuth(c.provider)} />
                </View>
              </View>
            ))}
          </Sheet>
        </>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  links: { gap: SPACE[4] },
});
