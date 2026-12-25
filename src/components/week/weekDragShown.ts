/**
 * Depends only on the setting and the year view, never on an open sheet: otherwise the handles briefly turn into
 * empty circles while a sheet opens or closes. Picking up is turned off by `enabled` in `useWeekDrag`.
 */
export function dragHandlesShown({ setting, monthView }: { setting: boolean; monthView: boolean }): boolean {
  return setting && !monthView;
}
