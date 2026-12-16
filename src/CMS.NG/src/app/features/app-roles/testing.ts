import { AppRole, AppUserLookup } from './app-role.model';

/** Shared fixtures for AppRole component specs. */
export const USERS: AppUserLookup[] = [
  { userId: 'helen', userName: 'helen' },
  { userId: 'jenny', userName: 'Jenny_Tsao' },
];

export const ROLES: AppRole[] = [
  {
    pkid: 1,
    roleId: 'Admin',
    roleName: 'Administrator',
    permissionLevel: 1,
    description: '系統管理員',
    userCount: 1,
    menuItemCount: 0,
    users: [USERS[0]],
  },
  {
    pkid: 2,
    roleId: 'User',
    roleName: 'User',
    permissionLevel: 100,
    description: '一般使用者',
    userCount: 0,
    menuItemCount: 4,
    users: [],
  },
];
