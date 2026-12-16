import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { of, throwError } from 'rxjs';

import { provideRowAuditStub, rowAuditBadgeInputs } from '../../../core/row-audit/testing';
import { LookupService } from '../../../core/lookup.service';
import { FeaturedPromoItem, FeaturedPromoItemCopy } from '../featured-promo-item.model';
import { FeaturedPromoItemService } from '../featured-promo-item.service';
import { ITEMS, PROMOTIONS } from '../testing';
import { FeaturedPromoItemForm } from './featured-promo-item-form';

describe('FeaturedPromoItemForm', () => {
  let fixture: ComponentFixture<FeaturedPromoItemForm>;
  let component: FeaturedPromoItemForm;
  let service: jasmine.SpyObj<FeaturedPromoItemService>;
  let lookups: jasmine.SpyObj<LookupService>;
  let messages: MessageService;
  let saved: jasmine.Spy;
  let cancelled: jasmine.Spy;

  function create(opts: { item?: FeaturedPromoItem; initial?: FeaturedPromoItemCopy } = {}): void {
    fixture = TestBed.createComponent(FeaturedPromoItemForm);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('scheduleOn', '2026-03-18');
    fixture.componentRef.setInput('trainingCenterPkid', 1);
    fixture.componentRef.setInput('slot', 3);
    if (opts.item) fixture.componentRef.setInput('item', opts.item);
    if (opts.initial) fixture.componentRef.setInput('initial', opts.initial);
    saved = jasmine.createSpy('saved');
    cancelled = jasmine.createSpy('cancelled');
    component.saved.subscribe(saved);
    component.cancelled.subscribe(cancelled);
    fixture.detectChanges();
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const promoInput = () => el().querySelector<HTMLInputElement>('#fpi-2026-03-18-3-promo')!;

  beforeEach(async () => {
    service = jasmine.createSpyObj<FeaturedPromoItemService>('FeaturedPromoItemService', ['create', 'update']);
    service.create.and.returnValue(of({ ...structuredClone(ITEMS[0]), pkid: 9000 }));
    service.update.and.returnValue(of(undefined));

    lookups = jasmine.createSpyObj<LookupService>('LookupService', ['promotions', 'promotionByCode']);
    lookups.promotions.and.returnValue(of(structuredClone(PROMOTIONS)));
    lookups.promotionByCode.and.callFake((code: string) => {
      const found = PROMOTIONS.find((p) => p.promoCode === code);
      return found
        ? of(structuredClone(found))
        : throwError(() => new HttpErrorResponse({ status: 404, statusText: 'Not Found' }));
    });

    await TestBed.configureTestingModule({
      imports: [FeaturedPromoItemForm],
      providers: [
        provideRowAuditStub(),
        provideNoopAnimations(),
        providePrimeNG(),
        MessageService,
        { provide: FeaturedPromoItemService, useValue: service },
        { provide: LookupService, useValue: lookups },
      ],
    }).compileComponents();

    messages = TestBed.inject(MessageService);
  });

  describe('New', () => {
    beforeEach(() => create());

    it('starts with empty values', () => {
      expect(component.isEdit()).toBeFalse();
      expect(component.form.getRawValue()).toEqual({ promo: null, topic: '', description: '' });
    });

    it('requires a PromoCode, Topic and Description before saving', () => {
      component.save();
      fixture.detectChanges();

      expect(service.create).not.toHaveBeenCalled();
      expect(el().querySelector('[data-testid=promo-error]')?.textContent).toContain('請輸入促銷代碼');
      expect(el().textContent).toContain('請輸入標題');
      expect(el().textContent).toContain('請輸入說明');
    });

    it('picking a PromoCode sets Promotion_pkid and prefills Topic / Description', () => {
      component.select(PROMOTIONS[1]);

      expect(component.form.controls.promo.value).toEqual(PROMOTIONS[1]);
      expect(component.form.controls.topic.value).toBe('Google AI工具一次掌握');
      expect(component.form.controls.description.value).toBe('不需技術基礎！');
    });

    it('picking a PromoCode does not overwrite Topic / Description already typed', () => {
      component.form.controls.topic.setValue('自訂標題');

      component.select(PROMOTIONS[1]);

      expect(component.form.controls.topic.value).toBe('自訂標題');
      expect(component.form.controls.description.value).toBe('不需技術基礎！');
    });

    it('save() creates the item in this day / center / slot with the looked-up pkid', () => {
      component.select(PROMOTIONS[2]);
      component.form.controls.topic.setValue('  n8n 自動化  ');

      component.save();

      expect(service.create).toHaveBeenCalledOnceWith({
        pkid: 0,
        scheduleOn: '2026-03-18',
        trainingCenterPkid: 1,
        slot: 3,
        promotionPkid: 3403,
        topic: 'n8n 自動化',
        description: '從自動化新手到企業級AI架構師',
      });
      expect(saved).toHaveBeenCalled();
    });

    it('a typed exact PromoCode resolves on blur without picking from the list', () => {
      component.form.controls.promo.setValue('20251215_n8n');

      component.resolveTyped();

      expect(lookups.promotionByCode).toHaveBeenCalledWith('20251215_n8n');
      expect(component.form.controls.promo.value).toEqual(PROMOTIONS[2]);
      expect(component.form.controls.topic.value).toBe('n8n自動化三部曲');
    });

    it('save() resolves a typed PromoCode first, then creates', () => {
      component.form.controls.promo.setValue(' 251211_GoogleAI ');

      component.save();

      expect(lookups.promotionByCode).toHaveBeenCalledWith('251211_GoogleAI');
      expect(service.create).toHaveBeenCalledWith(jasmine.objectContaining({ promotionPkid: 3402 }));
    });

    it('an unknown PromoCode blocks saving and says so', () => {
      component.form.controls.promo.setValue('nope');
      component.form.controls.topic.setValue('t');
      component.form.controls.description.setValue('d');

      component.save();
      fixture.detectChanges();

      expect(service.create).not.toHaveBeenCalled();
      expect(component.form.controls.promo.hasError('unresolved')).toBeTrue();
      expect(el().querySelector('[data-testid=promo-error]')?.textContent).toContain('查無此促銷代碼');
    });

    it('search() looks up PromoCodes containing the typed text; blank text skips the call', () => {
      component.search({ originalEvent: new Event('input'), query: ' ai ' });
      expect(lookups.promotions).toHaveBeenCalledWith('ai');
      expect(component.suggestions().length).toBe(3);

      component.search({ originalEvent: new Event('input'), query: '  ' });
      expect(lookups.promotions).toHaveBeenCalledTimes(1);
      expect(component.suggestions()).toEqual([]);
    });

    it('shows the API error (e.g. 409 slot taken) and stays open', () => {
      service.create.and.returnValue(
        throwError(
          () => new HttpErrorResponse({ status: 409, error: { title: '2026-03-18 第 3 欄已有資料' } }),
        ),
      );
      spyOn(messages, 'add');
      component.select(PROMOTIONS[0]);

      component.save();

      expect(messages.add).toHaveBeenCalledWith(
        jasmine.objectContaining({ severity: 'error', detail: '2026-03-18 第 3 欄已有資料' }),
      );
      expect(saved).not.toHaveBeenCalled();
      expect(component.saving()).toBeFalse();
    });

    it('Cancel emits cancelled without saving', () => {
      component.cancel();

      expect(cancelled).toHaveBeenCalled();
      expect(service.create).not.toHaveBeenCalled();
    });
  });

  describe('New from Paste', () => {
    it('shows the copied values and saves them into this slot', () => {
      create({
        initial: {
          promotion: { pkid: 3401, promoCode: '20251204_SkillTrainAI', topic: null, description: null },
          topic: '複製的標題',
          description: '複製的說明',
        },
      });
      fixture.detectChanges();

      expect(component.isEdit()).toBeFalse();
      expect(component.form.controls.topic.value).toBe('複製的標題');
      expect(promoInput().value).toBe('20251204_SkillTrainAI');

      component.save();

      expect(service.create).toHaveBeenCalledWith(
        jasmine.objectContaining({ pkid: 0, slot: 3, promotionPkid: 3401, topic: '複製的標題' }),
      );
    });
  });

  describe('Edit', () => {
    beforeEach(() => create({ item: structuredClone(ITEMS[1]) }));

    it('shows the existing values, PromoCode included', () => {
      fixture.detectChanges();

      expect(component.isEdit()).toBeTrue();
      expect(component.form.controls.topic.value).toBe('Google AI工具一次掌握');
      expect(component.form.controls.promo.value).toEqual(
        jasmine.objectContaining({ pkid: 3402, promoCode: '251211_GoogleAI' }),
      );
      expect(promoInput().value).toBe('251211_GoogleAI');
      expect(component.form.valid).toBeTrue();
    });

    it('a new PromoCode lookup changes Promotion_pkid; update keeps the item key, day and slot', () => {
      component.form.controls.promo.setValue('20251215_n8n');

      component.save();

      expect(service.update).toHaveBeenCalledOnceWith({
        pkid: 2,
        scheduleOn: '2026-03-16',
        trainingCenterPkid: 1,
        slot: 2,
        promotionPkid: 3403,
        topic: 'Google AI工具一次掌握', // already filled: not overwritten by the lookup
        description: '不需技術基礎！',
      });
      expect(service.create).not.toHaveBeenCalled();
      expect(saved).toHaveBeenCalled();
    });

    it('clearing Topic blocks saving', () => {
      component.form.controls.topic.setValue('   ');

      component.save();

      expect(service.update).not.toHaveBeenCalled();
    });
  });

  describe('異動紀錄 badge', () => {
    it('is not shown for a new item', () => {
      create();

      expect(rowAuditBadgeInputs(fixture)).toBeNull();
    });

    it('shows the edited item', () => {
      create({ item: structuredClone(ITEMS[1]) });

      expect(rowAuditBadgeInputs(fixture)).toEqual({ tableName: 'FeaturedPromoItem', pkid: ITEMS[1].pkid });
    });
  });
});
