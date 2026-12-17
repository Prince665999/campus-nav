
// Walking Mode screen.

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';

import { GreenScreen } from '@/components/GreenScreen';
import { RouteMap } from '@/components/MapView';
import { InstructionCard } from '@/components/InstructionCard';
import { OffRouteBanner } from '@/components/OffRouteBanner';
import { ApproachPhoto } from '@/components/ApproachPhoto';
import { ReportSheet } from '@/components/ReportSheet';
import { WifiBanner } from '@/components/WifiBanner';
import { useRouteProgress } from '@/hooks/useRouteProgress';
import { useCompass } from '@/hooks/useCompass';
import { useNearbyWifi } from '@/hooks/useNearbyWifi';
import { useSettings } from '@/context/SettingsContext';
import { takeRouteRequest } from '@/services/routeRequest';
import { computeRoute, listMediaForPlace, recordRecent } from '@/services/api';
import { closestApproachPhoto } from '@/utils/media';
import * as tts from '@/services/tts';
import * as haptics from '@/services/haptics';
import { bearingDeg, snapToRoute } from '@/utils/geo';
import { t, ttsLanguageForCurrentLang } from '@/i18n';
import { COLORS, TOUCH } from '@/constants/theme';
import { BAR_RADIUS } from '@/constants/surfaces';
import { ICONS } from '@/constants/icons';
import {
  RECOMPUTE_AFTER_MS,
  RECOMPUTE_MAX_ACCURACY_M,
  LOCAL_RESNAP_MAX_M,
} from '@/constants/config';

const APPROACH_PHOTO_DISTANCE_M = 60;
const ARRIVAL_DISTANCE_M = 15;

