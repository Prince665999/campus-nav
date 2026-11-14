// Web-only page setup. Does nothing on Android / iOS.
//
// What it fixes on the web version:
//
// 1. FONT. react-native-web draws every <Text> in the "System" font, which
//    means Segoe UI on Windows, San Francisco on Mac and Roboto on Android.
//    On the phone app you always see Roboto, so the web looked bigger and
//    different. We load Roboto and use it everywhere on the web so both
//    look the same. Icon fonts are left alone.
//
// 2. STATUS BAR. The green header can reach up into the phone's status bar
//    (the strip with the clock and battery):
//      - Android Chrome: the theme-color tag paints the browser's top bar
//        green. When the site is installed ("Add to Home screen") the
//        manifest's theme_color does the same to the status bar.
//      - iPhone: viewport-fit=cover + a translucent status bar let the
//        page draw under it. The header pads itself below the clock with
//        the safe-area inset (react-native-safe-area-context reads it).
//
// It works by editing <head> when the app starts, so it also works with
// output "single" where there is no custom HTML file.

import { Platform } from 'react-native';

import { COLORS } from '@/constants/theme';

const FONT_STACK = "Roboto, 'Helvetica Neue', Arial, sans-serif";
const ROBOTO_CSS =
  'https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;700&display=swap';

function setMeta(name, content) {
  let el = document.head.querySelector(`meta[name="${name}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute('name', name);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function setLink(rel, href, extra = {}) {
  const selector = `link[rel="${rel}"][href="${href}"]`;
  if (document.head.querySelector(selector)) return;
  const el = document.createElement('link');
  el.setAttribute('rel', rel);
  el.setAttribute('href', href);
  Object.entries(extra).forEach(([k, v]) => el.setAttribute(k, v));
  document.head.appendChild(el);
}

export function setupWebHead() {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  if (document.documentElement.getAttribute('data-campus-head')) return;
  document.documentElement.setAttribute('data-campus-head', '1');

  // ---- status bar colour + full-screen drawing -------------------------
  setMeta(
    'viewport',
    'width=device-width, initial-scale=1, viewport-fit=cover'
  );
  setMeta('theme-color', COLORS.headerBackground);
  setMeta('mobile-web-app-capable', 'yes');
  setMeta('apple-mobile-web-app-capable', 'yes');
  setMeta('apple-mobile-web-app-status-bar-style', 'black-translucent');
  setMeta('apple-mobile-web-app-title', 'Campus Nav');
  setLink('manifest', '/manifest.json');
  setLink('apple-touch-icon', '/icon-192.png');

  // ---- font ------------------------------------------------------------
  setLink('preconnect', 'https://fonts.googleapis.com');
  setLink('preconnect', 'https://fonts.gstatic.com', { crossorigin: '' });
  setLink('stylesheet', ROBOTO_CSS);

  const style = document.createElement('style');
  style.setAttribute('data-campus-style', '1');
  // `*:not([style*="font-family"])` skips the icon glyphs, which set their
  // own font inline. The selector is more specific than react-native-web's
  // single-class rules, so no !important is needed.
  style.textContent = `
    html, body {
      font-family: ${FONT_STACK};
      background-color: ${COLORS.backgroundSubtle};
      -webkit-text-size-adjust: 100%;
      text-size-adjust: 100%;
      -webkit-font-smoothing: antialiased;
      -moz-osx-font-smoothing: grayscale;
    }
    body *:not([style*="font-family"]) {
      font-family: ${FONT_STACK};
    }
  `;
  document.head.appendChild(style);
}