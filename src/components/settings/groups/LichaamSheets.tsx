import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppData } from '../../../state/AppDataContext';
import { CHOICES, choiceShort } from '../../../data/settingsChoices';
import { INTENSITY, type Intensity } from '../../../data/workoutStructure';
import { addWeightEntry, freshLinkedWeight, hasHealthConnectWeight, latestWeight, weightsInUse, WEIGHT_REMINDER_DAYS } from '../../../engine/bodyWeight';
import type { HealthConnectFacts } from '../../../engine/settingsSummary';
import { askHealthConnectWeight, openHealthConnectSettings, syncHealthConnect } from '../../../storage/healthConnect';
import { TextButton } from '../../TextButton';
import { bodyFatLines, bodyFatTrend } from '../../../engine/bodyFat';
import { weightShown } from '../../../engine/weightTrend';
import { zoneBpm } from '../../../engine/heartRateZones';
import { resolveHrGapSec } from '../../../engine/hrTime';
import { resolveEasyJudge } from '../../../engine/easyRunVerdict';
import { heartRateProblem, type HeartRateField } from '../../../engine/inputLimits';
import { anchorLine, backAnchor, backLabel, showAnchorLines, typeAnchor } from '../../../engine/heartAnchors';
import type { AnchorField } from '../../../models/heartAnchor';
import type { SourceHeartAnchors } from '../../../models/sourceAnchors';
import { backRest, resolveSourceAnchors, restLine, restState, restToAuto, sourceLine, typeRest, type MorningRest } from '../../../engine/sourceAnchors';
import { getSourceAnchors, patchSettings, readMorningRest, readOwnMax, SOURCE_ANCHORS_EVENT, syncSourceAnchors } from '../../../storage/sourceAnchors';
import { ownMaxLine, resolveOwnMax, type MeasuredMax } from '../../../engine/ownMaxHr';
import { getConnection } from '../../../storage/externalActivities';
import type { AppSettings } from '../../../storage/databaseSettings';
import { withTimeout } from '../../../utils/withTimeout';
import { formatDayMonthNL } from '../../../utils/dates';
import { resolveFigureSetting } from '../../../engine/figureSettings';
import { formatNumberNL } from '../../../utils/number';
import { todayISO } from '../../../utils/dates';
import { syncWatchWorkouts } from '../../../storage/watchWorkouts';
import { NumberField } from '../../NumberField';
import { AutoTag, InfoButton } from '../../ui';
import { SettingsFieldRow, SettingsList, SettingsRow } from '../SettingsList';
import { InfoSheet, Sheet } from '../Sheet';
import { ChoiceFromDef } from './ChoiceFromDef';
import { rowHelpKey } from '../../../engine/settingsDefs/derive';

