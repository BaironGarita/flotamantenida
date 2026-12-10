import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { PreventiveResult, PreventiveType } from '../../core/models/api';
import { HttpErrorService } from '../../core/services/http-error.service';
import { ViewState } from '../../shared/components/view-state/view-state';
import { PreventiveApi } from './preventive-api';

@Component({
  selector: 'app-preventive-order-dialog',
  imports: [MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule, ViewState],
  template: `
    <h2 mat-dialog-title>Generar orden preventiva</h2>
    <mat-dialog-content>
      <p><strong>{{ result.activo.codigo }} · {{ result.activo.nombre }}</strong></p>
      <p>Estado preventivo {{ result.estado === 'VENCIDO' ? 'Vencido' : 'Próximo' }}</p>
      <p>Prioridad sugerida {{ result.sugerenciaOrden?.prioridad }}</p>
      <p>{{ result.sugerenciaOrden?.motivo }}</p>
      <app-view-state [loading]="loading()" [error]="loadError()" (retry)="load()" />
      @if (types().length) {
        <mat-form-field appearance="outline">
          <mat-label>Tipo preventivo</mat-label>
          <select matNativeControl #choice [disabled]="saving()" (change)="typeId.set(Number(choice.value))">
            <option value="">Seleccioná un tipo</option>
            @for (type of types(); track type.id) {
              <option [value]="type.id">{{ type.nombre }}</option>
            }
          </select>
        </mat-form-field>
      } @else if (!loading() && !loadError()) {
        <p role="status">No hay tipos preventivos activos.</p>
      }
      @if (saveError(); as message) {
        <p role="alert">{{ message }}</p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button mat-dialog-close [disabled]="saving()">Cancelar</button>
      <button mat-flat-button type="button" [disabled]="!typeId() || saving()" (click)="confirm()">
        {{ saving() ? 'Generando…' : 'Generar orden' }}
      </button>
    </mat-dialog-actions>
  `,
  styles: 'mat-form-field { width: 100%; }',
})
export class PreventiveOrderDialog {
  readonly result = inject<PreventiveResult>(MAT_DIALOG_DATA);
  private readonly dialog = inject<MatDialogRef<PreventiveOrderDialog, number>>(MatDialogRef);
  private readonly api = inject(PreventiveApi);
  private readonly errors = inject(HttpErrorService);
  private readonly destroyRef = inject(DestroyRef);
  readonly types = signal<PreventiveType[]>([]);
  readonly typeId = signal(0);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly saveError = signal<string | null>(null);
  readonly Number = Number;

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.api.types().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ data }) => {
        this.types.set(data);
        this.loading.set(false);
      },
      error: error => {
        this.loadError.set(this.errors.message(error));
        this.loading.set(false);
      },
    });
  }

  confirm(): void {
    const typeId = this.typeId();
    if (this.saving() || !this.types().some(type => type.id === typeId)) return;
    this.saving.set(true);
    this.dialog.disableClose = true;
    this.saveError.set(null);
    this.api.createOrder(this.result.activo.id, typeId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ data }) => this.dialog.close(data?.id),
      error: error => {
        this.saveError.set(this.errors.message(error));
        this.saving.set(false);
        this.dialog.disableClose = false;
      },
    });
  }
}
