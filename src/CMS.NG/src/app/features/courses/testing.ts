import { CertificationLookup, Course, JobCategoryLookup } from './course.model';

/** Shared fixtures for Course specs. Hand p-table a structuredClone. */
export const COURSES: Course[] = [
  {
    pkid: 101,
    displayOrder: 0,
    courseId: 'CCNA',
    prodCourseId: 'CCNA01',
    title: 'CCNA 實作',
    partnerPkid: 2,
    courseGroupPkid: null,
    publishStatusPkid: 1,
    scheduleOn: '2024-06-01',
    scheduleOff: '2026-06-01',
    hour: 35,
    listPrice: 28000,
    learningCredit: 0,
    canRepeat: false,
    faqCount: 0,
    relatedLinkCount: 0,
    hotCourseCount: 0,
    inUseCount: 0,
    partner: { pkid: 2, name: 'Cisco' },
    courseGroup: null,
    publishStatus: { pkid: 1, description: '草稿' },
  },
  {
    pkid: 100,
    displayOrder: 1,
    courseId: 'AZ-900',
    prodCourseId: 'AZ900',
    title: 'Azure 基礎',
    partnerPkid: 1,
    courseGroupPkid: 15,
    publishStatusPkid: 2,
    scheduleOn: '2025-01-10',
    scheduleOff: '2035-01-10',
    hour: 7,
    listPrice: 9000,
    learningCredit: 1.5,
    canRepeat: true,
    faqCount: 2,
    relatedLinkCount: 1,
    hotCourseCount: 0,
    inUseCount: 3,
    partner: { pkid: 1, name: 'Microsoft' },
    courseGroup: { pkid: 15, description: 'ITIL系列認證' },
    publishStatus: { pkid: 2, description: '上架中' },
  },
];

/** COURSES[1] as returned by GET /api/courses/100. */
export const COURSE_DETAIL: Course = {
  ...COURSES[1],
  officialTitle: 'Microsoft Azure Fundamentals',
  friendlyUrl: 'az-900',
  material: null,
  objective: '了解雲端概念',
  target: null,
  prerequisites: null,
  outline: '第一章\n第二章',
  towardCertOrExam: null,
  note: null,
  otherInfo: null,
  certifications: [{ pkid: 1, title: 'Microsoft Certified Technology Speclist' }],
  jobCategories: [
    { pkid: 16, description: '雲端技術 Cloud - Microsoft Azure' },
    { pkid: 1, description: '網路系統工程 System Engineer' },
  ],
};

export const PARTNERS = [
  { pkid: 1, name: 'Microsoft' },
  { pkid: 2, name: 'Cisco' },
];
export const COURSE_GROUPS = [
  { pkid: 15, description: 'ITIL系列認證' },
  { pkid: 31, description: '專案管理實務應用系列' },
];
export const PUBLISH_STATUSES = [
  { pkid: 1, description: '草稿' },
  { pkid: 2, description: '上架中' },
];
export const CERTIFICATIONS: CertificationLookup[] = [
  { pkid: 5, title: 'Cisco Certified CCNA' },
  { pkid: 1, title: 'Microsoft Certified Technology Speclist' },
];
export const JOB_CATEGORIES: JobCategoryLookup[] = [
  { pkid: 1, description: '網路系統工程 System Engineer' },
  { pkid: 16, description: '雲端技術 Cloud - Microsoft Azure' },
];
