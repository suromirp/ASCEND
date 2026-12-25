import type { DaySky } from '../../engine/weather/dayWeather';
import type { IconName } from '../core/icons';

export const SKY_ICON: Record<DaySky, IconName> = {
  zon: 'weerZon',
  halfbewolkt: 'weerHalf',
  bewolkt: 'weerBewolkt',
  mist: 'weerMist',
  regen: 'weerRegen',
  sneeuw: 'weerSneeuw',
  onweer: 'weerOnweer',
};
