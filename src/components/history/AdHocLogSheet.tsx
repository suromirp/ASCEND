// Losse training: logs something that was not planned. First the sport, then at once the form with the most general
// training of that sport; Kracht and Anders have none, so they show a list first. Every sport is there, because the
// choice of sports only limits the planning.

import { useMemo, useRef, useState } from 'react';
import type { Program } from '../../models/program';
import type { SessionTemplate } from '../../models/training';
import { AD_HOC_GROUP_LABEL, adHocChoices, adHocDefault, adHocGroupOf, adHocGroups, type AdHocGroupKey } from '../../engine/forge/session/adHocGroups';
import { withSportNames } from '../../engine/history/sportTemplate';
import { activityFileText } from '../../text/activityFile';
import { Portal } from '../core/Portal';
import { SheetHeader } from '../core/SheetHeader';
import { SheetRow, SheetRows } from '../core/SheetRows';
import { Card, SecondaryButton, SheetGrip } from '../core/ui';
import { TextButton } from '../core/TextButton';
import { ExerciseLogger } from '../forge/exercises/ExerciseLogger';
import { ActivityFileSheet } from '../integrations/ActivityFileSheet';
import { useSheetClose } from '../../utils/useSheetClose';

// `then` runs after the sheet has closed, `stay` at once while the sheet stays open.
interface PickRow { key: string; title: string; sub?: string; then?: () => void; stay?: () => void }
function PickSheet({ eyebrow, title, line, label, rows, onBack, onClose }: { eyebrow: string; title: string; line?: string; label: string; rows: PickRow[]; onBack?: () => void; onClose: () => void }) {
  // A choice first closes this sheet, including its layer of the back button; the choice itself comes after that.
  const after = useRef<(() => void) | undefined>(undefined);
  const { closing, requestClose, sheetRef } = useSheetClose(() => {
    const next = after.current;
    if (next) next();
    else onClose();
  });
  const choose = (fn: () => void) => { after.current = fn; requestClose(); };
  return (
    <Portal>
      <div className={`fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`} onClick={requestClose}>
        <div ref={sheetRef} className={`relative max-h-[85vh] w-full max-w-md overflow-y-auto ${closing ? 'animate-sheet-out' : 'animate-sheet-in'}`} onClick={(e) => e.stopPropagation()}>
          <SheetGrip />
          <Card className="flex flex-col gap-3 rounded-b-none border-b-0 pb-[max(var(--edge-bottom),24px)]">
            <SheetHeader eyebrow={eyebrow} title={title} onBack={onBack} onClose={requestClose} />
            {line && <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{line}</p>}
            <SheetRows label={label}>
              {rows.map((r) => <SheetRow key={r.key} title={r.title} sub={r.sub} onClick={() => (r.stay ? r.stay() : r.then && choose(r.then))} />)}
            </SheetRows>
            <SecondaryButton onClick={requestClose}>Annuleren</SecondaryButton>
          </Card>
        </div>
      </div>
    </Portal>
  );
}

function AdHocLogSheet({ templates, onPick, onFile, onClose }: { templates: SessionTemplate[]; onPick: (template: SessionTemplate, group: AdHocGroupKey) => void; onFile: () => void; onClose: () => void }) {
  const [list, setList] = useState<AdHocGroupKey | undefined>();
  if (list) {
    return (
      <PickSheet key={list} eyebrow="Losse training" title={AD_HOC_GROUP_LABEL[list]} line="Welke training was het?" label={AD_HOC_GROUP_LABEL[list]}
        rows={adHocChoices(templates, list).map((t) => ({ key: t.id, title: t.name, then: () => onPick(t, list) }))}
        onBack={() => setList(undefined)} onClose={onClose} />
    );
  }
  return (
    <PickSheet key="sport" eyebrow="Loggen" title="Losse training" line="Iets gedaan dat niet op de planning stond? Kies de sport." label="Sport"
      rows={[
        ...adHocGroups(templates).map((key): PickRow => {
          const first = adHocDefault(templates, key);
          return first ? { key, title: AD_HOC_GROUP_LABEL[key], then: () => onPick(first, key) } : { key, title: AD_HOC_GROUP_LABEL[key], stay: () => setList(key) };
        }),
        { key: 'file', title: activityFileText.row, sub: activityFileText.rowSub, then: onFile },
      ]}
      onClose={onClose} />
  );
}

function TrainingSwitch({ templates, group, current, onSwitch }: { templates: SessionTemplate[]; group: AdHocGroupKey; current: SessionTemplate; onSwitch: (t: SessionTemplate) => void }) {
  const [open, setOpen] = useState(false);
  const choices = adHocChoices(templates, group);
  if (choices.length < 2) return null;
  return (
    <>
      <TextButton tone="dim" icon="verder" onClick={() => setOpen(true)}>Welke training precies?</TextButton>
      {open && (
        <PickSheet eyebrow="Losse training" title="Welke training precies?" line={`Nu: ${current.name}.`} label="Trainingen"
          rows={choices.filter((t) => t.id !== current.id).map((t) => ({ key: t.id, title: t.name, then: () => { setOpen(false); onSwitch(t); } }))}
          onClose={() => setOpen(false)} />
      )}
    </>
  );
}

export function AdHocLogFlow({ templates: counting, program, date, onClose }: { templates: SessionTemplate[]; program: Program | null; date: string; onClose: () => void }) {
  // Swimming, padel and football are always under Anders, even without a role. Only for choosing: the planner and the
  // leg index do not read them.
  const templates = useMemo(() => withSportNames(counting), [counting]);
  const [picked, setPicked] = useState<{ template: SessionTemplate; group: AdHocGroupKey } | undefined>();
  const [fromFile, setFromFile] = useState(false);
  if (fromFile) return <ActivityFileSheet onBack={() => setFromFile(false)} onClose={onClose} />;
  if (!picked) return <AdHocLogSheet templates={templates} onFile={() => setFromFile(true)} onPick={(template, group) => setPicked({ template, group })} onClose={onClose} />;
  const group = adHocGroupOf(picked.template) === picked.group ? picked.group : adHocGroupOf(picked.template);
  return (
    <ExerciseLogger
      key={picked.template.id}
      template={picked.template}
      scheduledDate={date}
      program={program}
      startAtForm
      switcher={<TrainingSwitch templates={templates} group={group} current={picked.template} onSwitch={(t) => setPicked({ template: t, group })} />}
      onClose={onClose}
    />
  );
}
