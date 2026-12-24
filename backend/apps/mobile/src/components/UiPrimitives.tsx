import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { DietaryType } from '@food-platform/shared';

export const COLORS = {
  bg: '#fafaf9',
  surface: '#ffffff',
  surfaceMuted: '#f5f5f4',
  amberBg: '#fffbeb',
  amberBorder: '#fde68a',
  amber: '#d97706',
  amberDark: '#b45309',
  ink: '#1c1917',
  inkMuted: '#57534e',
  inkSubtle: '#78716c',
  border: '#e7e5e4',
  emeraldBg: '#ecfdf5',
  emeraldText: '#047857',
  emeraldBorder: '#a7f3d0',
  roseBg: '#fff1f2',
  roseText: '#be123c',
  roseBorder: '#fecdd3',
  skyBg: '#f0f9ff',
  skyText: '#0369a1',
  skyBorder: '#bae6fd',
};

const DIETARY_COLORS: Record<string, { border: string; dot: string; label: string }> = {
  [DietaryType.VEG]: { border: '#16a34a', dot: '#16a34a', label: 'Veg' },
  [DietaryType.VEGAN]: { border: '#059669', dot: '#059669', label: 'Vegan' },
  [DietaryType.EGG]: { border: '#d97706', dot: '#d97706', label: 'Egg' },
  [DietaryType.NON_VEG]: { border: '#dc2626', dot: '#dc2626', label: 'Non-Veg' },
};

export function DietaryBadge({
  dietaryType,
  showLabel = false,
}: {
  dietaryType: string;
  showLabel?: boolean;
}) {
  const meta = DIETARY_COLORS[dietaryType] || DIETARY_COLORS[DietaryType.VEG];
  return (
    <View style={styles.dietRow}>
      <View style={[styles.dietBox, { borderColor: meta.border }]}>
        <View style={[styles.dietDot, { backgroundColor: meta.dot }]} />
      </View>
      {showLabel ? <Text style={styles.dietLabel}>{meta.label}</Text> : null}
    </View>
  );
}

export type PillTone = 'neutral' | 'amber' | 'emerald' | 'rose' | 'sky';

const PILL_STYLES: Record<PillTone, { bg: string; text: string; border: string }> = {
  neutral: { bg: COLORS.surfaceMuted, text: COLORS.inkMuted, border: COLORS.border },
  amber: { bg: COLORS.amberBg, text: COLORS.amberDark, border: COLORS.amberBorder },
  emerald: { bg: COLORS.emeraldBg, text: COLORS.emeraldText, border: COLORS.emeraldBorder },
  rose: { bg: COLORS.roseBg, text: COLORS.roseText, border: COLORS.roseBorder },
  sky: { bg: COLORS.skyBg, text: COLORS.skyText, border: COLORS.skyBorder },
};

export function StatusPill({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: PillTone;
}) {
  const palette = PILL_STYLES[tone];
  return (
    <View
      style={[
        styles.pill,
        { backgroundColor: palette.bg, borderColor: palette.border },
      ]}
    >
      <Text style={[styles.pillText, { color: palette.text }]}>{label}</Text>
    </View>
  );
}

export function ActionButton({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const isDisabled = disabled || loading;
  const variantStyle =
    variant === 'primary'
      ? styles.btnPrimary
      : variant === 'danger'
        ? styles.btnDanger
        : variant === 'ghost'
          ? styles.btnGhost
          : styles.btnSecondary;
  const textStyle =
    variant === 'primary' || variant === 'danger'
      ? styles.btnTextLight
      : styles.btnTextDark;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.btnBase,
        variantStyle,
        isDisabled && styles.btnDisabled,
        pressed && !isDisabled && styles.btnPressed,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={variant === 'primary' || variant === 'danger' ? '#ffffff' : COLORS.ink}
        />
      ) : (
        <Text style={[styles.btnTextBase, textStyle]}>{label}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  dietRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dietBox: {
    width: 16,
    height: 16,
    borderRadius: 4,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
  },
  dietDot: {
    width: 7,
    height: 7,
    borderRadius: 99,
  },
  dietLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.inkMuted,
  },
  pill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
    alignSelf: 'flex-start',
  },
  pillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  btnBase: {
    minHeight: 44,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnPrimary: {
    backgroundColor: COLORS.amber,
  },
  btnSecondary: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  btnDanger: {
    backgroundColor: '#e11d48',
  },
  btnGhost: {
    backgroundColor: 'transparent',
  },
  btnDisabled: {
    opacity: 0.45,
  },
  btnPressed: {
    opacity: 0.85,
  },
  btnTextBase: {
    fontSize: 14,
    fontWeight: '700',
  },
  btnTextLight: {
    color: '#ffffff',
  },
  btnTextDark: {
    color: COLORS.ink,
  },
});
