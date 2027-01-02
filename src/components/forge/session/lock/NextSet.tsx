// The set that comes after your rest, as a picture: a round per set, the weight with its plates, and a dot per rep.
// A screen reader hears it as one sentence.

import { lockNumber, nextFields, nextPicture, soonText, soonTitle, type LockSet } from '../../../../engine/forge/session/lockScreen';
import { loadFits, plateSteps, type PlateLoad } from '../../../../engine/forge/session/forgeWorkout/plateLoad';
import type { GymProfile } from '../../../../engine/forge/program/strengthSettings/gymProfile';
import { forgeLockText } from '../../../../text/forgeLock';
import { Icon } from '../../../core/icons';
import { PlateBar } from '../../exercises/PlateBar';
import { ArtBox } from './LockParts';

const DIM = { color: 'var(--color-ink-dim)' };
const ROUND = {
  done: { background: 'var(--color-progress)', color: 'var(--color-on-action)' },
  next: { background: 'var(--color-ink)', color: 'var(--color-bg)' },
  open: { boxShadow: 'inset 0 0 0 1.5px var(--color-control-border)', color: 'var(--color-ink-dim)' },
};

export function NextSet({ set, named, profile, platesLeft }: { set: LockSet; named: boolean; profile: GymProfile; platesLeft?: PlateLoad }) {
  const { ex, row } = set;
  const { rounds, dots, left } = nextPicture(set);
  const warm = row.kind === 'warmup';
  const load = plateSteps(ex, profile, platesLeft)[ex.rows.indexOf(row)];
  // Plates that do not make the weight would be a wrong picture.
  const plates = load && loadFits(load, row.weightKg ?? 0) ? load : undefined;
  return (
    <div className="next-set" data-testid="forge-next-set">
      <h2 className="sr-only">{soonTitle(set)}</h2>
      <p className="sr-only">{named ? `${ex.name} · ${soonText(set)}` : soonText(set)}</p>
      <div className="next-body" aria-hidden="true">
        <div className="next-head">
          <span className="next-art"><ArtBox exerciseId={ex.exerciseId} size={60} /></span>
          <div className="next-names" data-full={named || rounds.length > 5 ? '' : undefined}>
            {named && <p className="next-name line-clamp-3 min-w-0 font-display">{ex.name}</p>}
            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
              {warm && <span className="mr-1 text-sm" style={DIM}>{forgeLockText.warmup(1, 1)}</span>}
              {rounds.map(({ id, is }, i) => (
                <span key={id} data-is={is} className="next-round flex items-center justify-center rounded-full text-[15px] font-semibold tabular-nums" style={ROUND[is]}>
                  {is === 'done' ? <Icon name="vinkje" size={18} /> : i + 1}
                </span>
              ))}
            </div>
          </div>
        </div>
        <div className="flex gap-3">
          {nextFields(set).map(({ field, what, value }) => {
            const reps = field === 'reps';
            const beside = reps ? '×' : what === forgeLockText.kg ? what : undefined;
            return (
              <div key={field} className="next-tile border" style={{ background: 'var(--color-card)', borderColor: 'var(--color-card-border)' }}>
                <p className="next-digits whitespace-nowrap font-semibold leading-none tabular-nums tracking-tight">
                  {lockNumber(value)}{beside && <span className="ml-1.5 text-lg font-normal" style={DIM}>{beside}</span>}
                </p>
                {field === 'weightKg' && plates && <span className="next-more h-9 items-center [&>svg]:h-9 [&>svg]:w-auto"><PlateBar perSide={plates.perSide} oneTotal={!!plates.oneTotal} /></span>}
                {reps && dots && (
                  <span className="next-more flex-wrap justify-center gap-[3px]">
                    {Array.from({ length: dots.reps + dots.left }, (_, i) => (
                      <span key={i} className="h-[8px] w-[8px] rounded-full" style={i < dots.reps ? { background: 'var(--color-ink)' } : { boxShadow: 'inset 0 0 0 1.5px var(--color-ink-dim)' }} />
                    ))}
                  </span>
                )}
                {(!beside || (reps && left)) && <span className="text-[13px] leading-none" style={DIM}>{beside ? left : what}</span>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
