import { Routes } from '@angular/router';

import { availableRoutes, topLevelRoutes } from './menu-routes';

class Blank {}

/** Same shape as app.routes.ts: login + an authGuarded '' parent holding the feature routes. */
const CONFIG: Routes = [
  { path: 'login', component: Blank },
  {
    path: '',
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'app-roles' },
      { path: 'app-roles', children: [{ path: '', component: Blank }, { path: ':id', component: Blank }] },
      { path: 'courses', component: Blank },
      { path: 'menu-items', component: Blank },
      { path: 'profile', component: Blank },
      { path: '**', redirectTo: '/' },
    ],
  },
];

describe('menu routes', () => {
  it('topLevelRoutes() lists feature paths, excluding "", login, profile and **', () => {
    expect(topLevelRoutes(CONFIG)).toEqual(['/app-roles', '/courses', '/menu-items']);
  });

  it('availableRoutes() drops routes other items use but keeps the current item’s own', () => {
    const used = ['/courses', '/app-roles'];

    expect(availableRoutes(CONFIG, used)).toEqual(['/menu-items']);
    expect(availableRoutes(CONFIG, used, '/courses')).toEqual(['/courses', '/menu-items']);
  });

  it('availableRoutes() keeps a current route that is not in the router config', () => {
    expect(availableRoutes(CONFIG, [], '/legacy')).toEqual(['/app-roles', '/courses', '/legacy', '/menu-items']);
  });
});
