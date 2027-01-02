import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useI18n } from "../lib/i18n";
import { useMobileTheme } from "../lib/theme";
import { RADIUS, SPACE, typeFor } from "../theme/tokens";

interface Props<T extends string> {
  options: Array<{ id: T; label: string }>;
  value: T;
  onChange: (next: T) => void;
}

/** One track, one raised segment for the current choice. */
export default function Segmented<T extends string>({ options, value, onChange }: Props<T>) {
  const { tokens } = useMobileTheme();
  const { languageCode } = useI18n();
  const type = typeFor(languageCode);
  return (
    <View style={[styles.track, { backgroundColor: tokens.raised }]}>
      {options.map((option) => {
        const active = option.id === value;
        return (
          <Pressable
            key={option.id}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(option.id)}
            style={[styles.segment, active && { backgroundColor: tokens.sheet }]}
          >
            <Text style={[type.caption, { color: active ? tokens.ink1 : tokens.ink2 }]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: "row", borderRadius: RADIUS.md, padding: SPACE[1], gap: SPACE[1] },
  segment: { flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: RADIUS.sm },
});
