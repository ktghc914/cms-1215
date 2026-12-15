import { FeaturedPromoItem, PromotionLookup, TrainingCenterLookup } from './featured-promo-item.model';

/** Shared fixtures for FeaturedPromoItem specs. Monday of the fixture week: 2026-03-16. */
export const WEEK_MONDAY = '2026-03-16';

export const TRAINING_CENTERS: TrainingCenterLookup[] = [
  { pkid: 1, name: '台北' },
  { pkid: 2, name: '新竹' },
  { pkid: 54, name: '線上研討會' },
];

export const PROMOTIONS: PromotionLookup[] = [
  { pkid: 3401, promoCode: '20251204_SkillTrainAI', topic: '成為能AI協作的程式設計師', description: '轉職就業養成班' },
  { pkid: 3402, promoCode: '251211_GoogleAI', topic: 'Google AI工具一次掌握', description: '不需技術基礎！' },
  { pkid: 3403, promoCode: '20251215_n8n', topic: 'n8n自動化三部曲', description: '從自動化新手到企業級AI架構師' },
];

function item(pkid: number, scheduleOn: string, slot: number, promotion: PromotionLookup): FeaturedPromoItem {
  return {
    pkid,
    scheduleOn,
    trainingCenterPkid: 1,
    slot,
    promotionPkid: promotion.pkid,
    topic: promotion.topic!,
    description: promotion.description!,
    trainingCenter: { pkid: 1, name: '台北' },
    promotion: { pkid: promotion.pkid, promoCode: promotion.promoCode, topic: null, description: null },
  };
}

/** 台北, week of 2026-03-16: Monday is full, Tuesday has slot 2 only, the rest are empty. */
export const ITEMS: FeaturedPromoItem[] = [
  item(1, '2026-03-16', 1, PROMOTIONS[0]),
  item(2, '2026-03-16', 2, PROMOTIONS[1]),
  item(3, '2026-03-16', 3, PROMOTIONS[2]),
  item(4, '2026-03-17', 2, PROMOTIONS[2]),
];
