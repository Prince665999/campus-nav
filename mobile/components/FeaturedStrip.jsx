// The featured strip at the top of Explore. Horizontally scrollable
// cards for the places marked is_landmark.
//
// If a place has a primary photo, it's shown. Otherwise a coloured
// placeholder is shown with the category icon. Same for the grid
// cards — consistent look across both.
//
// `roomCounts` is optional. When provided (a map of place id →
// room count), a card whose building has rooms shows "· N rooms"
// under its category line. The counts arrive a moment after the
// strip renders, so the badge pops in once they're loaded.

import {
  Dimensions,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { PlaceholderTile } from '@/components/PlaceholderTile';
import { t } from '@/i18n';
import { COLORS, FONT_SIZE, SPACING } from '@/constants/theme';
import { CARD_RADIUS, SHADOWS, SHADOW_ROOM } from '@/constants/surfaces';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const CARD_WIDTH = Math.round(SCREEN_WIDTH * 0.72);
const CARD_HEIGHT = 180;

export function FeaturedStrip({ places, onPress, roomCounts }) {
  if (!places || places.length === 0) return null;

  return (
    <View style={styles.container}>
      <Text style={styles.sectionTitle}>{t('explore.featuredTitle')}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        style={styles.scroll}
      >
        {places.map((place) => (
          <FeaturedCard
            key={place.id}
            place={place}
            roomCount={roomCounts?.[place.id]}
            onPress={() => onPress(place)}
          />
        ))}
      </ScrollView>
    </View>
  );
}

function FeaturedCard({ place, onPress, roomCount }) {
  const photo = place.primary_photo_url;
  const showRooms = typeof roomCount === 'number' && roomCount > 0;

  const categoryText = place.category
    ? prettifyCategory(place.category)
    : '';
  const roomText = showRooms ? `${roomCount} rooms` : '';

  // Build the caption line: category, then "· N rooms" if both
  // exist; either one alone if only one exists.
  let caption = '';
  if (categoryText && roomText) {
    caption = `${categoryText} · ${roomText}`;
  } else if (roomText) {
    caption = roomText;
  } else if (categoryText) {
    caption = categoryText;
  }

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={onPress}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={
        showRooms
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
        <Text style={styles.name} numberOfLines={1}>
          {place.name}
        </Text>
        {caption ? (
          <Text
            style={[styles.category, showRooms && styles.roomCount]}
            numberOfLines={1}
          >
            {caption}
          </Text>
        ) : null}
      </View>
    </TouchableOpacity>
  );
}

function prettifyCategory(category) {
  if (!category) return '';
  const value = category.includes('=') ? category.split('=')[1] : category;
  return value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

const styles = StyleSheet.create({
  container: {
    marginTop: SPACING.md,
  },
  // White: this title sits on the green area of the Explore screen.
  sectionTitle: {
    fontSize: FONT_SIZE.small,
    color: '#ffffff',
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    paddingHorizontal: SPACING.md,
    marginBottom: SPACING.sm,
  },
  scroll: {
    flexGrow: 0,
    paddingTop: SHADOW_ROOM.top,
    marginTop: -SHADOW_ROOM.top,
    paddingBottom: SHADOW_ROOM.bottom,
    marginBottom: -SHADOW_ROOM.bottom,
  },
  scrollContent: {
    paddingHorizontal: SPACING.md,
    gap: SPACING.md,
  },
  card: {
    width: CARD_WIDTH,
    height: CARD_HEIGHT + 52,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: CARD_RADIUS,
    overflow: 'hidden',
    boxShadow: SHADOWS.card,
  },
  photo: {
    width: '100%',
    height: CARD_HEIGHT,
    backgroundColor: COLORS.borderSubtle,
  },
  caption: {
    padding: SPACING.sm + 2,
  },
  name: {
    fontSize: FONT_SIZE.body + 1,
    fontWeight: '700',
    color: COLORS.text,
  },
  category: {
    fontSize: FONT_SIZE.small,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  roomCount: {
    color: COLORS.primary,
    fontWeight: '600',
  },
});