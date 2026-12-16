import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { By } from '@angular/platform-browser';
import { Router, RouterLink, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { NEVER, of, throwError } from 'rxjs';

import { provideRowAuditStub, rowAuditBadgeInputs } from '../../../core/row-audit/testing';
import { PartnerService } from '../partner.service';
import { PARTNERS } from '../testing';
import { PartnerDetail } from './partner-detail';

describe('PartnerDetail', () => {
  let fixture: ComponentFixture<PartnerDetail>;
  let service: jasmine.SpyObj<PartnerService>;

  function create(id: string): HTMLElement {
    fixture = TestBed.createComponent(PartnerDetail);
    fixture.componentRef.setInput('id', id);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const text = (el: HTMLElement, id: string) =>
    el.querySelector(`[data-testid=${id}]`)?.textContent?.trim();

  beforeEach(async () => {
    service = jasmine.createSpyObj<PartnerService>('PartnerService', ['getById']);

    await TestBed.configureTestingModule({
      imports: [PartnerDetail],
      providers: [
        provideRowAuditStub(),
        provideRouter([]),
        provideNoopAnimations(),
        providePrimeNG(),
        MessageService,
        { provide: PartnerService, useValue: service },
      ],
    }).compileComponents();
  });

  it('loads the partner by numeric route id and renders its fields and counts', () => {
    service.getById.and.returnValue(of(structuredClone(PARTNERS[1])));

    const el = create('107');

    expect(service.getById).toHaveBeenCalledWith(107);
    expect(text(el, 'pkid')).toBe('107');
    expect(text(el, 'name')).toBe('國際標準課程');
    expect(text(el, 'appKey')).toBe('ISO');
    expect(text(el, 'nameOnPartnerMenu')).toBe('國際標準');
    expect(text(el, 'nameOnCourseDetailPage')).toBe('ISO');
    expect(text(el, 'displayOrder')).toBe('1');
    expect(text(el, 'imageFilename')).toBe('iso.svg');
    expect(text(el, 'courseCount')).toBe('35');
    expect(text(el, 'partnerCourseGroupCount')).toBe('1');
    expect(text(el, 'promotion2Count')).toBe('17');
  });

  it('shows a dash when the image filename is null', () => {
    service.getById.and.returnValue(of(structuredClone(PARTNERS[2])));

    const el = create('131');

    expect(text(el, 'imageFilename')).toBe('—');
  });

  it('links 查看課程 to the course list filtered by this record', () => {
    service.getById.and.returnValue(of(structuredClone(PARTNERS[0])));

    create('123');

    const link = fixture.debugElement
      .queryAll(By.directive(RouterLink))
      .find((de) => de.nativeElement.getAttribute('data-testid') === 'viewCourses');
    expect(link?.injector.get(RouterLink).urlTree?.toString()).toBe('/courses?partnerPkid=123');
  });

  it('links the edit button to the edit route', () => {
    service.getById.and.returnValue(of(structuredClone(PARTNERS[0])));

    create('123');

    const edit = fixture.debugElement
      .queryAll(By.directive(RouterLink))
      .find((de) => (de.nativeElement as HTMLElement).textContent?.includes('編輯'));
    expect(edit?.injector.get(RouterLink).urlTree?.toString()).toBe('/partners/123/edit');
  });

  it('navigates back to the list when the partner is not found', () => {
    service.getById.and.returnValue(throwError(() => new Error('404')));
    const router = TestBed.inject(Router);
    spyOn(router, 'navigate');

    create('99');

    expect(router.navigate).toHaveBeenCalledWith(['/partners']);
  });

  it('shows the 異動紀錄 badge for this record in the header', () => {
    service.getById.and.returnValue(of(structuredClone(PARTNERS[1])));

    create(String(PARTNERS[1].pkid));

    expect(rowAuditBadgeInputs(fixture)).toEqual({ tableName: 'Partner', pkid: PARTNERS[1].pkid });
  });

  it('shows no 異動紀錄 badge while the record is loading', () => {
    service.getById.and.returnValue(NEVER);

    create(String(PARTNERS[1].pkid));

    expect(rowAuditBadgeInputs(fixture)).toBeNull();
  });
});
