import { DocumentDto } from '@hau/autogenapi/models';
import { TranslocoService } from '@jsverse/transloco';
import { daysUntil } from '@hau/shared/utils/date-math.util';
import {
  HOME_VIGNETTE_COUNTRY,
  isForeignVignette,
  vignetteCountryOf,
} from '@hau/shared/config/vignette-country.config';
import { OTHER_DOCUMENT_TYPE } from '@hau/shared/utils/other-document.util';

/**
 * Expiry of the car's own document of this type (the active one if several).
 * Foreign (travel) vignettes never count here — for 'ROV' this is the home vignette.
 */
export function getDocExpiry(
  docs: DocumentDto[] | null | undefined,
  type: string,
): string | null {
  return getDocValidity(docs, type)?.expiryDate ?? null;
}

/**
 * Same pick as `getDocExpiry()`, with the issue date too — needed for the proportional warning window.
 * Chain-aware: when a newer document of this type exists (continuous or after a gap), the result is
 * that newer document — the one alerts target (`CoverageChain.warnTarget`), with its own issue date so
 * the warning window scales with its own period — see `getCoverageChain()`.
 */
export function getDocValidity(
  docs: DocumentDto[] | null | undefined,
  type: string,
): { issueDate: string | null; expiryDate: string } | null {
  if (!docs) return null;
  const chain = getCoverageChain(docs, type);
  if (chain) {
    return {
      issueDate: chain.warnTarget.issue_date ?? null,
      expiryDate: chain.warnTarget.expiry_date!,
    };
  }
  const matches = docs.filter(
    d => d.document_type === type && d.expiry_date && !isForeignVignette(d),
  );
  const doc = matches.find(d => d.is_active !== false) ?? matches[0];
  return doc
    ? { issueDate: doc.issue_date ?? null, expiryDate: doc.expiry_date! }
    : null;
}

/** Continuous coverage of one document type: the document covering today plus every follow-up that starts right after. */
export interface CoverageChain {
  /** Ordered, anchor first. */
  docs: DocumentDto[];
  /** The document covering today (or the latest-expiry one when none does). */
  anchor: DocumentDto;
  /** The document whose expiry ends the continuous coverage. */
  last: DocumentDto;
  /** Anchor's issue date (null when unknown). */
  start: Date | null;
  /** Expiry of the last document. */
  end: Date;
  /** Days until `end`, same rounding as `calcDocStatus`. */
  daysLeft: number;
  /** % of [start, end] already elapsed (0-100), null without a start. */
  progressPercent: number | null;
  /** More than one document in the chain. */
  isCombined: boolean;
  /** Each document's span as % of [start, end] — for a segmented bar. */
  segments: { doc: DocumentDto; startPct: number; endPct: number }[];
  /** Anchor's expiry when combined (where one document hands over to the next). */
  handoffDate: Date | null;
  /**
   * The document alerts/warnings must target: the latest-expiry active document of the group when a
   * newer one exists (even after a gap — the current one is then not warned about), else `last`.
   * Equals `last` for a chain with nothing newer.
   */
  warnTarget: DocumentDto;
  /**
   * Set when `warnTarget` is a newer document NOT joined to the chain (starts 2+ days after the
   * chain end): informational only — `uncoveredDays` days (>= 1) without cover from `start`
   * (ISO issue date of the newer document). Never drives a warning.
   */
  gap: { start: string; uncoveredDays: number } | null;
}

const DAY_MS = 86_400_000;

const dayStart = (iso: string): Date => new Date(iso.slice(0, 10) + 'T00:00:00');

/**
 * Builds the continuous-coverage chain for one document type (and, for ROV, one country — home
 * 'RO' unless `opts.country` says otherwise). Only active documents with an expiry date count.
 * - Anchor: the document covering today (latest expiry if several); if none covers today, the
 *   latest-expiry document, chain of one.
 * - Extend: repeatedly add the document with the latest expiry among those that expire after the
 *   chain's end and start no later than the day after it (no issue date counts as starting right
 *   away). A gap of 2+ days stops the chain.
 * - Newer document after a gap: the chain (and the combined bar) stays continuous-only, but
 *   `warnTarget` points at the latest-expiry document expiring after the chain end, so alerts skip
 *   the current document. Must stay in sync with the backend's identical rule.
 * OTHER documents are unrelated to one another, so they never form a chain.
 */
