// The location pin on the destination of the indoor map. It grows and
// shrinks, with a ring spreading on the floor under its tip, so the
// destination is easy to spot. With "Reduce motion" on it stays still.
//
// Put it in a MarkerView with anchor { x: 0.5, y: 1 }: the bottom of this
// view is the tip of the pin.

import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';

import { useAccessibility } from '@/hooks/useAccessibility';

const PIN_COLOR = '#dc2626'; // the same red as the destination dot
const PIN_SIZE = 40;
const PULSE_MS = 700; // grow, then shrink: one beat takes twice this

export function PulsingPin() {
  const { reduceMotion } = useAccessibility();
  const [beat] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (reduceMotion) {
      beat.setValue(0.5);
      return undefined;
    }
    const useNativeDriver = Platform.OS !== 'web';
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(beat, {
          toValue: 1,
          duration: PULSE_MS,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver,
        }),
        Animated.timing(beat, {
          toValue: 0,
          duration: PULSE_MS,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [beat, reduceMotion]);

  const pinScale = beat.interpolate({
    inputRange: [0, 1],
    outputRange: [0.82, 1.12],
  });
  const ringScale = beat.interpolate({
    inputRange: [0, 1],
    outputRange: [0.6, 2.6],
  });
  const ringOpacity = beat.interpolate({
    inputRange: [0, 1],
    outputRange: [0.55, 0],
  });

  return (
    <View
      style={styles.container}
      pointerEvents="none"
      accessibilityLabel="Destination"
    >
      {reduceMotion ? null : (
        <Animated.View
          style={[
            styles.ring,
            { opacity: ringOpacity, transform: [{ scale: ringScale }] },
          ]}
        />
      )}
      <Animated.View
        style={[styles.pin, { transform: [{ scale: pinScale }] }]}
      >
        <MaterialIcons name="place" size={PIN_SIZE} color={PIN_COLOR} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: PIN_SIZE + 12,
    height: PIN_SIZE + 4,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  // Spreads out on the floor, centred on the tip of the pin.
  ring: {
    position: 'absolute',
    bottom: 0,
    width: 18,
    height: 9,
    borderRadius: 9,
    backgroundColor: PIN_COLOR,
  },
  // Grows from its tip, so the tip stays on the destination.
  pin: {
    transformOrigin: 'bottom',
    // The icon has a little space under the tip; pull it down onto the point.
    marginBottom: -3,
  },
});
