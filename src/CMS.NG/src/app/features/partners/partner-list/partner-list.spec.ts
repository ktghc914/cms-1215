import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';
import { Confirmation, ConfirmationService, MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { of, throwError } from 'rxjs';

import { PartnerService } from '../partner.service';
import { PARTNERS } from '../testing';
import { FILTERS_KEY, PAGE_KEY, PartnerList, SORT_KEY } from './partner-list';

describe('PartnerList', () => {
  let fixture: ComponentFixture<PartnerList>;
  let component: PartnerList;
  let service: jasmine.SpyObj<PartnerService>;
  let confirmation: ConfirmationService;
  let messages: MessageService;

  function create(): void {
    fixture = TestBed.createComponent(PartnerList);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  function rows(): HTMLTableRowElement[] {
    return Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLTableRowElement>('tbody tr'),
    );
  }

  beforeEach(async () => {
    sessionStorage.clear();
    service = jasmine.createSpyObj<PartnerService>('PartnerService', ['query', 'delete']);
    service.query.and.callFake(() => of(structuredClone(PARTNERS)));
    service.delete.and.returnValue(of(undefined));

    await TestBed.configureTestingModule({
      imports: [PartnerList],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        providePrimeNG(),
        MessageService,
        ConfirmationService,
        { provide: PartnerService, useValue: service },
      ],
    }).compileComponents();

    confirmation = TestBed.inject(ConfirmationService);
    messages = TestBed.inject(MessageService);
  });

  afterEach(() => sessionStorage.clear());

  it('loads partners on init, sorted by displayOrder, and renders a row each', () => {
    create();

    expect(service.query).toHaveBeenCalledTimes(1);
    expect(component.sort).toEqual({ field: 'displayOrder', order: 1 });
    expect(rows().length).toBe(3);
    expect(rows()[0].textContent).toContain('Fortinet');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('國際標準課程');
  });

  it('renders the page report and default 20 rows per page', () => {
    create();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('1–3 筆，共 3 筆');
    expect(component.page.rows).toBe(20);
  });

  it('search() sends the keyword, saves it and resets to page 1', () => {
    create();
    component.page = { first: 20, rows: 20 };
    component.filters = { keyword: 'ISO' };

    component.search();

    expect(service.query).toHaveBeenCalledWith({ keyword: 'ISO' });
    expect(JSON.parse(sessionStorage.getItem(FILTERS_KEY)!).keyword).toBe('ISO');
    expect(component.page.first).toBe(0);
    expect(component.activeFilterCount).toBe(1);
  });

  it('restores filters, sort and page from session storage', () => {
    sessionStorage.setItem(FILTERS_KEY, JSON.stringify({ keyword: 'Off' }));
    sessionStorage.setItem(SORT_KEY, JSON.stringify({ field: 'name', order: -1 }));
    sessionStorage.setItem(PAGE_KEY, JSON.stringify({ first: 0, rows: 50 }));

    create();

    expect(service.query).toHaveBeenCalledWith(jasmine.objectContaining({ keyword: 'Off' }));
    expect(component.sort).toEqual({ field: 'name', order: -1 });
    expect(component.page.rows).toBe(50);
  });

  it('persists sort and page changes', () => {
    create();

    component.onSort({ field: 'name', order: -1 });
    component.onPage({ first: 10, rows: 10 });

    expect(JSON.parse(sessionStorage.getItem(SORT_KEY)!)).toEqual({ field: 'name', order: -1 });
    expect(JSON.parse(sessionStorage.getItem(PAGE_KEY)!)).toEqual({ first: 10, rows: 10 });
  });

  it('clearFilters() resets filters and re-queries', () => {
    create();
    component.filters.keyword = 'x';

    component.clearFilters();

    expect(component.filters.keyword).toBeNull();
    expect(component.activeFilterCount).toBe(0);
    expect(service.query).toHaveBeenCalledTimes(2);
  });

  it('add() navigates to the new form', () => {
    create();
    const router = TestBed.inject(Router);
    spyOn(router, 'navigate');

    component.add();

    expect(router.navigate).toHaveBeenCalledWith(['/partners', 'new']);
  });

  it('confirm message includes the pkid and name, then deletes and reloads', () => {
    create();
    let message = '';
    spyOn(confirmation, 'confirm').and.callFake((c: Confirmation) => {
      message = c.message ?? '';
      c.accept?.();
      return confirmation;
    });

    component.confirmDelete(PARTNERS[2]);

    expect(message).toContain('<b>131</b>');
    expect(message).toContain('OffSec');
    expect(message).not.toContain('使用中');
    expect(service.delete).toHaveBeenCalledWith(131);
    expect(service.query).toHaveBeenCalledTimes(2);
  });

  it('warns in the confirm message when the partner is in use', () => {
    create();
    let message = '';
    spyOn(confirmation, 'confirm').and.callFake((c: Confirmation) => {
      message = c.message ?? '';
      return confirmation;
    });

    component.confirmDelete(PARTNERS[1]);

    expect(message).toContain('使用中');
    expect(message).toContain('課程 35 筆');
    expect(service.delete).not.toHaveBeenCalled();
  });

  it('shows an error toast when the query fails', () => {
    service.query.and.returnValue(throwError(() => new Error('boom')));
    spyOn(messages, 'add');

    create();

    expect(messages.add).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'error' }));
    expect(component.loading()).toBeFalse();
  });
});
