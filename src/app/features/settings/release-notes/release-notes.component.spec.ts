import { TestBed } from '@angular/core/testing';
import { provideIonicAngular } from '@ionic/angular';
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco';
import { settingsRoutes } from '../settings.routes';
import { ReleaseNotesComponent } from './release-notes.component';
import { parseReleaseNotes } from './release-notes.model';
import { ReleaseNotesService } from './release-notes.service';
import en from '../../../../assets/i18n/en.json';
import ro from '../../../../assets/i18n/ro.json';
import ru from '../../../../assets/i18n/ru.json';

describe('Release notes screen', () => {
  it('resolves the lazy Settings route before its wildcard', async () => {
    const route = settingsRoutes.find(item => item.path === 'whats-new')!;
    expect(settingsRoutes.indexOf(route)).toBeLessThan(settingsRoutes.findIndex(item => item.path === '**'));
    expect(await route.loadComponent!()).toBe(ReleaseNotesComponent);
  });

  it('renders only published platform releases as plain text in the current language', async () => {
    const record = {
      schemaVersion: 1, revision: 1, status: 'published', version: '0.6.7',
      published: { web: { at: '2026-01-02T10:00:00Z' }, android: null, ios: null },
      entries: [{
        id: 'fixture', category: 'feature', platforms: ['web'],
        text: { en: { title: '<b>test</b>', description: 'English fixture' }, ro: { title: 'Romanian fixture', description: 'RO' } },
      }],
    };
    const archive = parseReleaseNotes({ schemaVersion: 1, releases: [record, { ...record, version: '0.6.8', status: 'candidate', published: { web: null, android: null, ios: null } }] })!;
    TestBed.configureTestingModule({
      imports: [ReleaseNotesComponent, TranslocoTestingModule.forRoot({
        langs: { en, ro, ru }, translocoConfig: { availableLangs: ['en', 'ro', 'ru'], defaultLang: 'en', reRenderOnLangChange: true },
        preloadLangs: true,
      })],
      providers: [provideIonicAngular(), {
        provide: ReleaseNotesService, useValue: {
          load: () => Promise.resolve(archive),
          identifyClient: () => Promise.resolve({ platform: 'web', version: '0.6.6', build: null }),
        },
      }],
    });
    const fixture = TestBed.createComponent(ReleaseNotesComponent);
    fixture.detectChanges();
    await fixture.componentInstance.load();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('Newer version');
    expect(element.textContent).toContain('<b>test</b>');
    expect(element.querySelector('.release-entries b')).toBeNull();
    expect(element.textContent).not.toContain('0.6.8');
    TestBed.inject(TranslocoService).setActiveLang('ro');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(element.textContent).toContain('Romanian fixture');
    expect(element.textContent).toContain('Ce e nou');
  });
});
