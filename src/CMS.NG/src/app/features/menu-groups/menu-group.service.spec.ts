import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env/environment';

import { MenuGroup, MenuGroupRequest } from './menu-group.model';
import { MenuGroupService } from './menu-group.service';
import { GROUPS } from './testing';

describe('MenuGroupService', () => {
  const base = `${environment.apiBaseUrl}/menuGroups`;
  let service: MenuGroupService;
  let http: HttpTestingController;

  const group: MenuGroup = GROUPS[0];

  const request: MenuGroupRequest = {
    pkid: 0,
    menuGroupId: 'Report',
    labelZh: '報表',
    labelEn: 'Report',
    icon: null,
    sortOrder: 40,
    isActive: true,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(MenuGroupService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('getAll() GETs /menuGroups', () => {
    service.getAll().subscribe((groups) => expect(groups).toEqual([group]));

    const req = http.expectOne(base);
    expect(req.request.method).toBe('GET');
    req.flush([group]);
  });

  it('query() POSTs the filter to /menuGroups/query', () => {
    service.query({ keyword: 'hom' }).subscribe((groups) => expect(groups.length).toBe(1));

    const req = http.expectOne(`${base}/query`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ keyword: 'hom' });
    req.flush([group]);
  });

  it('getById() URL-encodes the string key', () => {
    service.getById('Sales Team/A').subscribe();

    const req = http.expectOne(`${base}/Sales%20Team%2FA`);
    expect(req.request.method).toBe('GET');
    req.flush(group);
  });

  it('create() POSTs the request body', () => {
    service.create(request).subscribe((created) => expect(created.menuGroupId).toBe('Home'));

    const req = http.expectOne(base);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(request);
    req.flush(group);
  });

  it('update() PUTs with the key in the body, not the URL', () => {
    service.update(request).subscribe();

    const req = http.expectOne(base);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body.menuGroupId).toBe('Report');
    req.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('delete() DELETEs /menuGroups/{encoded id}', () => {
    service.delete('a&b').subscribe();

    const req = http.expectOne(`${base}/a%26b`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
  });
});
