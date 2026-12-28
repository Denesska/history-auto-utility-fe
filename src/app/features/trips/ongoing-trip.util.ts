import { Trip } from './trips.model';
import { isTripOngoing } from './trips.util';

/** The unfinished trip that has started; with several, the latest start date, then the highest id. */
export function pickOngoingTrip<T extends Pick<Trip, 'id' | 'start_date' | 'end_date' | 'finished_at'>>(
  trips: readonly T[],
): T | null {
  return (
    trips
      .filter(t => !t.finished_at && isTripOngoing(t))
      .sort((a, b) => b.start_date.localeCompare(a.start_date) || b.id - a.id)[0] ?? null
  );
}

/** True for one trip's report (either mount), not for the list, Live or the share page. */
export function isTripReportUrl(url: string): boolean {
  const path = url.split(/[?#]/)[0];
  return /^\/main\/(trips|cars\/details\/\d+\/calatorii)\/\d+$/.test(path);
}
