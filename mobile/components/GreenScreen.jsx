// The frame every screen with a top bar sits in: the pale page background
// and the green area behind the see-through top bar, as on Home and
// Explore (those two draw their own, taller green area).
//
// Normal: the green area has rounded bottom corners and reaches
// HERO_OVERHANG below the bar, over the top of the content. Start the
// content with CONTENT_TOP so it clears the green area; scrolling content
// then slides underneath it.
//
// `flat`: straight bottom edge, level with the bar. For screens with a map
// or the camera right below it.

import { StyleSheet, View } from 'react-native';
import { useHeaderHeight } from 'expo-router/react-navigation';

import { GRADIENTS, HERO_RADIUS, SHADOWS } from '@/constants/surfaces';
import { COLORS, SPACING } from '@/constants/theme';

const HERO_OVERHANG = 12;

// Space above the first item on a normal (not flat) screen.
export const CONTENT_TOP = HERO_OVERHANG + SPACING.md;

export function GreenScreen({ flat = false, children }) {
  const headerHeight = useHeaderHeight();

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.hero,
          !flat && styles.heroRounded,
          { height: headerHeight + (flat ? 0 : HERO_OVERHANG) },
        ]}
      />
      <View style={[styles.content, { marginTop: headerHeight }]}>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.backgroundSubtle,
    ...GRADIENTS.page,
  },
  hero: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    // Above the content, so its shadow falls on what scrolls below it.
    zIndex: 1,
    pointerEvents: 'none',
    backgroundColor: COLORS.primaryDark,
    ...GRADIENTS.hero,
    boxShadow: SHADOWS.hero,
  },
  heroRounded: {
    borderBottomLeftRadius: HERO_RADIUS,
    borderBottomRightRadius: HERO_RADIUS,
  },
  content: { flex: 1 },
});
