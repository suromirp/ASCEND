// The question on Vandaag after a heavy training with a leg day right behind it.

export const nl = {
  was: (who: string, rpe: number) => `${who} was zwaar (zwaarte ${rpe} van 10)`,
  felt: (who: string) => `${who} voelde slechter dan normaal`,
  lastTraining: 'Je laatste training',
  rule: 'Na een zware training krijgt de eerstvolgende beendag een dag extra herstel. Is daar geen plek voor, dan helpt de korte versie.',
  shorter: (name: string, day: string, to: number, from: number) => `${name} op ${day} korter: ${to} in plaats van ${from} minuten.`,
  moved: (name: string, day: string) => `${name} naar ${day}.`,
  reasonShorter: (after: string) => `Korter na ${after}.`,
  reasonMoved: (after: string) => `Extra herstel na ${after}.`,
};

export type HeavyDayText = typeof nl;
