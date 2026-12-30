import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { IonContent, IonSpinner, ViewWillEnter, ViewWillLeave } from '@ionic/angular';
import { HeaderActionsService } from '@hau/core/header-actions.service';
import { LocalDatePipe } from '@hau/shared/pipes/local-date.pipe';
import { ReleaseClient, ReleaseNotesIndex, translatedNote, visibleReleases } from './release-notes.model';
import { ReleaseNotesService } from './release-notes.service';

@Component({
  selector: 'app-release-notes',
  templateUrl: './release-notes.component.html',
  styleUrl: './release-notes.component.scss',
  imports: [IonContent, IonSpinner, TranslocoPipe, LocalDatePipe],
})
export class ReleaseNotesComponent implements ViewWillEnter, ViewWillLeave {
  private readonly transloco = inject(TranslocoService);
  private readonly header = inject(HeaderActionsService);
  private readonly notes = inject(ReleaseNotesService);
  readonly language = toSignal(this.transloco.langChanges$, { initialValue: this.transloco.getActiveLang() });
  readonly client = signal<ReleaseClient | null>(null);
  readonly archive = signal<ReleaseNotesIndex>({ schemaVersion: 1, releases: [] });
  readonly loading = signal(true);
  readonly releases = computed(() => {
    const client = this.client();
    return client ? visibleReleases(this.archive(), client) : [];
  });
  readonly translated = translatedNote;

  private sequence = 0;

  ionViewWillEnter(): void {
    this.header.setTitle(this.transloco.translate('releaseNotes.title'));
    void this.load();
  }

  ionViewWillLeave(): void {
    this.sequence++;
    this.header.clear();
    this.header.clearTitle();
  }

  async load(): Promise<void> {
    const sequence = ++this.sequence;
    this.loading.set(true);
    try {
      const [client, archive] = await Promise.all([this.notes.identifyClient(), this.notes.load()]);
      if (sequence !== this.sequence) return;
      this.client.set(client);
      this.archive.set(archive);
    } finally {
      if (sequence === this.sequence) this.loading.set(false);
    }
  }
}