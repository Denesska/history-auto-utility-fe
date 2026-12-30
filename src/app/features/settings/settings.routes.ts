import { Routes } from '@angular/router';

export const settingsRoutes: Routes = [
    {
        path: '',
        pathMatch: 'full',
        loadComponent: () => import('./settings.component').then(m => m.SettingsComponent),
    },
    {
        path: 'whats-new',
        loadComponent: () => import('./release-notes/release-notes.component').then(m => m.ReleaseNotesComponent),
    },
    {
        path: '**',
        redirectTo: '',
    },
];
