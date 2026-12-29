import { ChangeDetectionStrategy, Component, ElementRef, inject, OnInit, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { AlertController, ToastController } from '@ionic/angular';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AdminApiService } from '@hau/features/admin/admin-api.service';
import { FormFieldComponent, InputType } from '@hau/shared/component/form-field/form-field.component';
import { LoaderComponent } from '@hau/shared/component/loader/loader.component';
import { LocalDatePipe } from '@hau/shared/pipes/local-date.pipe';
import { revealInvalidFields } from '@hau/shared/utils/form-validation';
import { AdminAppUpdates, AppPlatform, OutdatedUser } from '../admin.model';

const PLATFORMS: readonly AppPlatform[] = ['android', 'ios'];
const VERSION_PATTERN = /^[0-9A-Za-z.+-]{1,20}$/;

function releaseForm() {
    return new FormGroup({
        latestVersion: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(VERSION_PATTERN)] }),
        latestBuild: new FormControl<number | null>(null, [Validators.min(1)]),
        minVersion: new FormControl('', { nonNullable: true, validators: [Validators.pattern(VERSION_PATTERN)] }),
        minBuild: new FormControl<number | null>(null, [Validators.min(1)]),
    });
}

/** Admin section: published app versions, who has not updated, and "remind again". */
@Component({
    selector: 'app-admin-app-updates',
    templateUrl: './app-updates.component.html',
    styleUrls: ['./app-updates.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    imports: [LocalDatePipe, ReactiveFormsModule, TranslocoPipe, FormFieldComponent, LoaderComponent],
})
export class AdminAppUpdatesComponent implements OnInit {
    private readonly _api = inject(AdminApiService);
    private readonly _transloco = inject(TranslocoService);
    private readonly _alertCtrl = inject(AlertController);
    private readonly _toastCtrl = inject(ToastController);
    private readonly _elRef = inject(ElementRef);

    readonly InputType = InputType;
    readonly platforms = PLATFORMS;
    readonly forms: Record<AppPlatform, ReturnType<typeof releaseForm>> = { android: releaseForm(), ios: releaseForm() };
    readonly data = signal<AdminAppUpdates | null>(null);
    readonly error = signal(false);
    readonly saving = signal(false);
    readonly sending = signal(false);

    ngOnInit(): void {
        this.load();
    }

    load(): void {
        this.error.set(false);
        this._api.appUpdates().subscribe({
            next: data => {
                this.data.set(data);
                for (const r of data.releases) {
                    // Never overwrite something being typed.
                    if (this.forms[r.platform].dirty) continue;
                    this.forms[r.platform].reset({
                        latestVersion: r.latestVersion,
                        latestBuild: r.latestBuild,
                        minVersion: r.minVersion ?? '',
                        minBuild: r.minBuild,
                    });
                }
            },
            error: () => this.error.set(true),
        });
    }

    save(platform: AppPlatform, event: Event): void {
        const form = this.forms[platform];
        const host = (event.target as HTMLElement).closest('form') ?? this._elRef.nativeElement;
        if (!revealInvalidFields(form, host)) return;
        const v = form.getRawValue();
        const toNumber = (n: number | string | null) => (n === null || n === '' ? null : Number(n));
        this.saving.set(true);
        this._api.saveAppRelease(platform, {
            latestVersion: v.latestVersion.trim(),
            latestBuild: toNumber(v.latestBuild),
            minVersion: v.minVersion.trim() || null,
            minBuild: toNumber(v.minBuild),
        }).subscribe({
            next: () => {
                this.saving.set(false);
                form.markAsPristine();
                this.load();
                void this._toast('admin.appUpdates.saved');
            },
            error: (err: HttpErrorResponse) => {
                this.saving.set(false);
                const aboveLatest = err.error?.code === 'MIN_ABOVE_LATEST';
                void this._toast(aboveLatest ? 'admin.appUpdates.minAboveLatest' : 'admin.appUpdates.saveError', 'danger');
            },
        });
    }

    /** Users who can be reminded right now (a user counts once, whatever the platforms). */
    remindableCount(): number {
        return new Set((this.data()?.outdated ?? []).filter(u => !u.canRemindAt).map(u => u.userId)).size;
    }

    remindOne(user: OutdatedUser): Promise<void> {
        return this._confirm(
            this._transloco.translate('admin.appUpdates.confirmOne', { name: user.name }),
            { userId: user.userId },
        );
    }

    remindAll(): Promise<void> {
        return this._confirm(
            this._transloco.translate('admin.appUpdates.confirmAll', { n: this.remindableCount() }),
            { all: true },
        );
    }

    private async _confirm(message: string, target: { userId: number } | { all: true }): Promise<void> {
        const alert = await this._alertCtrl.create({
            header: this._transloco.translate('admin.appUpdates.confirmTitle'),
            message,
            buttons: [
                { text: this._transloco.translate('common.cancel'), role: 'cancel' },
                { text: this._transloco.translate('admin.appUpdates.confirm'), handler: () => this._remind(target) },
            ],
        });
        await alert.present();
    }

    private _remind(target: { userId: number } | { all: true }): void {
        if (this.sending()) return;
        this.sending.set(true);
        this._api.remindAppUpdate(target).subscribe({
            next: result => {
                this.sending.set(false);
                this.load();
                void this._toast('admin.appUpdates.result', undefined, { ...result });
            },
            error: () => {
                this.sending.set(false);
                void this._toast('admin.appUpdates.remindError', 'danger');
            },
        });
    }

    private async _toast(key: string, color?: string, params?: Record<string, unknown>): Promise<void> {
        const toast = await this._toastCtrl.create({
            message: this._transloco.translate(key, params),
            duration: 4000,
            color,
            position: 'top',
        });
        await toast.present();
    }
}
