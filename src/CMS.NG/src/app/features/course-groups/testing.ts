import { CourseGroup } from './course-group.model';

/** Shared fixtures for CourseGroup specs. Hand p-table a structuredClone. */
export const COURSE_GROUPS: CourseGroup[] = [
  {
    pkid: 52,
    description: '數位手繪系列',
    courseCount: 0,
    partnerCourseGroupCount: 2,
    inUseCount: 2,
  },
  {
    pkid: 38,
    description: '網頁進階設計系列',
    courseCount: 0,
    partnerCourseGroupCount: 0,
    inUseCount: 0,
  },
  {
    pkid: 15,
    description: 'ITIL系列認證',
    courseCount: 21,
    partnerCourseGroupCount: 1,
    inUseCount: 22,
  },
];
