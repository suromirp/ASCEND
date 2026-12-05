// ASCEND: het kader van elke stap van de Krachtblok-pagina: de lage lucht met de vraag, de voortgangsbalk, de keuzes en
// onderaan vast Verder (het ene mint accent van het scherm). Terug is de terugknop in de kop en die van het toestel.
// Een stap schuift 200 ms in (index.css, .mx-step-in); in Rustig en Uit staat hij er meteen.
import type { ReactNode } from 'react';
import { PageHeader, PrimaryButton } from '../ui';
import { STEP_TITLE, WIZARD_STEP_COUNT, stepBefore, stepEyebrow, stepNumber, stepPath, stepProgressLabel, type WizardStep } from '../../engine/krachtblokWizard';

// Vijf gelijke delen; de gedane delen in de kleur van de pagina, de rest in het spoor.
export function StepProgress({ step }: { step: WizardStep }) {
  const done = stepNumber(step);
  return (
    <div role="progressbar" aria-label="Voortgang" aria-valuemin={1} aria-valuemax={WIZARD_STEP_COUNT} aria-valuenow={done} aria-valuetext={stepProgressLabel(step)} className="flex gap-1.5">
      {Array.from({ length: WIZARD_STEP_COUNT }, (_, i) => (
        <span key={i} className="h-1.5 flex-1 rounded-full" style={{ background: i < done ? 'var(--color-page)' : 'var(--color-track)' }} />
      ))}
    </div>
  );
}

// Drie grijze rijen op de plek van de keuzes, zolang de gegevens laden: nooit een leeg scherm.
export function StepSkeleton() {
  return (
    <div className="flex flex-col gap-2" aria-hidden="true">
      {[0, 1, 2].map((i) => <div key={i} className="h-14 rounded-2xl" style={{ background: 'var(--color-track)' }} />)}
    </div>
  );
}

export function StepFrame({ step, children, onNext, nextOff, footer }: {
  step: WizardStep;
  children: ReactNode;
  onNext?: () => void;
  nextOff?: boolean;
  // Op stap 5 staat hier Liever niet en Akkoord in plaats van Verder.
  footer?: ReactNode;
}) {
  const before = stepBefore(step);
  return (
    <div className="mx-step-in flex flex-col gap-4 px-4 pb-6 pt-6">
      <PageHeader eyebrow={step === 'klaar' ? undefined : stepEyebrow(step)} title={STEP_TITLE[step]} fallback={before ? stepPath(before) : '/forge'} />
      {step !== 'klaar' && <StepProgress step={step} />}
      <div className="flex flex-col gap-4">{children}</div>
      {(footer || onNext) && (
        <div className="sticky bottom-0 z-10 -mx-4 border-t px-4 pb-3 pt-3" style={{ background: 'var(--color-bg)', borderColor: 'var(--color-card-border)' }}>
          {footer ?? <PrimaryButton onClick={onNext} disabled={nextOff}>Verder</PrimaryButton>}
        </div>
      )}
    </div>
  );
}
