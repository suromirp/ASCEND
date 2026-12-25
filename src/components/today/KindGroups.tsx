// The choices of "Andere soort": two groups, each with its heading. The kind the plan had is not listed here, because
// "Terug naar het plan" stands above.

import type { KindChoiceGroup } from '../../engine/week/kindChoice';
import { Eyebrow } from '../core/ui';
import { SheetRow, SheetRows } from '../core/SheetRows';

export function KindGroups({ groups, onPick }: { groups: KindChoiceGroup[]; onPick: (templateId: string, name: string) => void }) {
  return groups
    .map((g) => ({ ...g, choices: g.choices.filter((c) => !c.planned) }))
    .filter((g) => g.choices.length > 0)
    .map((g) => (
      <div key={g.group} className="mt-4">
        <Eyebrow tone="var(--color-ink-dim)">{g.title}</Eyebrow>
        <div className="mt-2">
          <SheetRows label={g.title}>
            {g.choices.map((c) => (
              <SheetRow key={c.templateId} title={c.name} sub={c.line} onClick={() => onPick(c.templateId, c.name)} />
            ))}
          </SheetRows>
        </div>
      </div>
    ));
}
