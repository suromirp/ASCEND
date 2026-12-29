import { reducedMotion } from '../../../../utils/motion';

/** Rustig and Uit go straight to the end, as a phone that asks for less motion does. */
export const standsStill = () => reducedMotion() || ['calm', 'off'].includes(document.documentElement.dataset.motion ?? '');
