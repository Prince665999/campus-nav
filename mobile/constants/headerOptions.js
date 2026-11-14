
// Header options shared by the root layout and the tab layout, so the
// bar at the top of every screen looks the same.
//
// Phone app: solid green with white text (unchanged).
// Web: white with dark text and a thin line underneath. The browser's own
// top bar is already green there, so the page does not repeat it.

import { Platform } from 'react-native';

import { COLORS } from './theme';

export const headerOptions = {
  headerStyle: {
    backgroundColor: COLORS.barBackground,
    ...(Platform.OS === 'web'
      ? { borderBottomWidth: 1, borderBottomColor: COLORS.border }
      : null),
  },
  headerTintColor: COLORS.barText,
  headerTitleStyle: { fontWeight: '600', color: COLORS.barText },
};