export function getCoverageChain(
  docs: readonly DocumentDto[] | null | undefined,
  docType: string,
  opts?: { country?: string | null },
): CoverageChain | null {
  if (docType === OTHER_DOCUMENT_TYPE) return null;
  const wantCountry =
    docType === 'ROV' ? (opts?.country || HOME_VIGNETTE_COUNTRY) : null;
  const pool = (docs ?? []).filter(
    d =>
      d.document_type === docType &&
      !!d.expiry_date &&
      d.is_active !== false &&
      (docType !== 'ROV' || vignetteCountryOf(d) === wantCountry),
  );
  if (!pool.length) return null;

  const expiryOf = (d: DocumentDto) => dayStart(d.expiry_date!).getTime();
  const latest = (list: DocumentDto[]) =>
    list.reduce((a, b) => (expiryOf(b) > expiryOf(a) ? b : a));

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const covering = pool.filter(
    d =>
      (!d.issue_date || dayStart(d.issue_date).getTime() <= today.getTime()) &&
      expiryOf(d) >= today.getTime(),
  );
  const anchor = latest(covering.length ? covering : pool);

  const chain: DocumentDto[] = [anchor];
  let chainEnd = expiryOf(anchor);
  for (;;) {
    const next = pool.filter(
      d =>
        !chain.includes(d) &&
        expiryOf(d) > chainEnd &&
        (!d.issue_date || dayStart(d.issue_date).getTime() <= chainEnd + DAY_MS),
    );
    if (!next.length) break;
    const pick = latest(next);
    chain.push(pick);
    chainEnd = expiryOf(pick);
  }

  const last = chain[chain.length - 1];
  // A newer document that did not join the chain (gap): it takes over the alerts.
  const newer = pool.filter(d => !chain.includes(d) && expiryOf(d) > chainEnd);
  const warnTarget = newer.length ? latest(newer) : last;
  const gap =
    warnTarget !== last && warnTarget.issue_date
      ? {
          start: warnTarget.issue_date,
          // Expiry day itself is covered, so the day after it is not counted.
          uncoveredDays: Math.max(
            1,
            Math.round((dayStart(warnTarget.issue_date).getTime() - chainEnd) / DAY_MS) - 1,
          ),
        }
      : null;
  const start = anchor.issue_date ? dayStart(anchor.issue_date) : null;
  const end = new Date(last.expiry_date!);
  const daysLeft = Math.ceil((end.getTime() - Date.now()) / DAY_MS);

  const startMs = start?.getTime() ?? null;
  const progressPercent =
    startMs !== null && end.getTime() > startMs
      ? Math.min(
          100,
          Math.max(
            0,
            Math.round(((Date.now() - startMs) / (end.getTime() - startMs)) * 100),
          ),
        )
      : null;

  // Segment geometry; without a known start assume the common one-year window for the anchor.
  const spanStart = startMs ?? expiryOf(anchor) - 365 * DAY_MS;
  const spanEnd = expiryOf(last);
  const total = Math.max(1, spanEnd - spanStart);
  const pct = (ms: number) => Math.min(100, Math.max(0, ((ms - spanStart) / total) * 100));
  let prevEnd = spanStart;
  const segments = chain.map((doc, i) => {
    const segStart =
      i === 0 ? spanStart : doc.issue_date ? Math.max(dayStart(doc.issue_date).getTime(), spanStart) : prevEnd;
    const segEnd = expiryOf(doc);
    prevEnd = segEnd;
    return { doc, startPct: pct(segStart), endPct: pct(segEnd) };
  });

  return {
    docs: chain,
    anchor,
    last,
    start,
    end,
    daysLeft,
    progressPercent,
    isCombined: chain.length > 1,
    segments,
    handoffDate: chain.length > 1 ? new Date(anchor.expiry_date!) : null,
    warnTarget,
    gap,
  };
}

