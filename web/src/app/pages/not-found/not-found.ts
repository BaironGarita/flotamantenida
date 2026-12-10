import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';

@Component({
  selector: 'app-not-found',
  imports: [RouterLink, MatButtonModule],
  template: `
    <section class="not-found" aria-labelledby="not-found-title">
      <p class="eyebrow">Error 404</p>
      <h1 id="not-found-title">Página no encontrada</h1>
      <p>La dirección solicitada no existe o ya no está disponible.</p>
      <a mat-flat-button routerLink="/">Volver al inicio</a>
    </section>
  `,
  styles: `
    .not-found {
      max-width: 560px;
      margin: 72px auto;
      text-align: center;
    }
    .eyebrow {
      color: var(--coral);
      font-weight: 700;
      letter-spacing: 0.1em;
      text-transform: uppercase;
    }
    h1 {
      margin: 8px 0;
    }
    p:not(.eyebrow) {
      color: var(--muted);
      margin-bottom: 28px;
    }
  `,
})
export class NotFound {}
