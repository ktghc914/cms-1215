import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { By } from '@angular/platform-browser';
import { Router, RouterLink, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { NEVER, of, throwError } from 'rxjs';

import { provideRowAuditStub, rowAuditBadgeInputs } from '../../../core/row-audit/testing';
import { MenuGroupService } from '../menu-group.service';
import { GROUPS } from '../testing';
import { MenuGroupDetail } from './menu-group-detail';

describe('MenuGroupDetail', () => {
  let fixture: ComponentFixture<MenuGroupDetail>;
  let service: jasmine.SpyObj<MenuGroupService>;

  function create(id: string): HTMLElement {
    fixture = TestBed.createComponent(MenuGroupDetail);
    fixture.componentRef.setInput('id', id);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(async () => {
    service = jasmine.createSpyObj<MenuGroupService>('MenuGroupService', ['getById']);

    await TestBed.configureTestingModule({
      imports: [MenuGroupDetail],
      providers: [
        provideRowAuditStub(),
        provideRouter([]),
        provideNoopAnimations(),
        providePrimeNG(),
        MessageService,
        { provide: MenuGroupService, useValue: service },
      ],
    }).compileComponents();
  });

  it('loads the group by route id and renders its fields', () => {
    service.getById.and.returnValue(of(structuredClone(GROUPS[0])));

    const el = create('Home');

    expect(service.getById).toHaveBeenCalledWith('Home');
    expect(el.querySelector('[data-testid=menuGroupId]')?.textContent).toContain('Home');
    expect(el.querySelector('[data-testid=labelZh]')?.textContent).toContain('首頁');
    expect(el.querySelector('[data-testid=labelEn]')?.textContent).toContain('Home');
    expect(el.querySelector('[data-testid=icon] i.pi.pi-home')).not.toBeNull();
    expect(el.querySelector('[data-testid=isActive]')?.textContent).toContain('啟用');
  });

  it("lists the group's items with their route and state", () => {
    service.getById.and.returnValue(of(structuredClone(GROUPS[0])));

    const el = create('Home');

    const rows = el.querySelectorAll('[data-testid=items] tbody tr');
    expect(rows.length).toBe(1);
    expect(rows[0].textContent).toContain('上稿作業');
    expect(rows[0].textContent).toContain('/featured-promo-items');
    expect(rows[0].querySelector('i.pi.pi-megaphone')).not.toBeNull();
    expect(el.textContent).toContain('選單項目（1）');
  });

  it('shows an empty-state message when the group has no items', () => {
    service.getById.and.returnValue(of(structuredClone(GROUPS[1])));

    const el = create('Report');

    expect(el.textContent).toContain('此群組尚無選單項目');
    expect(el.querySelector('[data-testid=isActive]')?.textContent).toContain('停用');
  });

  it("links 查看選單項目 to the MenuItem list filtered by this group", () => {
    service.getById.and.returnValue(of(structuredClone(GROUPS[0])));

    create('Home');

    const link = fixture.debugElement
      .queryAll(By.directive(RouterLink))
      .find((de) => de.nativeElement.getAttribute('data-testid') === 'viewItems');
    expect(link?.injector.get(RouterLink).urlTree?.toString()).toBe('/menu-items?menuGroupId=Home');
  });

  it('links the edit button to the edit route', () => {
    service.getById.and.returnValue(of(structuredClone(GROUPS[0])));

    create('Home');

    const edit = fixture.debugElement
      .queryAll(By.directive(RouterLink))
      .find((de) => (de.nativeElement as HTMLElement).textContent?.includes('編輯'));
    expect(edit?.injector.get(RouterLink).urlTree?.toString()).toBe('/menu-groups/Home/edit');
  });

  it('navigates back to the list when the group is not found', () => {
    service.getById.and.returnValue(throwError(() => new Error('404')));
    const router = TestBed.inject(Router);
    spyOn(router, 'navigate');

    create('Nope');

    expect(router.navigate).toHaveBeenCalledWith(['/menu-groups']);
  });

  it('shows the 異動紀錄 badge for this record in the header', () => {
    service.getById.and.returnValue(of(structuredClone(GROUPS[0])));

    create('Home');

    expect(rowAuditBadgeInputs(fixture)).toEqual({ tableName: 'MenuGroup', pkid: GROUPS[0].pkid });
  });

  it('shows no 異動紀錄 badge while the record is loading', () => {
    service.getById.and.returnValue(NEVER);

    create('Home');

    expect(rowAuditBadgeInputs(fixture)).toBeNull();
  });
});
