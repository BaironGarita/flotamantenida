import { Injectable, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import {
  ConfirmationDialog,
  ConfirmationDialogData,
} from '../components/confirmation-dialog/confirmation-dialog';

@Injectable({ providedIn: 'root' })
export class ConfirmationService {
  private readonly dialog = inject(MatDialog);

  confirm(data: ConfirmationDialogData) {
    return this.dialog.open(ConfirmationDialog, { data, width: 'min(420px, 92vw)' }).afterClosed();
  }
}
