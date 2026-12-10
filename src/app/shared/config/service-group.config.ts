import { MaintenanceRecordDto } from '@hau/autogenapi/models';
import { FUEL_PUMP_ICON_NAME } from '@hau/shared/icons/fuel-pump.icon';
import { PlanItemKey } from '@hau/shared/config/plan-item.catalog';

/**
 * Service groups: the "which system was worked on" view of a record, used for the history
 * icon, the filter panel and the detail header.
 *
 * Groups are NOT stored. They are computed from the record's ticked items (`plan_items`),
 * so one record can belong to several groups and a group can never disagree with what the
 * user ticked. `service_category` is only a fallback for fuel entries and legacy records
 * saved without items.
 */
export type ServiceGroupKey =
    | 'ROUTINE'
    | 'ENGINE'
    | 'TRANSMISSION'
    | 'BRAKES'
    | 'SUSPENSION'
    | 'COOLING'
    | 'ELECTRICAL'
    | 'BODY'
    | 'INSPECTION'
    | 'FUEL'
    | 'GENERAL';

export interface ServiceGroupConfig {
    key: ServiceGroupKey;
    labelKey: string;
    /** Ionicon name (kebab-case); components must register it via addIcons. */
    icon: string;
}

/** Display order of the filter panel and tiebreak for a record's primary group. */
export const SERVICE_GROUPS: ServiceGroupConfig[] = [
    { key: 'ROUTINE',      labelKey: 'maintenance.groups.routine',      icon: 'repeat-outline' },
    { key: 'ENGINE',       labelKey: 'maintenance.groups.engine',       icon: 'construct-outline' },
    { key: 'TRANSMISSION', labelKey: 'maintenance.groups.transmission', icon: 'cog-outline' },
    { key: 'BRAKES',       labelKey: 'maintenance.groups.brakes',       icon: 'disc-outline' },
    { key: 'SUSPENSION',   labelKey: 'maintenance.groups.suspension',   icon: 'swap-vertical-outline' },
    { key: 'COOLING',      labelKey: 'maintenance.groups.cooling',      icon: 'thermometer-outline' },
    { key: 'ELECTRICAL',   labelKey: 'maintenance.groups.electrical',   icon: 'flash-outline' },
    { key: 'BODY',         labelKey: 'maintenance.groups.body',         icon: 'car-sport-outline' },
    { key: 'INSPECTION',   labelKey: 'maintenance.groups.inspection',   icon: 'shield-checkmark-outline' },
    { key: 'FUEL',         labelKey: 'maintenance.groups.fuel',         icon: FUEL_PUMP_ICON_NAME },
    { key: 'GENERAL',      labelKey: 'maintenance.groups.general',      icon: 'list-outline' },
];

export const SERVICE_GROUP_ICON_NAMES = SERVICE_GROUPS.map(g => g.icon).filter(i => i !== FUEL_PUMP_ICON_NAME);

export const PLAN_ITEM_TO_GROUP: Record<PlanItemKey, ServiceGroupKey> = {
    ENGINE_OIL: 'ROUTINE',
    AIR_FILTER: 'ROUTINE',
    CABIN_FILTER: 'ROUTINE',
    FUEL_FILTER: 'ROUTINE',
    TIRES: 'ROUTINE',
    TIMING_BELT: 'ENGINE',
    ENGINE_REPAIR: 'ENGINE',
    GEARBOX_OIL: 'TRANSMISSION',
    DIFFERENTIAL_OIL: 'TRANSMISSION',
    BRAKE_FLUID: 'BRAKES',
    BRAKE_PARTS: 'BRAKES',
    SUSPENSION: 'SUSPENSION',
    POWER_STEERING_FLUID: 'SUSPENSION',
    COOLANT: 'COOLING',
    AC_SERVICE: 'COOLING',
    BATTERY: 'ELECTRICAL',
    LIGHTS: 'ELECTRICAL',
    ELECTRICAL: 'ELECTRICAL',
    BODYWORK: 'BODY',
    INSPECTION: 'INSPECTION',
};

/** Records saved before items existed only carry the old category. */
const LEGACY_CATEGORY_TO_GROUP: Record<string, ServiceGroupKey> = {
    OIL_CHANGE: 'ROUTINE',
    FILTER_SERVICE: 'ROUTINE',
    TIRE_SERVICE: 'ROUTINE',
    ENGINE_SERVICE: 'ENGINE',
    TRANSMISSION_SERVICE: 'TRANSMISSION',
    BRAKE_SERVICE: 'BRAKES',
    FLUID_SERVICE: 'COOLING',
    BATTERY_SERVICE: 'ELECTRICAL',
    LIGHT_SERVICE: 'ELECTRICAL',
    INSPECTION: 'INSPECTION',
    COMBUSTIBIL: 'FUEL',
    OTHER: 'GENERAL',
};

const GROUP_BY_KEY = new Map(SERVICE_GROUPS.map(g => [g.key, g]));

export function serviceGroupConfig(key: ServiceGroupKey): ServiceGroupConfig {
    return GROUP_BY_KEY.get(key) ?? GROUP_BY_KEY.get('GENERAL')!;
}

type GroupSource = Pick<MaintenanceRecordDto, 'service_category' | 'plan_items'> & { custom_items?: string[] | null };

/** Groups a record belongs to, in display order. Never empty. */
export function groupsOfRecord(rec: GroupSource): ServiceGroupKey[] {
    if (rec.service_category === 'COMBUSTIBIL') return ['FUEL'];
    const found = new Set<ServiceGroupKey>();
    for (const item of rec.plan_items ?? []) {
        const g = PLAN_ITEM_TO_GROUP[item];
        if (g) found.add(g);
    }
    if (found.size) return SERVICE_GROUPS.map(g => g.key).filter(k => found.has(k));
    if (rec.custom_items?.length) return ['GENERAL'];
    return [LEGACY_CATEGORY_TO_GROUP[rec.service_category] ?? 'GENERAL'];
}

/** The group whose icon represents the record. */
export function primaryGroupOfRecord(rec: GroupSource): ServiceGroupConfig {
    return serviceGroupConfig(groupsOfRecord(rec)[0]);
}
