// The body card and complaints.

export const nl = {
  painScored: (part: string, score: number) => `Pijn aan je ${part}: vanochtend gaf je ${score} van 10 aan.`,
};

export type BodyText = typeof nl;
