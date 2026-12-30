export type ReleasePlatform = 'web' | 'android' | 'ios';
export type ReleaseLanguage = 'en' | 'ro' | 'ru';
export type ReleaseCategory = 'feature' | 'improvement' | 'fix' | 'security';
export type ReleaseStatus = 'candidate' | 'published' | 'withdrawn';

export interface ReleaseText {
  title: string;
  description: string;
}

export interface ReleaseEntry {
  id: string;
  category: ReleaseCategory;
  platforms: ReleasePlatform[];
  minimumClientVersion?: string;
  text: { en: ReleaseText; ro?: ReleaseText; ru?: ReleaseText };
}

export interface ReleasePublication {
  at: string;
  build?: number | string;
  withdrawnAt?: string;
}

export interface ReleaseRecord {
  schemaVersion: 1;
  version: string;
  revision: number;
  status: ReleaseStatus;
  published: Record<ReleasePlatform, ReleasePublication | null>;
  entries: ReleaseEntry[];
}

export interface ReleaseNotesIndex {
  schemaVersion: 1;
  releases: ReleaseRecord[];
}

export interface ReleaseClient {
  platform: ReleasePlatform | null;
  /** Null if the installed native client could not be identified. */
  version: string | null;
  build: string | null;
}

export type InstalledRelation = 'installed' | 'newer' | 'earlier' | 'different-build' | 'unknown';
export interface VisibleRelease {
  release: ReleaseRecord;
  publication: ReleasePublication;
  relation: InstalledRelation;
  entries: ReleaseEntry[];
}

const platforms: readonly ReleasePlatform[] = ['web', 'android', 'ios'];
const categories: readonly ReleaseCategory[] = ['feature', 'improvement', 'fix', 'security'];
const statuses: readonly ReleaseStatus[] = ['candidate', 'published', 'withdrawn'];

function object(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function oneOf<T extends string>(value: unknown, options: readonly T[]): value is T {
  return typeof value === 'string' && options.some(option => option === value);
}

function boundedText(value: unknown, limit: number): string | null {
  return typeof value === 'string' && value.length <= limit && value.trim().length > 0
    ? value.trim()
    : null;
}

/** Stable release versions only; never confuse pre-release/dev metadata with a public version. */
export function isStableVersion(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 64
    && /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(value);
}

/** Numeric, not lexicographical, ordering with no floating-point overflow. */
export function compareVersions(a: string, b: string): number | null {
  if (!isStableVersion(a) || !isStableVersion(b)) return null;
  const aa = a.split('.').map(part => BigInt(part));
  const bb = b.split('.').map(part => BigInt(part));
  for (let i = 0; i < aa.length; i++) {
    if (aa[i] !== bb[i]) return aa[i] > bb[i] ? 1 : -1;
  }
  return 0;
}

function translation(value: unknown): ReleaseText | null {
  const item = object(value);
  if (!item) return null;
  const title = boundedText(item['title'], 240);
  const description = boundedText(item['description'], 4000);
  return title && description ? { title, description } : null;
}

function parseEntry(value: unknown): ReleaseEntry | null {
  const item = object(value);
  if (!item) return null;
  const id = boundedText(item['id'], 160);
  const category = item['category'];
  const selected = item['platforms'];
  const minimum = item['minimumClientVersion'];
  const languageText = object(item['text']);
  const english = translation(languageText?.['en']);
  if (!id || !oneOf(category, categories) || !Array.isArray(selected)
    || selected.length < 1 || selected.length > platforms.length
    || !selected.every((part): part is ReleasePlatform => oneOf(part, platforms))
    || new Set(selected).size !== selected.length
    || (minimum !== undefined && !isStableVersion(minimum)) || !english) return null;

  // Older manifests may have untranslated content. Fall back only to verified English text.
  const text: ReleaseEntry['text'] = { en: english };
  const romanian = translation(languageText?.['ro']);
  const russian = translation(languageText?.['ru']);
  if (romanian) text.ro = romanian;
  if (russian) text.ru = russian;
  return { id, category, platforms: selected, text, ...(minimum !== undefined ? { minimumClientVersion: minimum } : {}) };
}

function timestamp(value: unknown): value is string {
  return typeof value === 'string'
    && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)
    && Number.isFinite(Date.parse(value));
}

