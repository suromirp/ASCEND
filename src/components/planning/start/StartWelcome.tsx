import { useCallback, useEffect, useState } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import { defaultAnswers, kindOfExistingGoals, type StartAnswers, type StartStep } from '../../../engine/planning/firstPlan';
import { readStartDraft, START_DRAFT_KEY, type StartDraft } from '../../../engine/planning/startDraft';
import { ImportWizard } from '../../integrations/ImportWizard';
import { SkyBand } from '../../core/SkyBand';
import { Card, Eyebrow, PrimaryButton, SecondaryButton } from '../../core/ui';
import { TextButton } from '../../core/TextButton';
import { StartWizard } from './StartWizard';
import { useInSheetRow } from '../../../state/sheetRow';
import { isAppleMobile, isHomeScreenApp } from '../../../utils/applePhone';
import { phoneText } from '../../../text/phone';
import { startText } from '../../../text/start';
import { todayISO } from '../../../utils/dates';
import { clearDraft, loadDraft, saveDraft } from '../../../utils/loggerDraft';

/**
 * Today in an app without a program and a plan: nothing is planned before you have said what you want. `onHold`
 * keeps this screen up while the questions or the import are open, also when the data has arrived, so that a
 * finished import can still show its result.
 */
export function StartWelcome({ onHold }: { onHold: (hold: boolean) => void }) {
  const [open, setOpen] = useState<'questions' | 'import' | null>(null);
  // The welcome keeps its place in the shared queue of sheets for as long as it is there.
  useInSheetRow('start-welcome');
  const { trainingGoals, goalMilestones, program } = useAppData();
  // A goal that already exists decides the kind of week the advice is for.
  const existing = trainingGoals.some((g) => g.status !== 'archived') ? kindOfExistingGoals(trainingGoals, goalMilestones) : undefined;
  const fresh = () => defaultAnswers(existing);
  const [draft] = useState(() => readStartDraft(loadDraft<StartDraft>(START_DRAFT_KEY, 'local'), todayISO(), existing));
  const [answers, setAnswers] = useState<StartAnswers>(() => draft?.answers ?? fresh());
  const [step, setStep] = useState<StartStep | undefined>(draft?.step);
  const begun = open === null && step !== undefined && !(existing ? step === 'begin' || (step === 'days' && !answers.tapped?.begin) : step === 'goal');
  // One that is old or belongs to other goals does not stay behind on the phone.
  useEffect(() => { if (!draft) clearDraft(START_DRAFT_KEY, 'local'); }, [draft]);
  const keepStep = useCallback((next: StartStep) => setStep(next), []);
  useEffect(() => {
    if (open === 'questions' && step) saveDraft(START_DRAFT_KEY, { answers, step, day: todayISO(), ...(existing ? { existing } : {}) } satisfies StartDraft, 'local');
  }, [open, answers, step, existing]);
  const startOver = () => {
    clearDraft(START_DRAFT_KEY, 'local');
    setAnswers(fresh());
    setStep(undefined);
    setOpen('questions');
  };
  useEffect(() => {
    onHold(open !== null);
  }, [open, onHold]);

  // On an iPhone the browser and the home screen icon each keep their own data, so the icon comes first. Then no
  // button is the mint one: the step that matters is the one in the browser's own Share menu.
  const inAppleTab = isAppleMobile() && !isHomeScreenApp();
  const StartButton = inAppleTab ? SecondaryButton : PrimaryButton;

  return (
    <div className="animate-page-in flex flex-col gap-5 px-4 pb-6">
      <SkyBand>
        <header className="flex flex-col gap-1">
          <Eyebrow>Welkom</Eyebrow>
          <h1 className="font-display text-[28px] leading-9" style={{ color: 'var(--color-ink)' }}>Welkom bij ASCEND</h1>
          <p className="text-pretty text-base" style={{ color: 'var(--color-ink)' }}>{startText.what}</p>
        </header>
        {inAppleTab && (
          <Card className="flex flex-col gap-3">
            <h2 className="text-balance font-display text-xl leading-7" style={{ color: 'var(--color-ink)' }}>{phoneText.homeScreenTitle}</h2>
            <ol className="flex flex-col gap-2">
              {[phoneText.homeScreenShare, phoneText.homeScreenAdd, phoneText.homeScreenOpen].map((step, i) => (
                <li key={step} className="flex gap-3 text-base" style={{ color: 'var(--color-ink)' }}>
                  <span aria-hidden="true" className="w-3 shrink-0 font-semibold tabular-nums">{i + 1}</span>
                  <span className="text-pretty">{step}</span>
                </li>
              ))}
            </ol>
            <p className="text-sm" style={{ color: 'var(--color-ink-dim)' }}>{phoneText.homeScreenWhy}</p>
          </Card>
        )}
        <Card className="flex flex-col gap-3">
          <p className="text-base" style={{ color: 'var(--color-ink)' }}>
            {begun ? startText.began : 'Na een paar vragen zie je je eerste week, en jij zegt of die klopt.'}
          </p>
          <div className="mt-1 flex flex-col gap-3">
            <StartButton onClick={() => setOpen('questions')}>{begun ? startText.goOn : 'Nieuw beginnen'}</StartButton>
            <SecondaryButton onClick={() => setOpen('import')}>Back-up terugzetten</SecondaryButton>
            {begun && <TextButton tone="dim" onClick={startOver} className="self-center">{startText.over}</TextButton>}
          </div>
        </Card>
      </SkyBand>

      <p className="px-1 text-sm" style={{ color: 'var(--color-ink-dim)' }}>
        Je gegevens blijven op deze telefoon. Geen account nodig.
      </p>

      {open === 'questions' && <StartWizard answers={answers} onAnswers={setAnswers} startAt={step} onStep={keepStep} onStored={() => clearDraft(START_DRAFT_KEY, 'local')} onClose={() => setOpen(null)} />}
      {open === 'import' && <ImportWizard onClose={() => { if (program) clearDraft(START_DRAFT_KEY, 'local'); setOpen(null); }} />}
    </div>
  );
}