export default function WalkingScreen() {
  const { routeJson } = useLocalSearchParams();

  const routeRequestRef = useRef(takeRouteRequest());

  const [route, setRoute] = useState(() => {
    if (routeJson) {
      try {
        return JSON.parse(routeJson);
      } catch {
        return null;
      }
    }
    return null;
  });

  const [loading, setLoading] = useState(!route);
  const [error, setError] = useState(null);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [approachPhotos, setApproachPhotos] = useState([]);
  const [photoDismissed, setPhotoDismissed] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  const arrivedRef = useRef(false);
  const recomputeAttemptsRef = useRef(0);

  const { settings } = useSettings();

  const destinationId = routeRequestRef.current?.toId ?? null;

  useEffect(() => {
    if (route) return;
    if (!destinationId) {
      setError('No destination');
      setLoading(false);
      return;
    }
    let cancelled = false;
    async function load() {
      try {
        const req = routeRequestRef.current;
        const data = await computeRoute({
          fromPlaceId: req?.fromId ?? null,
          fromLat: req?.fromLat ?? null,
          fromLon: req?.fromLon ?? null,
          fromAccuracyM: req?.fromAccuracyM ?? null,
          toPlaceId: destinationId,
        });
        if (!cancelled) setRoute(data);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!destinationId) return;
    let cancelled = false;
    listMediaForPlace(destinationId)
      .then((items) => {
        if (!cancelled) setApproachPhotos(items);
      })
      .catch(() => {
        if (!cancelled) setApproachPhotos([]);
      });
    return () => {
      cancelled = true;
    };
  }, [destinationId]);

  useEffect(() => {
    if (!destinationId) return;
    recordRecent(destinationId).catch(() => {});
  }, [destinationId]);

  const {
    permissionGranted,
    position,
    rawPosition,
    accuracyM,
    currentStep,
    currentStepIndex,
    distanceRemainingM,
    distanceToNextStepM,
    offRoute,
    progress,
    resetOffRoute,
    gpsStale,
    mode,
    advanceStep,
    previousStep,
    canGoBack,
    isLastStep,
    indoorLevel,
    indoorBuildingName,
    indoorGeometry,
    indoorGeometryByLevel,
    indoorDestination,
    currentStepGeometryPoint,
    nextStepGeometryPoint,
  } = useRouteProgress(route, {
    startedFromPlace: routeRequestRef.current?.fromId != null,
  });

  const { heading } = useCompass({ position: rawPosition });

  useEffect(() => {
    if (mode !== 'outdoor') return;
    if (!destinationId) return;
    if (!offRoute) return;
    if (recomputeAttemptsRef.current >= 3) return;
    if (!rawPosition) return;
    if (
      !rawPosition.accuracyM ||
      rawPosition.accuracyM > RECOMPUTE_MAX_ACCURACY_M
    ) {
      return;
    }

    const timer = setTimeout(() => {
      if (!rawPosition) return;
      recomputeAttemptsRef.current += 1;

      computeRoute({
        fromLat: rawPosition.lat,
        fromLon: rawPosition.lon,
        fromAccuracyM: rawPosition.accuracyM,
        toPlaceId: destinationId,
      })
        .then((data) => {
          if (data) {
            setRoute(data);
            resetOffRoute();
          }
        })
        .catch(() => {});
    }, RECOMPUTE_AFTER_MS);

    return () => clearTimeout(timer);
  }, [mode, offRoute, rawPosition, destinationId, resetOffRoute]);

  const { spot: wifiSpot, dismiss: dismissWifi } = useNearbyWifi({
    position,
    enabled: settings.wifiProximityEnabled && mode === 'outdoor',
  });

  useEffect(() => {
    if (!settings.voiceEnabled) return;
    if (!currentStep) return;
    tts.speak(currentStep.instruction, {
      rate: settings.voiceRate,
      lang: ttsLanguageForCurrentLang(),
    });
  }, [currentStep, settings.voiceEnabled, settings.voiceRate]);

  useEffect(() => {
    if (!currentStep) return;
    if (currentStepIndex === 0) return;
    haptics.turnPulse();
  }, [currentStepIndex, currentStep]);

  useEffect(() => {
    if (offRoute) {
      haptics.offRoutePulse();
    }
  }, [offRoute]);

  useEffect(() => {
    return () => {
      tts.stop();
    };
  }, []);

  // Arrival: the snap OR direct distance is enough.
  useEffect(() => {
    if (mode !== 'outdoor') return;
    if (arrivedRef.current) return;
    if (!route) return;

    const nearBySnap = distanceRemainingM <= ARRIVAL_DISTANCE_M;

    let nearByDirect = false;
    if (position && route.geometry && route.geometry.length > 0) {
      const last = route.geometry[route.geometry.length - 1];
      const R = 6371000;
      const phi1 = (position.lat * Math.PI) / 180;
      const phi2 = (last.lat * Math.PI) / 180;
      const dphi = ((last.lat - position.lat) * Math.PI) / 180;
      const dlambda = ((last.lon - position.lon) * Math.PI) / 180;
      const a =
        Math.sin(dphi / 2) ** 2 +
        Math.cos(phi1) * Math.cos(phi2) * Math.sin(dlambda / 2) ** 2;
      const d = 2 * R * Math.asin(Math.sqrt(a));
      nearByDirect = d <= ARRIVAL_DISTANCE_M;
    }

    if (!nearBySnap && !nearByDirect) return;

    arrivedRef.current = true;
    haptics.arrivalPulse();
    router.replace({
      pathname: '/arrival',
      params: { toId: String(destinationId) },
    });
  }, [mode, distanceRemainingM, position, route, destinationId]);

  const handleAdvanceStep = useCallback(() => {
    if (!isLastStep) {
      advanceStep();
      return;
    }
    if (arrivedRef.current) return;
    arrivedRef.current = true;
    haptics.arrivalPulse();
    router.replace({
      pathname: '/arrival',
      params: { toId: String(destinationId) },
    });
  }, [isLastStep, advanceStep, destinationId]);

  const approachPhoto = (() => {
    if (mode !== 'outdoor') return null;
    if (approachPhotos.length === 0) return null;
    if (distanceRemainingM > APPROACH_PHOTO_DISTANCE_M) return null;

    if (!position || !route?.geometry?.length) {
      return approachPhotos.find((p) => p.is_primary) || approachPhotos[0];
    }

    const last = route.geometry[route.geometry.length - 1];
    const approachBearing = bearingDeg(
      position.lat,
      position.lon,
      last.lat,
      last.lon
    );

    return closestApproachPhoto(approachPhotos, approachBearing);
  })();

  const bearing = (() => {
    if (mode !== 'outdoor') return null;
    if (!position || !route || !route.geometry || route.geometry.length < 2) {
      return null;
    }
    const steps = route.steps;
    let targetAtM;
    if (currentStepIndex < steps.length - 1) {
      targetAtM = steps[currentStepIndex + 1].at_m;
    } else {
      targetAtM = route.distance_m;
    }

    let cumulative = 0;
    for (let i = 0; i < route.geometry.length - 1; i++) {
      const a = route.geometry[i];
      const b = route.geometry[i + 1];
      const segLen = haversine(a.lat, a.lon, b.lat, b.lon);
      if (cumulative + segLen >= targetAtM) {
        const fraction = (targetAtM - cumulative) / segLen;
        const targetLat = a.lat + (b.lat - a.lat) * fraction;
        const targetLon = a.lon + (b.lon - a.lon) * fraction;
        return bearingDeg(position.lat, position.lon, targetLat, targetLon);
      }
      cumulative += segLen;
    }
    const last = route.geometry[route.geometry.length - 1];
    return bearingDeg(position.lat, position.lon, last.lat, last.lon);
  })();

  // Recalculate: local re-snap first, server only when genuinely off
  // route.
  const handleRecalculate = useCallback(async () => {
    if (mode !== 'indoor') return;
    const from = rawPosition || position;
    if (!from) return;
    if (!destinationId) return;

    if (route?.geometry?.length > 1) {
      const local = snapToRoute(from, route.geometry, { nearIndex: null });
      if (local && local.offRouteM <= LOCAL_RESNAP_MAX_M) {
        setBannerDismissed(false);
        setPhotoDismissed(false);
        resetOffRoute();
        tts.reset();
        recomputeAttemptsRef.current = 0;
        return;
      }
    }

    setBannerDismissed(false);
    setPhotoDismissed(false);
    resetOffRoute();
    tts.reset();
    recomputeAttemptsRef.current = 0;
    try {
      const data = await computeRoute({
        fromLat: from.lat,
        fromLon: from.lon,
        fromAccuracyM: rawPosition?.accuracyM ?? null,
        toPlaceId: destinationId,
      });
      setRoute(data);
    } catch {}
  }, [mode, position, rawPosition, destinationId, resetOffRoute, route]);

  const openChat = useCallback(() => {
    router.push({
      pathname: '/chat',
      params: {
        fromPlaceId: routeRequestRef.current?.fromId
          ? String(routeRequestRef.current.fromId)
          : '',
        toPlaceId: String(destinationId || ''),
        currentStepIndex: String(currentStepIndex ?? 0),
        distanceFromStartM: String(
          (route?.distance_m || 0) - distanceRemainingM
        ),
        currentLat: position ? String(position.lat) : '',
        currentLon: position ? String(position.lon) : '',
      },
    });
  }, [destinationId, currentStepIndex, route?.distance_m, distanceRemainingM, position]);

  if (loading) {
    return (
      <>
        <Stack.Screen options={{ title: t('walking.title') }} />
        <GreenScreen>
          <View style={styles.state}>
            <ActivityIndicator color={COLORS.textMuted} />
          </View>
        </GreenScreen>
      </>
    );
  }

  if (error || !route) {
    return (
      <>
        <Stack.Screen options={{ title: t('walking.title') }} />
        <GreenScreen>
          <View style={styles.state}>
            <Text style={styles.errorText}>{error || t('common.error')}</Text>
          </View>
        </GreenScreen>
      </>
    );
  }

  if (permissionGranted === false && mode !== 'indoor') {
    return (
      <>
        <Stack.Screen options={{ title: t('walking.title') }} />
        <GreenScreen>
          <View style={styles.state}>
            <Text style={styles.errorText}>{t('walking.permissionNeeded')}</Text>
          </View>
        </GreenScreen>
      </>
    );
  }

  const markers = [
    {
      lat: route.geometry[0].lat,
      lon: route.geometry[0].lon,
      title: route.from_name,
    },
    {
      lat: route.geometry[route.geometry.length - 1].lat,
      lon: route.geometry[route.geometry.length - 1].lon,
      title: route.to_name,
    },
  ];

  const showApproachPhoto = approachPhoto && !photoDismissed;

  return (
    <>
      <Stack.Screen
        options={{
          title: t('walking.title'),
          headerBackVisible: false,
          headerRight: () => (
            <View style={styles.headerButtons}>
              <TouchableOpacity
                onPress={handleRecalculate}
                style={styles.headerButton}
                accessibilityRole="button"
                accessibilityLabel="Recalculate route"
                disabled={mode === 'indoor'}
              >
                <MaterialIcons
                  name="my-location"
                  size={22}
                  color={mode === 'indoor' ? COLORS.barTextFaint : COLORS.barText}
                />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={openChat}
                style={styles.headerButton}
                accessibilityRole="button"
                accessibilityLabel={t('chat.titleWalk')}
              >
                <MaterialIcons name={ICONS.chat} size={22} color={COLORS.barText} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setReportOpen(true)}
                style={styles.headerButton}
                accessibilityRole="button"
                accessibilityLabel={t('report.reportProblem')}
              >
                <MaterialIcons
                  name={ICONS.report}
                  size={22}
                  color={COLORS.barText}
                />
              </TouchableOpacity>
            </View>
          ),
        }}
      />
      <GreenScreen flat>
        {offRoute && !bannerDismissed && mode === 'outdoor' ? (
          <OffRouteBanner
            onRecalculate={handleRecalculate}
            onDismiss={() => setBannerDismissed(true)}
          />
        ) : null}

        {wifiSpot && mode === 'outdoor' ? (
          <WifiBanner spot={wifiSpot} onDismiss={dismissWifi} />
        ) : null}

        <View style={styles.mapWrapper}>
          <RouteMap
            geometry={route.geometry}
            markers={markers}
            userLocation={position}
            accuracyM={accuracyM}
            bearing={heading}
            followBearing={true}
            mode={mode}
            destinationName={route.to_name}
            indoorBuildingName={indoorBuildingName}
            indoorLevel={indoorLevel}
            indoorGeometry={indoorGeometry}
            indoorGeometryByLevel={indoorGeometryByLevel}
            indoorDestination={indoorDestination}
            currentStepPoint={currentStepGeometryPoint}
            nextStepPoint={nextStepGeometryPoint}
            currentStepLevel={indoorLevel}
            style={styles.map}
          />
        </View>

        {showApproachPhoto ? (
          <ApproachPhoto
            photo={approachPhoto}
            destinationName={route.to_name}
            onDismiss={() => setPhotoDismissed(true)}
          />
        ) : null}

        <View style={styles.cardWrapper}>
          <InstructionCard
            step={currentStep}
            distanceToNextStepM={distanceToNextStepM}
            distanceRemainingM={distanceRemainingM}
            progress={progress}
            heading={heading}
            bearing={bearing}
            gpsStale={gpsStale}
            mode={mode}
            onAdvanceStep={handleAdvanceStep}
            onPreviousStep={previousStep}
            canGoBack={canGoBack}
            isLastStep={isLastStep}
          />
        </View>
      </GreenScreen>

      <ReportSheet
        visible={reportOpen}
        onClose={() => setReportOpen(false)}
        placeId={destinationId ? Number(destinationId) : null}
      />
    </>
  );
}

function haversine(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const dphi = ((lat2 - lat1) * Math.PI) / 180;
  const dlambda = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dphi / 2) ** 2 +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(dlambda / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

const styles = StyleSheet.create({
  state: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorText: {
    color: COLORS.danger,
    fontSize: 15,
    textAlign: 'center',
    padding: 24,
    lineHeight: 22,
  },
  mapWrapper: { flex: 1 },
  map: { flex: 1 },
  cardWrapper: {
    // The card overlaps the bottom of the map with its rounded corners.
    marginTop: -BAR_RADIUS,
  },
  headerButtons: { flexDirection: 'row' },
  headerButton: {
    padding: 8,
    minWidth: TOUCH.minWidth,
    minHeight: TOUCH.minHeight,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
