/** Response model from GET /api/partners. */
export interface Partner {
  pkid: number;
  name: string;
  appKey: string;
  nameOnPartnerMenu: string;
  nameOnCourseDetailPage: string;
  displayOrder: number;
  imageFilename: string | null;
  courseCount: number;
  certificationCount: number;
  partnerCourseGroupCount: number;
  promotion2Count: number;
  /** Sum of the four child counts; delete is refused while > 0. */
  inUseCount: number;
}

/** Write DTO for POST / PUT /api/partners. pkid is IDENTITY: ignored on create (send 0). */
export interface PartnerRequest {
  pkid: number;
  name: string;
  appKey: string;
  nameOnPartnerMenu: string;
  nameOnCourseDetailPage: string;
  displayOrder: number;
  imageFilename: string | null;
}

/** Search DTO for POST /api/partners/query. */
export interface PartnerQuery {
  keyword?: string | null;
}

/** Slim projection from GET /api/lookups/partners. */
export interface PartnerLookup {
  pkid: number;
  name: string;
}
