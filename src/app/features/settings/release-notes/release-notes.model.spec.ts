import { compareVersions, parseReleaseNotes, translatedNote, visibleReleases } from './release-notes.model';

const at = '2026-01-02T10:00:00Z';
const publication = { web: { at }, android: { at, build: 6007 }, ios: null };
const note = {
  id: 'one', category: 'fix', platforms: ['web', 'android'],
  text: { en: { title: 'English', description: 'Details' }, ro: { title: 'Romanian', description: 'Details' } },
};
function record(version = '0.6.7', status = 'published', published = publication) {
  return { schemaVersion: 1, version, revision: 1, status, published, entries: [note] };
}
function index(...releases: unknown[]) {
  return { schemaVersion: 1, releases };
}

describe('release notes archive', () => {
  it('orders stable versions numerically and rejects prerelease or invalid versions', () => {
    expect(compareVersions('0.10.0', '0.9.9')).toBe(1);
    expect(compareVersions('0.6.7', '0.6.7')).toBe(0);
    expect(compareVersions('01.6.7', '1.6.7')).toBeNull();
    expect(compareVersions('0.6.7-alpha', '0.6.7')).toBeNull();
    const parsed = parseReleaseNotes(index(record('0.9.9'), record('0.10.0')))!;
    expect(parsed.releases.map(release => release.version)).toEqual(['0.10.0', '0.9.9']);
  });

  it('does not show a candidate, withdrawn entry or future publication', () => {
    const parsed = parseReleaseNotes(index(
      record('0.6.7'), record('0.6.8', 'candidate', { web: null, android: null, ios: null } as unknown as typeof publication), record('0.6.5', 'withdrawn'),
      record('0.6.9', 'published', { ...publication, web: { at: '2099-01-01T10:00:00Z' } }),
    ))!;
    const web = visibleReleases(parsed, { platform: 'web', version: '0.6.6', build: null });
    expect(web.map(item => item.release.version)).toEqual(['0.6.7']);
    expect(web[0].relation).toBe('newer');
    expect(visibleReleases(parsed, { platform: 'ios', version: '0.6.7', build: '7' })).toEqual([]);
  });

  it('hides a withdrawn platform without hiding other published platforms', () => {
    const parsed = parseReleaseNotes(index({ ...record(), published: { ...publication, web: { at, withdrawnAt: '2026-01-03T10:00:00Z' } } }))!;
    expect(visibleReleases(parsed, { platform: 'web', version: '0.6.7', build: null })).toEqual([]);
    expect(visibleReleases(parsed, { platform: 'android', version: '0.6.7', build: '6007' }).length).toBe(1);
    expect(parseReleaseNotes(index(record('0.6.7', 'candidate')))).toBeNull();
    expect(parseReleaseNotes(index({ ...record(), published: { ...publication, web: { at, withdrawnAt: '2025-01-01T10:00:00Z' } } }))).toBeNull();
  });

  it('uses the installed native build and does not present unrelated platform notes', () => {
    const parsed = parseReleaseNotes(index({ ...record(), entries: [note, { ...note, id: 'web', platforms: ['web'] }] }))!;
    const client = { platform: 'android' as const, version: '0.6.7', build: '6006' };
    const [item] = visibleReleases(parsed, client);
    expect(item.relation).toBe('newer');
    expect(item.entries.map(entry => entry.id)).toEqual(['one']);
    expect(visibleReleases(parsed, { ...client, build: '6007' })[0].relation).toBe('installed');
    expect(visibleReleases(parsed, { ...client, build: '6008' })[0].relation).toBe('earlier');
    expect(visibleReleases(parsed, { ...client, version: null })[0].relation).toBe('unknown');
  });

  it('accepts iOS dotted build and compares it numerically', () => {
    const parsed = parseReleaseNotes(index({
      ...record(), published: { web: null, android: null, ios: { at, build: '1.10.1' } },
    }))!;
    const client = { platform: 'ios' as const, version: '0.6.7', build: '1.9.9' };
    expect(visibleReleases(parsed, client)[0].relation).toBe('newer');
    expect(visibleReleases(parsed, { ...client, build: '1.10.1' })[0].relation).toBe('installed');
  });

  it('chooses localized text including regional language codes and falls back to English', () => {
    const entry = parseReleaseNotes(index(record()))!.releases[0].entries[0];
    expect(translatedNote(entry, 'ro-RO').title).toBe('Romanian');
    expect(translatedNote(entry, 'ru').title).toBe('English');
    expect(translatedNote(entry, 'fr').title).toBe('English');
  });

  it('fails closed on unknown schema, status, malformed publication, duplicate version and missing English', () => {
    expect(parseReleaseNotes({ schemaVersion: 2, releases: [] })).toBeNull();
    expect(parseReleaseNotes(index(record('0.6.7', 'candidate-example-not-published')))).toBeNull();
    expect(parseReleaseNotes(index(record('0.6.7', 'published', { ...publication, web: { at: 'yesterday' } })))).toBeNull();
    expect(parseReleaseNotes(index(record(), record()))).toBeNull();
    expect(parseReleaseNotes(index({ ...record(), entries: [{ ...note, text: { ro: note.text.ro } }] }))).toBeNull();
  });
});
