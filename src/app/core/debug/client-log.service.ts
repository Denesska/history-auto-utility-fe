// TEMPORARY dev-only debug logging — remove after the trips photo-reload investigation (2026-12)
import { Injectable, Injector } from '@angular/core';
import { NavigationEnd, NavigationError, NavigationStart, Router } from '@angular/router';
import { environment } from '../../../environments/environment';

interface LogEvent {
  t: number;
  type: string;
  data?: unknown;
}

const FLUSH_MS = 2000;
const MAX_QUEUE = 200;

/** Only ever true on the dev build served from dev.denhau.ro; test/prod builds have production=true / envName!=='dev'. */
export function isClientLogEnabled(): boolean {
  return !environment.production && environment.envName === 'dev' && location.hostname === 'dev.denhau.ro';
}

@Injectable({ providedIn: 'root' })
export class ClientLogService {
  private readonly url = `${environment.apiUrl}/client-log`;
  private readonly sessionId = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  private tabId = '';
  private queue: LogEvent[] = [];
  private started = false;

  constructor(private readonly injector: Injector) {}

  start(): void {
    if (this.started || !isClientLogEnabled()) return;
    this.started = true;
    // TEMPORARY: lets feature code (e.g. trips photo EXIF read) emit debug events without importing core/debug.
    (window as unknown as { __hauClientLog?: (t: string, d?: unknown) => void }).__hauClientLog = (t, d) => this.log(t, d);
    try {
      this.tabId = sessionStorage.getItem('persistentTabId') ?? '';
      if (!this.tabId) {
        this.tabId = Math.random().toString(36).slice(2, 10);
        sessionStorage.setItem('persistentTabId', this.tabId);
      }
    } catch {
      this.tabId = 'no-storage';
    }

    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    this.log('load', {
      navType: nav?.type,
      wasDiscarded: (document as any).wasDiscarded,
      url: location.href,
      ua: navigator.userAgent,
      deviceMemory: (navigator as any).deviceMemory,
      visibility: document.visibilityState,
    });

    document.addEventListener('visibilitychange', () => {
      this.log('visibilitychange', { state: document.visibilityState });
      if (document.visibilityState === 'hidden') this.beacon();
    });
    window.addEventListener('pagehide', (e) => {
      this.log('pagehide', { persisted: e.persisted });
      this.beacon();
    });
    window.addEventListener('pageshow', (e) => this.log('pageshow', { persisted: e.persisted }));
    document.addEventListener('freeze', () => this.log('freeze'));
    document.addEventListener('resume', () => this.log('resume'));
    window.addEventListener('beforeunload', () => {
      this.log('beforeunload');
      this.beacon();
    });

    window.addEventListener('error', (e) =>
      this.log('window-error', { message: e.message, src: e.filename, line: e.lineno, stack: String(e.error?.stack ?? '').slice(0, 500) }),
    );
    window.addEventListener('unhandledrejection', (e) =>
      this.log('unhandledrejection', {
        message: String((e.reason as any)?.message ?? e.reason).slice(0, 300),
        stack: String((e.reason as any)?.stack ?? '').slice(0, 500),
      }),
    );

    const origError = console.error.bind(console);
    console.error = (...args: unknown[]) => {
      try {
        this.log('console.error', { args: args.map((a) => (a instanceof Error ? `${a.message}\n${a.stack}` : typeof a === 'string' ? a : this.safe(a))).join(' ').slice(0, 800) });
      } catch {
        /* never break console.error */
      }
      origError(...args);
    };

    document.addEventListener(
      'click',
      (e) => {
        const el = e.target as HTMLInputElement | null;
        if (el?.tagName === 'INPUT' && el.type === 'file') this.log('file-input-click', this.fileInfo(el, false));
      },
      true,
    );
    document.addEventListener(
      'change',
      (e) => {
        const el = e.target as HTMLInputElement | null;
        if (el?.tagName === 'INPUT' && el.type === 'file') this.log('file-input-change', this.fileInfo(el, true));
      },
      true,
    );

    // Router is resolved lazily to avoid a circular DI at bootstrap.
    setTimeout(() => {
      try {
        this.injector.get(Router).events.subscribe((ev) => {
          if (ev instanceof NavigationStart) this.log('NavigationStart', { url: ev.url });
          else if (ev instanceof NavigationEnd) this.log('NavigationEnd', { url: ev.urlAfterRedirects });
          else if (ev instanceof NavigationError) this.log('NavigationError', { url: ev.url, error: String(ev.error).slice(0, 300) });
        });
      } catch {
        /* ignore */
      }
    });

    // Angular dev-server live reload (Vite HMR websocket): log a deliberate server-driven reload.
    try {
      const hot = (import.meta as any).hot;
      hot?.on?.('vite:beforeFullReload', () => this.log('dev-server-reload', { via: 'vite:beforeFullReload' }));
      hot?.on?.('angular:invalidate', () => this.log('dev-server-reload', { via: 'angular:invalidate' }));
    } catch {
      /* ignore */
    }

    setInterval(() => this.flush(), FLUSH_MS);
  }

  log(type: string, data?: unknown): void {
    if (!this.started) return;
    this.queue.push({ t: Date.now(), type, data });
    if (this.queue.length > MAX_QUEUE) this.queue.splice(0, this.queue.length - MAX_QUEUE);
  }

  private fileInfo(el: HTMLInputElement, withFiles: boolean) {
    return {
      accept: el.accept,
      capture: el.getAttribute('capture'),
      multiple: el.multiple,
      ...(withFiles ? { files: Array.from(el.files ?? []).map((f) => ({ name: f.name, size: f.size, type: f.type })) } : {}),
    };
  }

  private safe(v: unknown): string {
    try {
      return JSON.stringify(v);
    } catch {
      return String(v);
    }
  }

  private body(events: LogEvent[]): string {
    return JSON.stringify({ sessionId: `${this.sessionId}/tab:${this.tabId}`, events });
  }

  private flush(): void {
    if (!this.queue.length) return;
    const events = this.queue.splice(0, MAX_QUEUE);
    try {
      void fetch(this.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: this.body(events), keepalive: true }).catch(() => undefined);
    } catch {
      /* ignore */
    }
  }

  private beacon(): void {
    if (!this.queue.length) return;
    const events = this.queue.splice(0, MAX_QUEUE);
    try {
      const ok = navigator.sendBeacon?.(this.url, new Blob([this.body(events)], { type: 'application/json' }));
      if (!ok) throw new Error('beacon refused');
    } catch {
      try {
        void fetch(this.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: this.body(events), keepalive: true }).catch(() => undefined);
      } catch {
        /* ignore */
      }
    }
  }
}
