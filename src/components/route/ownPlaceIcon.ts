import type { IconName } from '../core/icons';
import { isWork } from '../../engine/route/startSpot';

/** The picture of a place of your own: where you work has one, the rest a flag. */
export const ownPlaceIcon = (name: string): IconName => (isWork(name) ? 'werk' : 'vlag');
