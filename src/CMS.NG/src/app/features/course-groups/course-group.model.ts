/** Response model from GET /api/courseGroups. */
export interface CourseGroup {
  pkid: number;
  description: string;
  courseCount: number;
  partnerCourseGroupCount: number;
  /** Sum of the child counts; delete is refused while > 0. */
  inUseCount: number;
}

/** Write DTO for POST / PUT /api/courseGroups. pkid is IDENTITY: ignored on create (send 0). */
export interface CourseGroupRequest {
  pkid: number;
  description: string;
}

/** Search DTO for POST /api/courseGroups/query. */
export interface CourseGroupQuery {
  keyword?: string | null;
}

/** Slim projection from GET /api/lookups/courseGroups. */
export interface CourseGroupLookup {
  pkid: number;
  description: string;
}
