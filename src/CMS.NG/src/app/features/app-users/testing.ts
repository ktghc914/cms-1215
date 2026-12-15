import { AppRoleLookup, AppUser } from './app-user.model';

/** Shared fixtures for AppUser component specs. */
export const ROLES: AppRoleLookup[] = [
  { roleId: 'Admin', roleName: 'Administrator' },
  { roleId: 'User', roleName: 'User' },
];

export const USERS: AppUser[] = [
  {
    pkid: 2,
    userId: 'helen@example.com',
    userName: 'Helen',
    isActive: true,
    passwordUpdatedTime: '2026-03-10T07:30:00',
    roleCount: 2,
    roles: [ROLES[0], ROLES[1]],
  },
  {
    pkid: 1,
    userId: 'admin@example.com',
    userName: 'Admin User',
    isActive: false,
    passwordUpdatedTime: null,
    roleCount: 0,
    roles: [],
  },
];
