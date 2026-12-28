import { NavDestination } from './nav-destinations';
import { applyTakeover, NavTakeover, pickAddCarId } from './nav-takeover';
import type { ResolvedBottomBarEntry } from './navigation-preferences.service';

const destination = (id: string): NavDestination => ({ id, feature: null, labelKey: id, icon: id, kind: 'global' });
const entry = (id: string): ResolvedBottomBarEntry => ({ rawId: id, destination: destination(id), carId: null, isAll: false });

const trips = destination('trips');
const takeover: NavTakeover = {
  destinationId: 'trips',
  fab: { run: () => undefined, ariaLabelKey: 'x' },
  pageKeepsFab: () => false,
};
const ids = (entries: ResolvedBottomBarEntry[]) => entries.map(e => e.rawId);

describe('applyTakeover', () => {
  it('replaces the third of 3 chosen items', () => {
    const chosen = [entry('garage'), entry('reports'), entry('journal')];
    const out = applyTakeover(chosen, takeover, [trips]);
    expect(ids(out)).toEqual(['garage', 'reports', 'trips:all']);
    expect(out[2]).toEqual({ rawId: 'trips:all', destination: trips, carId: null, isAll: true });
    expect(ids(chosen)).toEqual(['garage', 'reports', 'journal']);
  });

  it('adds to 2 chosen items', () => {
    const out = applyTakeover([entry('garage'), entry('reports')], takeover, [trips]);
    expect(ids(out)).toEqual(['garage', 'reports', 'trips:all']);
  });

  it('moves a destination already chosen in slot 1 to the last slot', () => {
    const out = applyTakeover([entry('trips'), entry('garage'), entry('reports')], takeover, [trips]);
    expect(ids(out)).toEqual(['garage', 'reports', 'trips:all']);
  });

  it('leaves the entries unchanged without a takeover', () => {
    const chosen = [entry('garage')];
    expect(applyTakeover(chosen, null, [trips])).toBe(chosen);
  });

  it('leaves the entries unchanged when the destination is not visible', () => {
    const chosen = [entry('garage')];
    expect(applyTakeover(chosen, takeover, [destination('garage')])).toBe(chosen);
  });
});

describe('pickAddCarId', () => {
  it('takes the first candidate that is allowed (screen filter, trip car, favourite)', () => {
    expect(pickAddCarId([3, 2, 1], [1, 2, 3])).toBe(3);
    expect(pickAddCarId([null, 2, 1], [1, 2])).toBe(2);
    expect(pickAddCarId([9, undefined, 2], [1, 2])).toBe(2);
  });

  it('falls back to the first allowed car, or null without one', () => {
    expect(pickAddCarId([null, 9], [4, 5])).toBe(4);
    expect(pickAddCarId([1], [])).toBeNull();
  });
});