function parsePublication(value: unknown, platform: ReleasePlatform): ReleasePublication | null | undefined {
  if (value === null) return null;
  const item = object(value);
  if (!item || !timestamp(item['at'])) return undefined;
  const build = item['build'];
  const withdrawnAt = item['withdrawnAt'];
  if (withdrawnAt !== undefined && (!timestamp(withdrawnAt) || Date.parse(withdrawnAt) < Date.parse(item['at']))) return undefined;
  const withdrawal = withdrawnAt === undefined ? {} : { withdrawnAt };
  if (platform === 'android') {
    if (typeof build !== 'number' || !Number.isSafeInteger(build) || build <= 0) return undefined;
    return { at: item['at'], build, ...withdrawal };
  }
  if (platform === 'ios') {
    if (typeof build !== 'string' || !/^\d{1,12}(?:\.\d{1,12}){0,2}$/.test(build)) return undefined;
    return { at: item['at'], build, ...withdrawal };
  }
  return { at: item['at'], ...withdrawal };
}

function parseRecord(value: unknown): ReleaseRecord | null {
  const item = object(value);
  if (!item || item['schemaVersion'] !== 1 || !isStableVersion(item['version'])
    || typeof item['revision'] !== 'number' || !Number.isSafeInteger(item['revision'])
    || item['revision'] < 1 || !oneOf(item['status'], statuses)
    || !Array.isArray(item['entries']) || item['entries'].length > 200) return null;

  const pub = object(item['published']);
  if (!pub) return null;
  const web = parsePublication(pub['web'], 'web');
  const android = parsePublication(pub['android'], 'android');
  const ios = parsePublication(pub['ios'], 'ios');
  if (web === undefined || android === undefined || ios === undefined) return null;
  if (item['status'] === 'candidate' && (web || android || ios)) return null;
  if (item['status'] === 'published' && !web && !android && !ios) return null;
  const entries = item['entries'].map(parseEntry);
  if (entries.some(entry => entry === null)) return null;
  const validEntries = entries.filter((entry): entry is ReleaseEntry => entry !== null);
  if (new Set(validEntries.map(entry => entry.id)).size !== validEntries.length) return null;
  return {
    schemaVersion: 1, version: item['version'], revision: item['revision'], status: item['status'],
    published: { web, android, ios }, entries: validEntries,
  };
}

/** Unknown schema or malformed records fail closed to the bundled archive. */
export function parseReleaseNotes(value: unknown): ReleaseNotesIndex | null {
  const index = object(value);
  if (!index || index['schemaVersion'] !== 1 || !Array.isArray(index['releases'])
    || index['releases'].length > 1000) return null;
  const releases = index['releases'].map(parseRecord);
  if (releases.some(release => release === null)) return null;
  const valid = releases.filter((release): release is ReleaseRecord => release !== null);
  if (new Set(valid.map(release => release.version)).size !== valid.length) return null;
  valid.sort((a, b) => compareVersions(b.version, a.version) ?? 0);
  return { schemaVersion: 1, releases: valid };
}

export function translatedNote(entry: ReleaseEntry, language: string): ReleaseText {
  const primary = language.toLowerCase().split(/[-_]/)[0];
  return primary === 'ro' || primary === 'ru' ? entry.text[primary] ?? entry.text.en : entry.text.en;
}

function compareBuilds(a: string, b: string): number | null {
  const expression = /^\d{1,12}(?:\.\d{1,12}){0,2}$/;
  if (!expression.test(a) || !expression.test(b)) return null;
  const aa = a.split('.').map(part => BigInt(part));
  const bb = b.split('.').map(part => BigInt(part));
  for (let i = 0; i < Math.max(aa.length, bb.length); i++) {
    const lhs = aa[i] ?? 0n;
    const rhs = bb[i] ?? 0n;
    if (lhs !== rhs) return lhs > rhs ? 1 : -1;
  }
  return 0;
}

