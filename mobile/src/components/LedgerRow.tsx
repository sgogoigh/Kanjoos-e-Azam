import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { SPACE, TABULAR, Tokens } from "../theme/tokens";
import { Txt, useUi } from "./ui";

interface Props {
  title: string;
  meta?: string;
  amount?: string;
  amountTone?: keyof Tokens;
  /** The newest entry: washed background, accent amount. */
  fresh?: boolean;
  /** Sheet heading row. */
  head?: boolean;
  onPress?: () => void;
  expanded?: boolean;
  children?: React.ReactNode;
}

/** One ruled row with the money column behind a double rule. */
export default function LedgerRow({ title, meta, amount, amountTone, fresh, head, onPress, expanded, children }: Props) {
  const { tokens } = useUi();
  const text = (
    <View>
      <Txt variant={head ? "sub" : "body"}>{title}</Txt>
      {meta ? (
        <Txt variant="caption" tone="ink3">
          {meta}
        </Txt>
      ) : null}
    </View>
  );
  return (
    <View
      style={[
        styles.row,
        { borderColor: head ? tokens.ruleStrong : tokens.rule },
        fresh && { backgroundColor: tokens.accentWash },
      ]}
    >
      <View style={styles.left}>
        {onPress ? (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded }}
            onPress={onPress}
            style={styles.press}
          >
            {text}
          </Pressable>
        ) : (
          text
        )}
        {children}
      </View>
      <View style={[styles.doubleRule, { borderColor: tokens.ruleStrong }]} />
      <View style={styles.money}>
        <Txt
          variant={head ? "caption" : "body"}
          strong={!head}
          tone={amountTone ?? (fresh ? "accent" : head ? "ink3" : "ink1")}
          style={[styles.amount, TABULAR]}
        >
          {amount ?? ""}
        </Txt>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", borderBottomWidth: StyleSheet.hairlineWidth },
  left: { flex: 1, paddingHorizontal: SPACE[4], paddingVertical: SPACE[3], justifyContent: "center" },
  press: { minHeight: 44, justifyContent: "center" },
  doubleRule: { width: 3, borderLeftWidth: 1, borderRightWidth: 1 },
  money: { width: 104, paddingHorizontal: SPACE[3], paddingVertical: SPACE[3] },
  amount: { textAlign: "right" },
});
