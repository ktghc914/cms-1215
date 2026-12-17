import { Routes } from '@angular/router';

/** Router paths that are never a menu target. */
const EXCLUDED = new Set(['', 'login', 'profile', '**']);

/**
 * The top-level app paths (`'/app-roles'`, ...) from the router config. A componentless `''` parent
 * (the authGuarded shell) is flattened, so its children count as top level. Sorted, without duplicates.
 */
export function topLevelRoutes(config: Routes): string[] {
  const paths = new Set<string>();
  const visit = (routes: Routes): void => {
    for (const route of routes) {
      const path = route.path ?? '';
      if (path === '' && route.children) visit(route.children);
      if (EXCLUDED.has(path) || path.includes(':')) continue;
      paths.add(`/${path}`);
    }
  };
  visit(config);
  return [...paths].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

/**
 * Route dropdown options for the MenuItem form: the top-level paths minus those other items already use.
 * `current` (the edited item's own route) is always kept, even when the router no longer has it.
 */
export function availableRoutes(config: Routes, usedRoutes: string[], current?: string | null): string[] {
  const used = new Set(usedRoutes.filter((r) => r !== current));
  const options = new Set(topLevelRoutes(config).filter((r) => !used.has(r)));
  if (current) options.add(current);
  return [...options].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}
