// Training through a rest week, putting it back, repeating a week and undoing that, as a proposal with Akkoord. It lets
// `weekLoadChange` work out what changes and turns that into the input of `horizonPlan`. When there is nothing to
// choose, it throws an error with the sentence that the card shows too. Nothing is stored here.

import { PlannedSessionsRepo, ProgramsRepo, SessionLogsRepo, SessionTemplatesRepo } from '../core/database';
import type { HorizonChangeInput } from '../planning/horizonPlan';
import { restWeekChange, restWeekState } from '../../engine/week/restWeek';
import { canRepeatWeek, repeatState, repeatWeekChange } from '../../engine/week/repeatWeek';
import { resolveVariantDuration } from '../../engine/planning/substitutions';
import type { WeekLoadContext } from '../../engine/week/weekLoadChange';
import { mondayOfWeek, todayISO } from '../../utils/dates';

export type WeekLoadKind = 'rest' | 'repeat';

const TEXT: Record<WeekLoadKind, Record<'on' | 'off', { title: string; why: string; explanation: string }>> = {
  rest: {
    on: {
      title: 'Doortrainen in de rustweek',
      why: 'Je traint deze week door als een normale opbouwweek.',
      explanation: 'De rustweek wordt een normale opbouwweek, geen tweede zwaarste week. Alleen de trainingen die nog komen veranderen; wat je deed en wat je zelf vastzette blijft zoals het was. Eerst zie je wat er verandert; het gebeurt pas na jouw akkoord.',
    },
    off: {
      title: 'Rustweek terugzetten',
      why: 'De rustweek staat weer op de kalender.',
      explanation: 'De trainingen die nog komen worden weer die van een rustweek, zodat de opbouw van de vorige weken binnenkomt. Wat je deed en wat je zelf vastzette blijft zoals het was. Eerst zie je wat er verandert; het gebeurt pas na jouw akkoord.',
    },
  },
  repeat: {
    on: {
      title: 'Deze week nog een keer',
      why: 'Deze week houdt de belasting van vorige week.',
      explanation: 'Je minuten, hoogtemeters en rugzak blijven op het niveau van vorige week, in plaats van een stap omhoog. De rustweek en de golven daarna blijven staan. Alleen de trainingen die nog komen veranderen; wat je deed en wat je zelf vastzette blijft zoals het was. Het gebeurt pas na jouw akkoord.',
    },
    off: {
      title: 'Herhaling terugzetten',
      why: 'De opbouw loopt weer volgens de kalender.',
      explanation: 'De trainingen die nog komen krijgen weer de belasting van de kalender. Wat je deed en wat je zelf vastzette blijft zoals het was. Eerst zie je wat er verandert; het gebeurt pas na jouw akkoord.',
    },
  },
};

export async function weekLoadInput(kind: WeekLoadKind, weekStart: string, on: boolean): Promise<HorizonChangeInput> {
  const [programs, sessions, logs, templates] = await Promise.all([ProgramsRepo.getAll(), PlannedSessionsRepo.getAll(), SessionLogsRepo.getAll(), SessionTemplatesRepo.getAll()]);
  const program = programs[0];
  if (!program) throw new Error('Er is nog geen programma om aan te passen.');
  const today = todayISO();
  const monday = mondayOfWeek(weekStart);
  if (kind === 'rest') {
    const state = restWeekState(program, monday, logs, today);
    if (!state.isRestWeek) throw new Error('Deze week is geen rustweek.');
    if (on && !state.canSkip) throw new Error(state.reason ?? 'Deze rustweek kun je niet overslaan.');
    if (!on && !state.skipped) throw new Error('Deze rustweek staat al op de kalender.');
  } else {
    if (on && !canRepeatWeek(program, monday)) throw new Error('Deze week kan niet nog een keer.');
    if (!on && !repeatState(program, monday).repeated) throw new Error('Deze week is geen herhaling.');
  }
  const ctx: WeekLoadContext = { sessions, logs, templates, today, minutesOf: (s, t, p) => resolveVariantDuration(t, 'full', s.scheduledDate, p) };
  const change = kind === 'rest' ? restWeekChange(program, monday, on, ctx) : repeatWeekChange(program, monday, on, ctx);
  if (change.state !== 'open') throw new Error(change.sentence);
  const text = TEXT[kind][on ? 'on' : 'off'];
  return {
    ...text,
    trigger: 'week_load_changed',
    program: change.program,
    ...(change.kept.length ? { pinMinutes: change.kept.map((k) => ({ id: k.session.id, minutes: k.minutes })) } : {}),
    notes: [change.sentence, ...change.keptLines],
    lengths: change.lines,
    lengthIds: change.open.map((s) => s.id),
  };
}
