import { BUILD_TIME } from './appUpdate';
import { formatClock } from './clock';

const MONTHS = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];

/** Build time in the time zone of the phone, such as "22 okt, 18:59". Empty when it cannot be read. */
export function buildLabel(iso: string = BUILD_TIME): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${formatClock(d)}`;
}
