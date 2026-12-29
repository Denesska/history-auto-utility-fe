import { Injectable, inject } from '@angular/core';
import { Store } from '@ngxs/store';
import { Observable, combineLatest, map } from 'rxjs';
import { NotificationDto } from '@hau/core/notifications-api.service';
import { SessionContextService } from '@hau/core/session/session-context.service';
import { NotificationsActions } from '@hau/shared/state/notifications/notifications.actions';
import { NotificationsState } from '@hau/shared/state/notifications/notifications.state';
import { environment } from '../../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class NotificationsFacade {
  private readonly _store = inject(Store);
  private readonly _session = inject(SessionContextService);

  readonly items$: Observable<NotificationDto[]> = this._store
    .select(NotificationsState.items)
    .pipe(map(items => items.filter(n => !this._isHidden(n))));
  /** Hidden notifications don't count, so the badge never points at something the list doesn't show. */
  readonly unreadCount$: Observable<number> = combineLatest([
    this._store.select(NotificationsState.items),
    this._store.select(NotificationsState.unreadCount),
  ]).pipe(map(([items, count]) => Math.max(0, count - items.filter(n => !n.read_at && this._isHidden(n)).length)));

  load(): void {
    this._store.dispatch(new NotificationsActions.Load());
  }

  markAsRead(id: number): void {
    this._store.dispatch(new NotificationsActions.MarkRead(id));
  }

  markAllAsRead(): void {
    this._store.dispatch(new NotificationsActions.MarkAllRead());
  }

  delete(id: number): void {
    this._store.dispatch(new NotificationsActions.Delete(id));
  }

  clearRead(): void {
    this._store.dispatch(new NotificationsActions.ClearRead());
  }

  // Business UI hidden: see environment.showBusiness. A business session still sees everything.
  private _isHidden(notification: NotificationDto): boolean {
    return !environment.showBusiness && !this._session.isBusiness() && /^(ORG_|BUSINESS_ACCESS_)/.test(notification.type);
  }
}
