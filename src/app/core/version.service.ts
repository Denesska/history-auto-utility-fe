import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import packageJson from '../../../package.json';
import { BUILD_INFO } from '../../environments/build-info';

export type VersionStatus = 'loading' | 'up-to-date' | 'outdated' | 'unknown';

@Injectable({ providedIn: 'root' })
export class VersionService {
  readonly clientVersion = packageJson.version;
  readonly buildInfo = BUILD_INFO;
  readonly envName = environment.envName;

  /** True only for a clean prod build sitting exactly on a release tag. */
  get isRelease(): boolean {
    return this.envName === 'prod' && this.buildInfo.lastRelease !== null
      && this.buildInfo.commitsSinceRelease === 0 && !this.buildInfo.dirty;
  }

  readonly status = signal<VersionStatus>('loading');

  constructor(private http: HttpClient) {}

  check(): void {
    this.http.get<{ version: string }>(`${environment.apiUrl}/version`).subscribe({
      next: ({ version: serverVersion }) => {
        this.status.set(serverVersion === this.clientVersion ? 'up-to-date' : 'outdated');
      },
      error: () => this.status.set('unknown'),
    });
  }
}
