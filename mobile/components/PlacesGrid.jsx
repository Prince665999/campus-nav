
// The "Places" section on the Home screen: a small two-column grid like
// the one on Explore, followed by a green "Explore all places" button.
//
// Each card shows the photo (or a coloured tile with the category icon),
// the name, and below it the public description cut to two lines. When a
// place has no description yet, its category is shown instead.
//
// The button is always shown, so the student can reach Explore from here
// even when no places could be loaded.

import {
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';

import { ICONS } from '@/constants/icons';
import { t } from '@/i18n';
import { COLORS, FONT_SIZE, RADIUS, SPACING } from '@/constants/theme';

// Same palette as the Explore cards, so a place keeps its colour.
const PLACEHOLDER_COLORS = [
  '#dbeafe',
  '#e0f2fe',
  '#dcfce7',
  '#fef9c3',
  '#fee2e2',
  '#fae8ff',
  '#fce7f3',
  '#e0e7ff',
];

function colorForName(name) {
  let hash = 0;
  for (let i = 0; i < (name || '').length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return PLACEHOLDER_COLORS[Math.abs(hash) % PLACEHOLDER_COLORS.length];
}

function prettifyCategory(category) {
  if (!category) return '';
  const value = category.includes('=') ? category.split('=')[1] : category;
  return value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function PlacesGrid({ places, onPressPlace, onExploreAll }) {
  const list = places || [];

  // Rows of two, like the Explore grid.
  const rows = [];
  for (let i = 0; i < list.length; i += 2) {
    rows.push(list.slice(i, i + 2));
  }

  return (
    <View style={styles.container}>
      {list.length > 0 ? (
        <>
          <Text style={styles.sectionTitle}>{t('home.placesTitle')}</Text>
          {rows.map((row, i) => (
            <View key={`row-${i}`} style={styles.row}>
              {row.map((place) => (
                <PlaceTile
                  key={place.id}
                  place={place}
                  onPress={() => onPressPlace(place)}
                />
              ))}
              {row.length === 1 ? <View style={styles.filler} /> : null}
            </View>
          ))}
        </>
      ) : null}

      <TouchableOpacity
        style={styles.exploreAll}
        onPress={onExploreAll}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel={t('home.exploreAllPlaces')}
      >
        <Text style={styles.exploreAllText}>{t('home.exploreAllPlaces')}</Text>
        <MaterialIcons name="arrow-forward" size={18} color="#ffffff" />
      </TouchableOpacity>
    </View>
  );
}

function PlaceTile({ place, onPress }) {
  const photo = place.primary_photo_url;
  const description = place.description_preview;
  const category = prettifyCategory(place.category);

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={onPress}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={place.name}
    >
      {photo ? (
        <Image source={{ uri: photo }} style={styles.photo} resizeMode="cover" />
      ) : (
        <View
          style={[
            styles.photo,
            styles.placeholder,
            { backgroundColor: colorForName(place.name) },
          ]}
        >
          <MaterialIcons
            name={ICONS[place.category_icon_key] || ICONS.place}
            size={32}
            color={COLORS.textMuted}
          />
        </View>
      )}
      <View style={styles.caption}>
        <Text style={styles.name} numberOfLines={2}>
          {place.name}
        </Text>
        {description ? (
          <Text style={styles.description} numberOfLines={2}>
            {description}
          </Text>
        ) : category ? (
          <Text style={styles.category} numberOfLines={1}>
            {category}
          </Text>
        ) : null}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: SPACING.md,
    paddingBottom: SPACING.lg,
  },
  sectionTitle: {
    fontSize: FONT_SIZE.small,
    color: COLORS.textMuted,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    paddingHorizontal: SPACING.md,
    marginBottom: SPACING.sm,
  },
  row: {
    flexDirection: 'row',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    marginBottom: SPACING.sm,
  },
  filler: { flex: 1 },
  card: {
    flex: 1,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    overflow: 'hidden',
  },
  photo: {
    width: '100%',
    height: 110,
    backgroundColor: COLORS.borderSubtle,
  },
  placeholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  caption: {
    padding: SPACING.sm + 2,
    // Same height for every card in the grid, with or without a description.
    minHeight: 76,
  },
  name: {
    fontSize: FONT_SIZE.body,
    fontWeight: '600',
    color: COLORS.text,
  },
  description: {
    fontSize: FONT_SIZE.small - 1,
    color: COLORS.textMuted,
    marginTop: 3,
    lineHeight: 17,
  },
  category: {
    fontSize: FONT_SIZE.small - 1,
    color: COLORS.textMuted,
    marginTop: 3,
  },
  exploreAll: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
    backgroundColor: COLORS.primary,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm + 4,
    borderRadius: RADIUS.pill,
  },
  exploreAllText: {
    color: '#ffffff',
    fontSize: FONT_SIZE.body,
    fontWeight: '600',
  },
});
