// The sports screen: per sport a card with the role, one line on what it means now and a week strip. A tap opens a
// sheet with the choices. What changes planning goes through the proposal with Akkoord; what changes nothing saves
// at once. Content: engine/history/sportsScreen.ts.

import { useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAppData } from '../../state/AppDataContext';
import { SkyBand } from '../../components/core/SkyBand';
import { Icon } from '../../components/core/icons';
import { Pictogram } from '../../components/core/pictograms';
import { Card, Eyebrow, Segmented } from '../../components/core/ui';
import { ChoiceList, Sheet } from '../../components/settings/Sheet';
import { SettingsList } from '../../components/settings/SettingsList';
import { SummaryRow } from '../../components/settings/groups/SummaryRow';
import { useSettingsFacts } from '../../components/settings/useSettingsFacts';
import { usePlanSettingChange } from '../../components/settings/usePlanSettingChange';
import { ROLE_LABEL, ROLE_NOTE, dayName, roleChoices, sportCards, sportWeekDots, weekDotsLabel, type SportCardInfo, type WeekDot } from '../../engine/history/sportsScreen';
import { parseSportHandling, type FixedSlot } from '../../engine/history/sportRole';
import { FixedDaysStep } from '../../components/history/sports/FixedDaysStep';
import { keptFixedNote } from '../../engine/week/fixedSports';
import { FEEL_ADVICE, FEEL_LABEL, parseCustomSports, type CustomFeel, type CustomSport } from '../../engine/history/customSport';
import { anySportDefinition, SPORT_IDS, type AnySportId, type CountedSportId, type SportId, type SportRole } from '../../data/sports';
import { addDays, mondayOfWeek, todayISO } from '../../utils/dates';
import { SportCountingSheet } from '../../components/settings/groups/SportCountingSheet';
import { settingsPageRoute } from '../../data/settingsLayout';
import { KIND_AMOUNT_ROUTE } from './sportsRoute';
import '../../components/settings/settings.css';

const DAY_LETTER = ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'];

function DotStrip({ dots }: { dots: WeekDot[] }) {
  return (
    <div className="mt-3 flex justify-between" role="img" aria-label={weekDotsLabel(dots)}>
      {dots.map((d, i) => (
        <div key={i} className="flex w-6 flex-col items-center gap-1" aria-hidden>
          <span className="text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{DAY_LETTER[i]}</span>
          <span
            className="block rounded-full"
            style={{
              width: 12,
              height: 12,
              background: d === 'fixed' ? 'var(--color-action)' : d === 'none' ? 'var(--color-track)' : 'transparent',
              border: d === 'planned' ? '2px solid var(--color-action)' : d === 'rest' ? '2px solid var(--color-control-border)' : undefined,
            }}
          />
        </div>
      ))}
    </div>
  );
}

function SportCard({ info, dots, onOpen }: { info: SportCardInfo; dots: WeekDot[]; onOpen: () => void }) {
  const def = anySportDefinition(info.sport);
  return (
    <Card className="!p-0">
      <button type="button" onClick={onOpen} data-sheet-from className="block min-h-[44px] w-full p-4 text-left active:opacity-80">
        <div className="flex items-center gap-3">
          {def.pictogram && <span style={{ color: def.colorToken }}><Pictogram name={def.pictogram} size={32} /></span>}
          <span className="font-display min-w-0 flex-1 text-xl" style={{ color: 'var(--color-ink)' }}>{info.label}</span>
          <span
            className="shrink-0 rounded-full px-3 py-1 text-xs font-medium"
            style={{
              color: info.role && info.role !== 'off' ? 'var(--color-action)' : 'var(--color-ink-dim)',
              border: `1px solid ${info.role && info.role !== 'off' ? 'var(--color-action)' : 'var(--color-control-border)'}`,
            }}
          >
            {info.pill}
          </span>
        </div>
        <p className="mt-2 text-sm" style={{ color: 'var(--color-ink-dim)' }}>{info.line}</p>
        <DotStrip dots={dots} />
      </button>
    </Card>
  );
}

