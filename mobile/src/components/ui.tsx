/** Shared pieces of the ledger look: paper, ruled sheets, one filled action, quiet everything else. */
import React from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  ScrollViewProps,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  TextProps,
  View,
  ViewStyle,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { useI18n } from "../lib/i18n";
import type { IconName } from "../lib/icons";
import { useMobileTheme } from "../lib/theme";
import { mediumFor, RADIUS, SPACE, Tokens, TypeRole, typeFor } from "../theme/tokens";

export function useUi() {
  const { tokens } = useMobileTheme();
  const { languageCode } = useI18n();
  return { tokens, type: typeFor(languageCode), medium: mediumFor(languageCode) };
}

interface TxtProps extends TextProps {
  variant?: TypeRole;
  tone?: keyof Tokens;
  strong?: boolean;
}

export function Txt({ variant = "body", tone = "ink1", strong, style, ...rest }: TxtProps) {
  const { tokens, type, medium } = useUi();
  return <Text {...rest} style={[type[variant], { color: tokens[tone] }, strong && medium, style]} />;
}

export function Page({ children, ...rest }: ScrollViewProps) {
  const { tokens } = useUi();
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      {...rest}
      style={{ flex: 1, backgroundColor: tokens.paper }}
      contentContainerStyle={ui.page}
    >
      {children}
    </ScrollView>
  );
}

export function Heading({ children, variant = "sub" }: { children: React.ReactNode; variant?: "sub" | "title" }) {
  return (
    <Txt accessibilityRole="header" variant={variant} style={ui.inset}>
      {children}
    </Txt>
  );
}

/** A full-width sheet between two hairlines. `flush` is for rows that bring their own padding. */
export function Sheet({ children, flush, style }: { children: React.ReactNode; flush?: boolean; style?: StyleProp<ViewStyle> }) {
  const { tokens } = useUi();
  return (
    <View style={[ui.sheet, !flush && ui.sheetPad, { backgroundColor: tokens.sheet, borderColor: tokens.rule }, style]}>
      {children}
    </View>
  );
}

interface ButtonProps {
  label: string;
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Quiet (hairline border) by default. Use `primary` for the one filled action on a screen. */
export function Button({ label, onPress, primary, disabled, loading, style }: ButtonProps) {
  const { tokens } = useUi();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled || loading) }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        ui.button,
        primary
          ? { backgroundColor: pressed ? tokens.accentHover : tokens.accent, borderColor: tokens.accent }
          : { backgroundColor: pressed ? tokens.deep : tokens.sheet, borderColor: tokens.edge },
        disabled && { opacity: 0.5 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={primary ? tokens.accentInk : tokens.accent} />
      ) : (
        <Txt strong tone={primary ? "accentInk" : "ink1"} style={ui.center}>
          {label}
        </Txt>
      )}
    </Pressable>
  );
}

export function Link({ label, onPress, tone = "accent" }: { label: string; onPress: () => void; tone?: keyof Tokens }) {
  return (
    <Pressable accessibilityRole="link" onPress={onPress} style={ui.link}>
      <Txt tone={tone}>{label}</Txt>
    </Pressable>
  );
}

export function IconButton({ name, label, onPress, active }: { name: IconName; label: string; onPress: () => void; active?: boolean }) {
  const { tokens } = useUi();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        ui.iconButton,
        { borderColor: active ? tokens.accent : tokens.edge, backgroundColor: active || pressed ? tokens.accentWash : tokens.sheet },
      ]}
    >
      <Feather name={name} size={20} color={active ? tokens.accent : tokens.ink2} />
    </Pressable>
  );
}

export function Field({ style, ...rest }: TextInputProps) {
  const { tokens, type } = useUi();
  const { lineHeight: _lineHeight, ...text } = type.body;
  return (
    <TextInput
      accessibilityLabel={rest.placeholder}
      placeholderTextColor={tokens.ink3}
      {...rest}
      style={[ui.field, text, { color: tokens.ink1, backgroundColor: tokens.deep, borderColor: tokens.edge }, style]}
    />
  );
}

/** Wrapping single choice, for lists too long for a segmented track. */
export function Chips<T extends string>({
  options,
  value,
  onChange,
}: {
  options: ReadonlyArray<{ id: T; label: string }>;
  value: T;
  onChange: (next: T) => void;
}) {
  const { tokens } = useUi();
  return (
    <View style={ui.wrap}>
      {options.map((option) => {
        const selected = option.id === value;
        return (
          <Pressable
            key={option.id}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.id)}
            style={[
              ui.chip,
              { borderColor: selected ? tokens.accent : tokens.rule, backgroundColor: selected ? tokens.accentWash : tokens.sheet },
            ]}
          >
            <Txt variant="caption" tone={selected ? "accent" : "ink2"}>
              {option.label}
            </Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

export const ui = StyleSheet.create({
  page: { paddingVertical: SPACE[4], gap: SPACE[3] },
  inset: { paddingHorizontal: SPACE[4] },
  sheet: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth },
  sheetPad: { paddingHorizontal: SPACE[4], paddingVertical: SPACE[3], gap: SPACE[2] },
  button: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACE[4],
    paddingVertical: SPACE[2],
    alignItems: "center",
    justifyContent: "center",
  },
  center: { textAlign: "center" },
  link: { minHeight: 44, justifyContent: "center" },
  iconButton: { width: 44, height: 44, borderWidth: 1, borderRadius: RADIUS.md, alignItems: "center", justifyContent: "center" },
  field: { minHeight: 44, borderWidth: 1, borderRadius: RADIUS.sm, paddingHorizontal: SPACE[3], paddingVertical: SPACE[2] },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: SPACE[2] },
  chip: { minHeight: 44, justifyContent: "center", borderWidth: 1, borderRadius: RADIUS.sm, paddingHorizontal: SPACE[3] },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACE[3] },
  between: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: SPACE[3] },
  flex: { flex: 1 },
});
