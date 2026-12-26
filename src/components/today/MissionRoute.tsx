// "Route voorstellen" on Vandaag, for a walk that has no Briefing: the same screen where you choose a route before the
// start, with its own search, and "Alle opties" behind it.

import { useState } from 'react';
import type { SessionTemplate } from '../../models/training';
import { RouteStartScreen } from '../route/start/RouteStartScreen';
import { useRouteSearch } from '../route/search/useRouteSearch';
import { BigRouteSheet } from './briefing/BigRouteSheet';

export function MissionRoute({ template, date, sessionId, modalityKey, onClose }: { template: SessionTemplate; date: string; sessionId?: string; modalityKey?: string; onClose: () => void }) {
  const model = useRouteSearch({ template, date, sessionId, modalityKey });
  const [all, setAll] = useState(false);
  // Back from "Alle opties" the screen stands there, it does not grow again.
  const [again, setAgain] = useState(false);
  const advice = { line: undefined, covered: false, onAnother: () => undefined };
  const stay = () => undefined;
  return all
    ? <BigRouteSheet template={template} model={model} date={date} onClose={() => setAll(false)} onDecline={stay} />
    : <RouteStartScreen template={template} model={model} date={date} again={again} onClose={onClose} onDecline={stay} advice={advice} allOptions={() => { setAgain(true); setAll(true); }} />;
}
