import { pickHomePlaces } from '@/utils/homePlaces';

const place = (id, name, extra = {}) => ({ id, name, ...extra });

describe('pickHomePlaces', () => {
  it('returns nothing for no places', () => {
    expect(pickHomePlaces([])).toEqual([]);
    expect(pickHomePlaces(null)).toEqual([]);
  });

  it('shows only the first 6 landmarks, in the given order', () => {
    const places = Array.from({ length: 8 }, (_, i) =>
      place(i + 1, `L${i + 1}`, { is_landmark: true })
    );
    expect(pickHomePlaces(places).map((p) => p.id)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('shows exactly 6 landmarks when there are 6', () => {
    const places = Array.from({ length: 6 }, (_, i) =>
      place(i + 1, `L${i + 1}`, { is_landmark: true })
    );
    expect(pickHomePlaces(places)).toHaveLength(6);
  });

  it('fills up to 6 with other places when there are fewer landmarks', () => {
    const places = [
      place(1, 'Library', { is_landmark: true }),
      place(2, 'Gate', { is_landmark: true }),
      place(3, 'Zebra Hall'),
      place(4, 'Annex'),
      place(5, 'Cafe'),
      place(6, 'Bank'),
      place(7, 'Dorm'),
    ];
    const picked = pickHomePlaces(places);
    expect(picked).toHaveLength(6);
    // Landmarks first, then the others alphabetically.
    expect(picked.map((p) => p.name)).toEqual([
      'Library', 'Gate', 'Annex', 'Bank', 'Cafe', 'Dorm',
    ]);
  });

  it('prefers fillers that have a photo', () => {
    const places = [
      place(1, 'Library', { is_landmark: true }),
      place(2, 'Annex'),
      place(3, 'Zebra Hall', { primary_photo_url: '/m/z.jpg' }),
    ];
    expect(pickHomePlaces(places, 2).map((p) => p.name)).toEqual([
      'Library', 'Zebra Hall',
    ]);
  });

  it('works when no place is a landmark', () => {
    const places = [place(1, 'B'), place(2, 'A')];
    expect(pickHomePlaces(places).map((p) => p.name)).toEqual(['A', 'B']);
  });

  it('returns fewer than 6 when there are fewer places', () => {
    expect(pickHomePlaces([place(1, 'A', { is_landmark: true })])).toHaveLength(1);
  });

  it('does not change the list it was given', () => {
    const places = [place(2, 'B'), place(1, 'A')];
    pickHomePlaces(places);
    expect(places.map((p) => p.name)).toEqual(['B', 'A']);
  });
});
