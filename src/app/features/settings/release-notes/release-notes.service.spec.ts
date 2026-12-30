import { TestBed } from '@angular/core/testing';
import { RELEASE_NOTES_ARCHIVE_URL, RELEASE_NOTES_FETCH, ReleaseNotesService } from './release-notes.service';

const fixture = { schemaVersion: 1, releases: [{
  schemaVersion: 1, version: '0.6.7', revision: 1, status: 'published',
  published: { web: { at: '2026-01-02T10:00:00Z' }, android: null, ios: null }, entries: [],
}] };

describe('ReleaseNotesService', () => {
  const mock = jasmine.createSpy('archive fetch');

  function setup(url: string | null) {
    mock.calls.reset();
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

  it('rejects a malformed remote response and falls back when offline', async () => {
    const service = setup('https://example.test/release-notes/index.json');
    mock.and.resolveTo(new Response('malformed JSON'));
    expect((await service.load()).releases).toEqual([]);
    mock.and.rejectWith(new Error('offline'));
    expect((await service.load()).releases).toEqual([]);
  });

  it('downloads without authentication, caches only valid data and preserves it when offline', async () => {
    const service = setup('https://example.test/release-notes/index.json');
    mock.and.resolveTo(new Response(JSON.stringify(fixture)));
    expect((await service.load()).releases[0].version).toBe('0.6.7');
    expect(mock).toHaveBeenCalledWith('https://example.test/release-notes/index.json', jasmine.objectContaining({
      credentials: 'omit', redirect: 'error', headers: { Accept: 'application/json' },
    }));
    mock.and.resolveTo(new Response('{"schemaVersion":2,"releases":[]}'));
    expect((await service.load()).releases[0].version).toBe('0.6.7');
    mock.and.rejectWith(new Error('offline'));
    expect((await service.load()).releases[0].version).toBe('0.6.7');
  });

  it('does not fetch an insecure configured URL', async () => {
    const service = setup('http://example.test/archive.json');
    await service.load();
    expect(mock).not.toHaveBeenCalled();
  });
});
