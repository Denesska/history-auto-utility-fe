import { InjectionToken, Provider, Signal } from '@angular/core';
import { FabAction } from '@hau/core/fab-action.service';
import { MAX_BOTTOM_BAR_ITEMS, NavDestination } from '@hau/core/navigation/nav-destinations';
import type { ResolvedBottomBarEntry } from '@hau/core/navigation/navigation-preferences.service';

/**
 * A temporary claim a feature makes on the mobile bottom bar while something is going on (e.g. a
 * trip in progress): its destination takes the last slot and the shell's centre "+" changes
 * meaning. Feature-agnostic, like `NavDestination` — see core/navigation/BOTTOM-BAR.md.
 */
export interface NavTakeover {
  /** Id of the registered NavDestination shown in the last slot, before Account. It must have `allLink`. */
  destinationId: string;
  /** What the shell's centre "+" does while the takeover is active. */
  fab: FabAction;
  /** True for a url whose own page action should keep the "+" (e.g. the trip's own report page). */
  pageKeepsFab(url: string): boolean;
  /** The car the activity is about: add forms preselect it (see `NavigationPreferencesService.defaultAddCarId`). */
  carId?: number;
}

/** The car an add form starts on: the first candidate that is in `allowed`, else the first allowed one. */
export function pickAddCarId(
  candidates: readonly (number | null | undefined)[],
  allowed: readonly number[],
): number | null {
  return candidates.find((id): id is number => id != null && allowed.includes(id)) ?? allowed[0] ?? null;
}

export const NAV_TAKEOVER = new InjectionToken<Signal<NavTakeover | null>[]>('NAV_TAKEOVER');

/** Registers one feature's takeover signal at the composition root (multi provider). */
export function provideNavTakeover(factory: () => Signal<NavTakeover | null>): Provider {
  return { provide: NAV_TAKEOVER, useFactory: factory, multi: true };
}

/**
 * The slots to show while `takeover` is active: its destination appended last (always the
 * all-cars page), replacing the last chosen slot when the bar is full. Display only — the saved
 * preference is never touched. Returns `entries` unchanged with no takeover, or when its
 * destination isn't in `available`.
 */
export function applyTakeover(
  entries: ResolvedBottomBarEntry[],
  takeover: NavTakeover | null,
  available: readonly NavDestination[],
): ResolvedBottomBarEntry[] {
  if (!takeover) return entries;
  const destination = available.find(d => d.id === takeover.destinationId);
  if (!destination) return entries;
  const others = entries.filter(e => e.destination.id !== destination.id).slice(0, MAX_BOTTOM_BAR_ITEMS - 1);
  return [...others, { rawId: `${destination.id}:all`, destination, carId: null, isAll: true }];
}
