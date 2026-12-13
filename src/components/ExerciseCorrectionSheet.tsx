// ASCEND: "Dit was eigenlijk" op een krachtlog (I-235, engine/exerciseCorrection.ts,
// docs/beslissingen/2026-12-01-dit-was-eigenlijk.md). Eerst welke oefening, dan wat het echt was: dezelfde
// beweging bovenaan, de rest via zoeken. Het log zelf verandert niet; de correctie ligt erover en Terugzetten
// haalt precies die weer weg. Schrijven heeft een grens in tijd en een zichtbare uitkomst.

import { useMemo, useState } from 'react';
import { EXERCISES } from '../data/exercises';
import { correctionChoices, effectiveStrengthData, shownCorrections, staleCorrections } from '../engine/exerciseCorrection';
import { normalizeExerciseName } from '../engine/exerciseMatch';
import type { Exercise } from '../models/exercise';
import type { SessionLog } from '../models/training';
import { useAppData } from '../state/AppDataContext';
import { correctExerciseNow, undoExerciseCorrectionNow } from '../storage/exerciseCorrection';
import { TimeoutError, withTimeout } from '../utils/withTimeout';
import { capList, moreLine } from '../utils/listCap';
import { Sheet } from './settings/Sheet';
import { SheetRow, SheetRows } from './SheetRows';
import { TextButton } from './TextButton';
import { Eyebrow } from './ui';

const WRITE_MS = 15_000;
const MAX_FOUND = 30;
const SORTED = [...EXERCISES].sort((a, b) => a.name.localeCompare(b.name, 'nl'));

const matches = (e: Exercise, q: string): boolean => normalizeExerciseName(e.name).includes(q) || e.aliases.some((a) => normalizeExerciseName(a).includes(q));

