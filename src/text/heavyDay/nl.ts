// The question on Vandaag after a heavy training with a leg day right behind it.

export const nl = {
  was: (who: string, rpe: number) => `${who} was zwaar (zwaarte ${rpe} van 10)`,
  felt: (who: string) => `${who} voelde slechter dan normaal`,
  lastTraining: 'Je laatste training',
  rule: 'Na een zware training krijgt de eerstvolgende beendag een dag extra herstel.',
  moved: (name: string, day: string) => `${name} gaat naar ${day}.`,
  reasonMoved: (after: string) => `Je krijgt een dag extra herstel na ${after}.`,
};

export type HeavyDayText = typeof nl;
