import {
  Component,
  EventEmitter,
  Input,
  OnChanges,
  Output,
  SimpleChanges,
  ChangeDetectionStrategy,
  DestroyRef,
  inject,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { IonContent, IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { exitOutline, personAddOutline, trashOutline } from 'ionicons/icons';
import { TranslocoPipe } from '@jsverse/transloco';
import { Subject, catchError, debounceTime, distinctUntilChanged, of, switchMap } from 'rxjs';
import { AutocompleteComponent } from '@hau/shared/component/autocomplete/autocomplete.component';
import { DropdownComponent, DropdownOption } from '@hau/shared/component/dropdown/dropdown.component';
import { ShareUserSearchResult, ShareUserSearchService } from './share-user-search.service';

/** One row of the "people with access" list (the owner/creator, accepted people and pending invites). */
export interface SharePerson {
  /** Stable row id (track key, and how the host maps a row back to its own entry). */
  id: number | string;
  user: { id: number; email: string; first_name?: string; last_name?: string };
  /** Current role value (one of `roles`); ignored when the panel has no roles. */
  role?: string | null;
  /** The owner/creator row: owner badge, no role picker, no remove button. */
  isOwner: boolean;
  pending: boolean;
}

/** Optional "what can each role do?" block under the list (car sharing only). */
export interface ShareRolesExplainer {
  title: string;
  note?: string;
  items: { label: string; description: string }[];
}

/**
 * The presentational part of every "share with another user" page (car sharing, trip sharing):
 * subtitle, invite-by-search/email (with an optional role picker), the people list with pending
 * invites, and optionally a roles explainer. It owns no data — the host passes `people` and
 * reacts to `invite` / `roleChange` / `remove` / `leave`. Details: `FEATURE.md`.
 */
@Component({
  selector: 'app-share-people-panel',
  templateUrl: './share-people-panel.component.html',
  styleUrls: ['./share-people-panel.component.scss'],
  // Sizes this host as a flex child of the routed page's `.ion-page`, so the
  // <ion-content> inside it gets a height — see `.hau-page-panel` in global.scss.
  host: { class: 'hau-page-panel' },
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [FormsModule, IonContent, IonIcon, TranslocoPipe, DropdownComponent, AutocompleteComponent],
})
export class SharePeoplePanelComponent implements OnChanges {
  private readonly _destroyRef = inject(DestroyRef);
  private readonly _userSearch = inject(ShareUserSearchService);

  /** Already translated line under the (shell) page title. */
  @Input() subtitle = '';
  @Input() people: SharePerson[] = [];
  @Input() loading = false;
  /** Shows the invite form and the remove/cancel/role controls. */
  @Input() canManage = true;
  /** Role choices; omit (null) for sharing without roles. */
  @Input() roles: DropdownOption[] | null = null;
  /** Initially selected role of the invite form (falls back to the first role). */
  @Input() defaultRole: string | null = null;
  @Input() roleExplainer: ShareRolesExplainer | null = null;
  /** Label of the badge on the owner/creator row. */
  @Input() ownerLabel = '';
  /** Shows a "Leave" button (for a person who was given access but cannot manage). */
  @Input() canLeave = false;
  @Input() leaveLabel = '';
  /** Host-driven: an invite request is in flight. When it ends without an `error` the field is cleared. */
  @Input() inviting = false;
  @Input() error: string | null = null;

  @Output() invite = new EventEmitter<{ email: string; role: string | null }>();
  @Output() roleChange = new EventEmitter<{ person: SharePerson; role: string }>();
  @Output() remove = new EventEmitter<SharePerson>();
  @Output() leave = new EventEmitter<void>();

  /** Email of the picked search result (or of an address typed in full and confirmed). Empty = nothing chosen. */
  inviteEmail = '';
  /** Server-side matches for the text typed in the recipient field. */
  candidates: ShareUserSearchResult[] = [];
  /** Typed text still looks like a full email address — then "invite this address" is offered even without a match. */
  typedLooksLikeEmail = false;
  inviteRole: string | null = null;
  private _typedExtra: DropdownOption | null = null;
  private readonly _search$ = new Subject<string>();

  constructor() {
    addIcons({ exitOutline, personAddOutline, trashOutline });

    // Search-as-you-type for the recipient: debounced, min 3 chars, latest query wins.
    this._search$
      .pipe(
        debounceTime(300),
        distinctUntilChanged(),
        switchMap(q =>
          q.length < 3
            ? of([] as ShareUserSearchResult[])
            : this._userSearch.search(q).pipe(catchError(() => of([] as ShareUserSearchResult[]))),
        ),
        takeUntilDestroyed(this._destroyRef),
      )
      .subscribe(list => (this.candidates = list));
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (this.inviteRole == null && this.roles?.length) {
      this.inviteRole = this.defaultRole ?? String(this.roles[0].value);
    }
    const inv = changes['inviting'];
    if (inv && inv.previousValue === true && !this.inviting && !this.error) this.inviteEmail = '';
  }

  /** Display name of a user: "First Last", falling back to the email when both are empty. */
  displayName(u: { first_name?: string; last_name?: string; email: string }): string {
    return `${u.first_name ?? ''} ${u.last_name ?? ''}`.trim() || u.email;
  }

  getInitials(p: SharePerson): string {
    return `${p.user.first_name?.[0] ?? ''}${p.user.last_name?.[0] ?? ''}`.toUpperCase();
  }

  get acceptedPeople(): SharePerson[] {
    return this.people.filter(p => !p.pending);
  }

  get pendingPeople(): SharePerson[] {
    return this.people.filter(p => p.pending);
  }

  /** Options for `<app-autocomplete>`: name (when known) with the email under it, plus the typed-address row when picked. */
  get candidateOptions(): DropdownOption[] {
    const opts: DropdownOption[] = this.candidates.map(u => ({
      value: u.email.toLowerCase(),
      label: this.displayName(u) === u.email ? u.email : `${this.displayName(u)} · ${u.email}`,
    }));
    if (this._typedExtra && !opts.some(o => o.value === this._typedExtra!.value)) opts.push(this._typedExtra);
    return opts;
  }

  onRecipientSearch(text: string): void {
    // Typing again discards a previous pick.
    this.inviteEmail = '';
    this._typedExtra = null;
    this.typedLooksLikeEmail = /^\S+@\S+\.\S+$/.test(text);
    this._search$.next(text);
  }

  onRecipientPicked(value: string | number | null): void {
    this.inviteEmail = value == null ? '' : String(value).toLowerCase();
  }

  /** The "invite <typed address>" row: accept a full email that the search didn't return. */
  onRecipientTyped(email: string): void {
    const e = email.trim().toLowerCase();
    this._typedExtra = { value: e, label: e };
    this.inviteEmail = e;
  }

  onInviteRoleChange(value: string | number): void {
    this.inviteRole = String(value);
  }

  sendInvite(): void {
    const email = this.inviteEmail.trim().toLowerCase();
    if (!email) return;
    this.invite.emit({ email, role: this.roles ? this.inviteRole : null });
  }
}
