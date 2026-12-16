/** One row of a record's audit trail from GET /api/rowaudit (newest first). */
export interface RowAuditEntry {
  /** Server local time without offset, e.g. '2026-06-04T14:30:00'. */
  dateTime: string;
  userName: string;
  /** 'Insert' | 'Update' | 'Delete' */
  actionType: string;
  /** Insert / Delete: the record's label; Update: comma-separated changed column names. */
  actionDesc: string | null;
}
