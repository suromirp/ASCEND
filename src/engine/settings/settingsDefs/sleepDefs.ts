// Two weeks of sleep: the pattern (engine/body/sleepPattern.ts) and the proposal after it (engine/today/adviceSleep.ts).

import type { SettingDef } from './types';
import { coachText } from '../../../text/coach';

const { title, note, keywords } = coachText.settings.sleep;

export const SLEEP_DEFS: SettingDef[] = [
  {
    id: 'slaap-patroon',
    page: 'laat-zien',
    place: { row: true },
    title: 'Slaap als patroon',
    note: 'ASCEND kijkt naar twee weken slaap, niet alleen naar één nacht.',
    keywords: ['slaap', 'nacht', 'slapen', 'patroon', 'twee weken', 'kort', 'horloge', 'je stand', 'weekterugblik', 'herstel'],
    help: true,
    helpKey: 'slaapPatroon',
  },
  { id: 'slaap-voorstel', page: 'laat-zien', place: { row: true }, title, note, keywords, help: true },
];
