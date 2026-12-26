import { HttpClient } from '@angular/common/http';
import { Injectable, NgZone } from '@angular/core';
import { ToastController } from '@ionic/angular';
import { firstValueFrom } from 'rxjs';
import { TranslocoService } from '@jsverse/transloco';
import { environment } from '../../environments/environment';
import { NavDestinationHistoryService } from './nav-destination-history.service';

declare global {
  interface Window {
    // Called by the native layer (MainActivity) with the raw text of an Android share.
    __handleSharedText?: (text: string) => void;
  }
}

interface NavRelayResponse {
  id?: number;
  name?: string | null;
  lat?: number | null;
  lon?: number | null;
  ts?: number;
}

/**
 * Receives a place shared from another app (typically Google Maps) and forwards the raw text to
 * the car's nav relay, so the head unit can offer to route there. The native side calls the global
 * {@link Window.__handleSharedText} registered in {@link init}; keeping the bridge this thin avoids
 * a receive-intent Capacitor plugin (none target Capacitor 8 yet). The server resolves the link —
 * we deliberately send the text untouched.
 */
@Injectable({ providedIn: 'root' })
export class NavShareService {
  constructor(
    private http: HttpClient,
    private zone: NgZone,
    private toast: ToastController,
    private destinationHistory: NavDestinationHistoryService,
    private transloco: TranslocoService,
  ) {}

  /** Registers the bridge the native layer calls. Safe to call once at startup. */
  init(): void {
    window.__handleSharedText = (text: string) => {
      // Native fires this outside Angular's zone; hop back in so change detection and the
      // toast/HTTP pipeline behave normally.
      this.zone.run(() => void this.forwardToCar(text));
    };
  }

  private async forwardToCar(text: string): Promise<void> {
    const raw = (text ?? '').trim();
    if (!raw) {
      return;
    }
    if (!environment.navRelaySlug) {
      // Public builds ship with the relay off (and the Play flavor doesn't register the text share
      // filter at all). If a text share still reaches us, ignore it quietly rather than erroring.
      return;
    }

    const endpoint = `${environment.apiUrl}/n/${environment.navRelaySlug}/set`;
    try {
      const res = await firstValueFrom(
        this.http.post<NavRelayResponse>(endpoint, { url: raw }),
      );
      void this.destinationHistory.shareSucceeded(res);
      const name = res?.name?.trim() || this.transloco.translate('navHistory.unnamed');
      await this.showToast(this.transloco.translate('navHistory.shareSuccess', { name }), 'success');
    } catch {
      await this.showToast('Could not send the location to the car', 'danger');
    }
  }

  private async showToast(
    message: string,
    color: 'success' | 'danger',
  ): Promise<void> {
    const toast = await this.toast.create({
      message,
      color,
      duration: 2500,
      position: 'top',
    });
    await toast.present();
  }
}