/** The chain a given document belongs to (as anchor or follow-up), or null when it is not part of its type's current coverage chain. */
export function coverageChainFor(
  doc: DocumentDto,
  allDocsOfCar: readonly DocumentDto[] | null | undefined,
): CoverageChain | null {
  const chain = getCoverageChain(allDocsOfCar, doc.document_type, {
    country: vignetteCountryOf(doc),
  });
  return chain && chain.docs.some(d => d.id === doc.id) ? chain : null;
}

/**
 * ISO end of the coverage chain when `doc` is in a combined chain but is not its last document
 * (the next one takes over), else null. Used for the "continued by the next document" hint.
 */
export function continuedUntilFor(
  doc: DocumentDto,
  allDocsOfCar: readonly DocumentDto[] | null | undefined,
): string | null {
  const chain = coverageChainFor(doc, allDocsOfCar);
  if (!chain || !chain.isCombined || chain.last.id === doc.id) return null;
  return chain.last.expiry_date ?? null;
}

/** How long an expired deadline pill stays on the car list (greyed out) before it disappears. */
export const EXPIRED_PILL_GRACE_DAYS = 14;

export type PillExpiryState = 'active' | 'expired' | 'hidden';

/**
 * Car-list pill state for a deadline date: not expired yet → 'active'; expired
 * for at most `EXPIRED_PILL_GRACE_DAYS` → 'expired' (shown greyed out); longer
 * ago, or no date at all → 'hidden'.
 */
export function pillExpiryState(
  date: string | null | undefined,
): PillExpiryState {
  const days = daysUntil(date);
  if (days === null) return 'hidden';
  if (days >= 0) return 'active';
  return days >= -EXPIRED_PILL_GRACE_DAYS ? 'expired' : 'hidden';
}

/**
 * Every vignette currently in force for a car — the home (Romanian) one and
 * any foreign travel ones alike — one per country, the longest-lasting when
 * there are several, for the small flag pills next to the car's own
 * deadlines. They all render the same way (flag + days left); a vignette
 * whose own validity window has already passed simply isn't in this list any
 * more, home or foreign — unless `graceDays` keeps it for that many days after
 * expiry (negative `daysLeft`).
 */
export function activeVignettes(
  docs: DocumentDto[] | null | undefined,
  graceDays = 0,
): { country: string; daysLeft: number }[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const byCountry = new Map<string, number>();
  for (const d of docs ?? []) {
    if (d.document_type !== 'ROV' || !d.expiry_date || d.is_active === false)
      continue;
    if (
      d.issue_date &&
      new Date(d.issue_date.slice(0, 10) + 'T00:00:00') > today
    )
      continue;
    const daysLeft = Math.round(
      (new Date(d.expiry_date.slice(0, 10) + 'T00:00:00').getTime() -
        today.getTime()) /
        86_400_000,
    );
    if (daysLeft < -graceDays) continue;
    const country = vignetteCountryOf(d)!;
    byCountry.set(country, Math.max(daysLeft, byCountry.get(country) ?? -1));
  }
  return [...byCountry].map(([country, daysLeft]) => ({ country, daysLeft }));
}

export type DocUrgency = 'expired' | 'critical' | 'warning' | 'ok';

export function docUrgencyClass(days: number): DocUrgency {
  if (days < 0) return 'expired';
  if (days <= 7) return 'critical';
  if (days <= 14) return 'warning';
  return 'ok';
}

export type DocStatus = 'valid' | 'expiring' | 'expired' | 'no-expiry';

/** The "expiring soon" window never exceeds this — a 1-year document warns 30 days ahead. */
export const MAX_EXPIRING_WINDOW_DAYS = 30;
/** Share of the validity period that counts as "expiring soon". */
const EXPIRING_WINDOW_SHARE = 0.1;

/**
 * How many days before its expiry a document starts counting as "expiring soon":
 * ~10% of its validity period, rounded to whole days, at least 1 and at most 30
 * (7 days → 1, 30 days → 3, 90 days → 9, 1 year → 30). Without an issue date
 * the period is unknown, so the 30-day cap applies.
 */
