import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { By } from '@angular/platform-browser';
import { Router, RouterLink, provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { NEVER, of, throwError } from 'rxjs';

import { provideRowAuditStub, rowAuditBadgeInputs } from '../../../core/row-audit/testing';
import { PublishStatusService } from '../publish-status.service';
import { STATUSES } from '../testing';
import { PublishStatusDetail } from './publish-status-detail';

describe('PublishStatusDetail', () => {
  let fixture: ComponentFixture<PublishStatusDetail>;
  let service: jasmine.SpyObj<PublishStatusService>;

  function create(id: string): HTMLElement {
    fixture = TestBed.createComponent(PublishStatusDetail);
    fixture.componentRef.setInput('id', id);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(async () => {
    service = jasmine.createSpyObj<PublishStatusService>('PublishStatusService', ['getById']);

    await TestBed.configureTestingModule({
      imports: [PublishStatusDetail],
      providers: [
        provideRowAuditStub(),
        provideRouter([]),
        provideNoopAnimations(),
        providePrimeNG(),
        MessageService,
        { provide: PublishStatusService, useValue: service },
      ],
    }).compileComponents();
  });

  it('loads the status by numeric route id and renders its fields', () => {
    service.getById.and.returnValue(of(structuredClone(STATUSES[1])));

    const el = create('2');

    expect(service.getById).toHaveBeenCalledWith(2);
    expect(el.querySelector('[data-testid=pkid]')?.textContent).toContain('2');
    expect(el.querySelector('[data-testid=description]')?.textContent).toContain('上架中');
    expect(el.querySelector('[data-testid=isPublished]')?.textContent).toContain('是');
    expect(el.querySelector('[data-testid=isDraft]')?.textContent).toContain('否');
    expect(el.querySelector('[data-testid=courseCount]')?.textContent).toContain('5');
    expect(el.querySelector('[data-testid=promotion2Count]')?.textContent).toContain('1');
  });

  it('links 查看課程 to the course list filtered by this record', () => {
    service.getById.and.returnValue(of(structuredClone(STATUSES[0])));

    create('1');

    const link = fixture.debugElement
      .queryAll(By.directive(RouterLink))
      .find((de) => de.nativeElement.getAttribute('data-testid') === 'viewCourses');
    expect(link?.injector.get(RouterLink).urlTree?.toString()).toBe('/courses?publishStatusPkid=1');
  });

  it('links the edit button to the edit route', () => {
    service.getById.and.returnValue(of(structuredClone(STATUSES[0])));

    create('1');

    const edit = fixture.debugElement
      .queryAll(By.directive(RouterLink))
      .find((de) => (de.nativeElement as HTMLElement).textContent?.includes('編輯'));
    expect(edit?.injector.get(RouterLink).urlTree?.toString()).toBe('/publish-statuses/1/edit');
  });

  it('navigates back to the list when the status is not found', () => {
    service.getById.and.returnValue(throwError(() => new Error('404')));
    const router = TestBed.inject(Router);
    spyOn(router, 'navigate');

    create('99');

    expect(router.navigate).toHaveBeenCalledWith(['/publish-statuses']);
  });

  it('shows the 異動紀錄 badge for this record in the header', () => {
    service.getById.and.returnValue(of(structuredClone(STATUSES[1])));

    create(String(STATUSES[1].pkid));

    expect(rowAuditBadgeInputs(fixture)).toEqual({ tableName: 'PublishStatus', pkid: STATUSES[1].pkid });
  });

  it('shows no 異動紀錄 badge while the record is loading', () => {
    service.getById.and.returnValue(NEVER);

    create(String(STATUSES[1].pkid));

    expect(rowAuditBadgeInputs(fixture)).toBeNull();
  });
});