function installedRelation(release: ReleaseRecord, publication: ReleasePublication, client: ReleaseClient): InstalledRelation {
  if (!client.version) return 'unknown';
  const difference = compareVersions(release.version, client.version);
  if (difference === null) return 'unknown';
  if (difference > 0) return 'newer';
  if (difference < 0) return 'earlier';
  if (client.platform === 'web') return 'installed';
  if (publication.build === undefined || client.build === null) return 'unknown';
  const publishedBuild = String(publication.build);
  if (publishedBuild === client.build) return 'installed';
  const buildDifference = compareBuilds(publishedBuild, client.build);
  return buildDifference === 1 ? 'newer' : buildDifference === -1 ? 'earlier' : 'different-build';
}

/** Candidates and withdrawn releases never appear in the customer-facing list. */
export function visibleReleases(index: ReleaseNotesIndex, client: ReleaseClient, now = Date.now()): VisibleRelease[] {
  const platform = client.platform;
  if (!platform) return [];
  return index.releases.flatMap(release => {
    const publication = release.published[platform];
    if (release.status !== 'published' || !publication || publication.withdrawnAt || Date.parse(publication.at) > now) return [];
    return [{
      release, publication, relation: installedRelation(release, publication, client),
      entries: release.entries.filter(entry => entry.platforms.includes(platform)),
    }];
  });
}
/** Public delivery contains published or historical withdrawn records only, without private fields. */
export function parsePublicReleaseNotes(value: unknown, now = Date.now()): ReleaseNotesIndex | null {
  const keys = (raw: unknown, required: string[], optional: string[] = []): raw is Record<string, unknown> => {
    const item = object(raw);
    return !!item && required.every(key => Object.hasOwn(item, key))
      && Object.keys(item).every(key => required.includes(key) || optional.includes(key));
  };
  if (!keys(value, ['schemaVersion', 'releases']) || !Array.isArray(value['releases'])) return null;
  const parsed = parseReleaseNotes(value);
  if (!parsed) return null;
  for (const raw of value['releases']) {
    if (!keys(raw, ['schemaVersion', 'version', 'revision', 'status', 'published', 'entries'])
      || raw['status'] === 'candidate' || !keys(raw['published'], ['web', 'android', 'ios'])
      || !Array.isArray(raw['entries'])) return null;
    const publications = raw['published'];
    for (const platform of platforms) {
      const pub = publications[platform];
      if (pub === null) continue;
      if (!keys(pub, platform === 'web' ? ['at'] : ['at', 'build'], ['withdrawnAt'])
        || !timestamp(pub['at']) || Date.parse(pub['at']) > now
        || (pub['withdrawnAt'] !== undefined && (!timestamp(pub['withdrawnAt']) || Date.parse(pub['withdrawnAt']) > now))
        || (platform === 'android' && Number(pub['build']) > 2100000000)) return null;
    }
    for (const rawEntry of raw['entries']) {
      if (!keys(rawEntry, ['id', 'category', 'platforms', 'text'], ['minimumClientVersion'])
        || typeof rawEntry['id'] !== 'string' || !/^[a-zA-Z0-9._-]{1,120}$/.test(rawEntry['id'])
        || !keys(rawEntry['text'], ['en'], ['ro', 'ru'])) return null;
      for (const text of Object.values(rawEntry['text'])) {
        if (!keys(text, ['title', 'description']) || !boundedText(text['title'], 140)
          || !boundedText(text['description'], 1000)) return null;
      }
    }
  }
  return parsed;
}

/** Never silently replace a previously verified archive by missing history or a stale revision. */
export function isNonRegressingArchive(previous: ReleaseNotesIndex, incoming: ReleaseNotesIndex): boolean {
  const byVersion = new Map(incoming.releases.map(release => [release.version, release]));
  return previous.releases.every(old => {
    const updated = byVersion.get(old.version);
    return !!updated && (updated.revision > old.revision
      || (updated.revision === old.revision && JSON.stringify(updated) === JSON.stringify(old)));
  });
}

export const RELEASE_NOTES_PUBLIC_URL = 'https://app.denhau.ro/release-notes/index.json';
