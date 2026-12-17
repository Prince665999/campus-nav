// Compact summary of a route: distance, estimated time, from/to.

import { StyleSheet, Text, View } from 'react-native';

import { CARD } from '@/constants/surfaces';
import { COLORS, SPACING } from '@/constants/theme';
import { formatDistance, formatDuration } from '@/utils/format';

export function RouteSummary({ fromName, toName, distanceM, durationSeconds }) {
  return (
    <View style={styles.container}>
      <Text style={styles.fromTo} numberOfLines={2}>
        {fromName} → {toName}
      </Text>
      <Text style={styles.meta}>
        {formatDistance(distanceM)} · {formatDuration(durationSeconds)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...CARD,
    padding: 20,
    marginHorizontal: SPACING.md,
    marginBottom: SPACING.md,
  },
  fromTo: { fontSize: 17, fontWeight: '600', color: COLORS.text },
  meta: { fontSize: 14, color: COLORS.textMuted, marginTop: 6 },
});