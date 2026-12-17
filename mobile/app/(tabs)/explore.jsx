// Explore screen.
//
// A visual browse of the whole campus. Featured places (landmarks)
// up top, intent chips below, then a photo grid of buildings and
// outdoor places.
//
// The grid deliberately excludes indoor rooms and doors: they have
// no photos, and they're reachable through the building they're in.
// Tapping a building opens its place-detail, which has a "See all
// rooms" button leading to a dedicated rooms screen.

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router, Stack } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';

import { IntentChips } from '@/components/IntentChips';
import { FeaturedStrip } from '@/components/FeaturedStrip';
import { ExploreGridCard } from '@/components/ExploreGridCard';
import { listBuildings, listPlaces, getPlaceTags } from '@/services/api';
import { t } from '@/i18n';
import { COLORS, FONT_SIZE, SPACING } from '@/constants/theme';
import { GRADIENTS, HERO_RADIUS, SHADOWS } from '@/constants/surfaces';

const FEATURED_LIMIT = 5;

// How far the green area reaches below the top bar: behind the top half of
// the featured cards, or just past the bar when they are not shown.
const HERO_WITH_FEATURED = 156;
const HERO_WITHOUT_FEATURED = 12;

export default function ExploreScreen() {
  // On the phone the top bar is see-through and the green area runs behind
  // it, so the content starts below the bar. On the web the bar is solid.
  const headerHeight = useHeaderHeight();
  const topInset = Platform.OS === 'web' ? 0 : headerHeight;

  const [intent, setIntent] = useState(null);
  const [intentCounts, setIntentCounts] = useState(null);

  const [featured, setFeatured] = useState([]);
  const [places, setPlaces] = useState([]);
  const [roomCounts, setRoomCounts] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Load featured places, room counts, and intent counts once.
  // These don't change with the intent filter.
  useEffect(() => {
    let cancelled = false;

    listPlaces({ kind: 'outdoor', limit: 2000 })
      .then((data) => {
        if (cancelled) return;
        const landmarks = data.filter((p) => p.is_landmark);
        setFeatured(landmarks.slice(0, FEATURED_LIMIT));
      })
      .catch(() => {
        if (!cancelled) setFeatured([]);
      });

    listBuildings()
      .then((buildings) => {
        if (cancelled) return;
        const counts = {};
        for (const b of buildings) {
          counts[b.id] = b.room_count;
        }
        setRoomCounts(counts);
      })
      .catch(() => {
        if (!cancelled) setRoomCounts({});
      });

    getPlaceTags()
      .then((tags) => {
        if (!cancelled) setIntentCounts(tags.intents || {});
      })
      .catch(() => {
        if (!cancelled) setIntentCounts(null);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Load the grid whenever the intent filter changes.
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    listPlaces({
      kind: 'outdoor',
      intent: intent || undefined,
      limit: 2000,
    })
      .then((data) => {
        if (!cancelled) setPlaces(data);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || t('common.error'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [intent]);

  const openPlace = useCallback((place) => {
    router.push(`/place/${place.id}`);
  }, []);

  const chooseIntent = useCallback((next) => {
    setIntent(next);
  }, []);

  // Convert the flat list of places into rows of 2 for the grid.
  const gridRows = useMemo(() => {
    const rows = [];
    for (let i = 0; i < places.length; i += 2) {
      rows.push(places.slice(i, i + 2));
    }
    return rows;
  }, [places]);

  const hasActiveFilter = intent !== null;
  const showFeatured = !hasActiveFilter && featured.length > 0;
  const heroHeight =
    topInset + (showFeatured ? HERO_WITH_FEATURED : HERO_WITHOUT_FEATURED);

  return (
    <>
      <Stack.Screen options={{ title: t('explore.title') }} />
      <View style={[styles.container, { paddingTop: topInset }]}>
        {showFeatured || topInset > 0 ? (
          <View style={[styles.hero, { height: heroHeight }]} />
        ) : null}

        {showFeatured ? (
          <FeaturedStrip
            places={featured}
            onPress={openPlace}
            roomCounts={roomCounts}
          />
        ) : null}

        <View
          style={[
            styles.chipsWrapper,
            !showFeatured && styles.chipsWrapperBelowHero,
          ]}
        >
          <IntentChips
            selected={intent}
            onSelect={chooseIntent}
            counts={intentCounts}
          />
        </View>

        {error ? (
          <View style={styles.state}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : loading && places.length === 0 ? (
          <View style={styles.state}>
            <ActivityIndicator color={COLORS.textMuted} />
          </View>
        ) : places.length === 0 ? (
          <View style={styles.state}>
            <Text style={styles.emptyText}>{t('common.noResults')}</Text>
          </View>
        ) : (
          <FlatList
            data={gridRows}
            keyExtractor={(row, i) => `row-${i}`}
            renderItem={({ item: row }) => (
              <View style={styles.gridRow}>
                {row.map((place) => (
                  <ExploreGridCard
                    key={place.id}
                    place={place}
                    roomCount={roomCounts[place.id]}
                    onPress={() => openPlace(place)}
                  />
                ))}
                {row.length === 1 ? <View style={styles.gridFiller} /> : null}
              </View>
            )}
            contentContainerStyle={styles.listContent}
          />
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.backgroundSubtle,
    ...GRADIENTS.page,
  },
  hero: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    borderBottomLeftRadius: HERO_RADIUS,
    borderBottomRightRadius: HERO_RADIUS,
    backgroundColor: COLORS.primaryDark,
    ...GRADIENTS.hero,
    boxShadow: SHADOWS.hero,
  },
  chipsWrapper: { marginTop: SPACING.sm, paddingBottom: SPACING.sm },
  chipsWrapperBelowHero: { marginTop: HERO_WITHOUT_FEATURED + SPACING.md },
  gridRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    marginBottom: SPACING.sm,
  },
  gridFiller: { flex: 1 },
  listContent: { paddingTop: SPACING.md, paddingBottom: SPACING.xl },
  state: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  errorText: {
    color: COLORS.danger,
    fontSize: FONT_SIZE.body,
    textAlign: 'center',
  },
  emptyText: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.body,
    textAlign: 'center',
  },
});

