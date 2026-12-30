import { TestBed } from '@angular/core/testing';
import { RELEASE_NOTES_ARCHIVE_URL, RELEASE_NOTES_FETCH, ReleaseNotesService } from './release-notes.service';
import { RELEASE_NOTES_PUBLIC_URL } from './release-notes.model';

// Synthetic only; never distributed as real history.
const fixture = { schemaVersion: 1, releases: [{
  schemaVersion: 1, version: '0.0.99', revision: 1, status: 'published',
  published: { web: { at: '2000-01-02T10:00:00Z' }, android: null, ios: null }, entries: [],
}] };
const json = (value: unknown) => new Response(JSON.stringify(value), { headers: { 'Content-Type': 'application/json' } });

describe('ReleaseNotesService', () => {
  const mock = jasmine.createSpy('archive fetch');

  function setup(url: string | null, reset = true) {
    if (reset) mock.calls.reset();
    TestBed.configureTestingModule({ providers: [
      { provide: RELEASE_NOTES_ARCHIVE_URL, useValue: url },
      { provide: RELEASE_NOTES_FETCH, useValue: mock },
    ] });
    return TestBed.inject(ReleaseNotesService);
  }

  it('uses the empty bundled archive without any network by default', async () => {
    const service = setup(null);
    expect(await service.load()).toEqual({ schemaVersion: 1, releases: [] });
    expect(mock).not.toHaveBeenCalled();
  });

  it('rejects malformed, non-JSON, candidate and unknown-field responses and falls back when offline', async () => {
    const service = setup(RELEASE_NOTES_PUBLIC_URL);
    mock.and.resolveTo(new Response('malformed JSON', { headers: { 'Content-Type': 'application/json' } }));
    expect((await service.load()).releases).toEqual([]);
    mock.and.resolveTo(new Response(JSON.stringify(fixture), { headers: { 'Content-Type': 'text/html' } }));
    expect((await service.load()).releases).toEqual([]);
    mock.and.resolveTo(json({ ...fixture, private: 'never render' }));
    expect((await service.load()).releases).toEqual([]);
    mock.and.resolveTo(json({ ...fixture, releases: [{ ...fixture.releases[0], status: 'candidate',
      published: { web: null, android: null, ios: null } }] }));
    expect((await service.load()).releases).toEqual([]);
    mock.and.rejectWith(new Error('offline'));
    expect((await service.load()).releases).toEqual([]);
  });

  it('downloads without authentication, caches only valid data and preserves it when offline', async () => {
    const service = setup(RELEASE_NOTES_PUBLIC_URL);
    mock.and.resolveTo(json(fixture));
    expect((await service.load()).releases[0].version).toBe('0.0.99');
    expect(mock).toHaveBeenCalledWith(RELEASE_NOTES_PUBLIC_URL, jasmine.objectContaining({
      credentials: 'omit', redirect: 'error', headers: { Accept: 'application/json' },
    }));
    mock.and.resolveTo(json({ schemaVersion: 2, releases: [] }));
    expect((await service.load()).releases[0].version).toBe('0.0.99');
    mock.and.rejectWith(new Error('offline'));
    expect((await service.load()).releases[0].version).toBe('0.0.99');
  });

  it('rejects stale or missing history and accepts higher revision withdrawal', async () => {
    const service = setup(RELEASE_NOTES_PUBLIC_URL);
    mock.and.resolveTo(json(fixture));
    await service.load();
    mock.and.resolveTo(json({ schemaVersion: 1, releases: [] }));
    expect((await service.load()).releases.length).toBe(1);
    const withdrawn = { ...fixture.releases[0], status: 'withdrawn', revision: 2,
      published: { ...fixture.releases[0].published, web: { at: '2000-01-02T10:00:00Z', withdrawnAt: '2000-01-03T10:00:00Z' } } };
    mock.and.resolveTo(json({ ...fixture, releases: [withdrawn] }));
    expect((await service.load()).releases[0].status).toBe('withdrawn');
    mock.and.resolveTo(json(fixture));
    expect((await service.load()).releases[0].status).toBe('withdrawn');
  });

  it('does not fetch an alternate origin, port, path, protocol, encoded URL, credential or query', async () => {
    for (const url of [
      'http://app.denhau.ro/release-notes/index.json', 'https://example.test/release-notes/index.json',
      'https://app.denhau.ro:443/release-notes/index.json', 'https://app.denhau.ro/release-notes/other.json',
      'https://app.denhau.ro/release-notes/%69ndex.json', 'https://user@app.denhau.ro/release-notes/index.json',
      RELEASE_NOTES_PUBLIC_URL + '?x=1', RELEASE_NOTES_PUBLIC_URL + '#x',
    ]) {
      TestBed.resetTestingModule();
      const service = setup(url);
      await service.load();
      expect(mock).not.toHaveBeenCalled();
    }
  });

  it('bounds actual response bytes, including streamed bodies without Content-Length', async () => {
    const service = setup(RELEASE_NOTES_PUBLIC_URL);
    mock.and.resolveTo(new Response(new Uint8Array(2_000_001), { headers: { 'Content-Type': 'application/json' } }));
    expect((await service.load()).releases).toEqual([]);
    mock.and.resolveTo(new Response('{}', { headers: { 'Content-Type': 'application/json', 'Content-Length': '2000001' } }));
    expect((await service.load()).releases).toEqual([]);
  });

  it('returns on the deadline even when an injected fetch ignores abort', async () => {
    const service = setup(RELEASE_NOTES_PUBLIC_URL);
    jasmine.clock().install();
    try {
      mock.and.returnValue(new Promise(() => undefined));
      const pending = service.load();
      jasmine.clock().tick(5001);
      expect(await pending).toEqual({ schemaVersion: 1, releases: [] });
      expect((mock.calls.mostRecent().args[1] as RequestInit).signal?.aborted).toBeTrue();
    } finally { jasmine.clock().uninstall(); }
  });
});
