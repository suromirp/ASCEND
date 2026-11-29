// ASCEND: the stored MacroFactor file and naming choices, read together with
// the plan and logs into what the card and the screen show.

import { useEffect, useMemo, useState } from 'react';
import { useAppData } from './AppDataContext';
import { getLoose, getMacroFactorState, getMapping, onMacroFactorChange, type MacroFactorState } from '../storage/macrofactor';
import { planMacroFactor, type MacroFactorPlan, type NameMapping } from '../engine/macrofactorLink';
import { allProfiles } from '../engine/machineWeights';
import { groupRows, linkRows, suggestAll, type LinkRow } from '../engine/macrofactorNames';

export interface MacroFactorView {
  loaded: boolean;
  state: MacroFactorState;
  mapping: NameMapping;
  // Name keys linked as a loose strength training.
  loose: string[];
  plan: MacroFactorPlan;
  // One line per unique name that still has a workout to handle, with the
  // suggestion for a name that is not linked yet.
  rows: LinkRow[];
}

const EMPTY: MacroFactorState = { workouts: [], dismissed: [], leads: true };

export function useMacroFactor(): MacroFactorView {
  const { plannedSessions, templates, sessionLogs, program, settings } = useAppData();
  const [state, setState] = useState<MacroFactorState | null>(null);
  const [mapping, setMapping] = useState<NameMapping | null>(null);
  const [loose, setLoose] = useState<string[] | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () =>
      void Promise.all([getMacroFactorState(), getMapping(), getLoose()])
        .then(([s, m, l]) => {
          if (!alive) return;
          setState(s);
          setMapping(m);
          setLoose(l);
        })
        .catch(() => undefined);
    load();
    const stop = onMacroFactorChange(load);
    return () => {
      alive = false;
      stop();
    };
  }, []);

  const plan = useMemo(
    () => (state && mapping ? planMacroFactor(state.workouts, mapping, state.dismissed, plannedSessions, templates, sessionLogs, state.leads, loose ?? [], undefined, allProfiles(settings.strengthModel)) : { proposals: [], alreadyDone: 0 }),
    [state, mapping, loose, plannedSessions, templates, sessionLogs, settings.strengthModel],
  );
  const rows = useMemo(() => {
    if (!state || !mapping) return [];
    const suggestions = suggestAll(state.workouts, plannedSessions, sessionLogs, templates, program?.startDate);
    return groupRows(linkRows(state.workouts, mapping, state.dismissed, sessionLogs, templates, suggestions, loose ?? []), templates);
  }, [state, mapping, loose, plannedSessions, templates, sessionLogs, program]);
  return { loaded: !!state && !!mapping, state: state ?? EMPTY, mapping: mapping ?? {}, loose: loose ?? [], plan, rows };
}

// Of MacroFactor gekoppeld is: er is een export ingelezen (readAt), zoals de rij Koppelingen het zegt
// (engine/settingsSummary.ts). Licht: alleen de stand, geen plan. Tot het gelezen is: niet gekoppeld, zodat
// een tekst over MacroFactor nooit verschijnt en weer verdwijnt bij wie hem niet gebruikt (profielen 14
// november, punt I). Ontkoppelen (storage/macrofactor.ts#clearMacroFactorWorkouts) wist readAt.
// De laatst gelezen stand blijft in het geheugen: een tweede scherm of een terugkeer naar Vandaag begint
// meteen goed, zodat de chip alleen bij de eerste opening na de start kan verschijnen.
let lastLinked = false;

// Gekoppeld: er is een export ingelezen én MacroFactor is leidend voor kracht (I-158: zonder leidend
// komt de zwaarte niet uit MacroFactor, dus zegt geen scherm dat het zo is). Los van de hook, zodat een test het kan lezen.
// Sinds I-212 (MacroFactor Workouts eruit) lees je geen krachttrainingen meer in; Forge houdt ze bij. Dus is
// MacroFactor nooit meer de bron van de zwaarte, ook niet met een oude export op de telefoon (die blijft staan).
export async function readMacroFactorLinked(): Promise<boolean> {
  lastLinked = false;
  return lastLinked;
}

export function useMacroFactorLinked(): boolean {
  const [linked, setLinked] = useState(lastLinked);
  useEffect(() => {
    let alive = true;
    const load = () =>
      void readMacroFactorLinked()
        .then((on) => { if (alive) setLinked(on); })
        .catch(() => undefined);
    load();
    const stop = onMacroFactorChange(load);
    return () => {
      alive = false;
      stop();
    };
  }, []);
  return linked;
}
