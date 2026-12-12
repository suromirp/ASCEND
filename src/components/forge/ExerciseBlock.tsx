// Een oefening in het workoutscherm van Forge: de kop, de tabel met sets en de regels eronder.

import { memo, useMemo, useState } from 'react';
import { ExerciseArtButton } from '../ExerciseArtButton';
import { QUICK_RIR, QUICK_RIR_HINT, quickRirLabel, raiseOpen } from '../../engine/forgeReckon';
import { barNote } from '../../engine/barCheck';
import { canRemoveRow, droppedCount, droppedLine, isOwnRow, reasonWithOwnCount } from '../../engine/forgeRows';
import { isCalibrationRow } from '../../engine/calibration';
import { startAdvice } from '../../engine/forgeStartAdvice';
import { SwipeRow } from './SwipeRow';
import {
  exerciseComplete,
  exerciseSummary,
  plateShortText,
  plateSideText,
  type FieldName,
  type FieldRef,
} from '../../engine/forgeInput';
import {
  exerciseOf,
  formatClock,
  plateSteps,
  previousFor,
  overFace,
  previousText,
  repsText,
  targetParts,
  usesPlates,
  type PlateStep,
  type WorkoutExercise,
  type WorkoutRow,
} from '../../engine/forgeWorkout';
import type { GymProfile } from '../../engine/strengthSettings';
import type { Exercise } from '../../models/exercise';
import { stepFor } from '../../engine/strengthWeights';
import { formatNumberNL } from '../../utils/number';
import { Icon } from '../icons';
import { TextButton } from '../TextButton';
import { BodyLoadChip } from './BodyLoad';
import { addOnText } from '../../engine/machineWeights';
import { SPOTTER_SIGN } from '../../engine/spotter';
import { LongPressRow, RirBubble, TickBox, ValueCell } from './parts';
import { InfoButton, Segmented } from '../ui';
import { forgeLabels, type ForgeWords } from '../../engine/forgeWords';
import { prescriptionLine } from './forgeWorkoutHelpers';
import { ForgeReadSheet } from './ForgeReadSheet';
import { addedKgOf, BAND_LABEL, bandOf, countsForLine, type LadderLines } from '../../engine/forgeLadder';
import { SET_BANDS, type SetBand } from '../../models/training';
import type { BlockActions } from './forgeWorkoutHelpers';
import { mutedWarmup, warmAlreadyLine } from '../../engine/warmupLater';

