import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env/environment';

import { AppRole, AppRoleRequest } from './app-role.model';
import { AppRoleService } from './app-role.service';

describe('AppRoleService', () => {
  const base = `${environment.apiBaseUrl}/appRoles`;
  let service: AppRoleService;
  let http: HttpTestingController;

  const role: AppRole = {
    pkid: 1,
    roleId: 'Admin',
    roleName: 'Administrator',
    permissionLevel: 1,
    description: '系統管理員',
    userCount: 0,
    menuItemCount: 0,
    users: [],
  };

  const request: AppRoleRequest = {
    pkid: 0,
    roleId: 'Editor',
    roleName: 'Editor',
    permissionLevel: 10,
    description: null,
    userIds: ['helen'],
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AppRoleService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('getAll() GETs /appRoles', () => {
    service.getAll().subscribe((roles) => expect(roles).toEqual([role]));

    const req = http.expectOne(base);
    expect(req.request.method).toBe('GET');
    req.flush([role]);
  });

  it('query() POSTs the filter to /appRoles/query', () => {
    service.query({ keyword: 'adm' }).subscribe((roles) => expect(roles.length).toBe(1));

    const req = http.expectOne(`${base}/query`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ keyword: 'adm' });
    req.flush([role]);
  });

  it('getById() URL-encodes the string key', () => {
    service.getById('Sales Team/A').subscribe();

    const req = http.expectOne(`${base}/Sales%20Team%2FA`);
    expect(req.request.method).toBe('GET');
    req.flush(role);
  });

  it('create() POSTs the request body', () => {
    service.create(request).subscribe((created) => expect(created.roleId).toBe('Admin'));

    const req = http.expectOne(base);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(request);
    req.flush(role);
  });

  it('update() PUTs with the key in the body, not the URL', () => {
    service.update(request).subscribe();

    const req = http.expectOne(base);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body.roleId).toBe('Editor');
    req.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('delete() DELETEs /appRoles/{encoded id}', () => {
    service.delete('a&b').subscribe();

    const req = http.expectOne(`${base}/a%26b`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
  });
});
