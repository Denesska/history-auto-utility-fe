/**
 * Public entry point for the settings feature. Other features and the shell
 * must import settings only through this barrel — never via a deep
 * `@hau/features/settings/**` path. See "Feature boundaries" in CLAUDE.md.
 *
 * The application composition root uses this service to implement the
 * core user preferences contract.
 */
export { SettingsService } from './settings.service';
