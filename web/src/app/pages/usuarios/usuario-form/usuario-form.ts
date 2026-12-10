import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom, forkJoin } from 'rxjs';
import { form, FormField, maxLength, min, minLength, required, submit, validate } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { PageIntro } from '../../../shared/components/page-intro/page-intro';
import { HttpErrorService } from '../../../core/services/http-error.service';
import { PublicUser } from '../../../core/models/api';
import { CreateUserPayload, UsuarioApi } from '../usuario-api';
import { NotificationService } from '../../../shared/services/notification.service';

interface UserFormModel {
  nombreCompleto: string;
  correo: string;
  rolId: number;
  contrasena: string;
  confirmarContrasena: string;
}

@Component({
  selector: 'app-usuario-form',
  imports: [
    RouterLink,
    FormField,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    PageIntro,
  ],
  templateUrl: './usuario-form.html',
  styleUrl: './usuario-form.css',
})
export class UsuarioForm {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(UsuarioApi);
  private readonly errors = inject(HttpErrorService);
  private readonly notifications = inject(NotificationService);
  private readonly routeId = this.route.snapshot.paramMap.get('id');
  readonly editingId = this.routeId === null ? null : Number(this.routeId);
  readonly editing = this.editingId !== null;
  readonly roles = signal<{ id: number; nombre: string }[]>([]);
  readonly loading = signal(this.editing);
  readonly loadError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly formError = signal<string | null>(null);
  readonly fieldErrors = signal<Record<string, string>>({});
  readonly model = signal<UserFormModel>({
    nombreCompleto: '',
    correo: '',
    rolId: 0,
    contrasena: '',
    confirmarContrasena: '',
  });
  readonly userForm = form(this.model, path => {
    required(path.nombreCompleto, { message: 'El nombre es obligatorio.' });
    minLength(path.nombreCompleto, 3, { message: 'Ingrese al menos 3 caracteres.' });
    maxLength(path.nombreCompleto, 150, { message: 'No puede superar 150 caracteres.' });
    validate(path.nombreCompleto, ({ value }) => value().trim().length < 3
      ? { kind: 'trimmed', message: 'Ingrese al menos 3 caracteres distintos de espacios.' }
      : undefined);

    required(path.correo, { message: 'El correo es obligatorio.' });
    maxLength(path.correo, 150, { message: 'No puede superar 150 caracteres.' });
    validate(path.correo, ({ value }) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value().trim())
      ? undefined
      : { kind: 'email', message: 'Ingrese un correo válido.' });

    min(path.rolId, 1, { message: 'Seleccione un rol.' });

    required(path.contrasena, {
      message: 'La contraseña es obligatoria.',
      when: () => !this.editing,
    });
    validate(path.contrasena, ({ value }) => {
      const password = value();
      if (!password) return undefined;
      if (password.length < 12) return { kind: 'passwordLength', message: 'Use al menos 12 caracteres.' };
      if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
        return { kind: 'passwordComplexity', message: 'Incluya mayúsculas, minúsculas y números.' };
      }
      return undefined;
    });

    required(path.confirmarContrasena, {
      message: 'Confirme la contraseña.',
      when: ({ valueOf }) => !this.editing || valueOf(path.contrasena).length > 0,
    });
    validate(path.confirmarContrasena, ({ value, valueOf }) => {
      const password = valueOf(path.contrasena);
      return value() === password
        ? undefined
        : { kind: 'passwordMismatch', message: 'Las contraseñas no coinciden.' };
    });
  });

  constructor() {
    this.load();
  }

  load(): void {
    this.loadError.set(null);
    if (this.editingId !== null && (!/^\d+$/.test(this.routeId ?? '')
      || !Number.isInteger(this.editingId) || this.editingId <= 0 || this.editingId > 2147483647)) {
      this.loadError.set('El identificador del usuario no es válido. Volvé al listado.');
      this.loading.set(false);
      return;
    }

    this.loading.set(true);
    const handleError = (error: unknown) => {
      this.loadError.set(this.errors.message(error));
      this.loading.set(false);
    };
    if (this.editingId === null) {
      this.api.roles().subscribe({
        next: response => {
          this.roles.set(response.data);
          this.loading.set(false);
        },
        error: handleError,
      });
      return;
    }

    forkJoin({ roles: this.api.roles(), user: this.api.user(this.editingId) }).subscribe({
      next: response => {
        this.roles.set(response.roles.data);
        this.setUser(response.user.data);
        this.loading.set(false);
      },
      error: handleError,
    });
  }

  async save(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (this.saving() || this.loading() || this.loadError()) return;
    this.formError.set(null);
    this.fieldErrors.set({});
    const success = await submit(this.userForm, async () => {
      this.saving.set(true);
      try {
        const values = this.model();
        const request = this.editingId === null
          ? this.api.createUser({
            nombreCompleto: values.nombreCompleto.trim(),
            correo: values.correo.trim().toLowerCase(),
            rolId: values.rolId,
            contrasena: values.contrasena,
          } satisfies CreateUserPayload)
          : this.api.updateUser(this.editingId, {
            nombreCompleto: values.nombreCompleto.trim(),
            rolId: values.rolId,
            ...(values.contrasena ? { contrasena: values.contrasena } : {}),
          });
        const response = await firstValueFrom(request);
        this.notifications.success(this.editing ? 'Usuario actualizado correctamente.' : 'Usuario creado correctamente.');
        await this.router.navigate(['/usuarios', response.data.id]);
      } catch (error: unknown) {
        this.formError.set(this.errors.message(error));
        this.fieldErrors.set(
          Object.fromEntries(this.errors.validationErrors(error).map(({ field, message }) => [field, message])),
        );
        if (error instanceof HttpErrorResponse && error.status === 409) {
          this.fieldErrors.update(fields => ({ ...fields, correo: this.errors.message(error) }));
        }
      } finally {
        this.saving.set(false);
      }
    });
    if (!success) this.formError.set(this.formError() ?? 'Revisa los campos marcados antes de continuar.');
  }

  private setUser(user: PublicUser): void {
    this.model.set({
      nombreCompleto: user.nombreCompleto,
      correo: user.correo,
      rolId: user.rolId,
      contrasena: '',
      confirmarContrasena: '',
    });
  }
}
