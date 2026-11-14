
// Root layout for Expo Router.

import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SettingsProvider, useSettings } from '@/context/SettingsContext';
import { COLORS } from '@/constants/theme';
import { headerOptions } from '@/constants/headerOptions';
import * as haptics from '@/services/haptics';
import { setupWebHead } from '@/utils/webHead';

// Web only: Roboto font + green status bar. No effect on the phone app.
setupWebHead();

function AppStack() {
  const { settings } = useSettings();

  useEffect(() => {
    haptics.setEnabled(settings.hapticsEnabled);
  }, [settings.hapticsEnabled]);

  return (
    <Stack
      key={settings.language}
      screenOptions={{
        ...headerOptions,
        contentStyle: { backgroundColor: COLORS.backgroundSubtle },
      }}
    >
      {/* The tab bar: Home, Timetable, Explore, Settings. It draws its own
          headers, so the stack's header is off for it. */}
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="place/[id]" options={{ title: 'Place' }} />
      <Stack.Screen name="building-rooms" options={{ title: 'Rooms' }} />
      <Stack.Screen name="route-preview" options={{ title: 'Route' }} />
      <Stack.Screen name="walking" options={{ title: 'Walking' }} />
      <Stack.Screen name="arrival" options={{ title: 'Arrival' }} />
      <Stack.Screen name="chat" options={{ title: 'Chat' }} />
      <Stack.Screen
        name="onboarding"
        options={{
          headerShown: false,
          animation: 'fade',
        }}
      />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SettingsProvider>
        <StatusBar style="light" />
        <AppStack />
      </SettingsProvider>
    </SafeAreaProvider>
  );
}


