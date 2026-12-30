import { ChangeDetectionStrategy, Component, Input, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';
import { LocalDatePipe } from '@hau/shared/pipes/local-date.pipe';
import { VersionService } from '@hau/core/version.service';

/**
 * Current client version + build info. Release build: `v0.5.2 · 10 dec. 2026`.
 * Any other build (dev/test, or a prod build that is not exactly a tagged release):
 * env badge, `v0.5.2 +23`, build number + commit, build date and time.
 * Both modes end with the up-to-date / update-available status.
 */
@Component({
  selector: 'app-build-info',
  imports: [RouterLink, IonIcon, TranslocoPipe, LocalDatePipe],
  templateUrl: './build-info.component.html',
  styleUrl: './build-info.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class BuildInfoComponent {
  /** `sidebar`: compact left-aligned footer line; `block`: centered muted block at the end of a page. */
  @Input() variant: 'sidebar' | 'block' = 'block';

  @Input() releaseNotesLink: string | null = null;

  readonly versionService = inject(VersionService);
  readonly checkIcon = 'assets/icons/hau-check-circle.svg';
}
