import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, Routes, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { of, throwError } from 'rxjs';

import { LookupService } from '../../../core/lookup.service';
import { MenuService } from '../../../core/menu/menu.service';
import { MenuServiceStub, provideMenuStub } from '../../../core/menu/testing';
import { provideRowAuditStub, rowAuditBadgeInputs } from '../../../core/row-audit/testing';
import { IconPicker } from '../../../shared/icon-picker/icon-picker';
import { MenuItemService } from '../menu-item.service';
import { MENU_GROUPS, MENU_ITEMS } from '../testing';
import { MenuItemForm } from './menu-item-form';

class Blank {}

/** Same shape as app.routes.ts. MENU_ITEMS already use /featured-promo-items and /app-users. */
const ROUTES: Routes = [
  { path: 'login', component: Blank },
  {
    path: '',
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'app-users' },
      { path: 'app-users', component: Blank },
      { path: 'courses', component: Blank },
      { path: 'featured-promo-items', component: Blank },
      { path: 'menu-items', children: [{ path: ':id', component: Blank }] },
      { path: 'profile', component: Blank },
      { path: '**', redirectTo: '/' },
    ],
  },
];

describe('MenuItemForm', () => {
  let fixture: ComponentFixture<MenuItemForm>;
  let component: MenuItemForm;
  let service: jasmine.SpyObj<MenuItemService>;
  let router: Router;
  let messages: MessageService;
  let menu: MenuServiceStub;

  function create(id?: string): void {
    fixture = TestBed.createComponent(MenuItemForm);
    component = fixture.componentInstance;
    if (id) fixture.componentRef.setInput('id', id);
    fixture.detectChanges();
  }

  function fill(): void {
    component.form.setValue({
      menuItemId: ' Report ',
      menuGroupId: 'Admin',
      labelZh: ' 報表 ',
      labelEn: ' Report ',
      route: '/courses',
      icon: 'pi pi-chart-bar',
      sortOrder: 90,
      isActive: true,
    });
  }

  beforeEach(async () => {
    service = jasmine.createSpyObj<MenuItemService>('MenuItemService', [
      'getAll',
      'getById',
      'create',
      'update',
    ]);
    service.getAll.and.callFake(() => of(structuredClone(MENU_ITEMS)));
    service.getById.and.callFake(() => of(structuredClone(MENU_ITEMS[1])));
    service.create.and.callFake(() => of(structuredClone(MENU_ITEMS[0])));
    service.update.and.returnValue(of(undefined));

    await TestBed.configureTestingModule({
      imports: [MenuItemForm],
      providers: [
        provideRowAuditStub(),
        provideMenuStub(),
        provideRouter(ROUTES),
        provideNoopAnimations(),
        providePrimeNG(),
        MessageService,
        { provide: MenuItemService, useValue: service },
        { provide: LookupService, useValue: { menuGroups: () => of(MENU_GROUPS) } },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    messages = TestBed.inject(MessageService);
    menu = TestBed.inject(MenuService) as unknown as MenuServiceStub;
    spyOn(router, 'navigate').and.resolveTo(true);
  });

  describe('add mode', () => {
    beforeEach(() => create());

    it('starts empty and active, with an editable MenuItemId', () => {
      expect(component.isEdit()).toBeFalse();
      expect(component.form.controls.menuItemId.enabled).toBeTrue();
      expect(component.form.controls.isActive.value).toBeTrue();
      expect(service.getById).not.toHaveBeenCalled();
      expect((fixture.nativeElement as HTMLElement).querySelector('h1')?.textContent).toContain(
        '新增選單項目',
      );
    });

    it('offers the menu groups labelled 中文 English', () => {
      expect(component.groupOptions()).toEqual([
        { value: 'Home', label: '首頁 Home' },
        { value: 'Admin', label: '系統管理 Admin' },
      ]);
    });

    it('offers top-level router paths, minus "", login, profile, ** and routes other items use', () => {
      expect(component.routeOptions()).toEqual(['/courses', '/menu-items']);
    });

    it('binds the icon field to the shared icon picker', () => {
      component.form.controls.icon.setValue('pi pi-star');
      fixture.detectChanges();

      const picker = fixture.debugElement.query(By.directive(IconPicker))
        .componentInstance as IconPicker;
      expect(picker.value()).toBe('pi pi-star');

      picker.select('pi pi-home');
      expect(component.form.controls.icon.value).toBe('pi pi-home');
    });

    it('does not submit an invalid form', () => {
      component.save();

      expect(service.create).not.toHaveBeenCalled();
      expect(component.showError('menuItemId')).toBeTrue();
      expect(component.showError('route')).toBeTrue();
    });

    for (const field of ['menuItemId', 'labelZh', 'labelEn'] as const) {
      it(`rejects a whitespace-only ${field}`, () => {
        fill();
        component.form.controls[field].setValue('   ');

        component.save();

        expect(service.create).not.toHaveBeenCalled();
        expect(component.showError(field)).toBeTrue();
      });
    }

    it('creates the item with trimmed values, reloads the sidebar and opens the view page', () => {
      fill();

      component.save();

      expect(service.create).toHaveBeenCalledWith({
        pkid: 0,
        menuItemId: 'Report',
        menuGroupId: 'Admin',
        labelZh: '報表',
        labelEn: 'Report',
        route: '/courses',
        icon: 'pi pi-chart-bar',
        sortOrder: 90,
        isActive: true,
      });
      expect(menu.reloadCalls).toBe(1);
      expect(router.navigate).toHaveBeenCalledWith(['/menu-items', 'Report']);
    });

    it('sends a null icon when none is picked', () => {
      fill();
      component.form.controls.icon.setValue(null);

      component.save();

      expect(service.create).toHaveBeenCalledWith(jasmine.objectContaining({ icon: null }));
    });

    it('shows the API error, stays on the page and does not reload the menu when create fails', () => {
      service.create.and.returnValue(
        throwError(
          () =>
            new HttpErrorResponse({ status: 409, error: { title: '路徑 /courses 已被其他選單項目使用。' } }),
        ),
      );
      spyOn(messages, 'add');
      fill();

      component.save();

      expect(messages.add).toHaveBeenCalledWith(
        jasmine.objectContaining({ severity: 'error', detail: '路徑 /courses 已被其他選單項目使用。' }),
      );
      expect(router.navigate).not.toHaveBeenCalled();
      expect(menu.reloadCalls).toBe(0);
      expect(component.saving()).toBeFalse();
    });

    it('cancel() returns to the list', () => {
      component.cancel();

      expect(router.navigate).toHaveBeenCalledWith(['/menu-items']);
    });

    it('shows no 異動紀錄 badge', () => {
      expect(rowAuditBadgeInputs(fixture)).toBeNull();
    });
  });

  describe('edit mode', () => {
    beforeEach(() => create('AppUser'));

    it('loads the item and patches the form', () => {
      expect(service.getById).toHaveBeenCalledWith('AppUser');
      expect(component.form.getRawValue()).toEqual({
        menuItemId: 'AppUser',
        menuGroupId: 'Admin',
        labelZh: '使用者',
        labelEn: 'AppUser',
        route: '/app-users',
        icon: 'pi pi-users',
        sortOrder: 10,
        isActive: false,
      });
      expect((fixture.nativeElement as HTMLElement).querySelector('h1')?.textContent).toContain(
        '編輯選單項目',
      );
    });

    it('locks the MenuItemId (primary key)', () => {
      expect(component.form.controls.menuItemId.disabled).toBeTrue();
    });

    it('keeps the item’s own route among the route options', () => {
      expect(component.routeOptions()).toEqual(['/app-users', '/courses', '/menu-items']);
    });

    it('updates with the pkid and the locked MenuItemId, then reloads the sidebar', () => {
      component.form.patchValue({ isActive: true, labelZh: '使用者帳號' });

      component.save();

      expect(service.update).toHaveBeenCalledWith(
        jasmine.objectContaining({ pkid: 2, menuItemId: 'AppUser', isActive: true, labelZh: '使用者帳號' }),
      );
      expect(service.create).not.toHaveBeenCalled();
      expect(menu.reloadCalls).toBe(1);
      expect(router.navigate).toHaveBeenCalledWith(['/menu-items', 'AppUser']);
    });

    it('cancel() returns to the view page', () => {
      component.cancel();

      expect(router.navigate).toHaveBeenCalledWith(['/menu-items', 'AppUser']);
    });

    it('shows the 異動紀錄 badge for the edited record', () => {
      fixture.detectChanges();

      expect(rowAuditBadgeInputs(fixture)).toEqual({ tableName: 'MenuItem', pkid: MENU_ITEMS[1].pkid });
    });
  });
});
