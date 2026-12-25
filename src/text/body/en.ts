import type { BodyText } from './nl';

export const en: BodyText = {
  painScored: (part, score) => `Pain in your ${part}: this morning you gave it ${score} out of 10.`,
};