export function SportsPage() {
  const navigate = useNavigate();
  const { settings, plannedSessions, templates } = useAppData();
  const { facts } = useSettingsFacts();
  const plan = usePlanSettingChange();
  const location = useLocation();
  // From the question on Vandaag: straight to that sport's sheet.
  const asked = location.state as { openSport?: AnySportId; fixed?: boolean } | null;
  const [open, setOpen] = useState<AnySportId | null>(() => asked?.openSport ?? null);
  const [counting, setCounting] = useState(false);
  const [openCustom, setOpenCustom] = useState<string | null>(null);
  const customs = parseCustomSports(settings.customSports).value ?? [];
  const weekStart = mondayOfWeek(todayISO());
  const cards = useMemo(() => sportCards(settings), [settings]);
  const weekSessions = useMemo(() => plannedSessions.filter((s) => s.scheduledDate >= weekStart && s.scheduledDate <= addDays(weekStart, 6)), [plannedSessions, weekStart]);

  return (
    <div className="st-page animate-page-in">
      <SkyBand variant="low" gear={false}>
        <button type="button" className="st-back" onClick={() => navigate(settingsPageRoute('planning'))}>
          <Icon name="terug" size={20} />
          Mijn week
        </button>
        <h1 className="st-title">Sporten</h1>
      </SkyBand>
      <p className="st-hint" style={{ marginLeft: 0, marginRight: 0 }}>Kies per sport wat ermee gebeurt. Sporten die je doet tellen mee voor je benen en je week.</p>
      {plan.note && <p className="st-hint" style={{ marginLeft: 0, marginRight: 0, color: 'var(--color-ink)' }} role="status">{plan.note}</p>}
      <div className="mt-4 flex flex-col gap-3">
        {cards.map((c) => (
          <SportCard key={c.sport} info={c} dots={sportWeekDots({ sport: c.sport, settings, weekStart, sessions: weekSessions, templates })} onOpen={() => setOpen(c.sport)} />
        ))}
      </div>
      {/* Strength off is allowed with a warning; always a proposal first. */}
      <div className="mt-6">
        <Eyebrow>Naast je sporten</Eyebrow>
        <div className="mt-2">
          <SettingsList>
            <SummaryRow id="krachttraining" title="Krachttraining" facts={facts} onChange={(on) => void plan.toggleStrength(on)} />
          </SettingsList>
        </div>
      </div>
      {customs.length > 0 && (
        <div className="mt-6 flex flex-col gap-3">
          <Eyebrow>Je eigen sporten</Eyebrow>
          {customs.map((c) => (
            <Card key={c.id} className="!p-0">
              <button type="button" onClick={() => setOpenCustom(c.type)} data-sheet-from className="block min-h-[44px] w-full p-4 text-left active:opacity-80">
                <div className="flex items-center gap-3">
                  <span className="font-display min-w-0 flex-1 text-xl" style={{ color: 'var(--color-ink)' }}>{c.label}</span>
                  <span className="shrink-0 rounded-full px-3 py-1 text-xs font-medium" style={{ color: c.role === 'count' ? 'var(--color-action)' : 'var(--color-ink-dim)', border: `1px solid ${c.role === 'count' ? 'var(--color-action)' : 'var(--color-control-border)'}` }}>
                    {c.role === 'count' ? 'Telt mee' : 'Negeren'}
                  </span>
                </div>
                <p className="mt-2 text-sm" style={{ color: 'var(--color-ink-dim)' }}>{c.role === 'count' ? `${FEEL_LABEL[c.feel]}. Telt mee voor je benen en je week.` : 'Doet niet mee in je planning en je benen. Je kunt het wel loggen.'}</p>
              </button>
            </Card>
          ))}
        </div>
      )}
      <div className="mt-6">
        <Eyebrow>Hoe het meetelt</Eyebrow>
        <div className="mt-2">
          <SettingsList>
            <SummaryRow id="bundel-sporten-tellen" title="Hoe sporten meetellen" facts={facts} onClick={() => setCounting(true)} />
            <SummaryRow id="hoeveel-per-soort" title="Hoeveel per soort" facts={facts} onClick={() => navigate(KIND_AMOUNT_ROUTE)} />
          </SettingsList>
        </div>
      </div>
      {openCustom && <CustomSportSheet type={openCustom} onClose={() => setOpenCustom(null)} />}
      {counting && <SportCountingSheet facts={facts} plan={plan} onClose={() => setCounting(false)} />}
      {open && <SportRoleSheet sport={open} plan={plan} startFixed={!!asked?.fixed && asked.openSport === open} onClose={() => setOpen(null)} />}
      {plan.impact}
    </div>
  );
}

// A sport of your own: where you feel it and whether it counts. Changes no planning (the week check reads only
// sports that exist as data rows), so saved at once.
function CustomSportSheet({ type, onClose }: { type: string; onClose: () => void }) {
  const { settings, updateSettings } = useAppData();
  const list = parseCustomSports(settings.customSports).value ?? [];
  const sport = list.find((c) => c.type === type);
  if (!sport) return null;
  const save = (patch: Partial<CustomSport>) => void updateSettings({ customSports: list.map((c) => (c.type === type ? { ...c, ...patch } : c)) });
  return (
    <Sheet eyebrow="Sporten" title={sport.label} line="Wat past bij jou?" onClose={onClose}>
      <p className="st-lab">Merk je dit vooral in je benen, in je armen en schouders, of in je hele lijf?</p>
      <ChoiceList<CustomFeel> label="Waar merk je het vooral?" options={(['legs', 'arms', 'whole'] as CustomFeel[]).map((f) => ({ value: f, label: FEEL_LABEL[f] }))} value={sport.feel} advice={FEEL_ADVICE} onPick={(f) => save({ feel: f })} />
      <div style={{ marginTop: 16 }}>
        <ChoiceList<'count' | 'off'> label={`Hoe telt ${sport.label.toLowerCase()}?`} options={(['count', 'off'] as const).map((r) => ({ value: r, label: ROLE_LABEL[r], note: ROLE_NOTE[r] }))} value={sport.role} advice="count" onPick={(r) => save({ role: r })} />
      </div>
      <p className="st-hint" style={{ marginLeft: 0 }}>Opgeslagen zodra je kiest. Telt het mee, dan telt het mee voor je benen en je week; je planning schuift er niet door.</p>
    </Sheet>
  );
}

