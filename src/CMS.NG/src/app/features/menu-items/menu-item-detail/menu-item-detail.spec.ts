import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { By } from '@angular/platform-browser';
import { Router, RouterLink, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { NEVER, of, throwError } from 'rxjs';

import { provideRowAuditStub, rowAuditBadgeInputs } from '../../../core/row-audit/testing';
import { MenuItemService } from '../menu-item.service';
import { MENU_ITEMS } from '../testing';
import { MenuItemDetail } from './menu-item-detail';

describe('MenuItemDetail', () => {
  let fixture: ComponentFixture<MenuItemDetail>;
  let service: jasmine.SpyObj<MenuItemService>;

  function create(id: string): HTMLElement {
    fixture = TestBed.createComponent(MenuItemDetail);
    fixture.componentRef.setInput('id', id);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(async () => {
    service = jasmine.createSpyObj<MenuItemService>('MenuItemService', ['getById']);

    await TestBed.configureTestingModule({
      imports: [MenuItemDetail],
      providers: [
        provideRowAuditStub(),
        provideRouter([]),
        provideNoopAnimations(),
        providePrimeNG(),
        MessageService,
        { provide: MenuItemService, useValue: service },
      ],
    }).compileComponents();
  });

  it('loads the item by route id and renders its fields', () => {
    service.getById.and.returnValue(of(structuredClone(MENU_ITEMS[0])));

    const el = create('FeaturedPromoItem');

    expect(service.getById).toHaveBeenCalledWith('FeaturedPromoItem');
    expect(el.querySelector('[data-testid=menuItemId]')?.textContent).toContain('FeaturedPromoItem');
    expect(el.querySelector('[data-testid=group]')?.textContent).toContain('首頁 Home');
    expect(el.querySelector('[data-testid=route]')?.textContent).toContain('/featured-promo-items');
    expect(el.querySelector('[data-testid=icon] i.pi.pi-megaphone')).not.toBeNull();
    expect(el.querySelector('[data-testid=isActive]')?.textContent).toContain('啟用');
  });

  it('lists the granted roles', () => {
    service.getById.and.returnValue(of(structuredClone(MENU_ITEMS[0])));

    const el = create('FeaturedPromoItem');

    expect(el.textContent).toContain('授權角色（1）');
    expect(el.querySelector('[data-testid="role-User"]')?.textContent).toContain('User (User)');
  });

  it('shows an empty-state message when no role is granted', () => {
    service.getById.and.returnValue(of(structuredClone(MENU_ITEMS[1])));

    const el = create('AppUser');

    expect(el.textContent).toContain('尚未授權任何角色');
  });

  it('links the edit button to the edit route', () => {
    service.getById.and.returnValue(of(structuredClone(MENU_ITEMS[0])));

    create('FeaturedPromoItem');

    const edit = fixture.debugElement
      .queryAll(By.directive(RouterLink))
      .find((de) => (de.nativeElement as HTMLElement).textContent?.includes('編輯'));
    expect(edit?.injector.get(RouterLink).urlTree?.toString()).toBe('/menu-items/FeaturedPromoItem/edit');
  });

  it('navigates back to the list when the item is not found', () => {
    service.getById.and.returnValue(throwError(() => new Error('404')));
    const router = TestBed.inject(Router);
    spyOn(router, 'navigate');

    create('Nope');

    expect(router.navigate).toHaveBeenCalledWith(['/menu-items']);
  });

  it('shows the 異動紀錄 badge for this record in the header', () => {
    service.getById.and.returnValue(of(structuredClone(MENU_ITEMS[0])));

    create('FeaturedPromoItem');

    expect(rowAuditBadgeInputs(fixture)).toEqual({ tableName: 'MenuItem', pkid: MENU_ITEMS[0].pkid });
  });

  it('shows no 異動紀錄 badge while the record is loading', () => {
    service.getById.and.returnValue(NEVER);

    create('FeaturedPromoItem');

    expect(rowAuditBadgeInputs(fixture)).toBeNull();
  });
});
