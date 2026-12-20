/**
 * What a breadcrumb calls an action. The demo building's actions have short
 * ids ("c1"); a live building's are row ids nobody can read, so the title stands in.
 */
const ROW_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function caseLabel(id: string, title?: string | null): string {
  if (!ROW_ID.test(id)) return id;
  return (title ?? '').trim() || 'Action';
}
