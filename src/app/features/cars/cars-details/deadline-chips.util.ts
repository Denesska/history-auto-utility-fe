import { HOME_VIGNETTE_COUNTRY } from '@hau/shared/config/vignette-country.config';
import {
  byUrgency,
  CarDeadlineItem,
  pendingDeadlines,
} from '@hau/shared/utils/deadline-items.util';

export interface DeadlineRemaining {
  key: string;
  params: Record<string, unknown>;
  isOverdue: boolean;
}

/** One chip of the car hub's compact expiry strip. */
export interface DeadlineChip {
  key: string;
  icon: string;
  state: 'warning' | 'overdue';
  labelKey: string;
  /** Plain text shown instead of `labelKey` — see `CarDeadlineItem.label`. */
  label?: string;
  /** Set only for a foreign vignette — the home one needs no flag. */
  flagCode: string | null;
  /** The very short value on the chip itself; null when the item has no number to show. */
  short: { key: string; params: Record<string, unknown> } | null;
  /** The full wording, used for the chip's accessible name. */
  full: DeadlineRemaining;
}

/** Days or km left, in full wording — positive until it goes overdue. */
export function deadlineRemaining(item: CarDeadlineItem): DeadlineRemaining {
  if (item.trackingUnit === 'km' && item.kmRemaining != null) {
    const isOverdue = item.kmRemaining < 0;
    return {
      key: isOverdue
        ? 'cars.details.hub.upcoming.overdueKm'
        : 'cars.details.hub.upcoming.remainingKm',
      params: { km: Math.abs(item.kmRemaining).toLocaleString() },
      isOverdue,
    };
  }

  const days = item.daysLeft ?? 0;
  const isOverdue = days < 0;
  return {
    key: isOverdue
      ? 'cars.details.hub.upcoming.overdueDays'
      : 'cars.details.hub.upcoming.remainingDays',
    params: { count: Math.abs(days) },
    isOverdue,
  };
}

function shortRemaining(item: CarDeadlineItem): DeadlineChip['short'] {
  const base = 'cars.details.hub.expiryStrip.';
  if (item.trackingUnit === 'km' && item.kmRemaining != null) {
    return {
      key: base + (item.kmRemaining < 0 ? 'overdueKm' : 'km'),
      params: { km: Math.abs(item.kmRemaining).toLocaleString() },
    };
  }
  if (item.daysLeft == null) return null;
  return {
    key: base + (item.daysLeft < 0 ? 'overdueDays' : 'days'),
    params: { count: Math.abs(item.daysLeft) },
  };
}

/** Everything that needs attention, most urgent first — independent of the owner's manual order. */
export function buildDeadlineChips(items: CarDeadlineItem[]): DeadlineChip[] {
  return pendingDeadlines(items)
    .sort(byUrgency)
    .map(item => ({
      key: item.key,
      icon: item.icon,
      state: item.state === 'overdue' ? 'overdue' : 'warning',
      labelKey: item.labelKey,
      label: item.label,
      flagCode:
        item.countryCode && item.countryCode !== HOME_VIGNETTE_COUNTRY
          ? item.countryCode
          : null,
      short: shortRemaining(item),
      full: deadlineRemaining(item),
    }));
}
