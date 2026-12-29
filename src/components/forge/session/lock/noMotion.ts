import { reducedMotion } from '../../../../utils/motion';

/** With "Rustig" and "Uit" it goes straight to the end, as a phone that asks for less motion does. */
export const noMotion = () => reducedMotion() || ['calm', 'off'].includes(document.documentElement.dataset.motion ?? '');
