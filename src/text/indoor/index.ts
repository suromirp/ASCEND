import { pick } from '../language';
import { nl } from './nl';

export const indoorText = pick('indoor', nl);
/** The word of the plan in the language of the app. */
export const indoorWord = (dutch: string): string => indoorText.words[dutch] ?? dutch;
