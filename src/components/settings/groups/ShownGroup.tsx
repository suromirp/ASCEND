import { useEffect, useState } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import { CHOICES } from '../../../data/settingsChoices';
import { capAboveMission, resolveAboveMission } from '../../../engine/today/todayCards';
import { DEFS } from '../../../engine/settings/settingsDefs/index';
import { SUB_MAX_LENGTH } from '../../../engine/settings/settingsSummary';
import { resolveBodyCheck } from '../../../engine/body/bodyCheckSettings';
import { matchTodayProfile, todayProfilePatch, type TodayProfileChoice } from '../../../engine/settings/settingsProfiles';
import { ALL_SHOWN, SHOWN_IDS, SHOWN_PLACES, type ShownId } from '../../../engine/settings/shownSettings';
import { shownOff } from '../../../engine/settings/summary/summaryShown';
import { settingsText } from '../../../text/settings';
import { SettingsList, SettingsSection } from '../SettingsList';
import { useJumpState } from '../jump';
import { ChoiceFromDef } from './ChoiceFromDef';
import { SummaryRow } from './SummaryRow';
import { rowShown } from './rowShown';
import { useShownSwitches } from './useShownSwitches';
import type { GroupProps } from './types';

// The note of a setting goes below its row only when it fits on one line; otherwise the search field has it.
const shortNote = (id: ShownId): string | undefined => {
  const note = DEFS[id].note;
  return note && note.length <= SUB_MAX_LENGTH ? note : undefined;
};

// Every card, question and proposal the app shows by itself, on one page. What is off stands on top; the rest by the
// place where you meet it.
export function ShownGroup({ facts, sheet, setSheet }: GroupProps) {
  const { settings, updateSettings } = useAppData();
  const { switches, legNote, impact } = useShownSwitches();
  // A choice in the sheet of the cards opens its own sheet on top of it.
  const [inner, setInner] = useState<string | null>(null);
  // The row on a group page that points here scrolls to the section of that page.
  const { place: wanted } = useJumpState();
  useEffect(() => {
    if (!wanted) return;
    const t = window.setTimeout(() => {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      document.getElementById(`plek-${wanted}`)?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    }, 80);
    return () => window.clearTimeout(t);
  }, [wanted]);
  // A row you just tapped keeps its place until you come back, so nothing jumps away under your finger.
  const [kept, setKept] = useState<ReadonlyMap<ShownId, 'off' | 'place'>>(new Map());
  const off = new Set(shownOff(facts));
  const isOnTop = (id: ShownId) => (kept.get(id) ?? (off.has(id) ? 'off' : 'place')) === 'off';

  const row = (id: ShownId) => (
    <SummaryRow
      key={id}
      id={id}
      title={DEFS[id].title}
      sub={shortNote(id)}
      facts={facts}
      onChange={(on) => {
        setKept((was) => new Map(was).set(id, isOnTop(id) ? 'off' : 'place'));
        switches[id](on);
      }}
    />
  );
  const section = (title: string, ids: readonly ShownId[], anchor?: string) =>
    ids.length > 0 && (
      <div key={title} id={anchor}>
        <SettingsSection title={title}>{ids.map(row)}</SettingsSection>
        {legNote && ids.includes('beenindex-leert') && <p className="st-hint" style={{ color: 'var(--color-ink)' }} role="status">{legNote}</p>}
      </div>
    );
  const here = (id: ShownId) => rowShown(id, facts);

  return (
    <>
      <SettingsSection>
        <SummaryRow id="kaarten" title="Kaarten op Vandaag" facts={facts} onClick={() => setSheet('kaarten')} />
      </SettingsSection>
      {section(settingsText.shown.offTitle, ALL_SHOWN.filter((id) => here(id) && isOnTop(id)))}
      {SHOWN_PLACES.map((place) => section(settingsText.shown.places[place], SHOWN_IDS[place].filter((id) => here(id) && !isOnTop(id)), `plek-${place}`))}
      {sheet === 'kaarten' && (
        <ChoiceFromDef
          def={CHOICES.kaarten}
          value={matchTodayProfile(settings) as TodayProfileChoice}
          onPick={(v) => { setKept(new Map()); void updateSettings(todayProfilePatch(v, settings)); }}
          onClose={() => setSheet(null)}
          footer={
            <div style={{ marginTop: 16 }}>
              <SettingsList>
                {/* A profile also sets these two, which stand on other pages: shown here, so nothing changes unseen. */}
                <SummaryRow id="geluid" title="Geluid" facts={facts} onChange={(on) => void updateSettings({ introSoundEnabled: on })} />
                <SummaryRow id="lijfvraag" title="Hoe voelt je lijf?" facts={facts} onClick={() => setInner('lijfvraag')} />
                <SummaryRow id="boven-missie" title="Kaarten boven de missie" facts={facts} onClick={() => setInner('boven-missie')} />
              </SettingsList>
            </div>
          }
        />
      )}
      {inner === 'lijfvraag' && <ChoiceFromDef def={CHOICES.lijfvraag} value={resolveBodyCheck(settings)} onPick={(v) => void updateSettings({ bodyCheck: v })} onClose={() => setInner(null)} />}
      {inner === 'boven-missie' && (
        <ChoiceFromDef
          def={CHOICES.bovenMissie}
          value={capAboveMission(resolveAboveMission(settings.cardsAboveMission))}
          onPick={(v) => void updateSettings({ cardsAboveMission: v })}
          onClose={() => setInner(null)}
        />
      )}
      {impact}
    </>
  );
}
