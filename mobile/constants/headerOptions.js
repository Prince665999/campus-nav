// Header options shared by the root layout and the tab layout, so the
// bar at the top of every screen looks the same on the phone and the web.
//
// The bar itself is see-through, with white text. The green behind it is
// drawn by the screen: see components/GreenScreen.jsx. Every screen with a
// top bar must therefore draw that green area, or the title is invisible.

import { COLORS } from './theme';

export const headerOptions = {
  headerTransparent: true,
  headerShadowVisible: false,
  headerStyle: { backgroundColor: 'transparent' },
  headerTintColor: COLORS.barText,
  headerTitleStyle: { fontWeight: '600', color: COLORS.barText },
};
