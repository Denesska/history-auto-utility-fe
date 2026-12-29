import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import packageJson from '../../../../package.json';

export interface ClientInfo {
  version: string;
  /** Android versionCode / iOS build number; null on the web and until the native side answered. */
  build: number | null;
}

let info: ClientInfo = { version: packageJson.version, build: null };
let loading: Promise<ClientInfo> | null = null;

/** What the running app is, as far as known right now (used by the request headers). */
export function currentClientInfo(): ClientInfo {
  return info;
}

/** Asks the native side once for the installed version and build; falls back to the bundled version. */
export function loadClientInfo(): Promise<ClientInfo> {
  if (!Capacitor.isNativePlatform()) return Promise.resolve(info);
  loading ??= App.getInfo().then(
    native => {
      const build = Number(native.build);
      info = { version: native.version || info.version, build: Number.isInteger(build) && build > 0 ? build : null };
      return info;
    },
    () => {
      loading = null;
      return info;
    },
  );
  return loading;
}
