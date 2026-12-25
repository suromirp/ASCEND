// The reasons of "Wat speelde er". Alcohol and cannabis stand between the rest without an icon or colour of their
// own. Heat and a heavy leg day are no chips: the app knows them from the weather and the Logboek and shows them as a
// line in the sheet.

import type { AlcoholAmount, InfluenceReason } from '../models/influence';

export const REASON_LABEL: Record<InfluenceReason, string> = {
  alcohol: 'Alcohol',
  wiet: 'Wiet',
  ziek: 'Ziek',
  kort_geslapen: 'Kort geslapen',
  laat_gegeten: 'Laat gegeten',
  cafeine: 'Cafeïne',
  stress: 'Stress',
  warm: 'Warm',
  zware_beendag: 'Zware beendag',
  anders: 'Iets anders',
};

/** In this order on the screen. */
export const REASON_CHIPS: InfluenceReason[] = ['alcohol', 'wiet', 'ziek', 'kort_geslapen', 'laat_gegeten', 'cafeine', 'stress', 'anders'];

export const AMOUNT_LABEL: Record<AlcoholAmount, string> = {
  weinig: '1 à 2',
  matig: '3 tot 5',
  veel: '6 of meer',
};

export const AMOUNTS: AlcoholAmount[] = ['weinig', 'matig', 'veel'];

export const MAX_LABEL_LENGTH = 40;
