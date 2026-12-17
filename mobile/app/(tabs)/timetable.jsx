// The timetable screen. Shows one day at a time, with day tabs
// across the top. If no program/year is stored, shows the picker
// inline.

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { router, Stack } from 'expo-router';

import { GreenScreen, CONTENT_TOP } from '@/components/GreenScreen';
import { ProgramYearPicker } from '@/components/ProgramYearPicker';
import { TimetableRow } from '@/components/TimetableRow';
import { useTimetableSelection } from '@/hooks/useTimetableSelection';
import { getWeek } from '@/services/timetable';
import { setRouteRequest } from '@/services/routeRequest';
import { t } from '@/i18n';
import {
  DAY_LABEL_KEYS,
  DAY_NAMES,
  DAY_SHORT_LABEL_KEYS,
  WEEKDAYS,
} from '@/constants/timetable';
import { COLORS, FONT_SIZE, RADIUS, SPACING, TOUCH } from '@/constants/theme';
import { BAR_RADIUS, OPTION, OPTION_SELECTED, SHADOW_ROOM } from '@/constants/surfaces';

export default function TimetableScreen() {
  const { programYearId, setSelection } = useTimetableSelection();

  // True while the student is re-picking their program/year.
  const [changing, setChanging] = useState(false);
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedDay, setSelectedDay] = useState(() => {
    const today = new Date().getDay(); // 0 = Sunday in JS
    // Convert JS day (0=Sun) to our day (0=Mon). Sat/Sun → Monday.
    const mondayBased = (today + 6) % 7;
    return mondayBased <= 4 ? mondayBased : 0;
  });

  const loadWeek = useCallback(async () => {
    if (!programYearId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await getWeek(programYearId);
      setEntries(data.entries || []);
    } catch (err) {
      setError(err.message || t('common.error'));
    } finally {
      setLoading(false);
    }
  }, [programYearId]);

  useEffect(() => {
    loadWeek();
  }, [loadWeek]);

  // Filter entries for the selected day.
  const dayEntries = useMemo(
    () => entries.filter((e) => e.day_of_week === selectedDay),
    [entries, selectedDay]
  );

  // Open the venue's place detail, or route directly to it.
  const openVenue = useCallback((entry) => {
    if (entry.venue_place_id == null) return;
    router.push(`/place/${entry.venue_place_id}`);
  }, []);

  // If no selection yet (or the student chose to change it), show the picker.
  if (!programYearId || changing) {
    return (
      <>
        <Stack.Screen options={{ title: t('timetable.title') }} />
        <GreenScreen>
          <View style={styles.pickerWrapper}>
            <Text style={styles.pickerIntro}>
              {t('timetable.picker.intro')}
            </Text>
            <ProgramYearPicker
              selectedProgramYearId={programYearId}
              onSelect={(id) => {
                setSelection(id);
                setChanging(false);
              }}
            />
            {changing ? (
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => setChanging(false)}
                accessibilityRole="button"
              >
                <Text style={styles.cancelText}>{t('common.cancel')}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </GreenScreen>
      </>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: t('timetable.title') }} />
      <GreenScreen>
        {/* Day tabs */}
        <View style={styles.tabsWrapper}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.tabsScroll}
            contentContainerStyle={styles.tabsRow}
          >
            {WEEKDAYS.map((d) => {
              const active = selectedDay === d;
              return (
                <TouchableOpacity
                  key={d}
                  style={[styles.tab, active && styles.tabActive]}
                  onPress={() => setSelectedDay(d)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <Text
                    style={[styles.tabText, active && styles.tabTextActive]}
                  >
                    {t(DAY_SHORT_LABEL_KEYS[d])}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* Change program / year */}
        <TouchableOpacity
          style={styles.changeRow}
          onPress={() => setChanging(true)}
          accessibilityRole="button"
          accessibilityLabel={t('timetable.changeProgram')}
        >
          <MaterialIcons name="swap-horiz" size={20} color={COLORS.primaryDark} />
          <Text style={styles.changeText}>{t('timetable.changeProgram')}</Text>
        </TouchableOpacity>

        {/* Day header */}
        <View style={styles.dayHeader}>
          <Text style={styles.dayHeaderText}>
            {t(DAY_LABEL_KEYS[selectedDay])}
          </Text>
          {dayEntries.length > 0 ? (
            <Text style={styles.dayHeaderCount}>
              {t('timetable.periodsCount', { count: dayEntries.length })}
            </Text>
          ) : null}
        </View>

        {/* Content */}
        {loading ? (
          <View style={styles.state}>
            <ActivityIndicator color={COLORS.textMuted} />
          </View>
        ) : error ? (
          <View style={styles.state}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : dayEntries.length === 0 ? (
          <View style={styles.state}>
            <Text style={styles.emptyText}>
              {t('timetable.noClasses')}
            </Text>
          </View>
        ) : (
          <ScrollView
            style={styles.list}
            contentContainerStyle={styles.listContent}
          >
            {dayEntries.map((entry) => (
              <TimetableRow
                key={entry.id}
                entry={entry}
                onPress={openVenue}
              />
            ))}
          </ScrollView>
        )}
      </GreenScreen>
    </>
  );
}

const styles = StyleSheet.create({
  pickerWrapper: {
    flex: 1,
    padding: SPACING.md,
    paddingTop: CONTENT_TOP,
    paddingBottom: BAR_RADIUS,
  },
  pickerIntro: {
    fontSize: FONT_SIZE.body,
    color: COLORS.textMuted,
    marginBottom: SPACING.md,
  },
  changeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.sm,
    minHeight: TOUCH.minHeight,
  },
  changeText: {
    fontSize: FONT_SIZE.body,
    color: COLORS.primaryDark,
    fontWeight: '600',
  },
  cancelButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: TOUCH.minHeight,
  },
  cancelText: { fontSize: FONT_SIZE.body, color: COLORS.textMuted },
  tabsWrapper: {
    flexGrow: 0,
    marginTop: CONTENT_TOP - SPACING.sm,
  },
  tabsRow: {
    paddingVertical: SPACING.sm,
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
  },
  tab: {
    ...OPTION,
    paddingHorizontal: 16,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 54,
    borderRadius: RADIUS.pill,
  },
  tabActive: {
    ...OPTION_SELECTED,
  },
  tabText: {
    fontSize: FONT_SIZE.small + 1,
    color: COLORS.text,
    fontWeight: '600',
  },
  tabTextActive: { color: '#ffffff' },
  dayHeader: {
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.sm,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  dayHeaderText: {
    fontSize: FONT_SIZE.large,
    fontWeight: '700',
    color: COLORS.text,
  },
  dayHeaderCount: {
    fontSize: FONT_SIZE.small,
    color: COLORS.textMuted,
  },
  list: { flex: 1 },
  state: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  emptyText: {
    fontSize: FONT_SIZE.body,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  errorText: {
    fontSize: FONT_SIZE.body,
    color: COLORS.danger,
    textAlign: 'center',
  },
  // See SHADOW_ROOM: space for the tabs' shadows, taken back by the margins.
  tabsScroll: {
    flexGrow: 0,
    paddingBottom: SHADOW_ROOM.bottom,
    marginBottom: -SHADOW_ROOM.bottom,
  },
  listContent: {
    paddingTop: SPACING.xs,
    paddingBottom: SPACING.xl + BAR_RADIUS,
  },
});