// The choices a phone can carry out. A stored value stays as it is: only the list is shorter.

import type { PhoneFacts } from './summary/summaryTypes';

export function offeredOptions<O extends { vibrates?: true }>(options: readonly O[], phone: Pick<PhoneFacts, 'vibrates'>): O[] {
  return options.filter((o) => phone.vibrates || !o.vibrates);
}