// Lichaamsgewicht: het getal groot, waar het vandaan komt, de schakelaars voor MacroFactor en
// Health Connect en de herinnering. Een eigen gewicht invullen kan, maar is de uitzondering.
// Health Connect staat er alleen als het aan staat of er al wegingen uit kwamen
// (docs/beslissingen/2026-11-04-gewicht-uit-health-connect.md).
export function WeightSheet({ onClose, health, reload }: { onClose: () => void; health?: HealthConnectFacts; reload?: () => void }) {
  const navigate = useNavigate();
  const { settings, updateSettings } = useAppData();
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
  // Met Gewichtstrend aan en genoeg wegingen staat de trend groot, met de laatste weging erbij
  // (engine/weightTrend.ts, docs/beslissingen/2026-11-09-gewichtstrend.md).
  const shown = weightShown(entries, settings.weightTrend);
  const trend = shown?.trend;
  const fresh = freshLinkedWeight(settings.weightEntries, settings.weightFromMacroFactor, settings.weightFromHealthConnect, today);
  const fromMf = last?.source === 'macrofactor';
  const fromHc = last?.source === 'health-connect';
  const hcOn = settings.weightFromHealthConnect !== false;
  const showHc = health?.enabled === true || hasHealthConnectWeight(settings.weightEntries);
  // Health Connect staat aan, maar je gewicht mag ASCEND nog niet lezen (bijvoorbeeld omdat je het
  // aanzette voordat ASCEND ook gewicht las): dan kun je het hier alsnog toestaan.
  // Pas vragen als de stand geladen is: zolang weightGranted nog onbekend is, niets tonen.
  const askWeight = health?.enabled === true && hcOn && health.weightGranted === false;
  const gewichtLine = health?.roundLines?.find((l) => l.startsWith('Gewicht'));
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
  // Het vetpercentage uit de weegschaal, als trend en alleen als je het wilt zien.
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
      <Sheet eyebrow="Lichaam" title="Lichaamsgewicht" onClose={onClose}>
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
              <SettingsRow
                id="gewichtstrend"
                title="Gewichtstrend gebruiken"
                kind="toggle"
                info={rowHelpKey('gewichtstrend')}
                checked={settings.weightTrend !== false}
                onChange={(on) => void updateSettings({ weightTrend: on })}
              />
              <SettingsRow id="gewicht-eigen" title="Gewicht bij eigen gewicht" info={rowHelpKey('gewicht-eigen')} value={choiceShort('gewichtEigen', settings.weightForLoad ?? 'trend')} onClick={() => setOwnPick(true)} />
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

            {/* Wat de laatste ronde aan gewicht opleverde, ook na Gewicht toestaan. */}
            {!askWeight && health?.enabled === true && hcOn && gewichtLine && (
              <p className="st-hint" style={{ marginLeft: 0, marginRight: 0 }} role="status">{gewichtLine}</p>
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
                      <NumberField tall unit="kg" decimals={1} value={kgDraft} placeholder={last ? formatNumberNL(last.kg, 1) : '85,6'} onChange={setKgDraft} />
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

// Hartslag: je drempel, je maximum en je hartslag in rust, en de zones in slagen per minuut. Onder drempel en
// maximum staat de herkomst (I-423); daaronder wat je bron zegt, en je rusthartslag uit je ochtenden (I-424 stap 2).
const ZONES: { level: Intensity; color: string }[] = [
  { level: 1, color: 'var(--color-status)' },
  { level: 2, color: 'var(--color-sage)' },
  { level: 3, color: 'var(--color-action)' },
  { level: 4, color: 'var(--color-danger-text)' },
];

const BACK_LIMIT_MS = 10_000;

export function HeartRateSheet({ onClose }: { onClose: () => void }) {
  const { settings, updateSettings, refresh } = useAppData();
  const hr = settings.heartRate ?? {};
  const [problem, setProblem] = useState<string | null>(null);
  // Het veld waarvan het getal dat je typte niet bewaard is: de regel eronder zegt dat, niet de herkomst van het oude getal.
  const [rejected, setRejected] = useState<AnchorField | null>(null);
  const [gapPick, setGapPick] = useState(false);
  const [sourcePick, setSourcePick] = useState(false);
  const [ownPick, setOwnPick] = useState(false);
  const [marginPick, setMarginPick] = useState(false);
  const judge = resolveEasyJudge(settings);
  // A typo like 1700 is not saved: the zones would be nonsense (engine/inputLimits.ts).
  const set = (field: HeartRateField, value: number | undefined) => {
    const why = heartRateProblem(field, value, hr);
    setProblem(why ?? null);
    setRejected(why && field !== 'restingHr' ? field : null);
    if (why) return;
    // Een getal dat je typt wordt een nieuwe regel in het verloop (engine/heartAnchors.ts, I-423).
    // Gebouwd uit wat er nu in de opslag staat, niet uit de kopie van dit blad: een ronde van de bronnen kan er net een
    // regel bij hebben gezet, en een oude kopie zou die terugschrijven. Daarna leest de app opnieuw.
    const make = (s: AppSettings) => (field === 'restingHr' ? typeRest(s, value, rest, todayISO()) : typeAnchor(s, field, value, todayISO()));
    if (make(settings)) pending.current = patchSettings(make).then(() => refresh());
  };
  // Eén tik terug naar de vorige regel, met een tijdsgrens en een zichtbare uitkomst.
  const [backBusy, setBackBusy] = useState(false);
  const goBack = async (field: AnchorField, toAuto = false) => {
    const make = (s: AppSettings) => (toAuto ? restToAuto(s, rest, todayISO()) : field === 'restingHr' ? backRest(s, rest, todayISO()) : backAnchor(s, field, todayISO()));
    if (!make(settings)) return;
    setBackBusy(true);
    setProblem(null);
    setRejected(null);
    try {
      const saved = patchSettings(make).then((ok) => {
        if (!ok) throw new Error('niet bewaard');
        return refresh();
      });
      pending.current = saved;
      await withTimeout(saved, BACK_LIMIT_MS);
    } catch {
      setProblem('Terugzetten lukte niet. Er is niets veranderd.');
    } finally {
      setBackBusy(false);
    }
  };
  const today = todayISO();
  const lines = showAnchorLines(settings);
  // Wat je bron zegt en het midden van je ochtenden: van het toestel gelezen, opnieuw na elke ronde (I-424 stap 2).
  const mode = resolveSourceAnchors(settings);
  const [src, setSrc] = useState<SourceHeartAnchors | undefined>(undefined);
  const [rest, setRest] = useState<MorningRest>({ days: 0 });
  const [own, setOwn] = useState<MeasuredMax | undefined>(undefined);
  const [linked, setLinked] = useState<string | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    const read = () => {
      void getSourceAnchors().then((v) => alive && setSrc(v)).catch(() => undefined);
      void readMorningRest().then((v) => alive && setRest(v));
      void readOwnMax().then((v) => alive && setOwn(v));
      void getConnection().then((c) => alive && setLinked(c ? 'intervals.icu' : undefined)).catch(() => undefined);
    };
    read();
    window.addEventListener(SOURCE_ANCHORS_EVENT, read);
    return () => {
      alive = false;
      window.removeEventListener(SOURCE_ANCHORS_EVENT, read);
    };
  }, []);
  const fromSource = mode === 'off' ? undefined : sourceLine(src, today, linked);
  const restText = restLine(settings, rest, today);
  const ownText = ownMaxLine(settings, own);
  const restBack = lines ? backLabel(settings, 'restingHr') : undefined;
  const restCanAuto = mode === 'auto' && restState(settings).kind === 'manual' && rest.value !== undefined;
  // Onder elk getal één regel met bron en leeftijd, en een knop terug naar de vorige regel.
  const note = (field: AnchorField) => {
    if (!lines) return null;
    if (rejected === field) return <p className="st-hint">Dit getal is nog niet bewaard. Er staat nog {hr[field] ?? 'niets'}.</p>;
    const line = anchorLine(settings, field, today);
    const back = backLabel(settings, field);
    if (!line && !back) return null;
    return (
      <>
        {line && <p className="st-hint" id={`hartslag-herkomst-${field}`}>{line}</p>}
        {back && <TextButton tone="action" size="xs" disabled={backBusy} onClick={() => void goBack(field)}>{back}</TextButton>}
      </>
    );
  };
  // De slagen op je horloge volgen de drempel: staat het sturen aan, dan draait er één ronde zodra
  // het blad sluit, niet bij elk getal dat je typt. Een opslag die nog loopt wacht de ronde af.
  const pending = useRef<Promise<unknown> | null>(null);
  useEffect(() => () => {
    pending.current?.then(() => syncWatchWorkouts({ force: true })).catch(() => {
      // Een achtergrondronde: een fout staat in de status van het horloge.
    });
  }, []);
  const zones = ZONES.map((z) => ({ ...z, bpm: zoneBpm(z.level, hr) })).filter((z) => z.bpm);
  return (
    <>
    <Sheet eyebrow="Lichaam" title="Hartslag" line="Uit Garmin Connect, bij je hartslagzones." onClose={onClose}>
      <SettingsList>
        {/* Het veld Drempel draagt de uitleg van de instelling Hartslag. */}
        <SettingsFieldRow id="hartslag-drempel" title="Drempel" info={rowHelpKey('hartslag')}>
          <span style={{ width: 120 }}><NumberField tall unit="bpm" value={hr.lthr} placeholder="--" onChange={(v) => set('lthr', v)} /></span>
        </SettingsFieldRow>
      </SettingsList>
      {note('lthr')}
      <SettingsList>
        <SettingsFieldRow id="hartslag-max" title="Maximaal">
          <span style={{ width: 120 }}><NumberField tall unit="bpm" value={hr.maxHr} placeholder="--" onChange={(v) => set('maxHr', v)} /></span>
        </SettingsFieldRow>
      </SettingsList>
      {note('maxHr')}
      {fromSource && <p className="st-hint" id="hartslag-bron" style={{ marginBottom: 12 }}>{fromSource}</p>}
      {ownText && <p className="st-hint" id="hartslag-eigen-lopen" style={{ marginBottom: 12 }}>{ownText}</p>}
      <SettingsList>
        <SettingsFieldRow id="hartslag-rust" title="In rust">
          <span style={{ width: 120 }}><NumberField tall unit="bpm" value={hr.restingHr} placeholder="--" onChange={(v) => set('restingHr', v)} /></span>
        </SettingsFieldRow>
      </SettingsList>
      {lines && restText && <p className="st-hint" id="hartslag-herkomst-restingHr">{restText}</p>}
      {restBack && <TextButton tone="dim" size="xs" disabled={backBusy} onClick={() => void goBack('restingHr')}>{restBack}</TextButton>}
      {restCanAuto && <TextButton tone="dim" size="xs" disabled={backBusy} onClick={() => void goBack('restingHr', true)}>Automatisch</TextButton>}
      {problem && <p className="st-hint" role="alert" style={{ color: 'var(--color-warning)' }}>{problem}</p>}
      {zones.length > 0 ? (
        <>
          <p className="st-lab" style={{ marginTop: 24 }}>Je zones</p>
          <div className="st-zones">
            {zones.map((z) => (
              <div key={z.level} className="st-zone">
                <i style={{ background: z.color }} />
                <span>{INTENSITY[z.level].label} <span style={{ color: 'var(--color-ink-dim)' }}>{INTENSITY[z.level].zone.replace('zone 4-5', 'zone 4 en 5')}</span></span>
                <span className="r">{z.bpm![0]} tot {z.bpm![1]} <small>bpm</small></span>
              </div>
            ))}
          </div>
        </>
      ) : (
        <p className="st-hint">Vul je drempel in, dan staan de zones in slagen per minuut.</p>
      )}
      {/* Spoor 9: hoe lang één meetpunt telt in je uitslag per zone (engine/hrTime.ts#resolveHrGapSec). */}
      <SettingsList>
        <SettingsRow id="hartslag-herkomst" kind="toggle" title="Getallen en herkomst tonen" checked={lines} info={rowHelpKey('hartslag-herkomst')} onChange={(on) => void updateSettings({ anchorLines: on })} />
        <SettingsRow id="hartslag-eigen-max" title="Maximum uit je lopen" value={choiceShort('eigenMaximum', resolveOwnMax(settings))} info={rowHelpKey('hartslag-eigen-max')} onClick={() => setOwnPick(true)} />
        <SettingsRow id="hartslag-bronnen" title="Getallen van je bronnen" value={choiceShort('horlogeGetallen', mode)} info={rowHelpKey('hartslag-bronnen')} onClick={() => setSourcePick(true)} />
        <SettingsRow id="hartslag-gat" title="Gat in je hartslag" value={choiceShort('hartslagGat', resolveHrGapSec(settings))} info={rowHelpKey('hartslag-gat')} onClick={() => setGapPick(true)} />
      </SettingsList>
      {/* Te hard of rond je grens bij een rustige loop (engine/easyRunVerdict.ts, I-328). */}
      <p className="st-lab" style={{ marginTop: 24 }}>Te hard of rond je grens</p>
      <SettingsList>
        <SettingsRow id="oordeel-marge" title="Marge bij te hard" value={choiceShort('oordeelMarge', judge.marginBpm)} info={rowHelpKey('oordeel-marge')} onClick={() => setMarginPick(true)} />
        <SettingsRow id="oordeel-zwaarte" kind="toggle" title="Zwaarte weegt mee" checked={judge.weighFeel} info={rowHelpKey('oordeel-zwaarte')} onChange={(on) => void updateSettings({ easyJudgeFeel: on })} />
        <SettingsRow id="oordeel-drift" kind="toggle" title="Drift weegt mee" checked={judge.weighDrift} info={rowHelpKey('oordeel-drift')} onChange={(on) => void updateSettings({ easyJudgeDrift: on })} />
      </SettingsList>
    </Sheet>
    {sourcePick && (
      <ChoiceFromDef
        def={CHOICES.horlogeGetallen}
        value={mode}
        onPick={(v) => void updateSettings({ sourceAnchors: v }).then(() => (v === 'off' ? undefined : syncSourceAnchors())).then((r) => (r?.changed ? refresh() : undefined)).catch(() => undefined)}
        onClose={() => setSourcePick(false)}
      />
    )}
    {ownPick && (
      <ChoiceFromDef
        def={CHOICES.eigenMaximum}
        value={resolveOwnMax(settings)}
        onPick={(v) => void updateSettings({ ownMaxHr: v }).then(() => (v === 'off' ? undefined : syncSourceAnchors())).then((r) => (r?.changed ? refresh() : undefined)).catch(() => undefined)}
        onClose={() => setOwnPick(false)}
      />
    )}
    {gapPick && <ChoiceFromDef def={CHOICES.hartslagGat} value={resolveHrGapSec(settings)} onPick={(v) => void updateSettings({ hrTimeMaxGapSec: v })} onClose={() => setGapPick(false)} />}
    {marginPick && <ChoiceFromDef def={CHOICES.oordeelMarge} value={judge.marginBpm} onPick={(v) => void updateSettings({ easyJudgeMargin: v })} onClose={() => setMarginPick(false)} />}
    </>
  );
}

// Figuur: man, vrouw of Automatisch (van de koppeling, anders een man). Het blad sluit na een keuze.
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
