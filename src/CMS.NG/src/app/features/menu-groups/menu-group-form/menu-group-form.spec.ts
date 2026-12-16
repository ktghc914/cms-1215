import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { of, throwError } from 'rxjs';

import { MenuService } from '../../../core/menu/menu.service';
import { MenuServiceStub, provideMenuStub } from '../../../core/menu/testing';
import { provideRowAuditStub, rowAuditBadgeInputs } from '../../../core/row-audit/testing';
import { IconPicker } from '../../../shared/icon-picker/icon-picker';
import { MenuGroupService } from '../menu-group.service';
import { GROUPS } from '../testing';
import { MenuGroupForm } from './menu-group-form';

describe('MenuGroupForm', () => {
  let fixture: ComponentFixture<MenuGroupForm>;
  let component: MenuGroupForm;
  let service: jasmine.SpyObj<MenuGroupService>;
  let router: Router;
  let messages: MessageService;
  let menu: MenuServiceStub;

  function create(id?: string): void {
    fixture = TestBed.createComponent(MenuGroupForm);
    component = fixture.componentInstance;
    if (id) fixture.componentRef.setInput('id', id);
    fixture.detectChanges();
  }

  function picker(): IconPicker {
    return fixture.debugElement.query(By.directive(IconPicker)).componentInstance as IconPicker;
  }

  beforeEach(async () => {
    service = jasmine.createSpyObj<MenuGroupService>('MenuGroupService', [
      'getById',
      'create',
      'update',
    ]);
    service.getById.and.callFake(() => of(structuredClone(GROUPS[0])));
    service.create.and.callFake(() => of(structuredClone(GROUPS[1])));
    service.update.and.returnValue(of(undefined));

    await TestBed.configureTestingModule({
      imports: [MenuGroupForm],
      providers: [
        provideRowAuditStub(),
        provideMenuStub(),
        provideRouter([]),
        provideNoopAnimations(),
        providePrimeNG(),
        MessageService,
        { provide: MenuGroupService, useValue: service },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    messages = TestBed.inject(MessageService);
    menu = TestBed.inject(MenuService) as unknown as MenuServiceStub;
    spyOn(router, 'navigate').and.resolveTo(true);
  });

  describe('add mode', () => {
    beforeEach(() => create());

    it('starts empty, active, with an editable MenuGroupId', () => {
      expect(component.isEdit()).toBeFalse();
      expect(component.form.controls.menuGroupId.enabled).toBeTrue();
      expect(component.form.getRawValue()).toEqual({
        menuGroupId: '',
        labelZh: '',
        labelEn: '',
        icon: null,
        sortOrder: 0,
        isActive: true,
      });
      expect(service.getById).not.toHaveBeenCalled();
    });

    it('shows "新增選單群組" as the title', () => {
      expect((fixture.nativeElement as HTMLElement).querySelector('h1')?.textContent).toContain(
        '新增選單群組',
      );
    });

    it('uses the shared PrimeIcons picker for the icon field', () => {
      expect(picker()).toBeTruthy();

      picker().changed('pi pi-chart-bar');

      expect(component.form.controls.icon.value).toBe('pi pi-chart-bar');
    });

    it('does not submit without the id and both labels', () => {
      component.save();

      expect(service.create).not.toHaveBeenCalled();
      expect(component.showError('menuGroupId')).toBeTrue();
      expect(component.showError('labelZh')).toBeTrue();
      expect(component.showError('labelEn')).toBeTrue();
    });

    it('rejects values longer than the columns', () => {
      component.form.patchValue({
        menuGroupId: 'x'.repeat(51),
        labelZh: '中'.repeat(101),
        labelEn: 'e'.repeat(101),
      });

      expect(component.form.controls.menuGroupId.hasError('maxlength')).toBeTrue();
      expect(component.form.controls.labelZh.hasError('maxlength')).toBeTrue();
      expect(component.form.controls.labelEn.hasError('maxlength')).toBeTrue();
    });

    it('rejects whitespace-only labels', () => {
      component.form.patchValue({ menuGroupId: 'Report', labelZh: '   ', labelEn: 'Report' });

      component.save();

      expect(service.create).not.toHaveBeenCalled();
    });

    it('creates with trimmed values, reloads the sidebar and opens the view page', () => {
      component.form.setValue({
        menuGroupId: ' Report ',
        labelZh: ' 報表 ',
        labelEn: ' Report ',
        icon: 'pi pi-chart-bar',
        sortOrder: 40,
        isActive: false,
      });

      component.save();

      expect(service.create).toHaveBeenCalledWith({
        pkid: 0,
        menuGroupId: 'Report',
        labelZh: '報表',
        labelEn: 'Report',
        icon: 'pi pi-chart-bar',
        sortOrder: 40,
        isActive: false,
      });
      expect(menu.reloadCalls).toBe(1);
      expect(router.navigate).toHaveBeenCalledWith(['/menu-groups', 'Report']);
    });

    it('sends null when no icon is picked', () => {
      component.form.patchValue({ menuGroupId: 'Report', labelZh: '報表', labelEn: 'Report' });

      component.save();

      expect(service.create).toHaveBeenCalledWith(jasmine.objectContaining({ icon: null }));
    });

    it('shows the API error, stays on the page and does not reload the sidebar', () => {
      service.create.and.returnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 409,
              error: { title: "MenuGroupId 'Home' already exists." },
            }),
        ),
      );
      spyOn(messages, 'add');
      component.form.patchValue({ menuGroupId: 'Home', labelZh: '首頁', labelEn: 'Home' });

      component.save();

      expect(messages.add).toHaveBeenCalledWith(
        jasmine.objectContaining({
          severity: 'error',
          detail: "MenuGroupId 'Home' already exists.",
        }),
      );
      expect(router.navigate).not.toHaveBeenCalled();
      expect(menu.reloadCalls).toBe(0);
      expect(component.saving()).toBeFalse();
    });

    it('cancel() returns to the list', () => {
      component.cancel();

      expect(router.navigate).toHaveBeenCalledWith(['/menu-groups']);
    });
  });

  describe('edit mode', () => {
    beforeEach(() => create('Home'));

    it('loads the group and patches the form', () => {
      expect(service.getById).toHaveBeenCalledWith('Home');
      expect(component.form.getRawValue()).toEqual({
        menuGroupId: 'Home',
        labelZh: '首頁',
        labelEn: 'Home',
        icon: 'pi pi-home',
        sortOrder: 10,
        isActive: true,
      });
    });

    it('locks the MenuGroupId (primary key)', () => {
      expect(component.form.controls.menuGroupId.disabled).toBeTrue();
    });

    it('shows "編輯選單群組" as the title', () => {
      expect((fixture.nativeElement as HTMLElement).querySelector('h1')?.textContent).toContain(
        '編輯選單群組',
      );
    });

    it('updates with the pkid and the locked id, then reloads the sidebar', () => {
      component.form.patchValue({ labelZh: '首頁二', icon: null });

      component.save();

      expect(service.update).toHaveBeenCalledWith(
        jasmine.objectContaining({ pkid: 1, menuGroupId: 'Home', labelZh: '首頁二', icon: null }),
      );
      expect(service.create).not.toHaveBeenCalled();
      expect(menu.reloadCalls).toBe(1);
      expect(router.navigate).toHaveBeenCalledWith(['/menu-groups', 'Home']);
    });

    it('cancel() returns to the view page', () => {
      component.cancel();

      expect(router.navigate).toHaveBeenCalledWith(['/menu-groups', 'Home']);
    });
  });

  it('returns to the list when the group cannot be loaded', () => {
    service.getById.and.returnValue(throwError(() => new HttpErrorResponse({ status: 404 })));

    create('Nope');

    expect(router.navigate).toHaveBeenCalledWith(['/menu-groups']);
  });

  describe('異動紀錄 badge', () => {
    it('is not shown in add mode', () => {
      create();

      expect(rowAuditBadgeInputs(fixture)).toBeNull();
    });

    it('shows the edited record in edit mode', () => {
      create('Home');
      fixture.detectChanges();

      expect(rowAuditBadgeInputs(fixture)).toEqual({
        tableName: 'MenuGroup',
        pkid: GROUPS[0].pkid,
      });
    });
  });
});
