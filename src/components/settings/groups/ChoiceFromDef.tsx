import type { ReactNode } from 'react';
import { TimePickerSheet } from '../TimePickerSheet';
import type { ChoiceDef } from '../../../data/settingsChoices';
import { ChoiceSheet } from '../Sheet';
import { offeredOptions } from '../../../engine/settings/offeredOptions';
import { phoneFacts } from '../phoneFacts';

// The sheet of a choice from data/settingsChoices.ts. All words come from the definition, so the sheet and the row say
// the same.

export function ChoiceFromDef<T extends string | number>({
  def,
  value,
  noAdviceTag,
  onPick,
  onClose,
  keepOpen,
  footer,
  fromHour,
}: {
  def: ChoiceDef<T>;
  value: T | undefined;
  // No label at the advice: it differs per kind of training and is in the sentence of the sheet.
  noAdviceTag?: boolean;
  onPick: (value: T) => void;
  onClose: () => void;
  keepOpen?: boolean;
  footer?: ReactNode;
  // For a time of day: the wheel starts no earlier than this hour.
  fromHour?: number;
}) {
  if (def.time) {
    // What is no time of day, such as "Na zonsondergang", stands as a button below the wheels.
    return (
      <TimePickerSheet
        eyebrow={def.group}
        title={def.title}
        line={def.line}
        helpKey={def.help}
        range={fromHour === undefined ? def.time : { ...def.time, fromHour: Math.min(Math.max(def.time.fromHour, fromHour), def.time.toHour) }}
        value={String(value)}
        fallback={String(def.advice)}
        others={def.options.map((o) => ({ value: String(o.value), label: o.label }))}
        onSave={(v) => onPick(v as T)}
        onClose={onClose}
      />
    );
  }
  return (
    <ChoiceSheet<T>
      eyebrow={def.group}
      title={def.title}
      line={def.line}
      options={offeredOptions(def.options, phoneFacts()).map((o) => ({ value: o.value, label: o.label, note: o.note }))}
      value={value}
      advice={noAdviceTag ? undefined : def.advice}
      helpKey={def.help}
      onPick={onPick}
      onClose={onClose}
      keepOpen={keepOpen}
      footer={footer}
    />
  );
}
