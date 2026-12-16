import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env/environment';

import { LookupService } from '../../core/lookup.service';
import { MenuItemRequest } from './menu-item.model';
import { MenuItemService } from './menu-item.service';
import { MENU_GROUPS, MENU_ITEMS } from './testing';

describe('MenuItemService', () => {
  const base = `${environment.apiBaseUrl}/menuItems`;
  let service: MenuItemService;
  let http: HttpTestingController;

  const request: MenuItemRequest = {
    pkid: 0,
    menuItemId: 'Report',
    menuGroupId: 'Admin',
    labelZh: '報表',
    labelEn: 'Report',
    route: '/reports',
    icon: null,
    sortOrder: 90,
    isActive: true,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(MenuItemService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('getAll() GETs /menuItems', () => {
    service.getAll().subscribe((items) => expect(items).toEqual(MENU_ITEMS));

    const req = http.expectOne(base);
    expect(req.request.method).toBe('GET');
    req.flush(MENU_ITEMS);
  });

  it('query() POSTs the filters to /menuItems/query', () => {
    service.query({ menuGroupId: 'Admin' }).subscribe();

    const req = http.expectOne(`${base}/query`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ menuGroupId: 'Admin' });
    req.flush([]);
  });

  it('getById() and delete() URL-encode the string key', () => {
    service.getById('a/b').subscribe();
    const get = http.expectOne(`${base}/a%2Fb`);
    expect(get.request.method).toBe('GET');
    get.flush(MENU_ITEMS[0]);

    service.delete('a/b').subscribe();
    const del = http.expectOne(`${base}/a%2Fb`);
    expect(del.request.method).toBe('DELETE');
    del.flush(null);
  });

  it('create() POSTs and update() PUTs the request body', () => {
    service.create(request).subscribe();
    service.update(request).subscribe();

    const reqs = http.match(base);
    expect(reqs.map((r) => r.request.method)).toEqual(['POST', 'PUT']);
    expect(reqs[0].request.body).toEqual(request);
    reqs.forEach((r) => r.flush(null));
  });

  it('LookupService.menuGroups() GETs /lookups/menuGroups', () => {
    TestBed.inject(LookupService)
      .menuGroups()
      .subscribe((groups) => expect(groups).toEqual(MENU_GROUPS));

    http.expectOne(`${environment.apiBaseUrl}/lookups/menuGroups`).flush(MENU_GROUPS);
  });
});
