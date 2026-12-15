import {
  Component,
  Input,
  OnChanges,
  ChangeDetectionStrategy,
  DestroyRef,
  inject,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CarAccessDto, CarAccessRole } from '@hau/autogenapi/models';
import { CarAccessFacade } from '@hau/features/cars/state/car-access/car-access.facade';
import { DropdownOption } from '@hau/shared/component/dropdown/dropdown.component';
import {
  SharePeoplePanelComponent,
  SharePerson,
  ShareRolesExplainer,
} from '@hau/shared/component/share-people-panel/share-people-panel.component';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { take } from 'rxjs';
import { NotificationsSocketService } from '@hau/core/notifications-socket.service';

/** Car sharing: owns the NGXS-backed access list and the role rules; the UI is `<app-share-people-panel>`. */
@Component({
  selector: 'app-share-vehicle-panel',
  template: `
    <app-share-people-panel
      [subtitle]="'cars.shareVehicle.subtitle' | transloco: { name: carName }"
      [people]="people"
      [loading]="loading"
      [roles]="roleOptions"
      defaultRole="VIEWER"
      [roleExplainer]="roleExplainer"
      [ownerLabel]="roleLabel('OWNER')"
      [inviting]="inviting"
      [error]="error"
      (invite)="sendInvite($event.email, $event.role)"
      (roleChange)="changeRole($event.person, $event.role)"
      (remove)="removeAccess($event)" />
  `,
  // Sizes this host as a flex child of the routed page's `.ion-page` — see `.hau-page-panel` in global.scss.
  host: { class: 'hau-page-panel' },
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [SharePeoplePanelComponent, TranslocoPipe],
})
export class ShareVehiclePanelComponent implements OnChanges {
  private readonly _destroyRef = inject(DestroyRef);
  @Input() carId!: number;
  @Input() carName!: string;

  entries: CarAccessDto[] = [];
  people: SharePerson[] = [];
  roleOptions!: DropdownOption[];
  roleExplainer!: ShareRolesExplainer;
  loading = false;
  inviting = false;
  error: string | null = null;

  readonly roles: CarAccessRole[] = ['FULL', 'USER', 'MAINTENANCE', 'VIEWER'];

  constructor(
    private readonly _facade: CarAccessFacade,
    private readonly _transloco: TranslocoService,
    private readonly notificationsSocketService: NotificationsSocketService,
  ) {
    // Live-refresh the pending/accepted status as soon as the invitee accepts,
    // instead of leaving "pending" on screen until the owner manually reloads.
    this.notificationsSocketService.notification$
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe(notif => {
        if (
          notif.type === 'CAR_ACCESS_ACCEPTED' &&
          notif.data['carId'] === this.carId
        ) {
          this.loadAccess();
        }
      });
  }

  roleLabel(role: CarAccessRole | 'OWNER'): string {
    return this._transloco.translate(
      `cars.shareVehicle.roles.${role.toLowerCase()}`,
    );
  }

  ngOnChanges(): void {
    // Built once (stable references for the child's inputs), after the translations are loaded.
    this.roleOptions ??= this.roles.map(r => ({ value: r, label: this.roleLabel(r) }));
    this.roleExplainer ??= {
      title: this._transloco.translate('cars.shareVehicle.rolesExplainer.title'),
      note: this._transloco.translate('cars.shareVehicle.rolesExplainer.ownerNote'),
      items: this.roles.map(r => ({
        label: this.roleLabel(r),
        description: this._transloco.translate(`cars.shareVehicle.rolesExplainer.${r.toLowerCase()}`),
      })),
    };
    if (this.carId) this.loadAccess();
  }

  loadAccess(): void {
    this.loading = true;
    this._facade
      .entriesFor(this.carId)
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe(entries => {
        this.entries = entries;
        this.people = entries.map(e => ({
          id: e.id,
          user: e.user,
          role: e.role,
          isOwner: e.role === 'OWNER',
          pending: !e.accepted_at,
        }));
        this.loading = false;
      });
    this._facade.loadAccess(this.carId);
  }

  sendInvite(email: string, role: string | null): void {
    this.inviting = true;
    this.error = null;
    this._facade
      .inviteUser(this.carId, email, (role ?? 'VIEWER') as CarAccessRole)
      .pipe(take(1))
      .subscribe({
        next: () => {
          this.inviting = false;
        },
        error: err => {
          this.error =
            err?.error?.message ??
            this._transloco.translate('cars.shareVehicle.inviteError');
          this.inviting = false;
        },
      });
  }

  changeRole(person: SharePerson, role: string): void {
    this._facade
      .changeRole(this.carId, person.user.id, role as CarAccessRole)
      .pipe(take(1))
      .subscribe();
  }

  removeAccess(person: SharePerson): void {
    const entry = this.entries.find(e => e.id === person.id);
    if (!entry) return;
    this._facade
      .removeAccess(this.carId, entry.id, entry.user.id)
      .pipe(take(1))
      .subscribe();
  }
}
