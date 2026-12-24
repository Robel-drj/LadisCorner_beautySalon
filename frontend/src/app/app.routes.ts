import { Routes } from '@angular/router';
import { ownerGuard } from './core/auth.service';
import { reloadToEntryGuard } from './core/reload-to-entry.guard';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./features/entry/entry.component').then((m) => m.EntryComponent), title: 'Hilina Beauty Salon and Spa' },
  { path: 'home', canActivate: [reloadToEntryGuard], loadComponent: () => import('./features/home/home.component').then((m) => m.HomeComponent), title: 'Hilina Beauty Salon and Spa' },
  { path: 'services', canActivate: [reloadToEntryGuard], loadComponent: () => import('./features/services/services.component').then((m) => m.ServicesComponent), title: 'Services & Prices' },
  { path: 'gallery', canActivate: [reloadToEntryGuard], loadComponent: () => import('./features/gallery/gallery.component').then((m) => m.GalleryComponent), title: 'Gallery' },
  { path: 'workers', canActivate: [reloadToEntryGuard], loadComponent: () => import('./features/workers/workers.component').then((m) => m.WorkersComponent), title: 'Our Team' },
  { path: 'booking', canActivate: [reloadToEntryGuard], loadComponent: () => import('./features/booking/booking.component').then((m) => m.BookingComponent), title: 'Book an Appointment' },
  { path: 'owner/login', loadComponent: () => import('./features/auth/login.component').then((m) => m.LoginComponent), title: 'Owner Login' },
  {
    path: 'owner', canActivate: [ownerGuard],
    loadComponent: () => import('./features/owner-dashboard/dashboard.component').then((m) => m.DashboardComponent),
    children: [
      { path: '', redirectTo: 'bookings', pathMatch: 'full' },
      { path: 'bookings', loadComponent: () => import('./features/owner-dashboard/bookings/bookings-admin.component').then((m) => m.BookingsAdminComponent) },
      { path: 'services', loadComponent: () => import('./features/owner-dashboard/services/services-admin.component').then((m) => m.ServicesAdminComponent) },
      { path: 'workers', loadComponent: () => import('./features/owner-dashboard/workers/workers-admin.component').then((m) => m.WorkersAdminComponent) },
      { path: 'branches', loadComponent: () => import('./features/owner-dashboard/branches/branches-admin.component').then((m) => m.BranchesAdminComponent) },
      { path: 'finance', loadComponent: () => import('./features/owner-dashboard/finance/finance-admin.component').then((m) => m.FinanceAdminComponent) },
      { path: 'worker-ratings', loadComponent: () => import('./features/owner-dashboard/worker-ratings/worker-ratings-admin.component').then((m) => m.WorkerRatingsAdminComponent) },
      { path: 'gallery', loadComponent: () => import('./features/owner-dashboard/gallery/gallery-admin.component').then((m) => m.GalleryAdminComponent) },
      { path: 'content', loadComponent: () => import('./features/owner-dashboard/content/content-admin.component').then((m) => m.ContentAdminComponent) },
      { path: 'settings', loadComponent: () => import('./features/owner-dashboard/settings/settings-admin.component').then((m) => m.SettingsAdminComponent) },
      { path: 'theme', loadComponent: () => import('./features/owner-dashboard/theme/theme-admin.component').then((m) => m.ThemeAdminComponent) },
    ],
  },
  { path: '**', redirectTo: '' },
];
