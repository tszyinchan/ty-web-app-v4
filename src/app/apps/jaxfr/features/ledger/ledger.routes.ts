import { Routes } from '@angular/router';
import { unsavedChangesGuard } from '../../../../core/guards/unsaved-changes.guard';
import { LedgerList } from './ledger-list';
import { LedgerEdit } from './ledger-edit';
import { LedgerFamily } from './ledger-family';

export const LEDGER_ROUTES: Routes = [
  {
    path: '',
    children: [
      { path: '', redirectTo: 'list', pathMatch: 'full' },
      { path: 'list', component: LedgerList },
      { path: 'family', component: LedgerFamily },
      {
        path: 'new',
        component: LedgerEdit,
        canDeactivate: [unsavedChangesGuard],
      },
      {
        path: 'edit/:id',
        component: LedgerEdit,
        canDeactivate: [unsavedChangesGuard],
      },
    ],
  },
];
