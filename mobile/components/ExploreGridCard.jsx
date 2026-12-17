// One card in the two-column grid on Explore.
//
// If `roomCount` is provided and > 0, shows a small "· N rooms"
// badge in the caption. That tells the student the building has an
// "Inside this building" section waiting on its detail page.

import {
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { PlaceholderTile } from '@/components/PlaceholderTile';
import { COLORS, FONT_SIZE, SPACING } from '@/constants/theme';
import { CARD_RADIUS, SHADOWS } from '@/constants/surfaces';

export function ExploreGridCard({ place, onPress, roomCount }) {
  const photo = place.primary_photo_url;
  const showRoomCount =
    typeof roomCount === 'number' && roomCount > 0;

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={onPress}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={
        showRoomCount
          ? `${place.name}, ${roomCount} rooms`
          : place.name
      }
    >
      {photo ? (
        <Image
          source={{ uri: photo }}
          style={styles.photo}
          resizeMode="cover"
        />
      ) : (
        <PlaceholderTile
          name={place.name}
          iconKey={place.category_icon_key}
          style={styles.photo}
        />
      )}
      <View style={styles.caption}>
        <Text style={styles.name} numberOfLines={2}>
          {place.name}
        </Text>
        {place.name_sw ? (
          <Text style={styles.nameSw} numberOfLines={1}>
            {place.name_sw}
          </Text>
        ) : null}
        {showRoomCount ? (
          <Text style={styles.roomCount} numberOfLines={1}>
            {roomCount} rooms
          </Text>
        ) : null}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: CARD_RADIUS,
    overflow: 'hidden',
    boxShadow: SHADOWS.card,
  },
  photo: {
    width: '100%',
    height: 110,
    backgroundColor: COLORS.borderSubtle,
  },
  caption: {
    padding: SPACING.sm + 2,
    minHeight: 52,
  },
  name: {
    fontSize: FONT_SIZE.body,
    fontWeight: '600',
    color: COLORS.text,
  },
  nameSw: {
    fontSize: FONT_SIZE.small - 1,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  roomCount: {
    fontSize: FONT_SIZE.small - 1,
    color: COLORS.primary,
    fontWeight: '600',
    marginTop: 4,
  },
});