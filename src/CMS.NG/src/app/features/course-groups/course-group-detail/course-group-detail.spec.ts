import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { By } from '@angular/platform-browser';
import { Router, RouterLink, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { NEVER, of, throwError } from 'rxjs';

import { provideRowAuditStub, rowAuditBadgeInputs } from '../../../core/row-audit/testing';
import { CourseGroupService } from '../course-group.service';
import { COURSE_GROUPS } from '../testing';
import { CourseGroupDetail } from './course-group-detail';

describe('CourseGroupDetail', () => {
  let fixture: ComponentFixture<CourseGroupDetail>;
  let service: jasmine.SpyObj<CourseGroupService>;

  function create(id: string): HTMLElement {
    fixture = TestBed.createComponent(CourseGroupDetail);
    fixture.componentRef.setInput('id', id);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const text = (el: HTMLElement, id: string) =>
    el.querySelector(`[data-testid=${id}]`)?.textContent?.trim();

  beforeEach(async () => {
    service = jasmine.createSpyObj<CourseGroupService>('CourseGroupService', ['getById']);

    await TestBed.configureTestingModule({
      imports: [CourseGroupDetail],
      providers: [
        provideRowAuditStub(),
        provideRouter([]),
        provideNoopAnimations(),
        providePrimeNG(),
        MessageService,
        { provide: CourseGroupService, useValue: service },
      ],
    }).compileComponents();
  });

  it('loads the group by numeric route id and renders its fields and counts', () => {
    service.getById.and.returnValue(of(structuredClone(COURSE_GROUPS[2])));

    const el = create('15');

    expect(service.getById).toHaveBeenCalledWith(15);
    expect(text(el, 'pkid')).toBe('15');
    expect(text(el, 'description')).toBe('ITIL系列認證');
    expect(text(el, 'courseCount')).toBe('21');
    expect(text(el, 'partnerCourseGroupCount')).toBe('1');
  });

  it('links 查看課程 to the course list filtered by this group', () => {
    service.getById.and.returnValue(of(structuredClone(COURSE_GROUPS[2])));

    create('15');

    const link = fixture.debugElement
      .queryAll(By.directive(RouterLink))
      .find((de) => de.nativeElement.getAttribute('data-testid') === 'viewCourses');
    expect(link?.injector.get(RouterLink).urlTree?.toString()).toBe('/courses?courseGroupPkid=15');
  });

  it('does not render a PartnerCourseGroup link button (feature not built yet)', () => {
    service.getById.and.returnValue(of(structuredClone(COURSE_GROUPS[2])));

    const el = create('15');

    expect(el.textContent).not.toContain('查看廠商課程群組');
  });

  it('links the edit button to the edit route', () => {
    service.getById.and.returnValue(of(structuredClone(COURSE_GROUPS[1])));

    create('38');

    const edit = fixture.debugElement
      .queryAll(By.directive(RouterLink))
      .find((de) => (de.nativeElement as HTMLElement).textContent?.includes('編輯'));
    expect(edit?.injector.get(RouterLink).urlTree?.toString()).toBe('/course-groups/38/edit');
  });

  it('navigates back to the list when the group is not found', () => {
    service.getById.and.returnValue(throwError(() => new Error('404')));
    const router = TestBed.inject(Router);
    spyOn(router, 'navigate');

    create('99');

    expect(router.navigate).toHaveBeenCalledWith(['/course-groups']);
  });

  it('shows the 異動紀錄 badge for this record in the header', () => {
    service.getById.and.returnValue(of(structuredClone(COURSE_GROUPS[2])));

    create(String(COURSE_GROUPS[2].pkid));

    expect(rowAuditBadgeInputs(fixture)).toEqual({ tableName: 'CourseGroup', pkid: COURSE_GROUPS[2].pkid });
  });

  it('shows no 異動紀錄 badge while the record is loading', () => {
    service.getById.and.returnValue(NEVER);

    create(String(COURSE_GROUPS[2].pkid));

    expect(rowAuditBadgeInputs(fixture)).toBeNull();
  });
});