export const ExerciseBlock = memo(function ExerciseBlock({
  ex,
  role,
  startAdviceOn = false,
  first,
  paged = false,
  readOnly,
  column = 'target',
  note,
  active,
  field,
  selected,
  folded,
  profile,
  showPlates,
  lighterText,
  heavierText,
  raisedView,
  fellBackText,
  noFitText,
  heavyTip,
  rirAsValue,
  words = 'plain',
  warmName,
  swipeOn,
  undoText,
  quickRirRow,
  poundText,
  capText,
  standLine,
  ladderLines,
  ladderHint,
  painHint,
  calibrationLine,
  canStep = false,
  bandOn = false,
  cleanRow,
  bodyLoad,
  act,
}: {
  ex: WorkoutExercise;
  // De rol in de training (Kern, Bijwerk, Extra; engine/forgeTimeCap.ts#roleLabel), vooraan in de regel onder de naam.
  role?: string;
  // Het startadvies (engine/forgeStartAdvice.ts) staat hier; de ouder zet het één keer per soort.
  startAdviceOn?: boolean;
  first: boolean;
  // Een oefening per scherm: elke oefening is een kaart, niet alleen die aan de beurt.
  paged?: boolean;
  readOnly: boolean;
  // De tweede kolom van de tabel: het plan (Plan of Voorschrift), of wat je vorige keer deed. Geldt binnen de training.
  column?: 'target' | 'previous';
  note?: string;
  // De set die nu aan de beurt is, en het veld dat in het paneel open staat.
  active?: string;
  field: FieldRef | null;
  selected: boolean;
  folded: boolean;
  profile: GymProfile;
  showPlates: boolean;
  // Het voorstel om de volgende sets lichter te maken, als er een is.
  lighterText?: string;
  // Het voorstel om de volgende sets zwaarder te maken (I-384), als er een is.
  heavierText?: string;
  // Zelf zetten (I-398): wat Forge zelf zwaarder zette. `from` is per set het oude gewicht (doorgestreept), `reason`
  // de reden als je op de markering tikte, `undo` of Ongedaan maken nog iets kan.
  raisedView?: { from: Record<string, number>; reason?: string; undo: boolean };
  // De korte melding nadat een zwaardere set de onderkant niet haalde en de rest terugging.
  fellBackText?: string;
  // De vraag of je de gewichten van dit toestel invult, als geen gewicht past.
  noFitText?: string;
  // Na het invullen nog steeds te zwaar: één stille regel, zonder knoppen.
  heavyTip?: string;
  // "RIR vooraf invullen: Met het doel": het doel staat er als waarde, niet als hint.
  rirAsValue: boolean;
  // De woorden in Forge (instelling Woorden in Forge): Plan en Over, of Voorschrift en RIR.
  words?: ForgeWords;
  // De oefening die deze opwarmset al deed, zoals hij echt gedaan is (engine/warmupLater.ts#warmSourceNow): dan
  // gedempt met de zin. Na een ruil op hetzelfde patroon de nieuwe naam.
  warmName?: string;
  swipeOn: boolean;
  // "Set 3 verwijderd" zolang je het nog ongedaan kunt maken.
  undoText?: string;
  // De set waarna Forge vraagt hoeveel je over had ("Hoeveel over?"), als er een is.
  quickRirRow?: string;
  // Het voorstel om dit toestel als ponden op te slaan (engine/poundStack.ts), als er een is.
  poundText?: string;
  // "1 set weg door je tijdsgrens", zolang er door de grens sets van deze oefening ontbreken (engine/forgeTimeCap.ts).
  capText?: string;
  // De regel over de standen van dit toestel: een nieuwe stand (met Terugdraaien), de eerste keer, of een mislukte schrijfactie.
  standLine?: { kind: 'learned' | 'first' | 'failed'; text: string };
  // Calisthenics (docs/beslissingen/2026-11-09-calisthenics-forge-rij.md), alleen met Stappen bij calisthenics:
  // de drie regels bij een oefening op een ladder, de stille regel met het voorstel van de ladder, of de tik naar
  // een lichtere of zwaardere stap kan (dezelfde regel als Ruilen), en of de keuze van de band er staat.
  ladderLines?: LadderLines;
  ladderHint?: string;
  // Een open klacht op een plek die deze oefening belast (engine/painForge.ts): één regel, met Ruilen.
  painHint?: { text: string; serious: boolean };
  // IJkset Automatisch erbij (engine/calibration.ts#CALIBRATION_AUTO_LINE): één regel boven de sets.
  calibrationLine?: string;
  canStep?: boolean;
  bandOn?: boolean;
  // De set waarna Forge vraagt of het netjes ging ("Ging het netjes?"), als er een is.
  cleanRow?: string;
  // Eigen gewicht (engine/bodyLoad.ts): het bolletje "84,2 kg · 50%"; een tik opent het blad.
  bodyLoad?: string;
  act: BlockActions;
}) {
  const reasonText = reasonWithOwnCount(ex) ?? '';
  const labels = forgeLabels(words);
  const [readOpen, setReadOpen] = useState(false);
  // Forge rekent mee zette het gewicht een stap omhoog: de regel en Terugzetten, zolang een open set het nog heeft.
  const raiseLine = !readOnly && ex.raise && raiseOpen(ex) ? ex.raise.line : undefined;
  const plates = useMemo(() => (usesPlates(exerciseOf(ex)) ? plateSteps(ex, profile) : undefined), [ex, profile]);
  const exercise = exerciseOf(ex);
  const assisted = exercise?.resistance === 'assisted_bodyweight';
  // Een stap met extra gewicht: het gewone gewichtsveld is het extra gewicht.
  const added = addedKgOf(exercise) !== undefined;
  const complete = !readOnly && exerciseComplete(ex);
  // Opwarmset later (engine/warmupLater.ts): de zin staat onder de laatste gedempte opwarmset, zolang die open staat.
  const warmNow = warmName !== undefined;
  const warmLineRow = !readOnly && warmName ? ex.rows.filter((r) => mutedWarmup(r, warmNow)).at(-1)?.id : undefined;
  // De tweede kolom is het plan per set, of met een tik op de kop wat je vorige keer deed
  // (docs/beslissingen/2026-11-29-forge-voorschrift-in-de-rij.md). De zin van het voorschrift blijft voor de schermlezer.
  const showPrevious = column === 'previous';
  const planLine = readOnly ? undefined : prescriptionLine(ex);
  const planId = `${ex.slot}-voorschrift`;
  // Het icoon Waarom zo staat alleen als er een reden is, en niet in een samengeklapte oefening.
  const hasReason = !readOnly && !!reasonText && !(complete && folded);
  // Zonder spotter: het teken staat hoogstens één keer bij de oefening, bij de eerste open set waar Forge
  // de reserve ophoogde. Vul je zelf 0 in, dan verdwijnt het teken: jij besliste.
  const spotterRowId = ex.rows.find((r) => r.kind === 'work' && r.target.spotter && !r.done && (r.rir ?? r.target.rir ?? 1) >= 1)?.id;
  let workNo = 0;
  const nameText = (
    <span className="flex items-center gap-2">
      {complete && (
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full" style={{ background: 'var(--color-progress)', color: 'var(--color-on-action)' }}>
          <Icon name="vinkje" size={14} />
        </span>
      )}
      {/* De naam in de display-letter (Marcellus, één gewicht), hoogstens twee regels; een lange naam breekt af in plaats van weg te vallen. */}
      <span data-testid="forge-naam" className="min-w-0 break-words font-display text-xl leading-tight" style={{ color: 'var(--color-ink)' }}>{ex.name}</span>
    </span>
  );
  // Eén regel onder de naam: de rol en de rust ("Bijwerk · Rust 2:00"), na een ruil ook voor welke oefening.
  const metaText = (
    <span className="font-sans text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>
      {role && <span data-testid="forge-rol">{role} · </span>}
      {complete && folded ? exerciseSummary(ex) : `Rust ${formatClock(ex.restSec)}`}
      {ex.swappedFrom ? ` · voor ${ex.swappedFrom}` : ''}
    </span>
  );
  const startAdviceLine = startAdviceOn ? startAdvice(ex, exerciseOf(ex)) : undefined;
  const card = paged || active !== undefined;
  return (
    <section
      className={`pb-2 pt-4 ${card ? 'mx-2 mt-2 rounded-2xl border px-3' : `px-4 ${first ? '' : 'mt-2 border-t'}`}`}
      style={{ borderColor: 'var(--color-card-border)', background: card ? 'var(--color-raised)' : undefined }}
      aria-label={ex.name}
      data-slot={ex.slot}
    >
      <div className="flex items-start gap-2">
        {ex.known && <ExerciseArtButton key={ex.exerciseId} exerciseId={ex.exerciseId} name={ex.name} />}
        {complete ? (
          <button type="button" onClick={() => act.fold(ex.slot)} aria-expanded={!folded} aria-label={`${ex.name}, ${folded ? 'uitklappen' : 'inklappen'}`} className="min-h-[44px] min-w-0 flex-1 py-1.5 text-left">
            {nameText}
            <span className="mt-0.5 block">{metaText}</span>
          </button>
        ) : (
          <div className="min-w-0 flex-1 pt-1.5">
            <h2 className="m-0 p-0 font-[inherit]">{nameText}</h2>
            <div className="mt-0.5 flex items-center gap-1.5">
              {metaText}
              {hasReason && <InfoButton label="Waarom zo" onClick={() => act.menu(ex.slot)} />}
              {raisedView && !readOnly && (
                // De kleine mint markering: Forge zette sets zwaarder. Een tik toont de reden; het tikdoel is 44 px.
                <button
                  type="button"
                  onClick={() => act.heavierWhy(ex.slot)}
                  aria-expanded={!!raisedView.reason}
                  aria-label={`Zwaarder gezet door Forge, ${raisedView.reason ? 'reden verbergen' : 'tik voor de reden'}`}
                  data-testid="forge-zwaarder-markering"
                  className="relative flex h-5 items-center rounded-full px-1.5 before:absolute before:-inset-x-3 before:-inset-y-3 before:content-['']"
                  style={{ background: 'var(--color-action-soft)', color: 'var(--color-action)' }}
                >
                  <Icon name="omhoog" size={14} />
                </button>
              )}
            </div>
          </div>
        )}
        <button type="button" data-sheet-from onClick={() => act.menu(ex.slot)} aria-label={`Menu van ${ex.name}`} className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center" style={{ color: 'var(--color-ink-dim)' }}>
          <Icon name="meer" size={22} />
        </button>
      </div>
      <div className="forge-fold" data-folded={folded} inert={folded}>
        <div>
          {bodyLoad && <BodyLoadChip text={bodyLoad} name={ex.name} onOpen={() => act.bodyLoad(ex.slot)} />}
          {ladderLines && (
            <div className="mt-1" data-testid="forge-ladder">
              <p className="font-sans text-xs leading-snug tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{ladderLines.step}</p>
              <p className="font-sans text-xs leading-snug tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{ladderLines.test}</p>
              <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{ladderLines.explain}</p>
              {!readOnly && canStep && (ladderLines.lighter || ladderLines.harder) && (
                <div className="-mb-1 flex flex-wrap gap-x-4">
                  {ladderLines.lighter && (
                    <TextButton className="shrink-0 whitespace-nowrap" onClick={() => act.step(ex.slot, ladderLines.lighter!.exerciseId)} aria-label={`Stap lichter, naar ${ladderLines.lighter.name}`}>Stap lichter</TextButton>
                  )}
                  {ladderLines.harder && (
                    <TextButton className="shrink-0 whitespace-nowrap" onClick={() => act.step(ex.slot, ladderLines.harder!.exerciseId)} aria-label={`Stap zwaarder, naar ${ladderLines.harder.name}`}>Stap zwaarder</TextButton>
                  )}
                </div>
              )}
              {!readOnly && bandOn && exercise?.assist === 'band' && (
                <div className="mt-2">
                  <Segmented<SetBand | 'geen'>
                    tall
                    label="Band"
                    value={bandOf(ex) ?? 'geen'}
                    options={[{ value: 'geen', label: 'Geen', aria: 'Band: geen' }, ...SET_BANDS.map((b) => ({ value: b, label: BAND_LABEL[b], aria: `Band: ${BAND_LABEL[b].toLowerCase()}` }))]}
                    onChange={(v) => act.band(ex.slot, v === 'geen' ? null : v)}
                  />
                </div>
              )}
              {ladderHint && (
                <p className="mt-1.5 border-l-2 pl-2 text-xs leading-snug" style={{ borderColor: 'var(--color-sage)', color: 'var(--color-ink-dim)' }}>{ladderHint}</p>
              )}
            </div>
          )}
          {painHint && (
            // Ernstig is duidelijker dan Matig, in dezelfde amber (I-275): een dikkere streep, een tint en vette tekst.
            <div
              className={`mt-1.5 flex items-center gap-2 pl-2 ${painHint.serious ? 'rounded-sm border-l-4 py-1' : 'border-l-2'}`}
              style={{ borderColor: 'var(--color-warning)', ...(painHint.serious ? { background: 'color-mix(in srgb, var(--color-warning) 14%, transparent)' } : {}) }}
              data-testid="forge-klachthint"
              data-ernstig={painHint.serious ? 'ja' : undefined}
            >
              <p className={`min-w-0 flex-1 text-xs leading-snug ${painHint.serious ? 'font-semibold' : ''}`} style={{ color: 'var(--color-ink)' }}>{painHint.text}</p>
              <TextButton tone="dim" onClick={() => act.swapSheet(ex.slot)} size="xs" className="shrink-0" aria-label={`Ruilen, ${ex.name}`}>Ruilen</TextButton>
            </div>
          )}
          {calibrationLine && (
            <p className="mt-1.5 text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }} data-testid="forge-ijkset-regel">{calibrationLine}</p>
          )}
          {ex.gymLine && (
            // Een toestel in een andere sportschool (I-383, engine/gymDevice.ts): waar de schatting vandaan komt en de meetset.
            <p className="mt-1.5 border-l-2 pl-2 text-xs leading-snug" style={{ borderColor: 'var(--color-status)', color: 'var(--color-ink-dim)' }} data-testid="forge-sportschool-regel">{ex.gymLine}</p>
          )}
          {note && (
            <p className="mt-1.5 flex items-start gap-1.5 text-xs leading-snug" style={{ color: 'var(--color-ink)' }}>
              <span className="mt-px shrink-0" style={{ color: 'var(--color-action)' }}><Icon name="notitie" size={14} /></span>
              <span>{note}</span>
            </p>
          )}
          {raiseLine && (
            <div className="mt-1.5 flex items-center gap-2 border-l-2 pl-2" style={{ borderColor: 'var(--color-sage)' }}>
              <p className="min-w-0 flex-1 text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{raiseLine}</p>
              <TextButton onClick={() => act.unraise(ex.slot)} size="xs" className="shrink-0" aria-label={`Terugzetten, ${ex.name} zonder de stap omhoog`}>Terugzetten</TextButton>
            </div>
          )}
          {ex.notice && (
            <p role="note" className="mt-1.5 border-l-2 pl-2 text-xs leading-snug" style={{ borderColor: 'var(--color-warning)', color: 'var(--color-ink-dim)' }} data-testid="forge-waarschuwing">{ex.notice}</p>
          )}
          {!readOnly && startAdviceLine && (
            <p className="mt-1.5 text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }} data-testid="forge-startadvies">{startAdviceLine}</p>
          )}

          {lighterText && !readOnly && (
            <div className="mt-2 flex flex-col gap-0.5 rounded-xl border px-3 py-2" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-surface)' }} role="group" aria-label="Voorstel voor de volgende sets">
              <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{lighterText}</p>
              <div className="-mb-1 flex gap-4">
                <TextButton onClick={() => act.lighter(ex.slot)}>Lichter</TextButton>
                <TextButton tone="dim" onClick={() => act.keep(ex.slot)}>Liever niet</TextButton>
              </div>
            </div>
          )}

          {heavierText && !readOnly && (
            <div className="mt-2 flex flex-col gap-0.5 rounded-xl border px-3 py-2" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-surface)' }} role="group" aria-label="Voorstel voor de volgende sets" data-testid="forge-zwaarder">
              <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{heavierText}</p>
              <div className="-mb-1 flex gap-4">
                <TextButton onClick={() => act.heavier(ex.slot)}>Zwaarder</TextButton>
                <TextButton tone="dim" onClick={() => act.keepHeavier(ex.slot)}>Liever niet</TextButton>
              </div>
            </div>
          )}

          {raisedView && !readOnly && (raisedView.reason || raisedView.undo) && (
            // Dicht: alleen Ongedaan maken, links en strak onder de kop (geen lege regel). Open: de reden ervoor.
            <div className="-mb-1 flex items-center gap-2" data-testid="forge-zwaarder-zelf">
              {raisedView.reason && (
                <p role="note" className="min-w-0 flex-1 text-xs leading-snug tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{raisedView.reason}</p>
              )}
              {raisedView.undo && (
                <TextButton tone="dim" size="xs" icon="ongedaan" className="shrink-0" onClick={() => act.undoHeavier(ex.slot)} aria-label={`Ongedaan maken, ${ex.name} terug naar het vorige gewicht`}>Ongedaan maken</TextButton>
              )}
            </div>
          )}

          {fellBackText && !readOnly && (
            <p role="status" className="mt-1.5 border-l-2 pl-2 text-xs leading-snug tabular-nums" style={{ borderColor: 'var(--color-warning)', color: 'var(--color-ink-dim)' }} data-testid="forge-zwaarder-terug">{fellBackText}</p>
          )}

          {heavyTip && !readOnly && !noFitText && (
            <p className="mt-1.5 border-l-2 pl-2 text-xs leading-snug" style={{ borderColor: 'var(--color-card-border)', color: 'var(--color-ink-dim)' }}>{heavyTip}</p>
          )}

          {noFitText && !readOnly && (
            <div className="mt-2 flex flex-col gap-0.5 rounded-xl border px-3 py-2" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-surface)' }} role="group" aria-label="Gewichten van dit toestel">
              <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{noFitText}</p>
              <div className="-mb-1 flex gap-4">
                <TextButton onClick={() => act.fill(ex.slot)}>{noFitText.endsWith('aanpassen?') ? 'Aanpassen' : 'Invullen'}</TextButton>
                <TextButton tone="dim" onClick={() => act.keepFit(ex.slot)}>Liever niet</TextButton>
              </div>
            </div>
          )}

          {standLine && !readOnly && (
            <div className="mt-1.5 flex items-center gap-2 border-l-2 pl-2" style={{ borderColor: 'var(--color-card-border)' }} role={standLine.kind === 'failed' ? 'alert' : 'status'}>
              <p className="min-w-0 flex-1 text-xs leading-snug" style={{ color: standLine.kind === 'failed' ? 'var(--color-danger-text)' : 'var(--color-ink-dim)' }}>{standLine.text}</p>
              {standLine.kind === 'learned' && (
                <TextButton tone="dim" onClick={() => act.standUndo()} size="xs" className="shrink-0" aria-label={`Terugdraaien, ${standLine.text}`}>Terugdraaien</TextButton>
              )}
            </div>
          )}

          {poundText && !readOnly && (
            <div className="mt-2 flex flex-col gap-0.5 rounded-xl border px-3 py-2" style={{ borderColor: 'var(--color-card-border)', background: 'var(--color-surface)' }} role="group" aria-label="Toestel in ponden">
              <p className="font-sans text-sm leading-snug tabular-nums" style={{ color: 'var(--color-ink)' }}>{poundText}</p>
              <div className="-mb-1 flex gap-4">
                <TextButton onClick={() => act.poundSave(ex.slot)}>Opslaan</TextButton>
                <TextButton tone="dim" onClick={() => act.poundKeep(ex.slot)}>Liever niet</TextButton>
              </div>
            </div>
          )}

          {planLine && <p id={planId} className="sr-only">{planLine}</p>}
          <div className="mt-2" role="table" aria-label={`Sets van ${ex.name}`} aria-describedby={planLine ? planId : undefined}>
            <div role="row" className="forge-grid items-end pb-1 text-xs" style={{ color: 'var(--color-ink-dim)' }}>
              <span role="columnheader" className="text-center">Set</span>
              {/* De kop van de tweede kolom is een knop van 44 px hoog (de negatieve marge houdt de kopregel zoals hij was); een tik wisselt tussen het plan en vorige keer. */}
              <button type="button" role="columnheader" onClick={act.column} className="-my-3.5 flex h-11 min-w-0 items-center gap-1 text-left" aria-label={showPrevious ? `Toon ${labels.plan.toLowerCase()}` : 'Toon vorige keer'}>
                {showPrevious ? <><span aria-hidden>Vorige</span><span className="sr-only">Vorige keer</span></> : labels.plan}
                <Icon name="ruilen" size={14} />
              </button>
              {/* Een houding heeft geen kg (behalve met extra gewicht) en geen RIR: de koppen blijven dan leeg. */}
              <span role="columnheader" className="text-center">{assisted ? 'hulp kg' : added ? '+ kg' : ex.hold ? '' : 'kg'}</span>
              <span role="columnheader" className="text-center">{ex.timed || ex.hold ? 'sec' : <><span aria-hidden>{labels.reps}</span><span className="sr-only">{labels.repsSpoken}</span></>}</span>
              <span role="columnheader" className="text-center">{ex.hold ? '' : labels.over}</span>
              {/* Alle sets afvinken staat in het blad Oefening, groep Sets (docs/beslissingen/2026-11-02-forge-herinrichting.md). */}
              <span role="columnheader" className="flex justify-center"><span className="sr-only">Gedaan</span>{!readOnly && <InfoButton label="Zo lees je dit" onClick={() => setReadOpen(true)} />}</span>
            </div>
            {ex.rows.map((row, i) => {
              if (row.kind === 'work') workNo++;
              const label = row.kind === 'warmup' ? 'W' : String(workNo);
              const prev = previousText(previousFor(ex, row), exerciseOf(ex));
              const step = plates?.[i];
              const isActive = !readOnly && active === row.id;
              const own = isOwnRow(row);
              const fieldOn = (name: FieldName) => field?.slot === ex.slot && field.rowId === row.id && field.field === name;
              const barLine = readOnly ? undefined : barNote(ex, row.id, profile);
              return (
                <div key={row.id} data-row-id={row.id}>
                  <SwipeRow label={label} enabled={!readOnly && swipeOn && canRemoveRow(ex, row.id)} onDelete={() => act.remove(ex.slot, row.id)}>
                  <LongPressRow
                    onLong={() => act.rowMenu(ex.slot, row.id)}
                    disabled={readOnly}
                    data-active={isActive}
                    className="forge-grid forge-row items-center rounded-xl py-0.5"
                    style={{
                      background: row.done ? 'color-mix(in srgb, var(--color-progress) 16%, transparent)' : isActive ? 'color-mix(in srgb, var(--color-ink) 5%, transparent)' : 'transparent',
                      opacity: !readOnly && mutedWarmup(row, warmNow) ? 0.55 : row.kind === 'warmup' && !row.done ? 0.78 : 1,
                      transition: 'background-color 0.3s ease, opacity 0.3s ease',
                    }}
                  >
                    <span role="cell" data-swipe-zone className="flex min-h-[44px] items-center justify-center">
                      {/* Het nummer is een knop van 44 bij 44 die het blad Set opent (lang drukken op de rij kan ook); de veeg naar links begint hier ook. */}
                      <button
                        type="button"
                        data-swipe-ok
                        data-sheet-from
                        disabled={readOnly}
                        onClick={() => act.rowMenu(ex.slot, row.id)}
                        aria-label={readOnly ? `Set ${label}` : `Set ${label}, opent het blad Set`}
                        className="-mx-1 flex h-11 w-11 shrink-0 items-center justify-center disabled:cursor-default"
                      >
                      <span
                        className="flex h-7 w-7 items-center justify-center rounded-full font-sans text-xs font-semibold tabular-nums"
                        style={{ background: row.done ? 'var(--color-progress)' : own ? 'transparent' : 'var(--color-surface)', boxShadow: own && !row.done ? 'inset 0 0 0 1.5px var(--color-control-border)' : undefined, color: row.done ? 'var(--color-on-action)' : row.kind === 'warmup' ? 'var(--color-ink-dim)' : 'var(--color-ink)', transition: 'background-color 0.3s ease' }}
                      >
                        {label}
                      </span>
                      </button>
                    </span>
                    <span role="cell" data-swipe-zone className="min-w-0 font-sans text-xs leading-tight tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>
                      {own ? (
                        <span className="flex min-h-[44px] items-center text-sm">{isCalibrationRow(row) ? 'ijkset' : 'eigen set'}</span>
                      ) : row.measure ? (
                        <span className="flex min-h-[44px] items-center text-sm" data-testid="forge-meetset">meetset</span>
                      ) : showPrevious ? (
                        <span className="flex min-h-[44px] items-center">{prev ?? ''}</span>
                      ) : (
                        <PlanCell row={row} exercise={exercise} />
                      )}
                    </span>
                    {readOnly || ex.timed ? (
                      <>
                        <span role="cell" className="text-center font-sans text-sm tabular-nums" style={{ color: 'var(--color-ink)' }}>{ex.timed ? '' : row.target.weightKg !== undefined ? formatNumberNL(row.target.weightKg, 2) : ''}</span>
                        <span role="cell" className="text-center font-sans text-sm tabular-nums" style={{ color: 'var(--color-ink)' }}>{ex.timed ? row.target.timedSec : ex.hold ? row.target.holdSec : readOnly ? repsText(row.target) : row.reps}</span>
                      </>
                    ) : ex.hold ? (
                      <>
                        {/* Een houding: geen kg (geen stap met extra gewicht houdt), de seconden in het cijferblok. */}
                        <span role="cell" />
                        <span role="cell">
                          <ValueCell value={row.seconds} decimals={0} label={`Seconden, set ${label}`} done={row.done} active={fieldOn('seconds')} selected={selected} onOpen={() => act.open(ex.slot, row.id, 'seconds')} />
                        </span>
                      </>
                    ) : (
                      <>
                        <span role="cell">
                          <ValueCell value={assisted && row.weightKg !== undefined ? Math.abs(row.weightKg) : row.weightKg} was={raisedView?.from[row.id] === undefined ? undefined : assisted ? Math.abs(raisedView.from[row.id]) : raisedView.from[row.id]} decimals={2} label={`${assisted ? 'Hulp' : 'Gewicht'}, set ${label}`} done={row.done} active={fieldOn('weightKg')} selected={selected} onOpen={() => act.open(ex.slot, row.id, 'weightKg')} />
                        </span>
                        <span role="cell">
                          <ValueCell value={row.reps} decimals={0} label={`Herhalingen, set ${label}`} done={row.done} active={fieldOn('reps')} selected={selected} onOpen={() => act.open(ex.slot, row.id, 'reps')} />
                        </span>
                      </>
                    )}
                    <span role="cell" className="flex justify-center">
                      {row.kind === 'work' && !ex.timed && !ex.hold && (readOnly ? row.target.rir : row.rir ?? row.target.rir) !== undefined && (
                        <RirBubble
                          rir={(readOnly ? row.target.rir : row.rir ?? row.target.rir)!}
                          // Tot falen staat als F in het rondje zolang de waarde 0 is (engine/forgeWorkout.ts#overFace).
                          face={overFace(row, (readOnly ? row.target.rir : row.rir ?? row.target.rir)!)}
                          // Een RIR die je niet zelf invulde staat gedimd: het is een hint, geen meting. Met "RIR vooraf invullen: Met het doel" staat het doel er als gewone waarde.
                          hint={!readOnly && (row.rir === undefined || (!!row.rirAssumed && !rirAsValue && !tickConfirmed(row, quickRirRow)))}
                          label={
                            !readOnly && tickConfirmed(row, quickRirRow) && !(row.target.failure && row.target.rir === 0)
                              ? `${row.rir} over, het doel, bevestigd met het vinkje, set ${label}, tik om te wijzigen`
                              : row.target.failure && (readOnly ? row.target.rir : row.rir ?? row.target.rir) === 0
                              ? `Tot falen, set ${label}${readOnly ? '' : !(row.rir === undefined || (row.rirAssumed && !rirAsValue)) ? ', tik om te wijzigen' : `, tik om je eigen ${labels.over === 'RIR' ? 'RIR' : 'waarde'} in te vullen`}`
                              : !readOnly && (row.rir === undefined || (row.rirAssumed && !rirAsValue))
                              ? `${labels.plan} ${row.rir ?? row.target.rir} over, set ${label}, tik om je eigen ${labels.over === 'RIR' ? 'RIR' : 'waarde'} in te vullen`
                              : `${row.rir ?? row.target.rir} over, set ${label}${readOnly ? '' : ', tik om te wijzigen'}`
                          }
                          onClick={readOnly ? undefined : () => act.rir(ex.slot, row.id)}
                        />
                      )}
                    </span>
                    <span role="cell" className="flex justify-center">
                      {!readOnly && <TickBox done={row.done} onClick={() => act.tick(ex.slot, row.id)} label={`Set ${label} gedaan`} />}
                    </span>
                  </LongPressRow>
                  </SwipeRow>
                  {row.id === warmLineRow && warmName && (
                    <p role="note" className="ml-10 font-sans text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{warmAlreadyLine(exercise, warmName)}</p>
                  )}
                  {!readOnly && row.kind === 'work' && addOnLine(profile, exercise, row.weightKg ?? row.target.weightKg) && (
                    <p className="ml-10 h-5 font-sans text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{addOnLine(profile, exercise, row.weightKg ?? row.target.weightKg)} kg</p>
                  )}
                  {!readOnly && ladderLines && countsForLine(exercise, { kind: row.kind, weightKg: row.weightKg ?? row.target.weightKg, band: row.band }) && (
                    <p className="ml-10 font-sans text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{countsForLine(exercise, { kind: row.kind, weightKg: row.weightKg ?? row.target.weightKg, band: row.band })}</p>
                  )}
                  {/* De schijven per set alleen met de instelling aan (standaard uit); dat een gewicht niet precies past staat er
                      altijd, zonder lege regel bij de andere sets (docs/beslissingen/2026-11-11-forge-kern-zichtbaar.md). */}
                  {!readOnly && row.kind === 'work' && plates && plates.some(Boolean) && (showPlates || (step !== undefined && step.shortKg > 0)) && (
                    <PlateLine step={step} />
                  )}
                  {barLine && (
                    <p role="note" className="ml-10 mt-0.5 border-l-2 pl-2 font-sans text-xs leading-snug tabular-nums" style={{ borderColor: 'var(--color-warning)', color: 'var(--color-ink-dim)' }}>{barLine}</p>
                  )}
                  {!readOnly && !folded && row.id === quickRirRow && <QuickRir label={label} aim={row.target.rir} onPick={(n) => act.quickRir(ex.slot, row.id, n)} />}
                  {!readOnly && !folded && row.id === cleanRow && <CleanAsk label={label} onPick={(v) => act.clean(ex.slot, row.id, v)} />}
                  {!readOnly && row.id === spotterRowId && (
                    <div className="ml-10 h-5">
                      <button type="button" onClick={act.spotter} aria-label={`${SPOTTER_SIGN}, set ${label}. Tik voor uitleg`} className="relative flex h-5 items-center gap-1.5 text-xs before:absolute before:-inset-x-2 before:-inset-y-3 before:content-['']" style={{ color: 'var(--color-ink-dim)' }}>
                        <Icon name="schild" size={14} />
                        {SPOTTER_SIGN}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {!readOnly && undoText && (
            <p role="status" className="mt-1 flex min-h-[44px] items-center gap-3 text-xs" style={{ color: 'var(--color-ink-dim)' }}>
              <span>{undoText}</span>
              <TextButton onClick={act.undo}>Ongedaan maken</TextButton>
            </p>
          )}
          {!readOnly && !undoText && droppedCount(ex) > 0 && (
            <p className="mt-1 flex min-h-[44px] items-center gap-3 text-xs" style={{ color: 'var(--color-ink-dim)' }}>
              <span>{droppedLine(droppedCount(ex))}</span>
              <TextButton onClick={() => act.restore(ex.slot)}>Terugzetten</TextButton>
            </p>
          )}
          {!readOnly && !ex.timed && capText && (
            <p className="mt-1 flex min-h-[44px] items-center gap-3 text-xs" style={{ color: 'var(--color-ink-dim)' }} data-testid="forge-grens-set">
              <span>{capText}</span>
              <TextButton onClick={() => act.add(ex.slot)}>Terugzetten</TextButton>
            </p>
          )}
          {!readOnly && !ex.timed && (
            <button type="button" onClick={() => act.add(ex.slot)} className="mt-1 flex min-h-[44px] items-center gap-2 text-xs" style={{ color: 'var(--color-ink-dim)' }}>
              <Icon name="plus" size={16} /> Set toevoegen
            </button>
          )}
        </div>
      </div>
      {!readOnly && folded && quickRirRow && (
        <QuickRir label={rowLabel(ex, quickRirRow)} aim={ex.rows.find((r) => r.id === quickRirRow)?.target.rir} onPick={(n) => act.quickRir(ex.slot, quickRirRow, n)} />
      )}
      {!readOnly && folded && cleanRow && (
        <CleanAsk label={rowLabel(ex, cleanRow)} onPick={(v) => act.clean(ex.slot, cleanRow, v)} />
      )}
      {readOpen && <ForgeReadSheet words={words} onClose={() => setReadOpen(false)} />}
    </section>
  );
});

// Het plan van een set: "27,5 kg × 7-9", of "30 kg × 7+" bij tot falen. Breken mag alleen tussen gewicht en
// herhalingen, nooit midden in "7-9" (engine/forgeWorkout.ts#targetParts).
function PlanCell({ row, exercise }: { row: WorkoutRow; exercise?: Exercise }) {
  const { lead, reps } = targetParts(row, exercise);
  return (
    <span className="flex min-h-[44px] items-center">
      <span>
        {lead && <><span className="whitespace-nowrap">{lead}</span>{' '}</>}
        <span className="whitespace-nowrap">{reps}</span>
      </span>
    </span>
  );
}

// Het vinkje bevestigt het doel: een afgevinkte werkset waarvan Forge niets vraagt houdt het doel als RIR (rirAssumed,
// forgeWorkout.ts#fillTicked; de opslag verandert niet) en het balletje staat dan als gewone waarde, niet gedimd.
// Zolang "Hoeveel over?" nog open staat blijft het gedimd: dan is het nog niet bevestigd.
function tickConfirmed(row: WorkoutRow, askedRow?: string): boolean {
  return row.kind === 'work' && row.done && row.rir !== undefined && !!row.rirAssumed && row.id !== askedRow;
}

// Het nummer van een werkset zoals de tabel het toont.
function rowLabel(ex: WorkoutExercise, rowId: string): string {
  const work = ex.rows.filter((r) => r.kind === 'work');
  return String(work.findIndex((r) => r.id === rowId) + 1);
}

// "Hoeveel over?" na het afvinken: 0 tot 5+ in één tik (zelfde keuzes als het blad Hoeveel had je nog over), in de rij en zonder blad. Kies je niets, dan
// blijft het doel staan als aangenomen RIR (docs/beslissingen/2026-11-03-forge-na-de-eerste-vergelijking.md); dat
// doel staat gedempt voorgekozen (docs/beslissingen/2026-11-11-forge-kern-zichtbaar.md).
function QuickRir({ label, aim, onPick }: { label: string; aim?: number; onPick: (n: number) => void }) {
  const aimAt = aim === undefined ? undefined : Math.min(aim, 5);
  return (
    <div className="animate-fade-in flex flex-col gap-1 pb-1 pl-1" role="group" aria-label={`Hoeveel had je over bij set ${label}?`}>
      <span className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>Hoeveel over?</span>
      {/* Zes ronde knoppen van 44 px op één regel, ook op 360 px (I-274): nooit wrappen. */}
      <div className="flex flex-nowrap items-center gap-1">
        {QUICK_RIR.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onPick(n)}
            aria-label={`${quickRirLabel(n)} over, set ${label}${n === aimAt ? ', het doel, staat al' : ''}`}
            className="flex h-11 w-11 items-center justify-center rounded-full border font-sans text-sm font-semibold tabular-nums"
            style={n === aimAt ? { borderColor: 'var(--color-control-border)', background: 'var(--color-surface)', color: 'var(--color-ink-dim)' } : { borderColor: 'var(--color-control-border)', color: 'var(--color-ink)' }}
            data-aim={n === aimAt || undefined}
          >
            {quickRirLabel(n)}
          </button>
        ))}
      </div>
      {/* Uit het verslag RIR en RPE (hoofdstuk 5): mensen houden meestal iets meer over dan ze denken. */}
      <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{QUICK_RIR_HINT}</p>
    </div>
  );
}

