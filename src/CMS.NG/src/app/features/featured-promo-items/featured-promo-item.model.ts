/** Each TrainingCenter shows up to three promos a day, in slots 1–3. */
export const SLOTS = [1, 2, 3] as const;
export const MIN_SLOT = 1;
export const MAX_SLOT = 3;

/** Response model from POST /api/featuredPromoItems/query and GET /api/featuredPromoItems/{pkid}. */
export interface FeaturedPromoItem {
  pkid: number;
  /** 'yyyy-MM-dd' */
  scheduleOn: string;
  trainingCenterPkid: number;
  slot: number;
  promotionPkid: number;
  topic: string;
  description: string;
  trainingCenter: TrainingCenterLookup | null;
  /** Promotion_pkid → Promotion2.PromoCode (topic / description are null here). */
  promotion: PromotionLookup | null;
}

/**
 * Write DTO for POST / PUT /api/featuredPromoItems. pkid is IDENTITY: ignored on create (send 0).
 * (scheduleOn, trainingCenterPkid, slot) is unique: the API answers 409 when it is taken.
 */
export interface FeaturedPromoItemRequest {
  pkid: number;
  scheduleOn: string;
  trainingCenterPkid: number;
  slot: number;
  promotionPkid: number;
  topic: string;
  description: string;
}

/** Search DTO for POST /api/featuredPromoItems/query: one tab, one Monday–Sunday week. */
export interface FeaturedPromoItemQuery {
  trainingCenterPkid: number | null;
  /** Any day of the week, 'yyyy-MM-dd'; the API widens it to Monday–Sunday. */
  weekOf: string;
}

/** Slim projection from GET /api/lookups/trainingCenters (the tabs). */
export interface TrainingCenterLookup {
  pkid: number;
  name: string;
}

/** Promotion2 row from GET /api/lookups/promotions(?keyword= | /byCode?code=). */
export interface PromotionLookup {
  pkid: number;
  promoCode: string;
  topic: string | null;
  description: string | null;
}

/** What Copy keeps and Paste puts into a new item. */
export interface FeaturedPromoItemCopy {
  promotion: PromotionLookup;
  topic: string;
  description: string;
}
