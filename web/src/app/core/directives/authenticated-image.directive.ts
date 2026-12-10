import { HttpClient } from '@angular/common/http';
import { Directive, ElementRef, effect, inject, input, OnDestroy } from '@angular/core';
import { environment } from '../../../environments/environment';

@Directive({
  selector: 'img[authenticatedImage]',
  standalone: true,
})
export class AuthenticatedImageDirective implements OnDestroy {
  private readonly image = inject(ElementRef<HTMLImageElement>).nativeElement;
  private readonly http = inject(HttpClient);
  private objectUrl: string | null = null;
  readonly source = input<string | null>(null, { alias: 'authenticatedImage' });

  constructor() {
    effect((onCleanup) => {
      const source = this.source();
      this.releaseObjectUrl();
      if (!source) {
        this.image.removeAttribute('src');
        return;
      }
      if (!source.startsWith(environment.imagesUrl)) {
        this.image.src = source;
        return;
      }

      const request = this.http.get(source, { responseType: 'blob' }).subscribe({
        next: (blob) => {
          this.releaseObjectUrl();
          this.objectUrl = URL.createObjectURL(blob);
          this.image.src = this.objectUrl;
        },
        error: () => this.image.removeAttribute('src'),
      });
      onCleanup(() => request.unsubscribe());
    });
  }

  ngOnDestroy(): void {
    this.releaseObjectUrl();
  }

  private releaseObjectUrl(): void {
    if (!this.objectUrl) return;
    URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = null;
  }
}