function SportRoleSheet({ sport, plan, startFixed = false, onClose }: { sport: AnySportId; plan: ReturnType<typeof usePlanSettingChange>; startFixed?: boolean; onClose: () => void }) {
  const { settings, plannedSessions } = useAppData();
  const def = anySportDefinition(sport);
  const card = sportCards(settings).find((c) => c.sport === sport)!;
  const choices = roleChoices(sport);
  // "Vaste dag" opens a second step in the same sheet; saved only with Akkoord.
  const [fixedStep, setFixedStep] = useState(card.role === 'fixed' || startFixed);
  const current = parseSportHandling(settings.sportHandling).value ?? {};
  const planned = SPORT_IDS.find((s): s is SportId => s === sport);
  const perWeek = planned ? settings.sportFrequency?.[planned] : undefined;

  function pick(role: SportRole, close: () => void) {
    if (role === 'fixed') { setFixedStep(true); return; }
    setFixedStep(false);
    if (role === card.role) return;
    const handling = { ...current, [sport]: { role } };
    close();
    if (planned) {
      // A sport ASCEND plans: "Plan dit voor mij" switches it on, the role in the same Akkoord.
      void plan.toggleSport(planned, role === 'plan', { sportHandling: handling });
      return;
    }
    // Taking it off "Vaste dag" removes your appointments from planning: always a proposal first. Rows you moved or
    // skipped stay, and the proposal says so.
    const kept = card.role === 'fixed' ? keptFixedNote(plannedSessions, sport as CountedSportId, todayISO()) : undefined;
    void plan.changeSetting(`${def.label}: ${ROLE_LABEL[role].toLowerCase()}`, { sportHandling: handling }, role === 'off' ? `${def.label} telt niet meer mee.` : `${def.label} telt mee als je het doet.`, card.role === 'fixed' ? { alwaysAsk: true, ...(kept ? { notes: [kept] } : {}) } : {});
  }

  function saveFixed(slots: FixedSlot[], close: () => void) {
    close();
    const handling = { ...current, [sport]: { role: 'fixed' as const, fixed: slots } };
    const days = slots.map((s) => dayName(s.day)).join(' en ');
    void plan.changeSetting(`${def.label} vast op ${days}`, { sportHandling: handling }, `${def.label} staat vast op ${days}. De rest van je planning komt eromheen.`, { alwaysAsk: true });
  }

  return (
    <Sheet eyebrow="Sporten" title={def.label} line="Wat past bij jou?" onClose={onClose}>
      {(close) => (
        <>
          <ChoiceList<SportRole>
            label={`Wat er met ${def.label.toLowerCase()} gebeurt`}
            options={choices.map((r) => ({ value: r, label: ROLE_LABEL[r], note: ROLE_NOTE[r] }))}
            value={fixedStep ? 'fixed' : card.role ?? ('' as SportRole)}
            onPick={(r) => pick(r, close)}
          />
          {!def.plannable && !fixedStep && <p className="st-hint" style={{ marginLeft: 0 }}>Dit is nog niet te plannen. Een vaste dag of meetellen kan wel.</p>}
          {fixedStep && (
            <div style={{ marginTop: 20 }}>
              <FixedDaysStep initial={current[sport]?.fixed ?? []} busy={plan.busy} onSubmit={(slots) => saveFixed(slots, close)} />
            </div>
          )}
          {planned && card.role === 'plan' && (
            <>
              <p className="st-lab" style={{ marginTop: 24 }}>Per week</p>
              <Segmented<number>
                tall
                label={`${def.label} per week`}
                value={perWeek ?? 0}
                options={[{ value: 0, label: 'Auto' }, ...[1, 2, 3, 4, 5].map((n) => ({ value: n, label: `${n}×` }))]}
                onChange={(n) => { if (n === (perWeek ?? 0)) return; close(); void plan.setFrequency(planned, n === 0 ? undefined : n); }}
              />
              <p className="st-hint" style={{ marginLeft: 0 }}>{perWeek ? `${perWeek}× per week. De dagen worden voor je gekozen.` : 'Je weekschema bepaalt hoe vaak.'}</p>
            </>
          )}
        </>
      )}
    </Sheet>
  );
}
