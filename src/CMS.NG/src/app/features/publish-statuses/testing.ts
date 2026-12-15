import { PublishStatus } from './publish-status.model';

/** Shared fixtures for PublishStatus specs. Hand p-table a structuredClone. */
export const STATUSES: PublishStatus[] = [
  {
    pkid: 1,
    description: '草稿',
    isDraft: true,
    isPublished: false,
    isDiscontinued: false,
    courseCount: 0,
    promotion2Count: 0,
  },
  {
    pkid: 2,
    description: '上架中',
    isDraft: false,
    isPublished: true,
    isDiscontinued: false,
    courseCount: 5,
    promotion2Count: 1,
  },
  {
    pkid: 3,
    description: '已下架',
    isDraft: false,
    isPublished: false,
    isDiscontinued: true,
    courseCount: 0,
    promotion2Count: 0,
  },
];
