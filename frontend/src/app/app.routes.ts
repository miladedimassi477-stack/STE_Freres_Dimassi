import { Routes } from '@angular/router';
import { Home } from './home/home';
import { HomeDashboard } from './home/home-dashboard';
import { Login } from './login/login';
import { authGuard } from './auth.guard';
import { Hrms } from './home/hrms/hrms';
import { Isuzu } from './home/isuzu/isuzu';
import { TrackingSystem } from './home/tracking-system/tracking-system';
import { Bank } from './home/bank/bank';
import { Loans } from './home/loans/loans';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'login',
  },
  {
    path: 'login',
    component: Login,
  },
  {
    path: 'home',
    component: Home,
    canActivate: [authGuard],
    children: [
      { path: '', component: HomeDashboard },
      { path: 'hrms', component: Hrms },
      { path: 'isuzu', component: Isuzu },
      { path: 'tracking-system', component: TrackingSystem },
      { path: 'bureau', component: TrackingSystem },
      { path: 'bank', component: Bank },
      { path: 'loans', component: Loans },
      {
        path: 'purchases',
        loadComponent: () => import('./home/purchases/purchases').then((module) => module.Purchases),
      },
      {
        path: 'carrossage',
        loadComponent: () => import('./home/carrossage/carrossage').then((module) => module.Carrossage),
      },
      {
        path: 'billing',
        loadComponent: () => import('./home/billing/billing').then((module) => module.Billing),
      },
      {
        path: 'sheep',
        loadComponent: () => import('./home/sheep/sheep').then((module) => module.Sheep),
      },
      {
        path: 'gallery',
        loadComponent: () => import('./home/gallery/gallery').then((module) => module.Gallery),
      },
    ],
  },
  {
    path: '**',
    redirectTo: 'login',
  },
];
