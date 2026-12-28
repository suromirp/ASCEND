import type { CoreText } from './nl';

export const en: CoreText = {
  weekdaysShort: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
  weekdaysInText: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
  weekdaysLong: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
  months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  monthsShort: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  minutes: (m) => `${m} min`,
  feel: { better: 'Better', normal: 'Normal', worse: 'Worse' },
  feelGiven: (word) => `Feeling: ${word} · add more`,
  hours: (h) => `${h} h`,
  hoursMinutes: (h, m) => `${h} h ${m} min`,
  listEnd: (start, last) => `${start} and ${last}`,
  oneSeparator: 'Use at most one decimal point.',
  wholeNumbers: 'This field works in whole numbers.',
  didYouMean: (value) => `Do you mean ${value}? Use a point for decimals.`,
  quoteShowOriginal: 'Show the original',
  quoteShowDutch: 'Show the Dutch translation',
  back: 'Back',
  close: 'Close',
  screenOf: (at: number, of: number) => `Screen ${at} of ${of}`,
  advised: 'advised',
};
