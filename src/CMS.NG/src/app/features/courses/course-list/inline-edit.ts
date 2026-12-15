import { parseIsoDate, toIsoDate } from '../../../core/date.util';
import { Course, CourseRequest } from '../course.model';

/**
 * In-place editing on the Course list. Every list column is editable except
 * 主代碼 (pkid), 原廠 (partner) and 課程群組 (courseGroup), which stay read-only.
 */
export type EditorKind = 'text' | 'number' | 'date' | 'select' | 'checkbox';

interface FieldDef {
  label: string;
  kind: EditorKind;
  /** text: max length (matches CourseRequest). */
  maxLength?: number;
  /** number: inclusive range, decimal places allowed, input step. */
  min?: number;
  max?: number;
  decimals?: number;
  step?: number;
}

export const EDITABLE_FIELDS = {
  displayOrder: { label: '顯示順序', kind: 'number', min: -2147483648, max: 2147483647, decimals: 0, step: 1 },
  courseId: { label: '簡介代碼', kind: 'text', maxLength: 50 },
  prodCourseId: { label: '科目代碼', kind: 'text', maxLength: 50 },
  title: { label: '課程名稱', kind: 'text', maxLength: 200 },
  publishStatusPkid: { label: '上架狀態', kind: 'select' },
  scheduleOn: { label: '上架日期', kind: 'date' },
  scheduleOff: { label: '下架日期', kind: 'date' },
  hour: { label: '時數', kind: 'number', min: 0, max: 32767, decimals: 0, step: 1 },
  listPrice: { label: '定價', kind: 'number', min: 0, max: 999999999, decimals: 0, step: 1 },
  learningCredit: { label: '點數', kind: 'number', min: 0, max: 99999999.9, decimals: 1, step: 0.1 },
  canRepeat: { label: '允許重聽', kind: 'checkbox' },
} as const satisfies Record<string, FieldDef>;

export type EditableField = keyof typeof EDITABLE_FIELDS;

const def = (field: EditableField): FieldDef => EDITABLE_FIELDS[field];

/** Editor model for a cell: string / number / Date / boolean depending on the column. */
export function draftFor(row: Course, field: EditableField): unknown {
  return def(field).kind === 'date' ? parseIsoDate(row[field] as string) : row[field];
}

/** Draft → the value stored on the row and sent to the API (trimmed text, 'yyyy-MM-dd' dates). */
export function normalize(field: EditableField, draft: unknown): unknown {
  switch (def(field).kind) {
    case 'text':
      return typeof draft === 'string' ? draft.trim() : draft;
    case 'date':
      return toIsoDate(draft as Date);
    default:
      return draft;
  }
}

/** Validates a cell draft against the rest of the row; returns an error message or null. */
export function validateCell(field: EditableField, draft: unknown, row: Course): string | null {
  const d = def(field);
  switch (d.kind) {
    case 'text': {
      const s = typeof draft === 'string' ? draft.trim() : '';
      if (!s) return `${d.label}為必填`;
      if (d.maxLength && s.length > d.maxLength) return `${d.label}最多 ${d.maxLength} 字`;
      return null;
    }
    case 'number': {
      if (draft === null || draft === undefined || draft === '') return `${d.label}為必填`;
      if (typeof draft !== 'number' || !Number.isFinite(draft)) return `${d.label}必須是數字`;
      if (d.min === 0 && draft < 0) return `${d.label}不可小於 0`;
      if (d.decimals === 0 && !Number.isInteger(draft)) return `${d.label}必須是整數`;
      if (d.decimals && Math.abs(draft * 10 ** d.decimals - Math.round(draft * 10 ** d.decimals)) > 1e-9) {
        return `${d.label}最多 ${d.decimals} 位小數`;
      }
      if ((d.min !== undefined && draft < d.min) || (d.max !== undefined && draft > d.max)) {
        return `${d.label}超出允許範圍`;
      }
      return null;
    }
    case 'date': {
      if (draft === null || draft === undefined || draft === '') return `${d.label}為必填`;
      const iso = toIsoDate(draft as Date);
      if (!iso) return `${d.label}不是有效的日期`;
      if (field === 'scheduleOn' && iso > row.scheduleOff) return '上架日期不可晚於下架日期';
      if (field === 'scheduleOff' && iso < row.scheduleOn) return '下架日期不可早於上架日期';
      return null;
    }
    case 'select':
      return draft === null || draft === undefined ? `${d.label}為必填` : null;
    default:
      return null;
  }
}

/** Full PUT body from a GET-by-id Course (list rows lack long text and the n-n lists). */
export function toCourseRequest(c: Course): CourseRequest {
  return {
    pkid: c.pkid,
    title: c.title,
    officialTitle: c.officialTitle ?? null,
    courseId: c.courseId,
    prodCourseId: c.prodCourseId,
    friendlyUrl: c.friendlyUrl ?? '',
    displayOrder: c.displayOrder,
    partnerPkid: c.partnerPkid,
    courseGroupPkid: c.courseGroupPkid,
    publishStatusPkid: c.publishStatusPkid,
    scheduleOn: c.scheduleOn,
    scheduleOff: c.scheduleOff,
    hour: c.hour,
    listPrice: c.listPrice,
    learningCredit: c.learningCredit,
    canRepeat: c.canRepeat,
    material: c.material ?? null,
    objective: c.objective ?? null,
    target: c.target ?? null,
    prerequisites: c.prerequisites ?? null,
    outline: c.outline ?? null,
    towardCertOrExam: c.towardCertOrExam ?? null,
    note: c.note ?? null,
    otherInfo: c.otherInfo ?? null,
    certificationPkids: (c.certifications ?? []).map((x) => x.pkid),
    jobCategoryPkids: (c.jobCategories ?? []).map((x) => x.pkid),
  };
}
