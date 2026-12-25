import type { StrengthAim } from '../strengthSettings/strengthChoices';

/**
 * Per goal whom it fits and what it does with reps and sets. The numbers come from aimPrescription.ts and LEVEL_SETS
 * in focusPlan.ts (Normaal, sets per week for back, chest and legs). With "Herhalingen volgen je doel" off the reps
 * stay as they were; the sets do not change.
 */
export const AIM_HELP: Record<StrengthAim, { fits: string; effect: string }> = {
  hypertrofie: {
    fits: 'Past bij jou als je spieren wilt opbouwen.',
    effect: 'Grote oefeningen, ook de zware, op 6 tot 10 herhalingen, kleine op 10 tot 15. Tot 5 sets per oefening, standaard 10 per week voor rug, borst en benen.',
  },
  kracht: {
    fits: 'Past bij jou als je sterker wilt worden op de zware lifts.',
    effect: 'De eerste grote oefening op 3 tot 6 herhalingen, de andere grote op 5 tot 8, kleine op 8 tot 12. Tot 5 sets per oefening, standaard 8 per week voor rug, borst en benen.',
  },
  lopen_bergen: {
    fits: 'Past bij jou als je veel loopt en sterk de berg op wilt.',
    effect: 'Benen, kuiten en romp voorop, kuit op 12 tot 20 herhalingen, grote oefeningen op 8 tot 12. Tot 5 sets per oefening. Borst blijft op peil, tenzij je die op Meer zet.',
  },
  fitheid: {
    fits: 'Past bij jou als je kort wilt trainen en overal fit wilt blijven.',
    effect: 'Alles op 8 tot 12 herhalingen. Hoogstens 3 sets per oefening, standaard 6 per week voor rug, borst en benen.',
  },
};
