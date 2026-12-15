import { importProvidersFrom } from '@angular/core';
import { Routes } from '@angular/router';
import { NgxsModule } from '@ngxs/store';
import { MaintenanceFacade } from './state/maintenance.facade';
import { MaintenanceState } from './state/maintenance.state';
import { unsavedChangesGuard } from '@hau/core/navigation/unsaved-changes.guard';

export const maintenanceRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./maintenance.component').then(m => m.MaintenanceComponent),
    providers: [MaintenanceFacade, importProvidersFrom(NgxsModule.forFeature([MaintenanceState]))],
  },
  {
    path: 'add',
    loadComponent: () => import('./maintenance-form/maintenance-form.component').then(m => m.MaintenanceFormComponent),
    canDeactivate: [unsavedChangesGuard],
    providers: [MaintenanceFacade, importProvidersFrom(NgxsModule.forFeature([MaintenanceState]))],
  },
  {
    // Landing screen for a MyBMW charging export shared into the app (share sheet): picks the car,
    // then opens the import panel. Both contexts: the backend only lists the context's own cars.
    path: 'import-bmw',
    data: { scope: ['personal', 'business'], feature: 'maintenance' },
    loadComponent: () => import('./bmw-import/bmw-share-import.component').then(m => m.BmwShareImportComponent),
    providers: [MaintenanceFacade, importProvidersFrom(NgxsModule.forFeature([MaintenanceState]))],
  },
  {
    path: '**',
    redirectTo: '',
  },
];
