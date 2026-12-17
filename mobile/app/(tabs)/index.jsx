
// Home screen.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { MaterialIcons } from '@expo/vector-icons';

import { SearchBar } from '@/components/SearchBar';
import { PlaceCard } from '@/components/PlaceCard';
import { CategoryChips } from '@/components/CategoryChips';
import { RecentStrip } from '@/components/RecentStrip';
import { PlacesGrid } from '@/components/PlacesGrid';
import { NextClassBanner } from '@/components/NextClassBanner';
import { FromChip } from '@/components/FromChip';
import { StartingPointSheet } from '@/components/StartingPointSheet';
import { AreYouInsideSheet } from '@/components/AreYouInsideSheet';
import { DoorPickerSheet } from '@/components/DoorPickerSheet';
import { useDebounce } from '@/hooks/useDebounce';
import { useSettings } from '@/context/SettingsContext';
import { useStartingPoint } from '@/hooks/useStartingPoint';
import { setRouteRequest } from '@/services/routeRequest';
import { clearStart } from '@/services/startStore';
import {
  extractDestination,
  getPlaceTags,
  listPlaces,
  listRecents,
  listFavorites,
} from '@/services/api';
import { getWeek } from '@/services/timetable';
import { pickHomePlaces } from '@/utils/homePlaces';
import { t } from '@/i18n';
import { SEARCH_DEBOUNCE_MS, SEARCH_RESULT_LIMIT } from '@/constants/config';
import { COLORS, FONT_SIZE, SPACING, TOUCH } from '@/constants/theme';
import { GRADIENTS, HERO_RADIUS, SHADOWS } from '@/constants/surfaces';

const BANNER_WINDOW_S = 30 * 60;
const BANNER_TICK_MS = 60 * 1000;

