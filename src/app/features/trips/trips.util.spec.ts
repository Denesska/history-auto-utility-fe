import { carOdometer, suggestEndMileage, toNumberOrNull } from './trips.util';

const refuel = (day: string, mileage: number | null) => ({ spent_at: `2026-12-${day}T12:00:00.000Z`, mileage });

describe('suggestEndMileage', () => {
  const trip = { start_mileage: 1000, expenses: [refuel('20', 1800), refuel('10', 1200), refuel('22', null)] };

  it('uses the latest refuel that has an odometer', () => {
    expect(suggestEndMileage(trip, null)).toBe(1800);
    expect(suggestEndMileage(trip, 1500)).toBe(1800);
  });

  it('uses the car odometer when it is higher, or when there is no refuel', () => {
    expect(suggestEndMileage(trip, 1950)).toBe(1950);
    expect(suggestEndMileage({ start_mileage: null }, 1950)).toBe(1950);
  });

  it('suggests nothing when unknown or below the start odometer', () => {
    expect(suggestEndMileage({ start_mileage: null, expenses: [] }, null)).toBeNull();
    expect(suggestEndMileage({ start_mileage: 2000, expenses: [] }, 1500)).toBeNull();
  });
});

describe('carOdometer', () => {
  it('prefers the live reading over the purchase one', () => {
    expect(carOdometer({ actual_mileage: 500, current_mileage: 100 })).toBe(500);
    expect(carOdometer({ actual_mileage: null, current_mileage: 100 })).toBe(100);
    expect(carOdometer(null)).toBeNull();
  });
});

describe('toNumberOrNull', () => {
  it('turns typed text into a number and empty into null', () => {
    expect(toNumberOrNull('53100')).toBe(53100);
    expect(toNumberOrNull('')).toBeNull();
  });
});
