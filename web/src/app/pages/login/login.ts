import { Component, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { form, FormField, required, submit, validate } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { HttpErrorService } from '../../core/services/http-error.service';

interface LoginModel {
  correo: string;
  contrasena: string;
}

@Component({
  selector: 'app-login',
  imports: [FormField, MatButtonModule, MatFormFieldModule, MatInputModule],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class Login {
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly errors = inject(HttpErrorService);
  readonly model = signal<LoginModel>({ correo: '', contrasena: '' });
  readonly saving = signal(false);
  readonly formError = signal<string | null>(null);
  readonly loginForm = form(this.model, (path) => {
    required(path.correo, { message: 'El correo es obligatorio.' });
    validate(path.correo, ({ value }) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value())
      ? undefined
      : { kind: 'email', message: 'Ingrese un correo válido.' });
    required(path.contrasena, { message: 'La contraseña es obligatoria.' });
  });

  async login(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    this.formError.set(null);
    await submit(this.loginForm, async () => {
      this.saving.set(true);
      try {
        await firstValueFrom(this.auth.login(this.model()));
        const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
        const destination = returnUrl?.startsWith('/') && !returnUrl.startsWith('//')
          ? returnUrl
          : '/';
        await this.router.navigateByUrl(destination, { replaceUrl: true });
      } catch (error: unknown) {
        this.formError.set(error instanceof HttpErrorResponse && error.status === 401
          ? 'Correo o contraseña incorrectos.'
          : this.errors.message(error));
      } finally {
        this.saving.set(false);
      }
    });
  }
}
