// A horizontal row of intent chips for Explore. Tapping one filters
// the grid by that intent. Tapping the active one clears it.
//
// `counts` is optional. When provided (from /api/places/tags), any
// intent whose count is zero is hidden. When null, every chip is
// shown — better to show a chip that might be empty than to hide
// chips we can't count.

import { ScrollView, StyleSheet, Text, TouchableOpacity } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';

import { INTENTS } from '@/constants/intents';
import { ICONS } from '@/constants/icons';
import { t } from '@/i18n';
import { COLORS, RADIUS, SPACING, TOUCH } from '@/constants/theme';
import { GRADIENTS, SHADOWS, SHADOW_ROOM } from '@/constants/surfaces';

export function IntentChips({ selected, onSelect, counts = null }) {
  const visible = INTENTS.filter((intent) => {
    if (counts == null) return true;
    const n = counts[intent.key];
    return typeof n === 'number' && n > 0;
  });

  if (visible.length === 0) {
    return null;
  }

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.scrollContent}
      style={styles.scroll}
    >
      {visible.map((intent) => {
        const isSelected = selected === intent.key;
        return (
          <TouchableOpacity
            key={intent.key}
            style={[styles.chip, isSelected && styles.chipSelected]}
            onPress={() => onSelect(isSelected ? null : intent.key)}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected }}
            accessibilityLabel={t(intent.labelKey)}
          >
            <MaterialIcons
              name={ICONS[intent.iconKey] || ICONS.place}
              size={16}
              color={isSelected ? '#ffffff' : COLORS.textMuted}
              style={styles.icon}
            />
            <Text
              style={[styles.label, isSelected && styles.labelSelected]}
              numberOfLines={1}
            >
              {t(intent.labelKey)}
            </Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    // See SHADOW_ROOM: space for the chips' shadows, taken back by the margins.
    paddingTop: SHADOW_ROOM.top,
    marginTop: SPACING.xs - SHADOW_ROOM.top,
    paddingBottom: SHADOW_ROOM.bottom,
    marginBottom: SPACING.sm - SHADOW_ROOM.bottom,
    flexGrow: 0,
  },
  scrollContent: {
    paddingHorizontal: SPACING.md,
    gap: SPACING.sm,
    alignItems: 'center',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: 'transparent',
    ...GRADIENTS.chip,
    boxShadow: SHADOWS.chip,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 12,
    height: TOUCH.minHeight,
    gap: 6,
  },
  chipSelected: {
    backgroundColor: '#0d9488',
    borderColor: '#0d9488',
    ...GRADIENTS.intentSelected,
    boxShadow: SHADOWS.button,
  },
  icon: { marginTop: 1 },
  label: {
    fontSize: 14,
    color: COLORS.text,
    fontWeight: '500',
  },
  labelSelected: { color: '#ffffff' },
});