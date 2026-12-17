// Settings screen.

import {
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { GreenScreen, CONTENT_TOP } from '@/components/GreenScreen';
import { useSettings } from '@/context/SettingsContext';
import { AVAILABLE_LANGUAGES, t } from '@/i18n';
import { COLORS, FONT_SIZE, RADIUS, SPACING } from '@/constants/theme';
import { BAR_RADIUS, CARD, OPTION_SELECTED } from '@/constants/surfaces';

export default function SettingsScreen() {
  const { settings, updateSetting } = useSettings();

  return (
    <GreenScreen>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.contentContainer}
      >
        <Section title={t('settings.language')}>
          <View style={styles.segmented}>
            {AVAILABLE_LANGUAGES.map((lang) => (
              <SegmentButton
                key={lang.code}
                label={lang.label}
                active={settings.language === lang.code}
                onPress={() => updateSetting('language', lang.code)}
              />
            ))}
          </View>
          <Text style={styles.hint}>{t('settings.languageDescription')}</Text>
        </Section>

        <Section title={t('settings.voice')}>
          <Row
            label={t('settings.speakInstructions')}
            description={t('settings.voiceDescription')}
          >
            <GreenSwitch
              value={settings.voiceEnabled}
              onValueChange={(v) => updateSetting('voiceEnabled', v)}
              accessibilityLabel={t('settings.speakInstructions')}
            />
          </Row>
        </Section>

        <Section title={t('settings.accessibility')}>
          <Row
            label={t('settings.largeText')}
            description={t('settings.largeTextDescription')}
          >
            <GreenSwitch
              value={settings.largeText}
              onValueChange={(v) => updateSetting('largeText', v)}
              accessibilityLabel={t('settings.largeText')}
            />
          </Row>
          <Row
            label={t('settings.haptics')}
            description={t('settings.hapticsDescription')}
          >
            <GreenSwitch
              value={settings.hapticsEnabled}
              onValueChange={(v) => updateSetting('hapticsEnabled', v)}
              accessibilityLabel={t('settings.haptics')}
            />
          </Row>
          <Row
            label={t('settings.reduceMotion')}
            description={t('settings.reduceMotionDescription')}
          >
            <GreenSwitch
              value={settings.reduceMotion}
              onValueChange={(v) => updateSetting('reduceMotion', v)}
              accessibilityLabel={t('settings.reduceMotion')}
            />
          </Row>
          <Row
            label={t('settings.indoorNavigation')}
            description={t('settings.indoorNavigationDescription')}
          >
            <GreenSwitch
              value={settings.indoorsEnabled}
              onValueChange={(v) => updateSetting('indoorsEnabled', v)}
              accessibilityLabel={t('settings.indoorNavigation')}
            />
          </Row>
          <Row
            label={t('settings.floorSwitcher')}
            description={t('settings.floorSwitcherDescription')}
          >
            <GreenSwitch
              value={settings.showFloorSwitcher}
              onValueChange={(v) => updateSetting('showFloorSwitcher', v)}
              accessibilityLabel={t('settings.floorSwitcher')}
            />
          </Row>
        </Section>

        <Section title={t('settings.wifi')}>
          <Row
            label={t('settings.wifiNotifications')}
            description={t('settings.wifiDescription')}
          >
            <GreenSwitch
              value={settings.wifiProximityEnabled}
              onValueChange={(v) => updateSetting('wifiProximityEnabled', v)}
              accessibilityLabel={t('settings.wifiNotifications')}
            />
          </Row>
        </Section>

        <Section title={t('settings.units')}>
          <View style={styles.segmented}>
            <SegmentButton
              label={t('settings.unitsMetric')}
              active={settings.units === 'metric'}
              onPress={() => updateSetting('units', 'metric')}
            />
            <SegmentButton
              label={t('settings.unitsImperial')}
              active={settings.units === 'imperial'}
              onPress={() => updateSetting('units', 'imperial')}
            />
          </View>
        </Section>

        <View style={styles.footer}>
          <Text style={styles.footerText}>
            {t('settings.version', { version: '0.20.0' })}
          </Text>
        </View>
      </ScrollView>
    </GreenScreen>
  );
}

// The system switch in the app's green.
function GreenSwitch({ value, ...props }) {
  return (
    <Switch
      value={value}
      trackColor={{ false: '#cfd8cf', true: '#72cb92' }}
      thumbColor={value ? COLORS.primary : COLORS.background}
      // The browser has a separate colour for the "on" position.
      {...(Platform.OS === 'web'
        ? { activeThumbColor: COLORS.primary }
        : null)}
      {...props}
    />
  );
}

function Section({ title, children }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function Row({ label, description, children }) {
  return (
    <View style={styles.row}>
      <View style={styles.rowText}>
        <Text style={styles.rowLabel}>{label}</Text>
        {description ? (
          <Text style={styles.rowDescription}>{description}</Text>
        ) : null}
      </View>
      {children}
    </View>
  );
}

function SegmentButton({ label, active, onPress }) {
  return (
    <TouchableOpacity
      style={[styles.segment, active && styles.segmentActive]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityLabel={label}
    >
      <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  contentContainer: {
    paddingTop: CONTENT_TOP,
    paddingBottom: SPACING.lg + BAR_RADIUS,
  },
  section: {
    ...CARD,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    marginHorizontal: SPACING.md,
    marginBottom: SPACING.md,
  },
  sectionTitle: {
    fontSize: FONT_SIZE.small,
    color: COLORS.textMuted,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: SPACING.md,
  },
  hint: {
    fontSize: FONT_SIZE.small,
    color: COLORS.textFaint,
    marginTop: SPACING.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.sm,
  },
  rowText: { flex: 1, paddingRight: SPACING.md },
  rowLabel: { fontSize: FONT_SIZE.body, color: COLORS.text },
  rowDescription: {
    fontSize: FONT_SIZE.small,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  segmented: {
    flexDirection: 'row',
    padding: 3,
    backgroundColor: COLORS.primaryTint,
    borderRadius: RADIUS.pill,
  },
  segment: {
    flex: 1,
    paddingVertical: 12,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.pill,
  },
  segmentActive: {
    ...OPTION_SELECTED,
  },
  segmentText: { fontSize: FONT_SIZE.body, color: COLORS.textMuted },
  segmentTextActive: {
    fontWeight: '600',
    color: '#ffffff',
  },
  footer: { alignItems: 'center', padding: SPACING.xl },
  footerText: { color: COLORS.textFaint, fontSize: FONT_SIZE.small },
});