// "Ging het netjes?" na een werkset op een ladderstap: Ja of Nee in één tik, in de rij en zonder blad, zoals
// "Hoeveel over?". Kies je niets, dan blijft het onbekend (dat telt als netjes). Verschijnt met `mx-row-in`, dat in
// Rustig en Uit meteen op de eindstand staat.
function CleanAsk({ label, onPick }: { label: string; onPick: (clean: boolean) => void }) {
  return (
    <div className="mx-row-in flex items-center gap-1.5 pb-1 pl-1" role="group" aria-label={`Ging set ${label} netjes?`}>
      <span className="mr-1 text-xs" style={{ color: 'var(--color-ink-dim)' }}>Ging het netjes?</span>
      {([['Ja', true], ['Nee', false]] as const).map(([text, value]) => (
        <button
          key={text}
          type="button"
          onClick={() => onPick(value)}
          aria-label={`${text}, set ${label} ging ${value ? '' : 'niet '}netjes`}
          className="flex h-11 min-w-[44px] items-center justify-center rounded-full border px-4 text-sm font-semibold"
          style={{ borderColor: 'var(--color-control-border)', color: 'var(--color-ink)' }}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

// "70 + 2,3" onder een werkset van een toestel met een tussengewicht, als het gewicht daarmee gemaakt is.
function addOnLine(profile: GymProfile, exercise: Exercise | undefined, weightKg: number | undefined): string | undefined {
  return addOnText(profile, exercise, weightKg, stepFor(exercise, profile));
}

// De schijven bij een stang, klein onder een werkset, als gewone tekst zonder knop: de stang staat al in het cijferblok
// (docs/visie/Ontwerprapport Forge.md, 4.1).
function PlateLine({ step }: { step?: PlateStep }) {
  return (
    <div className="ml-10 h-5">
      {step && (
        <span data-testid="forge-schijven" className="flex h-5 items-center gap-1.5 font-sans text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>
          <Icon name="schijf" size={14} />
          {step.shortKg > 0 ? plateShortText(step) : step.perSide.length > 0 ? `per kant ${plateSideText(step)}` : 'alleen de stang'}
        </span>
      )}
    </div>
  );
}
