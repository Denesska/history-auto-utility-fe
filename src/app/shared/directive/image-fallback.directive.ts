import { Directive, ElementRef, HostListener, inject } from '@angular/core';

const PLACEHOLDER = 'assets/icon/placeholder.png';

/** A picture that can't be loaded (no signal, expired link) shows the app's placeholder instead. */
@Directive({ selector: 'img[appImageFallback]', standalone: true })
export class ImageFallbackDirective {
  private readonly _img = inject<ElementRef<HTMLImageElement>>(ElementRef);

  @HostListener('error')
  onError(): void {
    const img = this._img.nativeElement;
    if (img.getAttribute('src') !== PLACEHOLDER) img.setAttribute('src', PLACEHOLDER);
  }
}
