import { Routes } from '@angular/router';
import { unsavedChangesGuard } from '../../../../core/guards/unsaved-changes.guard';
import { BlogEdit } from './blog-edit';
import { BlogList } from './blog-list';

export const BLOG_ROUTES: Routes = [
  {
    path: '',
    children: [
      { path: '', redirectTo: 'list', pathMatch: 'full' },
      { path: 'list', component: BlogList },
      {
        path: 'new',
        component: BlogEdit,
        canDeactivate: [unsavedChangesGuard],
      },
      {
        path: 'edit/:id',
        component: BlogEdit,
        canDeactivate: [unsavedChangesGuard],
      },
    ],
  },
];
