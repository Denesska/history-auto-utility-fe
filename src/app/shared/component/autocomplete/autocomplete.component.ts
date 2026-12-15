import {
  ChangeDetectionStrategy,
  Component,
  computed,
  signal,
  inject,
  ElementRef,
  EventEmitter,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  ViewChild,
} from '@angular/core';
import { CdkConnectedOverlay, CdkOverlayOrigin, ConnectedPosition } from '@angular/cdk/overlay';
import { DeviceContextService } from '@hau/core/device/device-context.service';
import { OverlayBackDirective } from '@hau/core/navigation/overlay-back.directive';
import { FormsModule } from '@angular/forms';
import { IonIcon, IonSpinner } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { addOutline, closeCircleOutline } from 'ionicons/icons';
import { DropdownOption } from '@hau/shared/component/dropdown/dropdown.component';

const fold = (s: string): string =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/**
 * Type-to-search single-select. Same panel look as `<app-dropdown>` (it is the searchable
 * sibling — use `<app-dropdown>` for short fixed lists). With `allowCreate`, a typed name
 * with no exact match offers a "create" row that emits `create` with the typed text.
 */
@Component({
  selector: 'app-autocomplete',
  templateUrl: './autocomplete.component.html',
  styleUrls: ['./autocomplete.component.scss'],
  imports: [FormsModule, IonIcon, IonSpinner, CdkConnectedOverlay, CdkOverlayOrigin, OverlayBackDirective],
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class AutocompleteComponent implements OnChanges, OnDestroy {
  @Input() options: DropdownOption[] = [];
  @Input() value: string | number | null = null;
  @Input() placeholder = '';
  @Input() disabled = false;
  @Input() allowCreate = false;
  /** Already-translated prefix of the create row, e.g. "Add" -> `Add "Auto Plus"`. */
  @Input() createLabel = '';
  @Input() ariaLabel = '';
  /** Options come from a server search: don't filter them locally, listen to `searchChange` instead. */
  @Input() remote = false;
  /** Shows a small spinner while a remote search is running. */
  @Input() loading = false;
  /**
   * The typed text is the value (a place name that isn't in the list is fine): `text` then drives the input
   * instead of the selected option's label, and blurring keeps what was typed.
   */
  @Input() freeText = false;
  @Input() text = '';
  @Output() searchChange = new EventEmitter<string>();
  @Output() valueChange = new EventEmitter<string | number | null>();
  @Output() create = new EventEmitter<string>();

  @ViewChild(CdkConnectedOverlay) private readonly _overlay?: CdkConnectedOverlay;
  @ViewChild('field', { read: ElementRef }) private readonly _field?: ElementRef<HTMLElement>;

  open = false;

  /**
   * The panel renders through the CDK overlay (a `position: fixed` pane in `<body>`) so a
   * card / sheet with `overflow` or `transform` can't clip it. Spans the field plus the
   * 12px card padding on each side; flips above when there is no room below.
   */
  readonly positions: ConnectedPosition[] = [
    { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetX: -12, offsetY: 10 },
    { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetX: -12, offsetY: -10 },
  ];

  /**
   * Measured once in the open handler (not in a template getter: reading `offsetWidth` during change detection
   * flips between renders, NG0100, and returned 0 before the first layout).
   */
  readonly panelWidth = signal(0);

  // Keep the fixed panel glued to the field while any ancestor scrolls (the keyboard opening
  // on mobile scrolls too, so this repositions rather than closing).
  private readonly _onAnyScroll = (event: Event): void => {
    const target = event.target as Node | null;
    if (target instanceof Element && target.closest('.ac-panel')) return;
    this._overlay?.overlayRef?.updatePosition();
  };

  /** Keeps the flipped/pushed panel clear of the Android system navigation bar. */
  private readonly _device = inject(DeviceContextService);
  readonly viewportMargin = computed(() => ({ bottom: this._device.safeBottom() + 8 }));

  constructor() {
    addIcons({ addOutline, closeCircleOutline });
  }

  ngOnChanges(): void {
    if (this.freeText) return;
    if (!this.open) this.text = this._labelOf(this.value);
  }

  get filtered(): DropdownOption[] {
    if (this.remote) return this.options;
    const q = fold(this.text);
    // Showing the selected label as text isn't a search: list everything then.
    if (!q || this.text === this._labelOf(this.value)) return this.options;
    return this.options.filter(o => fold(o.label).includes(q));
  }

  get canCreate(): boolean {
    const q = this.text.trim();
    return (
      this.allowCreate &&
      !!q &&
      !this.options.some(o => fold(o.label) === fold(q))
    );
  }

  onFocus(): void {
    if (this.disabled) return;
    this._setOpen(true);
  }

  onInput(): void {
    this._setOpen(true);
    // Free text keeps the raw string: trimming it here would eat the space the user just typed.
    this.searchChange.emit(this.freeText ? this.text : this.text.trim());
  }

  onBlur(): void {
    this._setOpen(false);
    if (!this.freeText) this.text = this._labelOf(this.value);
  }

  pick(opt: DropdownOption): void {
    this._setOpen(false);
    this.text = opt.label;
    this.valueChange.emit(opt.value);
  }

  clear(): void {
    this.text = '';
    this.searchChange.emit('');
    this.valueChange.emit(null);
  }

  createFromText(): void {
    const name = this.text.trim();
    this._setOpen(false);
    if (name) this.create.emit(name);
  }

  /** Also called from the template (`appOverlayBack` on the panel), hence not `private`. */
  _setOpen(open: boolean): void {
    if (open === this.open) return;
    this.open = open;
    if (open) this.panelWidth.set((this._field?.nativeElement.offsetWidth ?? 0) + 24);
    if (open) document.addEventListener('scroll', this._onAnyScroll, true);
    else document.removeEventListener('scroll', this._onAnyScroll, true);
  }

  ngOnDestroy(): void {
    document.removeEventListener('scroll', this._onAnyScroll, true);
  }

  private _labelOf(value: string | number | null): string {
    if (value == null || value === '') return '';
    return this.options.find(o => o.value === value)?.label ?? '';
  }
}
