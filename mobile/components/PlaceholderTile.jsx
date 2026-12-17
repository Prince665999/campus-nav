// The coloured tile shown on a place card that has no photo.
//
// Used by the Home grid, the Explore grid and the Featured strip, so a
// place always gets the same colour. The tile fades from a pastel into a
// deeper shade of the same colour, with the category icon in the middle
// and a large faded copy of it in the corner.

import { StyleSheet, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';

import { ICONS } from '@/constants/icons';
import { gradient } from '@/constants/surfaces';

// from → mid → to: the fade. icon: a dark shade of the same colour.
const TILE_COLORS = [
  { from: '#dbeafe', mid: '#a9cbf7', to: '#7fb0f0', icon: '#1f4f94' },
  { from: '#e0f2fe', mid: '#a5d8f5', to: '#74c0ea', icon: '#0f5a82' },
  { from: '#dcfce7', mid: '#a3e3b9', to: '#72cb92', icon: '#046c2f' },
  { from: '#fef9c3', mid: '#f7df82', to: '#ecc650', icon: '#7a5200' },
  { from: '#fee2e2', mid: '#f8b9b4', to: '#ef928b', icon: '#9b2626' },
  { from: '#fae8ff', mid: '#e3bbf0', to: '#cf95e2', icon: '#742a8c' },
  { from: '#fce7f3', mid: '#f3b7d5', to: '#e68fba', icon: '#96265f' },
  { from: '#e0e7ff', mid: '#b9c5f8', to: '#93a4ee', icon: '#35449c' },
];

// The colour is picked by hashing the place name, so the same place keeps
// its colour across renders and sessions.
function colorsForName(name) {
  let hash = 0;
  for (let i = 0; i < (name || '').length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return TILE_COLORS[Math.abs(hash) % TILE_COLORS.length];
}

export function PlaceholderTile({ name, iconKey, iconSize = 40, style }) {
  const colors = colorsForName(name);
  const icon = ICONS[iconKey] || ICONS.place;

  return (
    <View
      style={[
        style,
        styles.tile,
        { backgroundColor: colors.mid },
        gradient(
          `linear-gradient(145deg, ${colors.from} 0%, ${colors.mid} 60%, ${colors.to} 100%)`
        ),
      ]}
    >
      <View style={styles.watermark}>
        <MaterialIcons name={icon} size={130} color="rgba(255, 255, 255, 0.42)" />
      </View>
      <MaterialIcons
        name={icon}
        size={iconSize}
        color={colors.icon}
        style={styles.icon}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  watermark: {
    position: 'absolute',
    right: -18,
    bottom: -34,
    transform: [{ rotate: '-12deg' }],
  },
  icon: {
    textShadowColor: 'rgba(18, 32, 26, 0.22)',
    textShadowOffset: { width: 0, height: 4 },
    textShadowRadius: 8,
  },
});
