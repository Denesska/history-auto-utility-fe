import { Component, OnInit, ChangeDetectionStrategy, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import { AuthService } from '@hau/features/auth/auth.service';
import { AUTH_ROUTES } from '@hau/features/auth/auth.routes.const';
import { HAU_ROUTES } from '@hau/app.routes.const';

@Component({
  selector: 'app-token',
  templateUrl: './token.component.html',
  styleUrls: ['./token.component.scss'],
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [TranslocoPipe],
})
export class TokenComponent implements OnInit {
  private readonly _destroyRef = inject(DestroyRef);
  constructor(
    private route: ActivatedRoute,
    private authService: AuthService,
    private router: Router,
  ) {}

  ngOnInit() {
    this.route.queryParams
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe(async params => {
        const token = params['token'];
        if (token) {
          if (Capacitor.isNativePlatform()) {
            await Browser.close();
          }

          await this.authService.startSession(token);
          await this.router.navigateByUrl(HAU_ROUTES.main.fullPath, {
            replaceUrl: true,
          });
          return;
        }

        // A failed sign-in comes back with `?error=`; a cancelled one with nothing.
        await this.router.navigate([AUTH_ROUTES.login.fullPath], {
          queryParams: params['error'] ? { error: params['error'] } : {},
          replaceUrl: true,
        });
      });
  }
}
