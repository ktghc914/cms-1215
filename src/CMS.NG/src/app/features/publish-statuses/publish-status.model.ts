/** Response model from GET /api/publishStatuses. */
export interface PublishStatus {
  pkid: number;
  description: string;
  isDraft: boolean;
  isPublished: boolean;
  isDiscontinued: boolean;
  courseCount: number;
  promotion2Count: number;
}

/** Write DTO for POST / PUT /api/publishStatuses. pkid is user-entered (tinyint, 1–255). */
export interface PublishStatusRequest {
  pkid: number;
  description: string;
  isDraft: boolean;
  isPublished: boolean;
  isDiscontinued: boolean;
}

/** Search DTO for POST /api/publishStatuses/query. */
export interface PublishStatusQuery {
  keyword?: string | null;
  isDraft?: boolean | null;
  isPublished?: boolean | null;
  isDiscontinued?: boolean | null;
}

/** Slim projection from GET /api/lookups/publishStatuses. */
export interface PublishStatusLookup {
  pkid: number;
  description: string;
}
