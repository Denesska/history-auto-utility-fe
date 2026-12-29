import { HttpErrorResponse, HttpInterceptorFn, HttpResponse, HttpEvent } from '@angular/common/http';
import { inject } from '@angular/core';
import { Observable, Subscription, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AUTH_TOKEN_PROVIDER } from '../auth-token-provider';
import { SessionContextService } from '../session/session-context.service';
import { OFFLINE_CACHE_ENABLED } from './offline-cache.enabled';
import { offlineScope, scopeKey } from './offline-scope';
import { OfflineStore, SavedResponse } from './offline-store.service';

/** After this long without an answer, a saved copy (if there is one) is shown. */
export const SLOW_ANSWER_MS = 6000;

/** The only answers that are saved. Exact paths under the API base, never anything about auth. */
const SAVED_PATHS = [
  /^\/app-data\/initial$/,
  /^\/trip$/,
  /^\/trip\/shared$/,
  /^\/trip\/car\/\d+$/,
  /^\/trip\/\d+$/,
  /^\/trip\/\d+\/photos$/,
  /^\/trip\/\d+\/highlights$/,
];

/** No answer from the server itself; anything else (401, 403, 404...) is a real answer. */
const NO_ANSWER = [0, 502, 503, 504];

const isTripPath = (path: string) => path === '/trip' || path.startsWith('/trip/') || path.startsWith('/trip?');

/** The keys of one trip (detail, photos, highlights) under a user-context prefix. */
const tripKeys = (prefix: string, id: string) => (key: string) =>
  key === `${prefix}/trip/${id}` || key.startsWith(`${prefix}/trip/${id}/`);

/**
 * Network first, saved copy when there is no signal (native app only). See core/offline/FEATURE.md.
 * Must be the first interceptor, so it sees the outcome after the token refresh and retry.
 */
export const offlineCacheInterceptor: HttpInterceptorFn = (req, next) => {
  if (!inject(OFFLINE_CACHE_ENABLED) || !req.url.startsWith(`${environment.apiUrl}/`)) return next(req);

  const url = req.urlWithParams.slice(environment.apiUrl.length);
  const path = url.split('?')[0];
  const isRead = req.method === 'GET';
  if (isRead ? !SAVED_PATHS.some(pattern => pattern.test(path)) : !isTripPath(path)) return next(req);

  const store = inject(OfflineStore);
  const tokens = inject(AUTH_TOKEN_PROVIDER, { optional: true });
  const session = inject(SessionContextService);
  /** "<user>|<context>|", or `null` when either is unknown: then nothing is read or written. */
  const scope = (): string | null => {
    const current = offlineScope(tokens, session);
    return current && scopeKey(current);
  };
  const prefix = scope();
  if (!prefix) return next(req);

  if (!isRead) {
    return next(req).pipe(
      tap(event => {
        if (!(event instanceof HttpResponse)) return;
        const deleted = req.method === 'DELETE' ? /^\/trip\/(\d+)$/.exec(path) : null;
        if (deleted) store.remove(tripKeys(prefix, deleted[1]));
        // Expense and memory edits don't carry the trip id, so all trip copies become outdated.
        store.markOutdated(key => key.startsWith(prefix) && isTripPath(key.slice(prefix.length)));
      }),
    );
  }

  const key = prefix + url;
  const tripId = /^\/trip\/(\d+)/.exec(path)?.[1];
  const generation = store.generation;
  const writeSeq = store.writeSeq;
  const stillCurrent = () => scope() === prefix;

  return new Observable<HttpEvent<unknown>>(subscriber => {
    const network = new Subscription();
    let answered = false;
    let keepRunning = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    /** The saved copy shown for this request, as text, to tell whether a late answer differs. */
    let shown: string | undefined;

    const answerWithCopy = (copy: SavedResponse) => {
      answered = true;
      clearTimeout(timer);
      shown = JSON.stringify(copy.body);
      store.servedSaved(copy.savedAt);
      subscriber.next(new HttpResponse({ body: copy.body, status: 200, url: req.urlWithParams }));
      subscriber.complete();
    };

    const fetch = () => {
      network.add(
        next(req).subscribe({
          next: event => {
            if (event instanceof HttpResponse) {
              const outdated = writeSeq !== store.writeSeq;
              const current = stillCurrent() && generation === store.generation;
              if (current) store.put(key, event.body, { generation, outdated });
              if (!answered) {
                store.answeredInTime(key);
                store.receivedFresh();
              } else if (current && !outdated) {
                store.lateAnswer(key, JSON.stringify(event.body) !== shown);
              }
            }
            if (!answered) subscriber.next(event);
          },
          error: async (error: unknown) => {
            clearTimeout(timer);
            const status = error instanceof HttpErrorResponse ? error.status : null;
            if (tripId && (status === 403 || status === 404)) store.remove(tripKeys(prefix, tripId));
            if (answered) return;
            const copy = status !== null && NO_ANSWER.includes(status) ? await store.get(key) : null;
            if (answered || subscriber.closed) return;
            if (copy && stillCurrent()) answerWithCopy(copy);
            else subscriber.error(error);
          },
          complete: () => {
            clearTimeout(timer);
            // Completion without a response (e.g. a switched-off feature); errors never get here.
            if (!answered) subscriber.complete();
          },
        }),
      );
    };

    const fetchWithDeadline = () => {
      timer = setTimeout(async () => {
        const copy = await store.get(key);
        if (answered || subscriber.closed || !copy || copy.outdated || !stillCurrent()) return;
        keepRunning = true;
        answerWithCopy(copy);
      }, SLOW_ANSWER_MS);
      fetch();
    };

    const start = () => {
      if (navigator.onLine) {
        fetchWithDeadline();
        return;
      }
      void store.get(key).then(copy => {
        if (subscriber.closed) return;
        if (copy && stillCurrent()) answerWithCopy(copy);
        else fetch();
      });
    };

    if (store.isLateFresh(key)) {
      // This request's answer has just arrived, too late for the one before: no second wait.
      void store.get(key).then(copy => {
        if (subscriber.closed) return;
        if (!copy || copy.outdated || !stillCurrent()) {
          start();
          return;
        }
        store.receivedFresh();
        subscriber.next(new HttpResponse({ body: copy.body, status: 200, url: req.urlWithParams }));
        subscriber.complete();
      });
    } else {
      start();
    }

    return () => {
      clearTimeout(timer);
      // The slow request goes on in the background, so its answer gets saved.
      if (!keepRunning) network.unsubscribe();
    };
  });
};
