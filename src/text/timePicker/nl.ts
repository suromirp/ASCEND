// The picker for a time of day, and the daily message of "Alleen onderweg" that uses it.

export const nl = {
  hour: 'Uur',
  minutes: 'Minuten',
  set: (time: string) => `Zet op ${time}`,
  help: 'Meer uitleg',
  choose: 'Kies een tijd',
  homeEyebrow: 'Afspraak met thuis',
  homeTitle: 'Je dagelijkse bericht',
  homeNone: 'Geen vaste tijd',
};

export type TimePickerText = typeof nl;