export function expiringWindowDays(
  issueDate: string | null | undefined,
  expiryDate: string | null | undefined,
): number {
  if (!issueDate || !expiryDate) return MAX_EXPIRING_WINDOW_DAYS;
  const periodDays = Math.round(
    (new Date(expiryDate).getTime() - new Date(issueDate).getTime()) /
      86_400_000,
  );
  if (!(periodDays > 0)) return MAX_EXPIRING_WINDOW_DAYS;
  return Math.min(
    MAX_EXPIRING_WINDOW_DAYS,
    Math.max(1, Math.round(periodDays * EXPIRING_WINDOW_SHARE)),
  );
}

/**
 * Status + days-left for a single document, used across every doc list/detail
 * view. Pass the issue date so "expiring" scales with the validity period
 * (see `expiringWindowDays`); without it the 30-day window applies.
 */
export function calcDocStatus(
  expiryDate: string | null | undefined,
  issueDate?: string | null,
): { status: DocStatus; daysLeft: number | null } {
  if (!expiryDate) return { status: 'no-expiry', daysLeft: null };
  const daysLeft = Math.ceil(
    (new Date(expiryDate).getTime() - Date.now()) / 86_400_000,
  );
  if (daysLeft < 0) return { status: 'expired', daysLeft };
  if (daysLeft <= expiringWindowDays(issueDate, expiryDate))
    return { status: 'expiring', daysLeft };
  return { status: 'valid', daysLeft };
}

/**
 * Ids of the expired documents that are only history for their car. Documents
 * are grouped by kind — same car, same `document_type`, and for vignettes the
 * same country (null = RO). Within a kind:
 * - if any document is not expired (valid, expiring or without an expiry date),
 *   every expired one is superseded — a not-expired document always runs past it;
 * - otherwise only the most recently expired one stays (the real "renew this"
 *   signal), and the older expired ones are superseded.
 * OTHER documents are unrelated to one another: each is a kind of its own.
 */
export function supersededDocumentIds(
  docs: readonly DocumentDto[] | null | undefined,
): Set<number> {
  const kindOf = (d: DocumentDto) =>
    d.document_type === OTHER_DOCUMENT_TYPE
      ? `${d.document_type}|${d.id}`
      : `${d.car_id}|${d.document_type}|${vignetteCountryOf(d) ?? ''}`;
  const expired = (d: DocumentDto) =>
    calcDocStatus(d.expiry_date).status === 'expired';
  const expiryTime = (d: DocumentDto) => new Date(d.expiry_date!).getTime();

  const byKind = new Map<string, DocumentDto[]>();
  for (const d of docs ?? []) {
    const kind = kindOf(d);
    byKind.set(kind, [...(byKind.get(kind) ?? []), d]);
  }

  const superseded = new Set<number>();
  for (const group of byKind.values()) {
    const expiredDocs = group.filter(expired);
    if (!expiredDocs.length) continue;
    const hasCurrent = expiredDocs.length < group.length;
    // Latest expiry first; same day → the newer row (higher id) wins.
    const [latest, ...older] = [...expiredDocs].sort(
      (a, b) => expiryTime(b) - expiryTime(a) || b.id - a.id,
    );
    if (hasCurrent) superseded.add(latest.id);
    older.forEach(d => superseded.add(d.id));
  }
  return superseded;
}

/** % of the validity window already elapsed (0-100), or null if issue/expiry dates are missing. */
export function calcDocProgress(
  issueDate: string | null | undefined,
  expiryDate: string | null | undefined,
): number | null {
  if (!issueDate || !expiryDate) return null;
  const start = new Date(issueDate).getTime();
  const end = new Date(expiryDate).getTime();
  if (end <= start) return null;
  const pct = ((Date.now() - start) / (end - start)) * 100;
  return Math.min(100, Math.max(0, Math.round(pct)));
}

export type DocCtaStyle = 'solid' | 'outline' | 'none';

export function docCtaFor(
  status: DocStatus,
  transloco: TranslocoService,
): { label: string; style: DocCtaStyle } {
  switch (status) {
    case 'expired':
      return {
        label: transloco.translate('documents.cta.renew'),
        style: 'solid',
      };
    case 'expiring':
      return {
        label: transloco.translate('documents.cta.schedule'),
        style: 'outline',
      };
    default:
      return { label: '', style: 'none' };
  }
}
