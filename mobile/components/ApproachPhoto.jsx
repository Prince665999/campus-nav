// A floating card that appears at the bottom of the walking screen
// when the student is close to the destination.

import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { t } from '@/i18n';
import { COLORS, FONT_SIZE, SPACING } from '@/constants/theme';
import { CARD } from '@/constants/surfaces';

export function ApproachPhoto({ photo, destinationName, onDismiss }) {
  if (!photo) return null;

  return (
    <View style={styles.wrapper}>
      <TouchableOpacity
        style={styles.dismiss}
        onPress={onDismiss}
        accessibilityRole="button"
        accessibilityLabel={t('common.close')}
      >
        <Text style={styles.dismissText}>✕</Text>
      </TouchableOpacity>

      <Image
        source={{ uri: photo.url_card }}
        style={styles.image}
        resizeMode="cover"
      />

      <View style={styles.caption}>
        <Text style={styles.captionText} numberOfLines={1}>
          {t('walking.approaching', { name: destinationName })}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    ...CARD,
    position: 'absolute',
    left: SPACING.md,
    right: SPACING.md,
    bottom: 200,
    overflow: 'hidden',
  },
  dismiss: {
    position: 'absolute',
    top: 8,
    right: 8,
    zIndex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dismissText: { color: '#ffffff', fontSize: 14, fontWeight: '600' },
  image: {
    width: '100%',
    height: 140,
    backgroundColor: COLORS.borderSubtle,
  },
  caption: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  captionText: {
    fontSize: FONT_SIZE.small,
    color: COLORS.textMuted,
  },
});