export default function HomeScreen() {
  const { settings, loaded } = useSettings();
  // On the phone the top bar is see-through and the green area runs behind
  // it, so the content starts below the bar. On the web the bar is solid.
  const headerHeight = useHeaderHeight();
  const topInset = Platform.OS === 'web' ? 0 : headerHeight;

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState(null);
  const [categoryCounts, setCategoryCounts] = useState(null);
  const [results, setResults] = useState([]);
  const [homePlaces, setHomePlaces] = useState([]);
  const [recents, setRecents] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const [weekEntries, setWeekEntries] = useState([]);
  const [nextClass, setNextClass] = useState(null);
  const [, setTick] = useState(0);

  const [startSheetOpen, setStartSheetOpen] = useState(false);
  const [startSheetMode, setStartSheetMode] = useState('choose');
  const [doorPickerOpen, setDoorPickerOpen] = useState(false);
  const [pendingDestination, setPendingDestination] = useState(null);

  const navigatingRef = useRef(false);

  const {
    state: startState,
    start,
    nearbyPlaces,
    suspiciousBuilding,
    resolveStart,
    choosePlace,
    confirmOutside,
    loadOutdoorPlaces,
    forgetStart,
    reset: resetStart,
  } = useStartingPoint();

  const debouncedQuery = useDebounce(query, SEARCH_DEBOUNCE_MS);
  const isSearching = debouncedQuery.length > 0 || category !== null;

  useEffect(() => {
    if (loaded && !settings.hasSeenOnboarding) {
      router.replace('/onboarding');
    }
  }, [loaded, settings.hasSeenOnboarding]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      listRecents({ limit: 10 }).catch(() => []),
      listFavorites().catch(() => []),
    ]).then(([r, f]) => {
      if (!cancelled) {
        setRecents(r);
        setFavorites(f);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    getPlaceTags()
      .then((tags) => {
        if (!cancelled) setCategoryCounts(tags.categories || {});
      })
      .catch(() => {
        if (!cancelled) setCategoryCounts(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const programYearId = settings.programYearId;
    if (!programYearId) {
      setWeekEntries([]);
      setNextClass(null);
      return;
    }
    let cancelled = false;
    getWeek(programYearId)
      .then((data) => {
        if (!cancelled) setWeekEntries(data.entries || []);
      })
      .catch(() => {
        if (!cancelled) setWeekEntries([]);
      });
    return () => {
      cancelled = true;
    };
  }, [settings.programYearId]);

  useEffect(() => {
    function computeNext() {
      if (!weekEntries.length) {
        setNextClass(null);
        return;
      }
      const now = new Date();
      const todayDow = (now.getDay() + 6) % 7;
      let bestEntry = null;
      let bestDelta = null;

      for (const entry of weekEntries) {
        const daysAhead = (entry.day_of_week - todayDow + 7) % 7;
        const [hh, mm] = entry.start_time.split(':').map(Number);
        const startTime = new Date(now);
        startTime.setDate(startTime.getDate() + daysAhead);
        startTime.setHours(hh, mm, 0, 0);
        const deltaSec = (startTime - now) / 1000;
        if (deltaSec < 0) continue;
        if (deltaSec > BANNER_WINDOW_S) continue;
        if (bestDelta === null || deltaSec < bestDelta) {
          bestDelta = deltaSec;
          bestEntry = entry;
        }
      }

      if (bestEntry) {
        setNextClass({ entry: bestEntry, startsInSeconds: bestDelta });
      } else {
        setNextClass(null);
      }
    }
    computeNext();
    const id = setInterval(() => {
      computeNext();
      setTick((n) => n + 1);
    }, BANNER_TICK_MS);
    return () => clearInterval(id);
  }, [weekEntries]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const places = await listPlaces({
          q: debouncedQuery || undefined,
          category: category || undefined,
          limit: SEARCH_RESULT_LIMIT,
        });
        if (!cancelled) setResults(places);
      } catch (err) {
        if (!cancelled) setError(err.message || t('common.error'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [debouncedQuery, category]);

  // The "Places" grid on the home screen: the landmarks first (like the
  // featured strip on Explore), topped up to 6 with other places. Loaded
  // once. If it fails the grid is hidden and only the button shows.
  useEffect(() => {
    let cancelled = false;
    listPlaces({ kind: 'outdoor', limit: 2000 })
      .then((data) => {
        if (cancelled) return;
        setHomePlaces(pickHomePlaces(data));
      })
      .catch(() => {
        if (!cancelled) setHomePlaces([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const openPlace = useCallback((place) => {
    const id = place?.id ?? place?.place_id;
    if (id == null) return;
    router.push(`/place/${id}`);
  }, []);

  const openExplore = useCallback(() => {
    router.push('/explore');
  }, []);

  const openTimetable = useCallback(() => {
    router.push('/timetable');
  }, []);

  // Perform a route from a resolved start to a destination.
  //
  // placeId is checked FIRST. A deliberately chosen start (a room,
  // door, or place) has both a placeId and coordinates. If we check
  // coordinates first, we send the start as raw lat/lon, and the
  // backend snaps it to the nearest outdoor path node — losing the
  // room the student actually picked. Coordinates are only used
  // when there is no placeId, which means the start is a live GPS
  // fix.
  const beginRoute = useCallback((resolvedStart, destId) => {
    if (!resolvedStart || !destId) {
      return false;
    }
    if (resolvedStart.placeId != null) {
      setRouteRequest({
        fromId: resolvedStart.placeId,
        toId: destId,
      });
    } else if (resolvedStart.lat != null && resolvedStart.lon != null) {
      setRouteRequest({
        fromLat: resolvedStart.lat,
        fromLon: resolvedStart.lon,
        fromAccuracyM: resolvedStart.accuracyM,
        toId: destId,
      });
    } else {
      return false;
    }

    clearStart();
    router.push('/route-preview');
    return true;
  }, []);

  const startRouteToDestination = useCallback(
    async (destId) => {
      if (navigatingRef.current) return;
      navigatingRef.current = true;
      setPendingDestination(destId);

      try {
        const result = await resolveStart({ destinationPlaceId: destId });

        switch (result.status) {
          case 'ok':
          case 'ok_place':
            beginRoute(result.start, destId);
            navigatingRef.current = false;
            setPendingDestination(null);
            return;

          case 'ask':
            return;

          case 'pick':
            setStartSheetMode('place-list');
            setStartSheetOpen(true);
            return;

          case 'denied':
            if (result.reason === 'permission_denied') {
              setError(t('start.permissionDenied'));
            } else {
              setError(t('common.error'));
            }
            navigatingRef.current = false;
            setPendingDestination(null);
            return;

          default:
            navigatingRef.current = false;
            setPendingDestination(null);
            return;
        }
      } catch (err) {
        setError(err.message || t('common.error'));
        navigatingRef.current = false;
        setPendingDestination(null);
      }
    },
    [resolveStart, beginRoute]
  );

  const navigateToNextClass = useCallback(
    async (entry) => {
      if (entry.venue_place_id == null) return;
      await startRouteToDestination(entry.venue_place_id);
    },
    [startRouteToDestination]
  );

  const tryResolveSentence = useCallback(async () => {
    const text = query.trim();
    if (!text || text.length < 5) return;
    if (text.split(/\s+/).length < 3) return;
    if (navigatingRef.current) return;

    try {
      const extracted = await extractDestination(text);
      if (!extracted.matched) return;
      await startRouteToDestination(extracted.place_id);
    } catch {
      // Silent.
    }
  }, [query, startRouteToDestination]);

  const openStartSheet = useCallback(() => {
    setStartSheetMode('choose');
    setStartSheetOpen(true);
    resetStart();
  }, [resetStart]);

  const handleChoosePlace = useCallback(
    (place) => {
      if (place == null) {
        setStartSheetMode('place-list');
        if (nearbyPlaces.length === 0) {
          loadOutdoorPlaces({ excludePlaceId: pendingDestination });
        }
        return;
      }
      choosePlace(place);
      setStartSheetOpen(false);
      setStartSheetMode('choose');
    },
    [choosePlace, nearbyPlaces.length, loadOutdoorPlaces, pendingDestination]
  );

  const handleUseGps = useCallback(() => {
    setStartSheetOpen(false);
    forgetStart();
  }, [forgetStart]);

  const handleImInside = useCallback(() => {
    setStartSheetOpen(false);
    setDoorPickerOpen(true);
  }, []);

  const handleDoorPicked = useCallback(
    (door) => {
      setDoorPickerOpen(false);
      choosePlace(door);
      if (pendingDestination != null) {
        beginRoute(
          {
            placeId: door.id,
            placeName: door.name,
            buildingName: door.building_name || null,
            level: door.level || null,
          },
          pendingDestination
        );
        navigatingRef.current = false;
        setPendingDestination(null);
      }
    },
    [choosePlace, pendingDestination, beginRoute]
  );

  const handleInsideYes = useCallback(() => {
    setDoorPickerOpen(true);
  }, []);

  const handleInsideNo = useCallback(() => {
    const dest = pendingDestination;
    if (dest == null) {
      navigatingRef.current = false;
      resetStart();
      return;
    }
    const resolved = confirmOutside();
    if (resolved) {
      beginRoute(resolved, dest);
    }
    navigatingRef.current = false;
    setPendingDestination(null);
  }, [pendingDestination, confirmOutside, beginRoute, resetStart]);

  const handleInsideDismiss = useCallback(() => {
    navigatingRef.current = false;
    setPendingDestination(null);
    resetStart();
  }, [resetStart]);

  const showSearchResults = isSearching;

  return (
    <>
      <View style={styles.container}>
        <View style={[styles.hero, { paddingTop: topInset }]}>
          <SearchBar
            value={query}
            onChangeText={setQuery}
            onSubmit={tryResolveSentence}
            placeholder={t('home.searchPlaceholder')}
            loading={loading && !error && isSearching}
          />

          <FromChip start={start} onPress={openStartSheet} onGreen />

          <TouchableOpacity
            style={styles.scanButton}
            onPress={() => router.push('/scan')}
            accessibilityRole="button"
            accessibilityLabel={t('qr.scanButton')}
          >
            <MaterialIcons
              name="qr-code-scanner"
              size={20}
              color={COLORS.primary}
            />
            <Text style={styles.scanButtonText}>{t('qr.scanButton')}</Text>
          </TouchableOpacity>
        </View>

        {nextClass ? (
          <NextClassBanner
            entry={nextClass.entry}
            startsInSeconds={nextClass.startsInSeconds}
            onNavigate={navigateToNextClass}
            onViewTimetable={openTimetable}
          />
        ) : null}

        {showSearchResults ? (
          <>
            <View style={styles.searchChipsGap} />
            <CategoryChips
              selected={category}
              onSelect={setCategory}
              counts={categoryCounts}
            />
            {error ? (
              <View style={styles.state}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : results.length === 0 && !loading ? (
              <View style={styles.state}>
                <Text style={styles.emptyText}>{t('common.noResults')}</Text>
              </View>
            ) : (
              <FlatList
                data={results}
                keyExtractor={(item) => String(item.id)}
                renderItem={({ item }) => (
                  <PlaceCard place={item} onPress={() => openPlace(item)} />
                )}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={styles.listContent}
              />
            )}
            {loading && results.length === 0 ? (
              <View style={styles.state}>
                <ActivityIndicator color={COLORS.textMuted} />
              </View>
            ) : null}
          </>
        ) : (
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
          >
            <View style={styles.chipsWrapper}>
              <Text style={styles.sectionTitle}>
                {t('home.categoriesTitle')}
              </Text>
              <CategoryChips
                selected={null}
                onSelect={setCategory}
                counts={categoryCounts}
              />
            </View>

            <RecentStrip
              recents={recents}
              favorites={favorites}
              onPress={openPlace}
            />

            <PlacesGrid
              places={homePlaces}
              onPressPlace={openPlace}
              onExploreAll={openExplore}
            />
          </ScrollView>
        )}
      </View>

      <StartingPointSheet
        visible={startSheetOpen}
        places={nearbyPlaces}
        mode={startSheetMode}
        onChoose={handleChoosePlace}
        onUseGps={handleUseGps}
        onImInside={handleImInside}
        onCancel={() => {
          setStartSheetOpen(false);
          setStartSheetMode('choose');
        }}
      />

      <DoorPickerSheet
        visible={doorPickerOpen}
        buildingName={suspiciousBuilding}
        onPick={handleDoorPicked}
        onCancel={() => setDoorPickerOpen(false)}
      />

      <AreYouInsideSheet
        visible={startState === 'askIndoor'}
        buildingName={suspiciousBuilding}
        onYes={handleInsideYes}
        onNo={handleInsideNo}
        onCancel={handleInsideDismiss}
      />
    </>
  );
}

const styles = StyleSheet.create({
  hero: {
    // Drawn above the list, so its shadow falls on the cards as they scroll.
    zIndex: 1,
    paddingBottom: 10,
    borderBottomLeftRadius: HERO_RADIUS,
    borderBottomRightRadius: HERO_RADIUS,
    backgroundColor: COLORS.primaryDark,
    ...GRADIENTS.hero,
    boxShadow: SHADOWS.hero,
  },
  scanButton: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: SPACING.md,
    marginBottom: SPACING.sm,
    paddingHorizontal: 14,
    minHeight: TOUCH.minHeight - 8,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: COLORS.background,
    ...GRADIENTS.scan,
    boxShadow: SHADOWS.scan,
  },
  scanButtonText: {
    marginLeft: 8,
    color: COLORS.primary,
    fontSize: FONT_SIZE.body,
    fontWeight: '600',
  },
  container: {
    flex: 1,
    backgroundColor: COLORS.backgroundSubtle,
    ...GRADIENTS.page,
  },
  searchChipsGap: { height: SPACING.sm },
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: SPACING.xl },
  chipsWrapper: { marginTop: SPACING.sm },
  sectionTitle: {
    fontSize: FONT_SIZE.small,
    color: COLORS.textMuted,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    paddingHorizontal: SPACING.md,
    marginBottom: SPACING.sm,
  },
  state: {
    paddingVertical: 40,
    paddingHorizontal: 16,
    alignItems: 'center',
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
  listContent: { paddingBottom: 32 },
});



