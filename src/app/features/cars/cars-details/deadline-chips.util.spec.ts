import { CarDeadlineItem } from '@hau/shared/utils/deadline-items.util';
import { buildDeadlineChips } from './deadline-chips.util';

function item(patch: Partial<CarDeadlineItem>): CarDeadlineItem {
  return {
    key: 'doc:RCA',
    sourceId: 'documents',
    carId: 1,
    kind: 'document',
    labelKey: 'documents.types.RCA',
    icon: 'shield-checkmark-outline',
    state: 'warning',
    progressPercent: 90,
    daysLeft: 25,
    kmRemaining: null,
    trackingUnit: 'date',
    fromDate: null,
    dueDate: null,
    lastMileage: null,
    documentId: null,
    maintenanceRecordId: null,
    countryCode: null,
    ...patch,
  };
}

describe('buildDeadlineChips', () => {
  it('skips items that are fine', () => {
    expect(buildDeadlineChips([item({ state: 'ok' })])).toEqual([]);
  });

  it('orders by urgency, not by the given order, without mutating the input', () => {
    const items = [
      item({ key: 'a', progressPercent: 80 }),
      item({ key: 'b', progressPercent: 95 }),
      item({ key: 'c', state: 'overdue', daysLeft: -3 }),
    ];
    expect(buildDeadlineChips(items).map(c => c.key)).toEqual(['c', 'b', 'a']);
    expect(items.map(i => i.key)).toEqual(['a', 'b', 'c']);
  });

  it('uses the overdue wording for past days and km', () => {
    const [days, km] = buildDeadlineChips([
      item({ state: 'overdue', daysLeft: -3, progressPercent: 100 }),
      item({
        key: 'm',
        state: 'overdue',
        trackingUnit: 'km',
        daysLeft: null,
        kmRemaining: -500,
        progressPercent: 90,
      }),
    ]);
    expect(days.short).toEqual({
      key: 'cars.details.hub.expiryStrip.overdueDays',
      params: { count: 3 },
    });
    expect(km.short).toEqual({
      key: 'cars.details.hub.expiryStrip.overdueKm',
      params: { km: '500' },
    });
    expect(km.full.key).toBe('cars.details.hub.upcoming.overdueKm');
  });

  it('flags only foreign vignettes', () => {
    const chips = buildDeadlineChips([
      item({ key: 'ro', countryCode: 'RO' }),
      item({ key: 'hu', countryCode: 'HU' }),
    ]);
    expect(chips.map(c => c.flagCode)).toEqual([null, 'HU']);
  });
});
