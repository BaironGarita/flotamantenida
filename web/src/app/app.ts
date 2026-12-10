import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ThemeService } from './core/services/theme.service';
@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: '<a class="skip-link" href="#main-content">Saltar al contenido</a><router-outlet/>',
})
export class App {
  private readonly theme = inject(ThemeService);
}
