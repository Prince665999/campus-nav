
// Which places the Home screen shows in its "Places" grid.
//
// Up to `count` places (6 = 3 rows of 2):
//   1. The landmarks first, in the same order the Explore page shows them.
//   2. If there are fewer landmarks than `count`, fill the rest with other
//      places: the ones that have a photo first, then alphabetically.
//   3. If there are more landmarks than `count`, only the first `count`.

export const HOME_PLACES_COUNT = 6;

function byName(a, b) {
  return (a.name || '').localeCompare(b.name || '', undefined, {
    sensitivity: 'base',
  });
}

export function pickHomePlaces(places, count = HOME_PLACES_COUNT) {
  if (!Array.isArray(places) || places.length === 0) return [];

  const landmarks = places.filter((p) => p.is_landmark);
  if (landmarks.length >= count) return landmarks.slice(0, count);

  const hasPhoto = (p) => (p.primary_photo_url ? 1 : 0);
  const others = places
    .filter((p) => !p.is_landmark)
    .sort((a, b) => hasPhoto(b) - hasPhoto(a) || byName(a, b));

  return landmarks.concat(others).slice(0, count);
}
