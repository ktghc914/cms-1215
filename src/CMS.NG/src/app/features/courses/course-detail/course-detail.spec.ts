import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { By } from '@angular/platform-browser';
import { Router, RouterLink, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { of, throwError } from 'rxjs';

import { CourseService } from '../course.service';
import { COURSES, COURSE_DETAIL } from '../testing';
import { CourseDetail } from './course-detail';

describe('CourseDetail', () => {
  let fixture: ComponentFixture<CourseDetail>;
  let service: jasmine.SpyObj<CourseService>;

  function create(id: string): HTMLElement {
    fixture = TestBed.createComponent(CourseDetail);
    fixture.componentRef.setInput('id', id);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const text = (el: HTMLElement, id: string) =>
    el.querySelector(`[data-testid=${id}]`)?.textContent?.trim();

  beforeEach(async () => {
    service = jasmine.createSpyObj<CourseService>('CourseService', ['getById']);

    await TestBed.configureTestingModule({
      imports: [CourseDetail],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        providePrimeNG(),
        MessageService,
        { provide: CourseService, useValue: service },
      ],
    }).compileComponents();
  });

  it('loads the course by numeric id and renders fields, FK labels and long text', () => {
    service.getById.and.returnValue(of(structuredClone(COURSE_DETAIL)));

    const el = create('100');

    expect(service.getById).toHaveBeenCalledWith(100);
    expect(text(el, 'pkid')).toBe('100');
    expect(text(el, 'title')).toBe('Azure 基礎');
    expect(text(el, 'officialTitle')).toBe('Microsoft Azure Fundamentals');
    expect(text(el, 'partner')).toBe('Microsoft');
    expect(text(el, 'courseGroup')).toBe('ITIL系列認證');
    expect(text(el, 'publishStatus')).toBe('上架中');
    expect(text(el, 'scheduleOn')).toBe('2025-01-10');
    expect(text(el, 'scheduleOff')).toBe('2035-01-10');
    expect(text(el, 'listPrice')).toBe('9,000');
    expect(text(el, 'learningCredit')).toBe('1.5');
    expect(text(el, 'canRepeat')).toBe('是');
    expect(text(el, 'outline')).toBe('第一章\n第二章');
    expect(text(el, 'note')).toBe('—');
    expect(text(el, 'faqCount')).toBe('2');
  });

  it('renders certifications and job categories as chips', () => {
    service.getById.and.returnValue(of(structuredClone(COURSE_DETAIL)));

    const el = create('100');

    expect(el.querySelectorAll('[data-testid=certifications] p-chip').length).toBe(1);
    expect(text(el, 'certifications')).toContain('Microsoft Certified Technology Speclist');
    expect(el.querySelectorAll('[data-testid=jobCategories] p-chip').length).toBe(2);
  });

  it('shows a dash for a null course group and empty-state text for no n-n links', () => {
    service.getById.and.returnValue(
      of({ ...structuredClone(COURSES[0]), certifications: [], jobCategories: [] }),
    );

    const el = create('101');

    expect(text(el, 'courseGroup')).toBe('—');
    expect(el.textContent).toContain('未設定對應認證');
    expect(el.textContent).toContain('未設定職務類別');
  });

  it('links FK labels and the edit button', () => {
    service.getById.and.returnValue(of(structuredClone(COURSE_DETAIL)));

    create('100');

    const urls = fixture.debugElement
      .queryAll(By.directive(RouterLink))
      .map((de) => de.injector.get(RouterLink).urlTree?.toString());
    expect(urls).toContain('/partners/1');
    expect(urls).toContain('/course-groups/15');
    expect(urls).toContain('/publish-statuses/2');
    expect(urls).toContain('/courses/100/edit');
  });

  it('does not render child link buttons (FAQ / RelatedLink / HotCourse not built yet)', () => {
    service.getById.and.returnValue(of(structuredClone(COURSE_DETAIL)));

    const el = create('100');

    expect(el.textContent).not.toContain('查看');
  });

  it('navigates back to the list when the course is not found', () => {
    service.getById.and.returnValue(throwError(() => new Error('404')));
    const router = TestBed.inject(Router);
    spyOn(router, 'navigate');

    create('99');

    expect(router.navigate).toHaveBeenCalledWith(['/courses']);
  });
});
