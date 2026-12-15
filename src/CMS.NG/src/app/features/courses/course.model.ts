import { CourseGroupLookup } from '../course-groups/course-group.model';
import { PartnerLookup } from '../partners/partner.model';
import { PublishStatusLookup } from '../publish-statuses/publish-status.model';

/** Slim projection from GET /api/lookups/certifications (Title RTRIM'd server-side). */
export interface CertificationLookup {
  pkid: number;
  title: string;
}

/** Slim projection from GET /api/lookups/jobCategories. */
export interface JobCategoryLookup {
  pkid: number;
  description: string;
}

/**
 * Response model from /api/courses. List / query results carry only the list columns
 * (long text and n-n lists are null); GET by id fills everything.
 * Dates are SQL `date` values as 'yyyy-MM-dd' strings.
 */
export interface Course {
  pkid: number;
  displayOrder: number;
  courseId: string;
  prodCourseId: string;
  title: string;
  partnerPkid: number;
  courseGroupPkid: number | null;
  publishStatusPkid: number;
  scheduleOn: string;
  scheduleOff: string;
  hour: number;
  listPrice: number;
  learningCredit: number;
  canRepeat: boolean;
  faqCount: number;
  relatedLinkCount: number;
  hotCourseCount: number;
  /** Sum of the child counts; delete is refused while > 0. */
  inUseCount: number;
  partner: PartnerLookup | null;
  courseGroup: CourseGroupLookup | null;
  publishStatus: PublishStatusLookup | null;

  // GET by id only
  officialTitle?: string | null;
  friendlyUrl?: string | null;
  material?: string | null;
  objective?: string | null;
  target?: string | null;
  prerequisites?: string | null;
  outline?: string | null;
  towardCertOrExam?: string | null;
  note?: string | null;
  otherInfo?: string | null;
  certifications?: CertificationLookup[] | null;
  jobCategories?: JobCategoryLookup[] | null;
}

/** Write DTO for POST / PUT /api/courses. pkid is IDENTITY: ignored on create (send 0). */
export interface CourseRequest {
  pkid: number;
  title: string;
  officialTitle: string | null;
  courseId: string;
  prodCourseId: string;
  friendlyUrl: string;
  displayOrder: number;
  partnerPkid: number;
  courseGroupPkid: number | null;
  publishStatusPkid: number;
  /** 'yyyy-MM-dd' */
  scheduleOn: string;
  /** 'yyyy-MM-dd' */
  scheduleOff: string;
  hour: number;
  listPrice: number;
  learningCredit: number;
  canRepeat: boolean;
  material: string | null;
  objective: string | null;
  target: string | null;
  prerequisites: string | null;
  outline: string | null;
  towardCertOrExam: string | null;
  note: string | null;
  otherInfo: string | null;
  certificationPkids: number[];
  jobCategoryPkids: number[];
}

/** Search DTO for POST /api/courses/query. Dates are 'yyyy-MM-dd'; ranges are inclusive. */
export interface CourseQuery {
  keyword?: string | null;
  partnerPkid?: number | null;
  courseGroupPkid?: number | null;
  publishStatusPkid?: number | null;
  certificationPkid?: number | null;
  jobCategoryPkid?: number | null;
  canRepeat?: boolean | null;
  scheduleOnFrom?: string | null;
  scheduleOnTo?: string | null;
  scheduleOffFrom?: string | null;
  scheduleOffTo?: string | null;
}

/** Public course page on the UUU site; encoded in the detail page's QR code. */
export function courseShowUrl(c: Pick<Course, 'pkid' | 'courseId'>): string {
  return `https://www.uuu.com.tw/Course/Show/${c.pkid}/${encodeURIComponent(c.courseId.trim())}`;
}

/** The eight long-text fields (get-by-id only; textarea in the form). */
export const LONG_TEXT_FIELDS = [
  { key: 'objective', label: '課程目標', max: 4000 },
  { key: 'target', label: '適合對象', max: 500 },
  { key: 'prerequisites', label: '先備知識', max: 4000 },
  { key: 'material', label: '教材', max: 500 },
  { key: 'outline', label: '課程大綱', max: null },
  { key: 'towardCertOrExam', label: '對應認證／考試', max: null },
  { key: 'note', label: '備註', max: 4000 },
  { key: 'otherInfo', label: '其他資訊', max: 4000 },
] as const;

export type LongTextField = (typeof LONG_TEXT_FIELDS)[number]['key'];
