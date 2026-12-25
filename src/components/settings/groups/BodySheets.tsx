import { isOutOfSight } from '../../../engine/settings/fixedSettings';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppData } from '../../../state/AppDataContext';
import { CHOICES, choiceShort } from '../../../data/settingsChoices';
import { addWeightEntry, freshLinkedWeight, hasHealthConnectWeight, latestWeight, weightsInUse, WEIGHT_REMINDER_DAYS } from '../../../engine/body/bodyWeight';
import type { HealthConnectFacts } from '../../../engine/settings/summary/summaryTypes';
import { askHealthConnectWeight, openHealthConnectSettings, syncHealthConnect } from '../../../storage/integrations/healthConnect';
import { TextButton } from '../../core/TextButton';
import { bodyFatLines, bodyFatTrend } from '../../../engine/body/bodyFat';
import { weightShown } from '../../../engine/body/weightTrend';
import { formatDayMonthNL, todayISO } from '../../../utils/dates';
import { resolveFigureSetting } from '../../../engine/settings/figureSettings';
import { formatNumberNL } from '../../../utils/number';
import { NumberField } from '../../core/NumberField';
import { AutoTag, InfoButton } from '../../core/ui';
import { SettingsFieldRow, SettingsList, SettingsRow } from '../SettingsList';
import { InfoSheet, Sheet } from '../Sheet';
import { ChoiceFromDef } from './ChoiceFromDef';
import { rowHelpKey } from '../../../engine/settings/settingsDefs/derive';

