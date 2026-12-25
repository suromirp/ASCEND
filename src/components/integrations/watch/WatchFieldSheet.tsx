// A field that needs a chest strap, or exists only in a run or a workout, can still be chosen: the watch itself shows
// such a field empty too.

import { useEffect, useRef } from 'react';
import type { WatchModel } from '../../../data/watchModels';
import { fieldHint, fieldLabel } from '../../../engine/integrations/watchFields';
import { ChoiceList, Sheet, SheetButtons } from '../../settings/Sheet';
import { Eyebrow } from '../../core/ui';

export function WatchFieldSheet({
  model,
  page,
  cell,
  current,
  advised,
  onPick,
  onClose,
}: {
  model: WatchModel;
  page: number;
  cell: number;
  current: string;
  advised?: string;
  onPick: (fieldId: string) => void;
  onClose: () => void;
}) {
  const closeRef = useRef<(() => void) | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <Sheet eyebrow={`Pagina ${page + 1}, veld ${cell + 1}`} title="Veld kiezen" line={`Nu: ${fieldLabel(model, current)}.`} onClose={onClose}>
      {(close) => {
        closeRef.current = close;
        return (
          <>
            {model.groups.map((group) => {
              const fields = model.fields.filter((f) => f.group === group.id);
              if (fields.length === 0) return null;
              return (
                <section key={group.id} aria-label={group.label}>
                  <div className="st-eyebrow" style={{ position: 'sticky', top: 0, zIndex: 1, background: 'var(--color-surface)', paddingBlock: 'var(--s2)', marginBlock: 0 }}>
                    <Eyebrow>{group.label}</Eyebrow>
                  </div>
                  <ChoiceList
                    label={group.label}
                    options={fields.map((f) => ({ value: f.id, label: f.label, note: fieldHint(f) }))}
                    value={current}
                    advice={advised}
                    onPick={(id) => {
                      onPick(id);
                      timer.current = window.setTimeout(() => closeRef.current?.(), 240);
                    }}
                  />
                </section>
              );
            })}
            <SheetButtons>
              <button type="button" className="st-btn" onClick={close}>Annuleren</button>
            </SheetButtons>
          </>
        );
      }}
    </Sheet>
  );
}
