import { FUEL_PUMP_ICON_NAME } from '@hau/shared/icons/fuel-pump.icon';
import { TripExpenseCategory } from './trips.model';

export interface TripCategoryConfig {
  value: TripExpenseCategory;
  /** Transloco key, e.g. `trips.category.FUEL`. */
  labelKey: string;
  /** Ionicon name (FUEL uses the custom, globally registered fuel-pump icon). */
  icon: string;
  /** `var(--hau-trip-*)` accent, defined in `theme/hau-design-system.scss`. */
  colorVar: string;
  /** Translucent tint of `colorVar` for icon chips / backgrounds. */
  tintVar: string;
}

const tint = (colorVar: string): string => `color-mix(in srgb, ${colorVar} 16%, transparent)`;

function cfg(
  value: TripExpenseCategory,
  icon: string,
  token: string,
): TripCategoryConfig {
  const colorVar = `var(--hau-trip-${token})`;
  return { value, labelKey: `trips.category.${value}`, icon, colorVar, tintVar: tint(colorVar) };
}

/** Single source of truth for the 9 trip expense categories, in display order. */
export const TRIP_CATEGORY_CONFIG: TripCategoryConfig[] = [
  cfg('FUEL', FUEL_PUMP_ICON_NAME, 'fuel'),
  cfg('ACCOMMODATION', 'bed-outline', 'accommodation'),
  cfg('FOOD', 'restaurant-outline', 'food'),
  cfg('TOLLS', 'trail-sign-outline', 'tolls'),
  cfg('PARKING', 'car-outline', 'parking'),
  cfg('FINES', 'warning-outline', 'fines'),
  cfg('ACTIVITIES', 'ticket-outline', 'activities'),
  cfg('SHOPPING', 'bag-handle-outline', 'shopping'),
  cfg('OTHER', 'ellipsis-horizontal-circle-outline', 'other'),
];

export const TRIP_CATEGORY_BY_VALUE: Record<TripExpenseCategory, TripCategoryConfig> =
  Object.fromEntries(TRIP_CATEGORY_CONFIG.map(c => [c.value, c])) as Record<
    TripExpenseCategory,
    TripCategoryConfig
  >;

export function tripCategoryConfig(category: TripExpenseCategory): TripCategoryConfig {
  return TRIP_CATEGORY_BY_VALUE[category] ?? TRIP_CATEGORY_BY_VALUE.OTHER;
}
