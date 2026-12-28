// What you hear and feel during a guided run. Chosen on the start screen of the run itself, because you notice only while
// running what you need.

import type { CueSound, TurnSide } from '../../../models/turnCue';
import { guideText } from '../../../text/guide';

export type CueKind = 'word' | 'tone' | 'silent';
export type CueMoment = 'late' | 'normal' | 'early';
export const CUE_TONES = ['marimba', 'zachte-klik', 'lage-trom', 'diep-hout', 'warme-bas', 'korte-gong'] as const;
export type CueTone = (typeof CUE_TONES)[number];

export interface CueChoice {
  kind: CueKind;
  tone: CueTone;
  vibrate: boolean;
  moment: CueMoment;
}

const ADVICE: CueChoice = { kind: 'tone', tone: 'marimba', vibrate: true, moment: 'normal' };
// At 10 km/h that is 14, 22 and 33 metres before the turn.
export const LEAD_SEC: Record<CueMoment, number> = { late: 5, normal: 8, early: 12 };

const oneOf = <T extends string>(value: unknown, options: readonly T[], fallback: T): T => (options.includes(value as T) ? (value as T) : fallback);

/** Reads a stored choice; anything unknown becomes the advice. */
export function resolveCueChoice(raw: unknown): CueChoice {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<Record<keyof CueChoice, unknown>>;
  const kind = oneOf(r.kind, ['word', 'tone', 'silent'] as const, ADVICE.kind);
  return {
    kind,
    tone: oneOf(r.tone, CUE_TONES, ADVICE.tone),
    // Without sound the vibration is the only sign left.
    vibrate: kind === 'silent' ? true : typeof r.vibrate === 'boolean' ? r.vibrate : ADVICE.vibrate,
    moment: oneOf(r.moment, ['late', 'normal', 'early'] as const, ADVICE.moment),
  };
}

/** Only what a stored choice says right; undefined when it is no choice at all. */
export function knownCueChoice(raw: unknown): Partial<CueChoice> | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined;
  const right = resolveCueChoice(raw);
  return Object.fromEntries(Object.entries(raw).filter(([key, value]) => right[key as keyof CueChoice] === value));
}

export const CUE_SOUNDS: readonly CueSound[] = ['left', 'right', 'left-left', 'left-right', 'right-left', 'right-right', 'roundLeft', 'roundRight', 'roundStraight', 'exitLeft', 'exitRight', 'around', 'off', 'wrongWay', 'on', 'lost', 'end', 'stop'];

/** The words, on the screen and in your ear. */
export const cueLabels = (): Record<CueSound, string> => guideText.cues;

/** The side of the first turn: that ear hears it. */
export const cueSide = (key: CueSound): TurnSide | undefined => (/^left|Left$/.test(key) ? 'left' : /^right|Right$/.test(key) ? 'right' : undefined);

/** Straight across a roundabout has a word and no tone: without a voice silence already means that. */
export const onlySpoken = (key: CueSound): boolean => key === 'roundStraight';

/** The tone of a roundabout is that of the side; the wrong way round sounds as turning round. */
export const toneOf = (key: CueSound): CueSound => (/Left$/.test(key) ? 'left' : /Right$/.test(key) ? 'right' : key === 'wrongWay' ? 'around' : key);

/** Silence means straight on, so a cue without its sound would send you wrong. */
export const soundsMissing = (choice: CueChoice, sounds: Partial<Record<CueSound, { wav?: string }>>): boolean => choice.kind !== 'silent' && CUE_SOUNDS.some((key) => !onlySpoken(key) && !sounds[key]?.wav);
