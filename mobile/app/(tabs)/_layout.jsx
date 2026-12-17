
// The bottom tab bar: Home, Timetable, Explore, Settings.
//
// This folder, "(tabs)", is an Expo Router group. The brackets mean it
// does not appear in the address, so the screens keep their old paths
// (/, /timetable, /explore, /settings) and every existing
// router.push('/explore') and deep link still works.
//
// Screens that should cover the whole display, with no tab bar (place,
// route preview, walking, arrival, chat, QR scan, onboarding), stay in the
// root layout, one level above this one.

import { Platform } from 'react-native';
import { Tabs } from 'expo-router/js-tabs';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { COLORS, FONT_SIZE } from '@/constants/theme';
import { BAR_RADIUS, SHADOWS } from '@/constants/surfaces';
import { ICONS } from '@/constants/icons';
import { headerOptions } from '@/constants/headerOptions';
import { t } from '@/i18n';

function tabIcon(name) {
  // eslint-disable-next-line react/display-name
  return ({ color, size }) => (
    <MaterialIcons name={name} size={size} color={color} />
  );
}

export default function TabsLayout() {
  const insets = useSafeAreaInsets();

  // On the phone app the tab bar grows by itself to make room for the
  // system gesture bar. In a browser there is no such space, so the
  // labels were cut off at the bottom. Give the web bar an explicit
  // height with room for the labels (plus the home-indicator space on an
  // installed iPhone web app).
  const webTabBar =
    Platform.OS === 'web'
      ? {
          height: 68 + insets.bottom,
          paddingTop: 6,
          paddingBottom: 8 + insets.bottom,
        }
      : null;

  return (
    <Tabs
      screenOptions={{
        // Same see-through header as the other screens.
        ...headerOptions,
        sceneStyle: { backgroundColor: COLORS.backgroundSubtle },

        tabBarActiveTintColor: COLORS.primary,
        tabBarInactiveTintColor: COLORS.textMuted,
        tabBarStyle: {
          backgroundColor: COLORS.background,
          borderTopColor: 'transparent',
          ...webTabBar,
          // Rounded top corners, floating over the page.
          marginTop: -BAR_RADIUS,
          borderTopLeftRadius: BAR_RADIUS,
          borderTopRightRadius: BAR_RADIUS,
          boxShadow: SHADOWS.tabBar,
        },
        tabBarLabelStyle: { fontSize: FONT_SIZE.small, fontWeight: '600' },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Campus Navigation',
          tabBarLabel: t('tabs.home'),
          tabBarIcon: tabIcon(ICONS.home),
        }}
      />
      <Tabs.Screen
        name="timetable"
        options={{
          title: t('timetable.title'),
          tabBarLabel: t('timetable.title'),
          tabBarIcon: tabIcon('calendar-today'),
        }}
      />
      <Tabs.Screen
        name="explore"
        options={{
          title: t('explore.title'),
          tabBarLabel: t('explore.title'),
          tabBarIcon: tabIcon(ICONS.compass),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: t('settings.title'),
          tabBarLabel: t('settings.title'),
          tabBarIcon: tabIcon(ICONS.settings),
        }}
      />
    </Tabs>
  );
}
