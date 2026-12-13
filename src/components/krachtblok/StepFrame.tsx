// ASCEND: het kader van elke stap van de Krachtblok-pagina: de lage lucht met de vraag, de voortgangsbalk, de keuzes en
// onderaan vast Volgende (het ene mint accent van het scherm). Terug is de terugknop in de kop en die van het toestel.
// Een stap schuift 200 ms in (index.css, .mx-step-in); in Rustig en Uit staat hij er meteen.
import type { CSSProperties, ReactNode } from 'react';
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

// Eén mint per scherm (Lookout fase 3): alleen Volgende of Akkoord. De kleur van de pagina (eyebrow, voortgang, de
// rondjes van stap 4) en van voortgang (de balken van stap 5) is hier rustig, binnen deze stap en nergens anders.
const QUIET: CSSProperties = { ['--color-page' as string]: 'var(--color-ink-dim)', ['--color-progress' as string]: 'var(--color-ink-dim)' };

// De balk plakt aan de onderkant van de ruimte boven de tabbalk; tussen balk en tabbalk (en de pil) scrolde de
// inhoud zichtbaar door. Een vlak in de achtergrondkleur onder de balk dekt die strook af.
const BAR_BELOW = '0 4.5rem 0 4.5rem var(--color-bg)';

export function StepFrame({ step, children, onNext, nextOff, footer }: {
  step: WizardStep;
  children: ReactNode;
  onNext?: () => void;
  nextOff?: boolean;
  // Op stap 5 staat hier Liever niet en Akkoord in plaats van Volgende.
  footer?: ReactNode;
}) {
  const before = stepBefore(step);
  return (
    <div className="mx-step-in flex flex-col gap-4 px-4 pb-6 pt-6" style={QUIET}>
      <PageHeader eyebrow={step === 'klaar' ? undefined : stepEyebrow(step)} title={STEP_TITLE[step]} fallback={before ? stepPath(before) : '/forge'} />
      {step !== 'klaar' && <StepProgress step={step} />}
      {/* Wat de focus krijgt (Tab, schermlezer) schuift boven de vaste balk, niet eronder (Lookout fase 3). */}
      <div className="flex flex-col gap-4 [&_*]:scroll-mb-28">{children}</div>
      {(footer || onNext) && (
        <div className="sticky bottom-0 z-10 -mx-4 border-t px-4 pb-3 pt-3" style={{ background: 'var(--color-bg)', borderColor: 'var(--color-card-border)', boxShadow: BAR_BELOW }}>
          {footer ?? <PrimaryButton onClick={onNext} disabled={nextOff}>Volgende</PrimaryButton>}
        </div>
      )}
    </div>
  );
}
