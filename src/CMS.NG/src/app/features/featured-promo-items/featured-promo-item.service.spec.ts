import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env/environment';

import { LookupService } from '../../core/lookup.service';
import { FeaturedPromoItemRequest } from './featured-promo-item.model';
import { FeaturedPromoItemService } from './featured-promo-item.service';
import { ITEMS, PROMOTIONS, TRAINING_CENTERS } from './testing';

describe('FeaturedPromoItemService', () => {
  const base = `${environment.apiBaseUrl}/featuredPromoItems`;
  let service: FeaturedPromoItemService;
  let http: HttpTestingController;

  const request: FeaturedPromoItemRequest = {
    pkid: 2,
    scheduleOn: '2026-03-16',
    trainingCenterPkid: 1,
    slot: 2,
    promotionPkid: 3402,
    topic: 'Google AI工具一次掌握',
    description: '不需技術基礎！',
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(FeaturedPromoItemService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('query() POSTs the tab and week to /featuredPromoItems/query', () => {
    service.query({ trainingCenterPkid: 1, weekOf: '2026-03-16' }).subscribe((rows) => expect(rows.length).toBe(4));

    const req = http.expectOne(`${base}/query`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ trainingCenterPkid: 1, weekOf: '2026-03-16' });
    req.flush(ITEMS);
  });

  it('getById() GETs /featuredPromoItems/{pkid}', () => {
    service.getById(3).subscribe((row) => expect(row.promotion?.promoCode).toBe('20251215_n8n'));

    const req = http.expectOne(`${base}/3`);
    expect(req.request.method).toBe('GET');
    req.flush(ITEMS[2]);
  });

  it('create() POSTs the request body', () => {
    service.create({ ...request, pkid: 0 }).subscribe();

    const req = http.expectOne(base);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ ...request, pkid: 0 });
    req.flush({ ...ITEMS[1], pkid: 9000 });
  });

  it('update() PUTs with the key in the body, not the URL', () => {
    service.update(request).subscribe();

    const req = http.expectOne(base);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body.pkid).toBe(2);
    req.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('moveToSlot() PUTs the target slot to /featuredPromoItems/{pkid}/slot', () => {
    service.moveToSlot(1, 2).subscribe();

    const req = http.expectOne(`${base}/1/slot`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ slot: 2 });
    req.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('delete() DELETEs /featuredPromoItems/{pkid}', () => {
    service.delete(3).subscribe();

    const req = http.expectOne(`${base}/3`);
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
  });
});

describe('LookupService (FeaturedPromoItem lookups)', () => {
  const base = `${environment.apiBaseUrl}/lookups`;
  let lookups: LookupService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    lookups = TestBed.inject(LookupService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('trainingCenters() GETs /lookups/trainingCenters', () => {
    lookups.trainingCenters().subscribe((rows) => expect(rows[0].name).toBe('台北'));

    const req = http.expectOne(`${base}/trainingCenters`);
    expect(req.request.method).toBe('GET');
    req.flush(TRAINING_CENTERS);
  });

  it('promotions() sends the keyword as an encoded query param', () => {
    lookups.promotions('50%_AI').subscribe();

    const req = http.expectOne((r) => r.url === `${base}/promotions`);
    expect(req.request.params.get('keyword')).toBe('50%_AI');
    expect(req.request.urlWithParams).toBe(`${base}/promotions?keyword=50%25_AI`);
    req.flush(PROMOTIONS);
  });

  it('promotionByCode() GETs /lookups/promotions/byCode?code=', () => {
    lookups.promotionByCode('20251215_n8n').subscribe((p) => expect(p.pkid).toBe(3403));

    const req = http.expectOne((r) => r.url === `${base}/promotions/byCode`);
    expect(req.request.params.get('code')).toBe('20251215_n8n');
    req.flush(PROMOTIONS[2]);
  });
});
