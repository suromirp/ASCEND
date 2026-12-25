// The packing list: the example list from the GR5 research as a start, which you change to what you have
// (engine/goals/packList.ts, data/packList.ts). Opened from the journey planner and Ascend.

import { useState } from 'react';
import { Card, Eyebrow, SecondaryButton, PageHeader } from '../components/core/ui';
import { CheckCircle } from '../components/route/journey/CheckCircle';
import { PackItemSheet } from '../components/route/journey/PackItemSheet';
import { usePackList } from '../components/route/journey/usePackList';
import { PACK_GROUPS, PACK_GROUP_LABEL, type PackGroup, type PackItem } from '../data/packList';
import {
  addItem, baseWeightGrams, departureTable, formatGrams, formatKg, groupWeightGrams, packProgress, packVersusGoal, removeItem, updateItem,
  FOOD_KG_PER_DAY, WATER_LITER_OPTIONS,
} from '../engine/goals/packList';
import { makeId } from '../utils/id';
import { TextButton } from '../components/core/TextButton';
import { kgLabel } from '../utils/kg';
import { packListNote } from '../engine/route/trekShelter';
import { ShelterCheck } from '../components/route/journey/ShelterCheck';

type Editing = { kind: 'edit'; id: string } | { kind: 'add'; group: PackGroup } | null;

export function PackListPage() {
  const { items, customised, goalKg, shelter, departure, change, reset } = usePackList();
  const [editing, setEditing] = useState<Editing>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const baseGrams = baseWeightGrams(items);
  const progress = packProgress(items);
  const goalLine = packVersusGoal(baseGrams, goalKg);
  const editingItem = editing?.kind === 'edit' ? items.find((i) => i.id === editing.id) : undefined;

  return (
    <div className="animate-page-in flex flex-col gap-4 px-4 pb-24 pt-6">
      <PageHeader eyebrow="Reis" title="Paklijst" line="Wat er in je rugzak gaat" fallback="/reis" />
      <ShelterCheck />

      <Card className="flex flex-col gap-1" texture>
        <Eyebrow>Basisgewicht</Eyebrow>
        <p className="font-sans tabular-nums text-4xl" style={{ color: 'var(--color-ink)' }}>{formatKg(baseGrams)}</p>
        <p className="text-xs leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>
          Alles wat in je rugzak zit, zonder eten en water. Het is de knop waar je zelf het meest aan kunt draaien.
        </p>
        <p className="text-sm" style={{ color: 'var(--color-ink)' }}>{progress.have} van {progress.total} onderdelen heb je al</p>
      </Card>

      <Card className="flex flex-col gap-3">
        <Eyebrow>Vertrekgewicht</Eyebrow>
        <p className="text-xs leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>
          Wat je draagt als je uit een dorp vertrekt: je basisgewicht plus eten en water. Gerekend met {kgLabel(FOOD_KG_PER_DAY)} droog eten per dag en 1 kg per liter water.
        </p>
        <div role="table" aria-label="Vertrekgewicht per aantal dagen eten en liters water" className="flex flex-col">
          <div role="row" className="flex items-center border-b pb-1.5 text-xs" style={{ borderColor: 'var(--color-card-border)', color: 'var(--color-ink-dim)' }}>
            <span role="columnheader" className="flex-1">Eten voor</span>
            {WATER_LITER_OPTIONS.map((l) => (
              <span role="columnheader" key={l} className="w-24 text-right">met {l} liter</span>
            ))}
          </div>
          {departureTable(baseGrams).map((row) => (
            <div role="row" key={row.foodDays} className="flex min-h-[40px] items-center border-b last:border-b-0" style={{ borderColor: 'var(--color-card-border)' }}>
              <span role="rowheader" className="flex-1 text-sm" style={{ color: 'var(--color-ink)' }}>{row.foodDays} dagen</span>
              {row.kg.map((kg, i) => (
                <span role="cell" key={WATER_LITER_OPTIONS[i]} className="w-24 text-right font-sans tabular-nums text-lg" style={{ color: 'var(--color-ink)' }}>
                  {kgLabel(kg)}
                </span>
              ))}
            </div>
          ))}
        </div>
        {goalLine && <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>{goalLine}</p>}
      </Card>

      {PACK_GROUPS.map((group) => {
        const groupItems = items.filter((i) => i.group === group);
        if (groupItems.length === 0) return null;
        return (
          <Card key={group} className="flex flex-col !p-3">
            <div className="flex items-baseline justify-between px-1 pb-1">
              <Eyebrow>{PACK_GROUP_LABEL[group]}</Eyebrow>
              <span className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{formatKg(groupWeightGrams(items, group))}</span>
            </div>
            {groupItems.map((it) => (
              <div key={it.id} className="flex items-center gap-1 border-b last:border-b-0" style={{ borderColor: 'var(--color-card-border)' }}>
                <CheckCircle checked={it.have} onToggle={() => change((list) => updateItem(list, it.id, { have: !it.have }))} label={`${it.name}: ${it.have ? 'heb ik nog niet' : 'heb ik'}`} />
                <button onClick={() => setEditing({ kind: 'edit', id: it.id })} aria-label={`${it.name} aanpassen`} className="flex min-h-[52px] min-w-0 flex-1 items-center justify-between gap-3 py-1.5 text-left">
                  <span className="min-w-0 text-sm leading-snug" style={{ color: it.have ? 'var(--color-ink)' : 'var(--color-ink-dim)' }}>{it.name}</span>
                  <span className="shrink-0 text-sm tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{formatGrams(it.grams)}</span>
                </button>
              </div>
            ))}
          </Card>
        );
      })}

      {items.length === 0 && (
        <Card><p className="text-sm" style={{ color: 'var(--color-ink-dim)' }}>Je lijst is leeg. Voeg een onderdeel toe, of ga terug naar de voorbeeldlijst.</p></Card>
      )}

      <SecondaryButton onClick={() => setEditing({ kind: 'add', group: 'overig' })}>+ Onderdeel toevoegen</SecondaryButton>

      <p className="text-xs leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>
        {packListNote(shelter, departure)}
      </p>

      {customised && (
        <div className="flex flex-col items-start gap-1">
          {!confirmReset ? (
            <SecondaryButton onClick={() => setConfirmReset(true)}>Terug naar de voorbeeldlijst</SecondaryButton>
          ) : (
            <>
              <p className="text-xs" style={{ color: 'var(--color-warning)' }}>Al je aanpassingen en vinkjes op deze lijst gaan verloren.</p>
              <div className="flex gap-4">
                <TextButton tone="danger" onClick={() => { reset(); setConfirmReset(false); }}>Ja, terug naar het voorbeeld</TextButton>
                <TextButton tone="dim" onClick={() => setConfirmReset(false)}>Annuleren</TextButton>
              </div>
            </>
          )}
        </div>
      )}

      {editing?.kind === 'edit' && editingItem && (
        <PackItemSheet
          item={editingItem}
          onSave={(v) => change((list) => updateItem(list, editingItem.id, v))}
          onDelete={() => change((list) => removeItem(list, editingItem.id))}
          onClose={() => setEditing(null)}
        />
      )}
      {editing?.kind === 'add' && (
        <PackItemSheet
          defaultGroup={editing.group}
          onSave={(v) => change((list) => addItem(list, { id: makeId('pack'), have: false, ...v } satisfies PackItem))}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
