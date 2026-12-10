import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';

@Component({
  selector: 'app-unauthorized',
  imports: [MatButtonModule, RouterLink],
  template: `
    <section class="access-denied">
      <h1>Acceso no autorizado</h1>
      <p>Su rol no tiene permiso para ver esta página.</p>
      <a mat-flat-button routerLink="/">Volver al inicio</a>
    </section>
  `,
  styles: [`
    .access-denied { max-width: 560px; margin: 12vh auto; padding: 32px; text-align: center; }
    p { color: var(--muted); margin: 12px 0 24px; }
  `],
})
export class Unauthorized {}