export function ExerciseCorrectionSheet({ log, onClose }: { log: SessionLog; onClose: () => void }) {
  const { refresh } = useAppData();
  const raw = log.strengthData ?? [];
  const effective = effectiveStrengthData(log) ?? [];
  const shown = shownCorrections(log);
  const stale = staleCorrections(log);
  const corrected = new Map(shown.map((s) => [s.correction.entryIndex, s]));
  const [picked, setPicked] = useState<number | null>(raw.length === 1 && stale.length === 0 ? 0 : null);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const entry = picked !== null ? raw[picked] : undefined;
  const choices = useMemo(() => (entry ? correctionChoices(entry.exerciseId, SORTED) : { family: [], rest: [] }), [entry]);
  const q = normalizeExerciseName(query.trim());
  const family = q ? choices.family.filter((e) => matches(e, q)) : choices.family;
  const foundAll = q ? choices.rest.filter((e) => matches(e, q)) : [];
  const { shown: found, more: foundMore } = capList(foundAll, MAX_FOUND);
  const nowId = picked !== null ? effective[picked]?.exerciseId : undefined;

  async function run(work: () => Promise<unknown>, okText: (r: unknown) => string | null, failText: string) {
    if (busy) return;
    setBusy(true);
    setNote(null);
    try {
      const r = await withTimeout(work(), WRITE_MS);
      setNote(okText(r));
      refresh();
    } catch (err) {
      setNote(err instanceof TimeoutError ? 'Dit duurt langer dan verwacht. Kijk zo of de oefening klopt. Zo niet, probeer het nog eens.' : failText);
    } finally {
      setBusy(false);
    }
  }

  function choose(e: Exercise) {
    if (picked === null || !entry) return;
    const index = picked;
    void run(
      () => correctExerciseNow(log.id, index, entry.exerciseId, e.id, new Date().toISOString()),
      (r) => (r ? `Aangepast naar ${e.name}. Forge rekent de volgende gewichten hiermee.` : 'Niet aangepast: deze oefening is intussen veranderd. Kijk opnieuw.'),
      'Aanpassen lukte niet. Er is niets veranderd. Probeer het zo nog eens.',
    );
    setQuery('');
    if (raw.length > 1) setPicked(null);
  }

  return (
    <Sheet eyebrow="Dit was eigenlijk" title={entry ? (effective[picked!]?.exerciseName ?? entry.exerciseName) : 'Welke oefening?'} line={entry ? 'Kies wat je echt deed. Je sets blijven zoals ze zijn.' : 'Je sets blijven zoals ze zijn; alleen de oefening verandert.'} onClose={onClose}>
      <div className="flex flex-col gap-3 pb-4">
        {note && <p className="text-sm" role="status" style={{ color: 'var(--color-ink)' }}>{note}</p>}

        {!entry && stale.length > 0 && (
          <SheetRows label="Aanpassingen die niet meer gelden">
            {stale.map((c) => (
              <div key={`${c.correction.entryIndex}-${c.correction.at}`} className="flex items-center justify-between gap-3 px-4 py-2">
                <span className="min-w-0 text-sm" style={{ color: 'var(--color-ink)' }}>
                  {c.wasName} naar {c.nowName}
                  <span className="block text-xs" style={{ color: 'var(--color-ink-dim)' }}>Geldt niet meer: het log is intussen veranderd.</span>
                </span>
                <TextButton disabled={busy} aria-label={`Terugzetten, ${c.wasName} naar ${c.nowName}`} onClick={() => {
                  void run(() => undoExerciseCorrectionNow(log.id, c.correction.entryIndex, c.correction.at), (r) => (r ? 'Weggehaald. Het log staat zoals het was.' : 'Niets terug te zetten. Het log staat al zo.'), 'Terugzetten lukte niet. Er is niets veranderd. Probeer het zo nog eens.');
                }}>Terugzetten</TextButton>
              </div>
            ))}
          </SheetRows>
        )}

        {!entry && (
          <SheetRows label="Oefeningen in deze training">
            {effective.map((e, i) => {
              const c = corrected.get(i);
              return <SheetRow key={i} title={e.exerciseName} sub={c ? `Was ${c.wasName}` : `${e.sets.length} ${e.sets.length === 1 ? 'set' : 'sets'}`} onClick={() => setPicked(i)} />;
            })}
          </SheetRows>
        )}

        {entry && picked !== null && (
          <>
            {corrected.get(picked) && (
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0 text-xs" style={{ color: 'var(--color-ink-dim)' }}>In het log stond {corrected.get(picked)!.wasName}.</span>
                <TextButton disabled={busy} onClick={() => {
                  const c = corrected.get(picked)!;
                  void run(() => undoExerciseCorrectionNow(log.id, picked, c.correction.at), (r) => (r ? `Teruggezet naar ${c.wasName}.` : 'Niets terug te zetten. Het log staat al zo.'), 'Terugzetten lukte niet. Er is niets veranderd. Probeer het zo nog eens.');
                }}>Terugzetten</TextButton>
              </div>
            )}
            <label htmlFor="dit-was-zoek" className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>Zoek een oefening</label>
            <input
              id="dit-was-zoek"
              type="search"
              value={query}
              maxLength={40}
              autoComplete="off"
              onChange={(e) => setQuery(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border px-3 text-base"
              style={{ background: 'var(--color-charcoal)', borderColor: 'var(--color-control-border)', color: 'var(--color-ink)' }}
            />
            {family.length > 0 && (
              <>
                <Eyebrow>Zelfde beweging</Eyebrow>
                <SheetRows label="Zelfde beweging">
                  {family.map((e) => <SheetRow key={e.id} title={e.name} sub={e.id === nowId ? 'Staat er nu' : undefined} onClick={() => choose(e)} />)}
                </SheetRows>
              </>
            )}
            {found.length > 0 && (
              <>
                <Eyebrow>Andere oefeningen</Eyebrow>
                <SheetRows label="Andere oefeningen">
                  {found.map((e) => <SheetRow key={e.id} title={e.name} sub={e.id === nowId ? 'Staat er nu' : undefined} onClick={() => choose(e)} />)}
                </SheetRows>
                {foundMore > 0 && <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{moreLine(foundMore, 'oefeningen')}. Typ meer letters om te zoeken.</p>}
              </>
            )}
            {q && family.length === 0 && found.length === 0 && <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>Niets gevonden.</p>}
            {raw.length > 1 && (
              <div className="flex">
                <TextButton tone="dim" onClick={() => { setPicked(null); setQuery(''); }}>Andere oefening kiezen</TextButton>
              </div>
            )}
          </>
        )}
      </div>
    </Sheet>
  );
}
