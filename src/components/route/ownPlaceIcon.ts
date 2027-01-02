import type { IconName } from '../core/icons';
import { startSpotText } from '../../text/startSpot';

/** The picture of a place of your own: where you work has one, the rest a flag. */
export const ownPlaceIcon = (name: string): IconName => (name.trim().toLocaleLowerCase() === startSpotText.work.toLocaleLowerCase() ? 'werk' : 'vlag');
