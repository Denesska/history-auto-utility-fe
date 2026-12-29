import { isTripReportUrl, pickOngoingTrip } from './ongoing-trip.util';

const trip = (id: number, start: string, extra: { end_date?: string | null; finished_at?: string | null } = {}) => ({
  id,
  start_date: `${start}T00:00:00.000Z`,
  end_date: null,
  finished_at: null,
  ...extra,
});

describe('pickOngoingTrip', () => {
  it('returns null without an unfinished, started trip', () => {
    expect(pickOngoingTrip([])).toBeNull();
    expect(pickOngoingTrip([trip(1, '2999-01-01'), trip(2, '2020-01-01', { finished_at: '2020-01-05T00:00:00.000Z' })])).toBeNull();
  });

  it('keeps an unfinished trip past its planned end date', () => {
    expect(pickOngoingTrip([trip(1, '2020-01-01', { end_date: '2020-01-02T00:00:00.000Z' })])?.id).toBe(1);
  });

  it('prefers the latest start date, then the highest id', () => {
    expect(pickOngoingTrip([trip(5, '2020-01-01'), trip(2, '2021-01-01')])?.id).toBe(2);
    expect(pickOngoingTrip([trip(3, '2021-01-01'), trip(7, '2021-01-01'), trip(4, '2021-01-01')])?.id).toBe(7);
  });
});

describe('isTripReportUrl', () => {
  it('matches a trip report on both mounts, ignoring the query', () => {
    expect(isTripReportUrl('/main/trips/12')).toBeTrue();
    expect(isTripReportUrl('/main/trips/12?addExpense=1')).toBeTrue();
    expect(isTripReportUrl('/main/cars/details/3/calatorii/12?tab=diary')).toBeTrue();
  });

  it('does not match the lists, Live, sharing or other pages', () => {
    for (const url of ['/main/trips', '/main/trips/live?tripId=1', '/main/trips/12/partajare', '/main/cars/details/3/calatorii', '/main/cars/details/3']) {
      expect(isTripReportUrl(url)).withContext(url).toBeFalse();
    }
  });
});
