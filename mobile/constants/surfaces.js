// Gradients and shadows for the Home and Explore screens.
//
// Both are plain style values, so no extra package is needed. React Native
// calls the gradient property `experimental_backgroundImage`; the browser
// calls it `backgroundImage`. gradient() picks the right one.
//
// Always set a plain backgroundColor next to a gradient: it is what shows
// if a device cannot draw the gradient.

import { Platform } from 'react-native';

export function gradient(css) {
  return Platform.OS === 'web'
    ? { backgroundImage: css }
    : { experimental_backgroundImage: css };
}

export const GRADIENTS = {
  // The screen background: pale green, warm white, pale green.
  page: gradient(
    'linear-gradient(180deg, #e3f1e5 0%, #fafbf6 60%, #e9f4ea 100%)'
  ),
  // The deep green area at the top, with a light and a dark corner.
  hero: gradient(
    [
      'radial-gradient(300px 220px at 100% 0%, rgba(70, 180, 110, 0.42), rgba(70, 180, 110, 0))',
      'radial-gradient(260px 220px at 0% 100%, rgba(2, 50, 20, 0.55), rgba(2, 50, 20, 0))',
      'linear-gradient(160deg, #046c2f 0%, #035a27 55%, #03501f 100%)',
    ].join(', ')
  ),
  // Selected chips and the main green button.
  button: gradient('linear-gradient(180deg, #0a7f3d 0%, #03501f 100%)'),
  // The selected chip on Explore keeps its teal colour.
  intentSelected: gradient('linear-gradient(180deg, #0d9488 0%, #0a6f66 100%)'),
  // Unselected chips.
  chip: gradient('linear-gradient(180deg, #fffefb 0%, #f4faf3 100%)'),
  // The "Scan QR code" button.
  scan: gradient('linear-gradient(180deg, #fffefb 0%, #dcefe2 100%)'),
};

export const SHADOWS = {
  hero: '0px 12px 28px rgba(3, 80, 31, 0.32)',
  card: '0px 2px 4px rgba(18, 32, 26, 0.06), 0px 14px 28px rgba(3, 80, 31, 0.18)',
  chip: '0px 4px 12px rgba(3, 80, 31, 0.14)',
  button:
    '0px 10px 22px rgba(3, 80, 31, 0.4), inset 0px 1px 0px rgba(255, 255, 255, 0.25)',
  // Things that sit on the green area.
  search: '0px 10px 26px rgba(0, 20, 8, 0.35)',
  scan: '0px 8px 18px rgba(0, 20, 8, 0.3)',
  tabBar: '0px -10px 28px rgba(3, 80, 31, 0.16)',
};

export const HERO_RADIUS = 28;
export const CARD_RADIUS = 18;

// A horizontal ScrollView cuts off the shadows of the cards inside it.
// This gives them room, and the negative margin takes the space back so
// nothing on the screen moves.
export const SHADOW_ROOM = { top: 10, bottom: 48 };
