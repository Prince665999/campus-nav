// Shown when a route in the app doesn't match any screen.

import { Link, Stack } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { GreenScreen } from '@/components/GreenScreen';
import { COLORS } from '@/constants/theme';

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: 'Oops' }} />
      <GreenScreen>
        <View style={styles.container}>
          <Text style={styles.title}>{"This screen doesn't exist."}</Text>
          <Link href="/" style={styles.link}>
            <Text style={styles.linkText}>Go to the home screen</Text>
          </Link>
        </View>
      </GreenScreen>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    color: COLORS.text,
  },
  link: {
    marginTop: 16,
    paddingVertical: 12,
  },
  linkText: {
    color: COLORS.primary,
    fontSize: 16,
  },
});