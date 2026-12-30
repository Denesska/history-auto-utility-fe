import {
  AfterViewInit,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnDestroy,
  Output,
  ViewChild,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import {
  IonIcon,
  IonItemSliding,
  IonItemOptions,
  IonItemOption,
} from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';
import { addIcons } from 'ionicons';
import {
  cloudDownloadOutline,
  eyeOutline,
  createOutline,
  refreshOutline,
  trashOutline,
} from 'ionicons/icons';
import { NgTemplateOutlet } from '@angular/common';
import { SwipeHintOnboardingService } from './swipe-hint-onboarding.service';
import { SwipeModeService } from './swipe-mode.service';

export type SwipeAction = 'view' | 'edit' | 'renew' | 'download' | 'delete';

@Component({
  selector: 'app-swipe-actions',
  imports: [
    IonIcon,
    IonItemSliding,
    IonItemOptions,
    IonItemOption,
    TranslocoPipe,
    NgTemplateOutlet,
  ],
  template: `<ng-template #rowContent><ng-content></ng-content></ng-template>
  @if (mode.swipe()) {
  <ion-item-sliding
    #sliding
    [disabled]="!hasActions"
    (pointerdown)="stopOnboardingHint()"
    (ionDrag)="onDrag($event)"
    (keydown.arrowleft)="open($event)"
    (keydown.escape)="close()"
  >
    <ng-container [ngTemplateOutlet]="rowContent"></ng-container>
    <ion-item-options side="end">
      @if (showView) {
        <ion-item-option
          color="primary"
          (click)="act('view', $event)"
          [attr.aria-label]="'common.view' | transloco"
        >
          <ion-icon name="eye-outline"></ion-icon>
        </ion-item-option>
      }
      @if (showEdit) {
        <ion-item-option
          class="edit-opt"
          (click)="act('edit', $event)"
          [attr.aria-label]="'common.edit' | transloco"
        >
          <ion-icon name="create-outline"></ion-icon>
        </ion-item-option>
      }
      @if (showRenew) {
        <ion-item-option
          class="renew-opt"
          (click)="act('renew', $event)"
          [attr.aria-label]="renewLabel"
        >
          <ion-icon [name]="renewIcon"></ion-icon>
        </ion-item-option>
      }
      @if (showDownload) {
        <ion-item-option
          class="download-opt"
          (click)="act('download', $event)"
          [attr.aria-label]="downloadLabel"
        >
          <ion-icon name="cloud-download-outline"></ion-icon>
        </ion-item-option>
      }
      @if (showDelete) {
        <ion-item-option
          color="danger"
          (click)="act('delete', $event)"
          [attr.aria-label]="'common.delete' | transloco"
        >
          <ion-icon name="trash-outline"></ion-icon>
        </ion-item-option>
      }
    </ion-item-options>
  </ion-item-sliding>
  } @else {
  <div class="inline-row">
    <ng-container [ngTemplateOutlet]="rowContent"></ng-container>
    @if (inlineActions) {
    <div class="inline-actions">
      @if (showView) {
        <button type="button" (click)="act('view', $event)" [attr.aria-label]="'common.view' | transloco" [attr.title]="'common.view' | transloco">
          <ion-icon name="eye-outline" aria-hidden="true"></ion-icon>
        </button>
      }
      @if (showEdit) {
        <button type="button" (click)="act('edit', $event)" [attr.aria-label]="'common.edit' | transloco" [attr.title]="'common.edit' | transloco">
          <ion-icon name="create-outline" aria-hidden="true"></ion-icon>
        </button>
      }
      @if (showRenew) {
        <button type="button" class="renew" (click)="act('renew', $event)" [attr.aria-label]="renewLabel" [attr.title]="renewLabel">
          <ion-icon [name]="renewIcon" aria-hidden="true"></ion-icon>
        </button>
      }
      @if (showDownload) {
        <button type="button" (click)="act('download', $event)" [attr.aria-label]="downloadLabel" [attr.title]="downloadLabel">
          <ion-icon name="cloud-download-outline" aria-hidden="true"></ion-icon>
        </button>
      }
      @if (showDelete) {
        <button type="button" class="delete" (click)="act('delete', $event)" [attr.aria-label]="'common.delete' | transloco" [attr.title]="'common.delete' | transloco">
          <ion-icon name="trash-outline" aria-hidden="true"></ion-icon>
        </button>
      }
    </div>
    }
  </div>
  }`,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      ion-item-sliding {
        border-radius: var(--hau-radius-xl);
        overflow: hidden;
        margin-bottom: 4px;
        border: 1px solid var(--hau-border);
        transition: border-color var(--hau-transition-fast);
      }
      .inline-row {
        display: flex;
        align-items: center;
        border-radius: var(--hau-radius-xl);
        overflow: hidden;
        margin-bottom: 4px;
        border: 1px solid var(--hau-border);
        background: var(--hau-surface);
        transition: border-color var(--hau-transition-fast);
      }
      .inline-row > ::ng-deep :first-child { flex: 1; min-width: 0; }
      .inline-actions { display: flex; flex-shrink: 0; padding-right: 8px; }
      .inline-actions button {
        display: grid; place-items: center; width: 40px; height: 44px;
        background: none; border: 0; color: var(--hau-text); cursor: pointer;
        border-radius: var(--hau-radius-lg);
      }
      .inline-actions button:hover { background: var(--hau-surface-soft); }
      .inline-actions button:focus-visible { outline: 2px solid var(--hau-primary); outline-offset: -3px; }
      .inline-actions ion-icon { font-size: 1.1rem; }
      .inline-actions .delete { color: var(--ion-color-danger); }
      .inline-actions .renew { color: var(--hau-primary); }
      .inline-row:hover,
      ion-item-sliding:hover {
        border-color: var(--hau-border-hover);
      }
      ion-item-option {
        min-width: 56px;
      }
      ion-item-option ion-icon {
        font-size: 1.2rem;
      }
      .edit-opt {
        --background: var(--hau-surface-soft);
        --color: var(--hau-text);
      }
      .renew-opt {
        --background: var(--hau-primary);
        --color: var(--ion-color-primary-contrast);
      }
      .download-opt {
        --background: var(--hau-doc-itp-soft);
        --color: var(--hau-doc-itp-fg);
      }
    `,
  ],
})
export class SwipeActionsComponent implements AfterViewInit, OnDestroy {
  readonly opened = signal(false);
  @Input() showView = true;
  /** Show visible buttons on wide/mouse screens. Turn off when the row has its own buttons. */
  @Input() inlineActions = true;
  @Input() showEdit = true;
  @Input() showDelete = false;
  @Input() showRenew = false;
  @Input() renewLabel = '';
  /** Ionicon for the renew action (default: refresh), for rows that reuse it for something else. */
  @Input() renewIcon = 'refresh-outline';
  @Input() showDownload = false;
  @Input() downloadLabel = '';
  @Output() action = new EventEmitter<SwipeAction>();
  @ViewChild('sliding') sliding?: IonItemSliding;
  @ViewChild('sliding', { read: ElementRef })
  slidingElement?: ElementRef<HTMLElement>;
  private hintAnimation?: Animation;
  private hintFrame?: number;
  private hintSecondFrame?: number;
  /** A row with every action turned off (e.g. someone else's entry) does not slide at all. */
  get hasActions(): boolean {
    return this.showView || this.showEdit || this.showRenew || this.showDownload || this.showDelete;
  }
  close(): void {
    this.stopOnboardingHint();
    this.opened.set(false);
    void this.sliding?.close();
  }
  open(event: Event): void {
    this.stopOnboardingHint();
    event.preventDefault();
    event.stopPropagation();
    this.opened.set(true);
    void this.sliding?.open('end');
  }
  toggle(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    if (this.opened()) this.close();
    else {
      this.opened.set(true);
      void this.sliding?.open('end');
    }
  }
  onDrag(event: CustomEvent<{ ratio: number }>): void {
    this.stopOnboardingHint();
    this.opened.set(Math.abs(event.detail.ratio) > 0.05);
  }
  act(action: SwipeAction, event: Event): void {
    event.stopPropagation();
    this.close();
    this.action.emit(action);
  }
  stopOnboardingHint(): void {
    if (this.hintFrame !== undefined) cancelAnimationFrame(this.hintFrame);
    if (this.hintSecondFrame !== undefined)
      cancelAnimationFrame(this.hintSecondFrame);
    this.hintFrame = undefined;
    this.hintSecondFrame = undefined;
    this.hintAnimation?.cancel();
    this.hintAnimation = undefined;
  }

  ngAfterViewInit(): void {
    this.hintFrame = requestAnimationFrame(() => {
      this.hintSecondFrame = requestAnimationFrame(() =>
        this.startOnboardingHint(),
      );
    });
  }

  ngOnDestroy(): void {
    this.stopOnboardingHint();
  }

  private startOnboardingHint(): void {
    if (!this.mode.swipe() || !this.hasActions) return;
    const host = this.slidingElement?.nativeElement;
    const card = host?.querySelector<HTMLElement>(':scope > ion-item');
    if (
      !host ||
      !card ||
      host.getBoundingClientRect().width === 0 ||
      host.getBoundingClientRect().height === 0
    )
      return;
    if (!this.hintOnboarding.claim()) return;

    this.hintAnimation = card.animate(
      [
        { transform: 'translate3d(0, 0, 0)', offset: 0 },
        { transform: 'translate3d(-24px, 0, 0)', offset: 0.2 },
        { transform: 'translate3d(-24px, 0, 0)', offset: 0.34 },
        { transform: 'translate3d(0, 0, 0)', offset: 0.64 },
        { transform: 'translate3d(0, 0, 0)', offset: 1 },
      ],
      { duration: 900, iterations: 2, easing: 'ease-in-out' },
    );
    this.hintAnimation.addEventListener(
      'finish',
      () => {
        this.hintAnimation = undefined;
      },
      { once: true },
    );
  }

  constructor(
    private readonly hintOnboarding: SwipeHintOnboardingService,
    readonly mode: SwipeModeService,
  ) {
    addIcons({
      cloudDownloadOutline,
      eyeOutline,
      createOutline,
      refreshOutline,
      trashOutline,
    });
  }
}
