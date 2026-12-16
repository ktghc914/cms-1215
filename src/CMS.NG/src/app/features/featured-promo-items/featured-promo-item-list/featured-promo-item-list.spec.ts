import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Confirmation, ConfirmationService, MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { of, throwError } from 'rxjs';

import { provideRowAuditStub } from '../../../core/row-audit/testing';
import { startOfWeek, toIsoDate, today } from '../../../core/date.util';
import { LookupService } from '../../../core/lookup.service';
import { FeaturedPromoItemForm } from '../featured-promo-item-form/featured-promo-item-form';
import { FeaturedPromoItemService } from '../featured-promo-item.service';
import { ITEMS, PROMOTIONS, TRAINING_CENTERS, WEEK_MONDAY } from '../testing';
import { CLIPBOARD_KEY, FILTERS_KEY, FeaturedPromoItemList } from './featured-promo-item-list';

describe('FeaturedPromoItemList', () => {
  let fixture: ComponentFixture<FeaturedPromoItemList>;
  let component: FeaturedPromoItemList;
  let service: jasmine.SpyObj<FeaturedPromoItemService>;
  let lookups: jasmine.SpyObj<LookupService>;
  let confirmation: ConfirmationService;
  let messages: MessageService;

  function create(): void {
    fixture = TestBed.createComponent(FeaturedPromoItemList);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  /** Starts on 台北, week of 2026-03-16 (the fixture week). */
  function createOnFixtureWeek(): void {
    sessionStorage.setItem(FILTERS_KEY, JSON.stringify({ trainingCenterPkid: 1, weekOf: WEEK_MONDAY }));
    create();
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const row = (date: string, slot: number) =>
    el().querySelector<HTMLElement>(`.day[data-date="${date}"] .slot-row[data-slot="${slot}"]`)!;
  const button = (date: string, slot: number, testId: string) =>
    row(date, slot).querySelector<HTMLButtonElement>(`[data-testid=${testId}] button`)!;
  const lastQuery = () => service.query.calls.mostRecent().args[0];

  beforeEach(async () => {
    sessionStorage.clear();
    service = jasmine.createSpyObj<FeaturedPromoItemService>('FeaturedPromoItemService', [
      'query',
      'moveToSlot',
      'delete',
      'create',
      'update',
    ]);
    service.query.and.callFake((q) =>
      of(q.trainingCenterPkid === 1 && q.weekOf === WEEK_MONDAY ? structuredClone(ITEMS) : []),
    );
    service.moveToSlot.and.returnValue(of(undefined));
    service.delete.and.returnValue(of(undefined));

    lookups = jasmine.createSpyObj<LookupService>('LookupService', [
      'trainingCenters',
      'promotions',
      'promotionByCode',
    ]);
    lookups.trainingCenters.and.returnValue(of(structuredClone(TRAINING_CENTERS)));
    lookups.promotions.and.returnValue(of(structuredClone(PROMOTIONS)));

    await TestBed.configureTestingModule({
      imports: [FeaturedPromoItemList],
      providers: [
        provideRowAuditStub(),
        provideNoopAnimations(),
        providePrimeNG(),
        MessageService,
        ConfirmationService,
        { provide: FeaturedPromoItemService, useValue: service },
        { provide: LookupService, useValue: lookups },
      ],
    }).compileComponents();

    confirmation = TestBed.inject(ConfirmationService);
    messages = TestBed.inject(MessageService);
  });

  afterEach(() => sessionStorage.clear());

  // ---- TrainingCenter tabs ----

  it('renders a tab per TrainingCenter and starts on the first one', () => {
    create();

    const tabs = Array.from(el().querySelectorAll('p-tab')).map((t) => t.textContent!.trim());
    expect(tabs).toEqual(['台北', '新竹', '線上研討會']);
    expect(component.activeCenter()).toBe(1);
    expect(lastQuery().trainingCenterPkid).toBe(1);
  });

  it('clicking a tab filters TrainingCenter_pkid', () => {
    createOnFixtureWeek();

    el().querySelectorAll<HTMLElement>('p-tab')[1].click();
    fixture.detectChanges();

    expect(component.activeCenter()).toBe(2);
    expect(lastQuery()).toEqual({ trainingCenterPkid: 2, weekOf: WEEK_MONDAY });
    expect(row('2026-03-16', 1).querySelector('[data-testid=promo-code]')!.textContent!.trim()).toBe('');
  });

  it('re-selecting the active tab does not query again', () => {
    createOnFixtureWeek();
    const calls = service.query.calls.count();

    component.selectCenter(1);

    expect(service.query.calls.count()).toBe(calls);
  });

  // ---- one-week (Mon–Sun) ScheduleOn filter ----

  it('defaults to the current Monday–Sunday week', () => {
    create();

    expect(lastQuery().weekOf).toBe(toIsoDate(startOfWeek(today()))!);
    expect(component.isThisWeek()).toBeTrue();
    expect(el().querySelector<HTMLButtonElement>('[data-testid=this-week] button')!.disabled).toBeTrue();
  });

  it('shows the seven days Monday to Sunday with three slots each', () => {
    createOnFixtureWeek();

    expect(el().querySelector('[data-testid=week-label]')!.textContent).toContain('2026/3/16 – 3/22');
    const headers = Array.from(el().querySelectorAll('.day-header')).map((h) => h.textContent!.trim());
    expect(headers).toEqual([
      '3/16 (一)',
      '3/17 (二)',
      '3/18 (三)',
      '3/19 (四)',
      '3/20 (五)',
      '3/21 (六)',
      '3/22 (日)',
    ]);
    expect(el().querySelectorAll('.slot-row').length).toBe(21);
  });

  it('places each item in its day and Slot, showing PromoCode, Topic and Description', () => {
    createOnFixtureWeek();

    const text = (date: string, slot: number, id: string) =>
      row(date, slot).querySelector(`[data-testid=${id}]`)!.textContent!.trim();
    expect(text('2026-03-16', 1, 'promo-code')).toBe('20251204_SkillTrainAI');
    expect(text('2026-03-16', 3, 'topic')).toBe('n8n自動化三部曲');
    expect(text('2026-03-17', 2, 'description')).toBe('從自動化新手到企業級AI架構師');
    expect(text('2026-03-17', 1, 'promo-code')).toBe('');
    expect(row('2026-03-17', 1).classList).toContain('empty');
  });

  it('previous / next week move the filter by seven days and remember it', () => {
    createOnFixtureWeek();

    el().querySelector<HTMLButtonElement>('[data-testid=next-week] button')!.click();
    expect(lastQuery()).toEqual({ trainingCenterPkid: 1, weekOf: '2026-03-23' });

    el().querySelector<HTMLButtonElement>('[data-testid=prev-week] button')!.click();
    el().querySelector<HTMLButtonElement>('[data-testid=prev-week] button')!.click();
    expect(lastQuery()).toEqual({ trainingCenterPkid: 1, weekOf: '2026-03-09' });
    expect(JSON.parse(sessionStorage.getItem(FILTERS_KEY)!)).toEqual({ trainingCenterPkid: 1, weekOf: '2026-03-09' });
  });

  it('本週 goes back to the current week', () => {
    createOnFixtureWeek();

    component.thisWeek();

    expect(lastQuery().weekOf).toBe(toIsoDate(startOfWeek(today()))!);
  });

  it('restores the tab and week from session storage, falling back to the first tab if it is gone', () => {
    sessionStorage.setItem(FILTERS_KEY, JSON.stringify({ trainingCenterPkid: 99, weekOf: '2026-03-19' }));

    create();

    expect(lastQuery()).toEqual({ trainingCenterPkid: 1, weekOf: WEEK_MONDAY });
  });

  // ---- Edit / New ----

  it('Edit on a filled slot opens the inline form with that item', () => {
    createOnFixtureWeek();

    button('2026-03-16', 2, 'edit').click();
    fixture.detectChanges();

    const form = fixture.debugElement.query((d) => d.componentInstance instanceof FeaturedPromoItemForm)
      .componentInstance as FeaturedPromoItemForm;
    expect(form.item()?.pkid).toBe(2);
    expect(form.isEdit()).toBeTrue();
    expect(row('2026-03-16', 2).querySelector('[data-testid=promo-code]')).toBeNull();
  });

  it('Edit on an empty slot opens an empty New form for that day and slot', () => {
    createOnFixtureWeek();

    button('2026-03-18', 3, 'edit').click();
    fixture.detectChanges();

    const form = fixture.debugElement.query((d) => d.componentInstance instanceof FeaturedPromoItemForm)
      .componentInstance as FeaturedPromoItemForm;
    expect(form.isEdit()).toBeFalse();
    expect([form.scheduleOn(), form.slot(), form.trainingCenterPkid()]).toEqual(['2026-03-18', 3, 1]);
    expect(form.form.getRawValue()).toEqual({ promo: null, topic: '', description: '' });
  });

  it('only one inline form is open at a time; saving closes it and reloads', () => {
    createOnFixtureWeek();
    component.edit('2026-03-16', 1);
    component.edit('2026-03-18', 2);
    fixture.detectChanges();

    expect(el().querySelectorAll('app-featured-promo-item-form').length).toBe(1);
    const calls = service.query.calls.count();

    component.onSaved();
    fixture.detectChanges();

    expect(el().querySelector('app-featured-promo-item-form')).toBeNull();
    expect(service.query.calls.count()).toBe(calls + 1);
  });

  // ---- Copy / Paste ----

  it('Paste is disabled until something is copied', () => {
    createOnFixtureWeek();

    expect(button('2026-03-17', 1, 'paste').disabled).toBeTrue();
    expect(row('2026-03-16', 1).querySelector('[data-testid=paste]')).toBeNull(); // filled rows: Copy instead
  });

  it('Copy then Paste opens a New form with the copied values', () => {
    createOnFixtureWeek();

    button('2026-03-16', 3, 'copy').click();
    fixture.detectChanges();
    expect(JSON.parse(sessionStorage.getItem(CLIPBOARD_KEY)!).promotion.promoCode).toBe('20251215_n8n');

    button('2026-03-17', 1, 'paste').click();
    fixture.detectChanges();

    const form = fixture.debugElement.query((d) => d.componentInstance instanceof FeaturedPromoItemForm)
      .componentInstance as FeaturedPromoItemForm;
    expect(form.isEdit()).toBeFalse();
    expect([form.scheduleOn(), form.slot()]).toEqual(['2026-03-17', 1]);
    expect(form.form.getRawValue()).toEqual({
      promo: { pkid: 3403, promoCode: '20251215_n8n', topic: null, description: null },
      topic: 'n8n自動化三部曲',
      description: '從自動化新手到企業級AI架構師',
    });
  });

  it('the copied values survive a reload (session storage)', () => {
    sessionStorage.setItem(
      CLIPBOARD_KEY,
      JSON.stringify({ promotion: { pkid: 3401, promoCode: 'X', topic: null, description: null }, topic: 't', description: 'd' }),
    );
    createOnFixtureWeek();

    expect(button('2026-03-17', 1, 'paste').disabled).toBeFalse();
  });

  // ---- + / − slot moves ----

  it('+ moves an item down one slot (1 → 2) and reloads', () => {
    createOnFixtureWeek();
    const calls = service.query.calls.count();

    button('2026-03-16', 1, 'move-down').click();

    expect(service.moveToSlot).toHaveBeenCalledOnceWith(1, 2);
    expect(service.query.calls.count()).toBe(calls + 1);
  });

  it('− moves an item up one slot (2 → 1)', () => {
    createOnFixtureWeek();

    button('2026-03-17', 2, 'move-up').click();

    expect(service.moveToSlot).toHaveBeenCalledOnceWith(4, 1);
  });

  it('+ is disabled on slot 3, − on slot 1, and both on empty slots', () => {
    createOnFixtureWeek();

    expect(button('2026-03-16', 3, 'move-down').disabled).toBeTrue();
    expect(button('2026-03-16', 3, 'move-up').disabled).toBeFalse();
    expect(button('2026-03-16', 1, 'move-up').disabled).toBeTrue();
    expect(button('2026-03-17', 1, 'move-down').disabled).toBeTrue();
    expect(button('2026-03-17', 1, 'move-up').disabled).toBeTrue();

    component.move(ITEMS[2], 1); // guarded in code too
    expect(service.moveToSlot).not.toHaveBeenCalled();
  });

  it('a failed move shows an error and reloads', () => {
    service.moveToSlot.and.returnValue(throwError(() => new Error('boom')));
    createOnFixtureWeek();
    spyOn(messages, 'add');

    component.move(ITEMS[0], 1);

    expect(messages.add).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'error', summary: '移動失敗' }));
    expect(component.moving()).toBeFalse();
  });

  // ---- Delete ----

  it('Delete confirms with the pkid and PromoCode, then deletes and reloads', () => {
    createOnFixtureWeek();
    let message = '';
    spyOn(confirmation, 'confirm').and.callFake((c: Confirmation) => {
      message = c.message ?? '';
      c.accept?.();
      return confirmation;
    });
    const calls = service.query.calls.count();

    button('2026-03-16', 2, 'delete').click();

    expect(message).toContain('<b>2</b>');
    expect(message).toContain('251211_GoogleAI');
    expect(service.delete).toHaveBeenCalledOnceWith(2);
    expect(service.query.calls.count()).toBe(calls + 1);
  });

  it('shows an error toast when the query fails', () => {
    service.query.and.returnValue(throwError(() => new Error('boom')));
    spyOn(messages, 'add');

    create();

    expect(messages.add).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'error' }));
    expect(component.loading()).toBeFalse();
  });
});