// Health Connect is only here when it is on, or when weights already came from it.
export function WeightSheet({ onClose, health, reload }: { onClose: () => void; health?: HealthConnectFacts; reload?: () => void }) {
  const navigate = useNavigate();
  const { settings, updateSettings } = useAppData();
  const inSight = (id: string) => !isOutOfSight(id, settings);
  const [reminder, setReminder] = useState(false);
  const [ownPick, setOwnPick] = useState(false);
  const [rangePick, setRangePick] = useState(false);
  const [self, setSelf] = useState(false);
  const [help, setHelp] = useState(false);
  const [fatHelp, setFatHelp] = useState(false);
  const [kgDraft, setKgDraft] = useState<number | undefined>();
  const today = todayISO();
  const entries = weightsInUse(settings.weightEntries, settings.weightFromMacroFactor, settings.weightFromHealthConnect);
  const last = latestWeight(entries);
  // With Gewichtstrend on and enough weights the trend is the large number, with the last weight next to it
  // (engine/body/weightTrend.ts).
  const shown = weightShown(entries, settings.weightTrend);
  const trend = shown?.trend;
  const fresh = freshLinkedWeight(settings.weightEntries, settings.weightFromMacroFactor, settings.weightFromHealthConnect, today);
  const fromMf = last?.source === 'macrofactor';
  const fromHc = last?.source === 'health-connect';
  const hcOn = settings.weightFromHealthConnect !== false;
  const showHc = health?.enabled === true || hasHealthConnectWeight(settings.weightEntries);
  // Health Connect is on but ASCEND may not read your weight yet, for example because you turned it on before ASCEND
  // could read weight. Ask only when the state is loaded: while weightGranted is unknown, show nothing.
  const askWeight = health?.enabled === true && hcOn && health.weightGranted === false;
  const weightLine = health?.roundLines?.find((l) => l.startsWith('Gewicht'));
  const [hcNote, setHcNote] = useState<{ text: string; open?: boolean } | null>(null);
  const hcBusy = useRef(false);

  async function changeHc(on: boolean) {
    await updateSettings({ weightFromHealthConnect: on });
    if (on && health?.enabled) {
      await syncHealthConnect({ force: true });
      reload?.();
    }
  }

  async function allowWeight() {
    if (hcBusy.current) return;
    hcBusy.current = true;
    setHcNote({ text: 'Even kijken bij Health Connect…' });
    try {
      const r = await askHealthConnectWeight();
      if (r.status === 'ok') setHcNote(null);
      else if (r.status === 'denied') setHcNote({ text: 'Nog geen toestemming om je gewicht te lezen. Vraagt Android het niet meer, sta het dan toe in Health Connect zelf.', open: true });
      else if (r.status === 'error') setHcNote({ text: r.message });
      else setHcNote({ text: 'Health Connect werkt alleen in de Android-app van ASCEND.' });
    } finally {
      hcBusy.current = false;
      reload?.();
    }
  }
  const days = settings.weightReminderDays ?? WEIGHT_REMINDER_DAYS;
  // The body fat from the scale, as a trend and only when you want to see it.
  const fat = settings.showBodyFat === false ? undefined : bodyFatTrend(entries);
  const fatText = fat ? bodyFatLines(fat) : undefined;

  async function save() {
    if (!kgDraft) return;
    await updateSettings({ weightEntries: addWeightEntry(settings.weightEntries, { date: today, kg: kgDraft, source: 'manual' }) });
    setSelf(false);
  }

  const basis = fresh?.basis ?? last?.basis;
  return (
    <>
      <Sheet eyebrow="Lijf en horloge" title="Lichaamsgewicht" onClose={onClose}>
        {(close) => (
          <>
            {last ? (
              <>
                <div className="st-hero"><span className="n">{formatNumberNL(shown?.kg ?? last.kg, 1)}</span><span className="u">kg</span></div>
                {trend && (
                  <div className="st-src" style={{ color: 'var(--color-ink)' }}>
                    <span className="st-num">{`Trend ${formatNumberNL(trend.kg, 1)} kg, laatste weging ${formatNumberNL(trend.latestKg, 1)} kg`}</span>
                  </div>
                )}
                <div className="st-src">
                  {(fromMf || fromHc) && <AutoTag />}
                  <span className="st-num">
                    {fromMf
                      ? `${basis === 'scale' ? 'Gewicht' : 'Trendgewicht'} uit MacroFactor, ${formatDayMonthNL(last.date)}`
                      : fromHc
                        ? `Uit Health Connect, ${formatDayMonthNL(last.date)}`
                        : `Zelf ingevuld, ${formatDayMonthNL(last.date)}`}
                  </span>
                  <InfoButton compact label="Uitleg: lichaamsgewicht" onClick={() => setHelp(true)} />
                </div>
                {trend && (
                  <p className="st-fat-note st-num">
                    {`Gemiddelde van ${trend.readings} wegingen sinds ${formatDayMonthNL(trend.from)}${trend.outliers > 0 ? `, ${trend.outliers === 1 ? 'een uitschieter' : `${trend.outliers} uitschieters`} niet meegeteld` : ''}`}
                  </p>
                )}
              </>
            ) : (
              <>
                <div className="st-hero"><span className="n dim">--,-</span><span className="u">kg</span></div>
                <div className="st-src">Nog geen gewicht ingevuld.</div>
              </>
            )}

            {fat && fatText && (
              <div className="st-fat">
                <div className="st-fat-line">
                  <span className="st-num">{fatText.fat}</span>
                  <InfoButton compact label="Uitleg: vetpercentage" onClick={() => setFatHelp(true)} />
                </div>
                {fatText.lean && <div className="st-fat-line dim"><span className="st-num">{fatText.lean}</span></div>}
                <p className="st-fat-note st-num">Gemiddelde van je laatste {fat.readings === 1 ? 'meting' : `${fat.readings} metingen`}, tot {formatDayMonthNL(fat.asOf)}</p>
              </div>
            )}

            <SettingsList className="mt-4">
              <SettingsRow
                id="gewicht-macrofactor"
                title="Uit MacroFactor"
                kind="toggle"
                checked={settings.weightFromMacroFactor !== false}
                onChange={(on) => void updateSettings({ weightFromMacroFactor: on })}
              />
              {showHc && (
                <SettingsRow
                  id="health-connect-gewicht"
                  title="Uit Health Connect"
                  kind="toggle"
                  info={rowHelpKey('health-connect-gewicht')}
                  checked={hcOn}
                  onChange={(on) => void changeHc(on)}
                />
              )}
              {inSight('gewichtstrend') && (
                <SettingsRow
                  id="gewichtstrend"
                  title="Gewichtstrend gebruiken"
                  kind="toggle"
                  info={rowHelpKey('gewichtstrend')}
                  checked={settings.weightTrend !== false}
                  onChange={(on) => void updateSettings({ weightTrend: on })}
                />
              )}
              {inSight('gewicht-eigen') && <SettingsRow id="gewicht-eigen" title="Gewicht bij eigen gewicht" info={rowHelpKey('gewicht-eigen')} value={choiceShort('gewichtEigen', settings.weightForLoad ?? 'trend')} onClick={() => setOwnPick(true)} />}
              <SettingsRow id="gewicht-periode" title="Overzicht Gewicht opent op" value={choiceShort('gewichtPeriode', settings.weightRange ?? '4w')} onClick={() => setRangePick(true)} />
              <SettingsRow id="herinnering-gewicht" title="Herinnering" value={CHOICES.herinnering.options.find((o) => o.value === days)?.label ?? 'Nooit'} onClick={() => setReminder(true)} />
            </SettingsList>

            {askWeight && (
              <div role="status">
                <p className="st-hint" style={{ marginLeft: 0, marginRight: 0 }}>{hcNote?.text ?? 'Health Connect staat aan, maar er is nog geen toestemming om je gewicht te lezen.'}</p>
                <div className="st-hint" style={{ marginTop: 0, marginLeft: 0 }}>
                  {hcNote?.open ? (
                    <TextButton onClick={() => void openHealthConnectSettings().then((ok) => !ok && setHcNote({ text: 'Health Connect ging niet open. Je vindt het in de instellingen van je telefoon.' }))}>Health Connect openen</TextButton>
                  ) : (
                    <TextButton onClick={() => void allowWeight()}>Gewicht toestaan</TextButton>
                  )}
                </div>
              </div>
            )}

            {/* What the last round gave for weight, also after Gewicht toestaan. */}
            {!askWeight && health?.enabled === true && hcOn && weightLine && (
              <p className="st-hint" style={{ marginLeft: 0, marginRight: 0 }} role="status">{weightLine}</p>
            )}

            <div className="st-btns">
              <button type="button" className="st-btn" onClick={() => { close(); navigate('/koppelen/macrofactor'); }}>Export inlezen</button>
              <button type="button" className="st-btn" onClick={() => setSelf((s) => !s)}>Zelf invullen</button>
            </div>

            {self && (
              <>
                <SettingsList className="mt-4">
                  <SettingsFieldRow id="gewicht-zelf" title="Trendgewicht">
                    <span style={{ width: 120 }}>
                      <NumberField tall unit="kg" decimals={1} value={kgDraft} placeholder={last ? formatNumberNL(last.kg, 1) : '71,6'} onChange={setKgDraft} />
                    </span>
                  </SettingsFieldRow>
                </SettingsList>
                <div className="st-btns">
                  <button type="button" className="st-btn" disabled={!kgDraft} onClick={() => void save()}>Opslaan</button>
                </div>
              </>
            )}
          </>
        )}
      </Sheet>
      {ownPick && (
        <ChoiceFromDef
          def={CHOICES.gewichtEigen}
          value={settings.weightForLoad ?? 'trend'}
          onPick={(v) => void updateSettings({ weightForLoad: v })}
          onClose={() => setOwnPick(false)}
        />
      )}
      {rangePick && (
        <ChoiceFromDef
          def={CHOICES.gewichtPeriode}
          value={settings.weightRange ?? '4w'}
          onPick={(v) => void updateSettings({ weightRange: v })}
          onClose={() => setRangePick(false)}
        />
      )}
      {reminder && (
        <ChoiceFromDef
          def={CHOICES.herinnering}
          value={days as 0 | 7 | 14 | 28}
          onPick={(v) => void updateSettings({ weightReminderDays: v })}
          onClose={() => setReminder(false)}
        />
      )}
      {help && <InfoSheet helpKey="gewicht" onClose={() => setHelp(false)} />}
      {fatHelp && <InfoSheet helpKey="vetpercentage" onClose={() => setFatHelp(false)} />}
    </>
  );
}

// 'auto' follows the source, and falls back on a man.
export function FigureSheet({ onClose }: { onClose: () => void }) {
  const { settings, updateSettings } = useAppData();
  return (
    <ChoiceFromDef
      def={CHOICES.figuur}
      value={resolveFigureSetting(settings)}
      onPick={(v) => void updateSettings({ figure: v })}
      onClose={onClose}
    />
  );
}
