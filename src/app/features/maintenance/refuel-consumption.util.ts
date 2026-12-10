/**
 * Pure helpers for per-session and average consumption (kWh or L per 100 km).
 * A "series" is one car's refuel entries of one kind (charging or fuel). Each entry is compared
 * with the previous entry of the same series: a refill covers the driving done since the last one.
 * Deltas bigger than GAP_KM mean entries are missing in between; those rows are left out of every
 * aggregate. Results outside the plausible range are hidden (null).
 */
export interface RefuelEntry {
  id: number;
  /** Epoch ms of the service date. */
  time: number;
  mileage: number | null;
  /** kWh (charging) or litres (fuel). */
  amount: number | null;
  /** Cost in RON (cost_ron, else cost); null when unknown. */
  cost: number | null;
}

export interface SessionDelta {
  /** km since the previous entry of the series; null when unknown or not positive. */
  kmSince: number | null;
  /** Rolling average per 100 km ending at this row (see `rollingConsumption`); null when unavailable. */
  per100: number | null;
  /** Missing entries in between (delta above the gap limit). */
  gap: boolean;
}

/** Totals below this are too noisy to show an average. */
export const MIN_KM = 50;
/** Rolling per-row average window (km): enough driving to smooth out partial charges. */
export const ROLLING_KM = { charging: 150, fuel: 400 } as const;
const GAP_KM = { charging: 500, fuel: 1500 } as const;
const RANGE = { charging: [5, 40], fuel: [2, 30] } as const;

export function sortSeries<T extends { time: number; mileage: number | null }>(entries: T[]): T[] {
  return [...entries].sort((a, b) => a.time - b.time || (a.mileage ?? 0) - (b.mileage ?? 0));
}

export function plausible(per100: number, charging: boolean): boolean {
  const [lo, hi] = RANGE[charging ? 'charging' : 'fuel'];
  return Number.isFinite(per100) && per100 >= lo && per100 <= hi;
}

/** Per-entry figures keyed by entry id. The first entry of a series has no delta. */
export function sessionDeltas(series: RefuelEntry[], charging: boolean): Map<number, SessionDelta> {
  const out = new Map<number, SessionDelta>();
  const sorted = sortSeries(series);
  sorted.forEach((e, i) => {
    let kmSince: number | null = null;
    if (i > 0 && e.mileage != null && sorted[i - 1].mileage != null) {
      const d = e.mileage - sorted[i - 1].mileage!;
      kmSince = d > 0 ? d : null;
    }
    const gap = kmSince != null && kmSince > GAP_KM[charging ? 'charging' : 'fuel'];
    const per100: number | null = null; // filled by the rolling pass below
    out.set(e.id, { kmSince, per100, gap });
  });
  sorted.forEach((e, i) => {
    const d = out.get(e.id)!;
    d.per100 = rollingConsumption(sorted, out, i, charging);
  });
  return out;
}

/**
 * Consumption of row `index` as a rolling average ending at that row: a single charge says little
 * (partial charges, battery state of charge), so km and amounts of the preceding valid rows are
 * accumulated until ROLLING_KM is reached. It never crosses a gap; if the window falls short it
 * is used anyway from MIN_KM up. Rows without a valid delta get no value.
 */
export function rollingConsumption(
  sorted: RefuelEntry[],
  deltas: Map<number, SessionDelta>,
  index: number,
  charging: boolean,
): number | null {
  const own = deltas.get(sorted[index].id);
  if (!own || own.gap || own.kmSince == null) return null;
  const target = ROLLING_KM[charging ? 'charging' : 'fuel'];
  let km = 0;
  let amount = 0;
  for (let j = index; j >= 0 && km < target; j--) {
    const d = deltas.get(sorted[j].id);
    if (!d || d.gap || d.kmSince == null) break;
    if (sorted[j].amount == null) continue;
    km += d.kmSince;
    amount += sorted[j].amount!;
  }
  if (km < MIN_KM) return null;
  const v = (amount / km) * 100;
  return plausible(v, charging) ? v : null;
}

/** Km and consumption of a set of entries, counting only rows with a known, non-gap delta. */
function aggregate(entries: RefuelEntry[], deltas: Map<number, SessionDelta>, charging: boolean) {
  let km = 0;
  let kmWithAmount = 0;
  let energy = 0;
  let kmWithCost = 0;
  let cost = 0;
  for (const e of entries) {
    const d = deltas.get(e.id);
    if (!d || d.gap || d.kmSince == null) continue;
    km += d.kmSince;
    if (e.amount != null) {
      kmWithAmount += d.kmSince;
      energy += e.amount;
    }
    if (e.cost != null && e.cost > 0) {
      kmWithCost += d.kmSince;
      cost += e.cost;
    }
  }
  const per100 = kmWithAmount >= MIN_KM ? (energy / kmWithAmount) * 100 : null;
  return {
    km: km > 0 ? km : null,
    per100: per100 != null && plausible(per100, charging) ? per100 : null,
    costPer100: kmWithCost >= MIN_KM ? (cost / kmWithCost) * 100 : null,
  };
}

/**
 * Month card figures. km driven = highest minus lowest odometer reading of the month (needs two
 * readings). Consumption = amounts of the month's entries except the chronologically first one
 * (that charge covered driving before the month's first reading) over the same km, minus the km
 * of in-month gap rows (whose amounts are skipped too) and of rows without an amount.
 */
export function monthConsumption(
  series: RefuelEntry[],
  deltas: Map<number, SessionDelta>,
  year: number,
  month: number,
  charging: boolean,
): { km: number | null; per100: number | null } {
  const start = new Date(year, month, 1).getTime();
  const end = new Date(year, month + 1, 1).getTime();
  const inMonth = sortSeries(series.filter(e => e.time >= start && e.time < end));
  const kms = inMonth.map(e => e.mileage).filter((v): v is number => v != null);
  const span = kms.length > 1 ? Math.max(...kms) - Math.min(...kms) : 0;
  if (span <= 0) return { km: null, per100: null };

  let km = span;
  let energy = 0;
  for (const e of inMonth.slice(1)) {
    const d = deltas.get(e.id);
    if (d?.gap) {
      km -= d.kmSince ?? 0;
    } else if (e.amount == null) {
      km -= d?.kmSince ?? 0;
    } else {
      energy += e.amount;
    }
  }
  if (km < MIN_KM) return { km: span, per100: null };
  const per100 = (energy / km) * 100;
  return { km: span, per100: plausible(per100, charging) ? per100 : null };
}

/** Whole-history average of a series over all valid rows. */
export function overallConsumption(
  series: RefuelEntry[],
  charging: boolean,
): { per100: number; costPer100: number | null } | null {
  const { per100, costPer100 } = aggregate(series, sessionDeltas(series, charging), charging);
  return per100 == null ? null : { per100, costPer100 };
}
