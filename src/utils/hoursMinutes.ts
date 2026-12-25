/** "2:21". Round to whole minutes before dividing: 119.6 minutes is "2:00" and not "1:00". */
export function hoursMinutes(minutes: number): string {
  const m = Number.isFinite(minutes) ? Math.max(0, Math.round(minutes)) : 0;
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
}
