// Data fields for your watch (/horloge/datavelden): per kind of training the watch data pages on a round screen,
// with advice and why, two own versions and the steps to set it on the watch. Plans and changes nothing; logic in
// engine/integrations/watchFields.ts.

import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { WatchFieldSheet } from '../components/integrations/watch/WatchFieldSheet';
import { WatchPager } from '../components/integrations/watch/WatchPager';
import { WatchStepsCard } from '../components/integrations/watch/WatchStepsCard';
import { TextButton } from '../components/core/TextButton';
import { Card, Chip, Eyebrow, PageHeader, SecondaryButton, Segmented } from '../components/core/ui';
import { jumpRoute } from '../components/settings/jump';
import {
  WATCH_BOTH_TAKEN,
  WATCH_KINDS,
  WATCH_SLOT_NAME,
  canPickField,
  cleanWatchFieldStore,
  copyOfAdvice,
  isWatchKind,
  pickField,
  restoreVersion,
  replacedLine,
  resolveVersion,
  saveLine,
  resolveWatchModel,
  storeWith,
  versionDiff,
  watchAdvice,
  watchPageState,
  withFieldCount,
  withPageAdded,
  withPageRemoved,
  type WatchKindId,
  type WatchSaveState,
  type WatchSlot,
  type WatchTab,
  type WatchVersion,
} from '../engine/integrations/watchFields';
import { useAppData } from '../state/AppDataContext';
import { TimeoutError, withTimeout } from '../utils/withTimeout';

type Tab = WatchTab;
const SLOT_NAME = WATCH_SLOT_NAME;
const UNDO_MS = 6000;
const SAVE_MS = 5000;

// Another ?soort= in the address is a fresh start of the page, also when open.
export function WatchFieldsPage() {
  const [params] = useSearchParams();
  const asked = params.get('soort');
  return <WatchFieldsInner key={asked ?? ''} asked={asked} />;
}

function WatchFieldsInner({ asked }: { asked: string | null }) {
  const { settings, updateSettings } = useAppData();
  const navigate = useNavigate();
  const model = resolveWatchModel(settings.watchModel);
  // Without ?soort= the page opens on Zone 2; an unknown kind gives the empty state.
  const [kind, setKind] = useState<WatchKindId | undefined>(() => (asked === null ? 'zone2' : isWatchKind(asked) ? asked : undefined));
  const [tab, setTab] = useState<Tab>('advice');
  const [page, setPage] = useState(0);
  const [sheet, setSheet] = useState<{ page: number; cell: number } | null>(null);
  const [notice, setNotice] = useState<string>();
  const [saveState, setSaveState] = useState<WatchSaveState>('idle');
  const [undo, setUndo] = useState<{ kind: WatchKindId; slot: WatchSlot; version: WatchVersion }>();
  const undoTimer = useRef<number | undefined>(undefined);
  const busy = useRef(false);
  useEffect(() => () => window.clearTimeout(undoTimer.current), []);

  const state = watchPageState(settings, kind, model);
  const advice = watchAdvice(kind, model);
  const store = settings.watchFieldVersions;

  if (state === 'off') {
    return (
      <div className="animate-page-in flex flex-col gap-5 px-4 pb-10 pt-6">
        <PageHeader eyebrow="Je horloge" title="Datavelden" fallback="/koppelen/horloge" />
        <Card className="flex flex-col gap-3">
          <p className="font-display text-xl" style={{ color: 'var(--color-ink)' }}>Datavelden staan uit.</p>
          <p className="text-sm" style={{ color: 'var(--color-ink-dim)' }}>Zet ze aan bij Instellingen.</p>
          <div className="flex"><SecondaryButton onClick={() => { const r = jumpRoute('laat-zien', { jumpTo: 'datavelden' }); navigate(r.to, { state: r.state }); }}>Naar Instellingen</SecondaryButton></div>
        </Card>
      </div>
    );
  }

  const slot: WatchSlot | undefined = tab === 'advice' ? undefined : tab;
  const resolved = kind && slot ? resolveVersion(store, kind, slot, model) : undefined;
  const pages: string[][] = slot ? (resolved?.version.pages ?? []) : (advice?.pages.map((p) => p.fields) ?? []);
  const shownPage = Math.min(page, Math.max(0, pages.length - 1));
  const replaced = replacedLine(resolved?.replaced ?? 0);

  // One save at a time: a second tap before the first is stored would compute on old state and overwrite it. Every
  // successful save drops an open undo, since the place may be rewritten.
  const save = async (next: ReturnType<typeof storeWith>, keepUndo = false): Promise<boolean> => {
    if (busy.current) return false;
    busy.current = true;
    // The time limit shows "duurt lang" after five seconds but never says it failed while writing still runs: the
    // real result comes from the write.
    const write = updateSettings({ watchFieldVersions: next });
    try {
      try {
        await withTimeout(write, SAVE_MS);
      } catch (e) {
        if (!(e instanceof TimeoutError)) throw e;
        setSaveState('slow');
        await write;
      }
      setSaveState('idle');
      if (!keepUndo) {
        window.clearTimeout(undoTimer.current);
        setUndo(undefined);
      }
      return true;
    } catch (e) {
      setSaveState('failed');
      console.warn('Datavelden opslaan lukte niet', e);
      return false;
    } finally {
      busy.current = false;
    }
  };

  const pickKind = (id: WatchKindId) => {
    setKind(id);
    setTab('advice');
    setPage(0);
    setNotice(undefined);
    setSheet(null);
    setSaveState((s) => (s === 'failed' ? 'idle' : s));
  };
  const changeTab = (next: Tab) => {
    setTab(next);
    setNotice(undefined);
    setSheet(null);
  };

  const openCell = (p: number, cell: number) => {
    if (!kind) return;
    if (!canPickField(store, kind, tab)) {
      setNotice(WATCH_BOTH_TAKEN);
      return;
    }
    setNotice(undefined);
    setSheet({ page: p, cell });
  };

  const applyField = async (fieldId: string) => {
    if (!kind || !sheet) return;
    const pick = pickField(store, kind, tab, sheet.page, sheet.cell, fieldId, model);
    if (!pick.changed) {
      if (pick.notice) setNotice(pick.notice);
      return;
    }
    // After waiting, version and line belong to the kind of the tap: if you moved to another kind, the page goes back
    // to where the choice landed.
    if (await save(pick.store)) {
      setKind(kind);
      setTab(pick.tab);
      setNotice(pick.notice);
    }
  };

  const edit = (next: WatchVersion): Promise<boolean> => (kind && slot ? save(storeWith(store, kind, slot, next)) : Promise.resolve(false));

  const resetToAdvice = async () => {
    if (!kind || !slot) return;
    const before = cleanWatchFieldStore(store).store?.[kind]?.[slot];
    if (await save(storeWith(store, kind, slot, undefined))) {
      setTab('advice');
      setNotice(undefined);
      if (before) {
        setUndo({ kind, slot, version: before });
        window.clearTimeout(undoTimer.current);
        undoTimer.current = window.setTimeout(() => setUndo(undefined), UNDO_MS);
      }
    }
  };

  const undoReset = async () => {
    if (!undo) return;
    const back = restoreVersion(store, undo.kind, undo.slot, undo.version);
    // The place is filled again meanwhile: the undo lapses.
    if (!back.ok) {
      window.clearTimeout(undoTimer.current);
      setUndo(undefined);
      return;
    }
    // The button stays until the restore is stored; on failure it gets six more seconds so "Probeer het opnieuw"
    // works.
    window.clearTimeout(undoTimer.current);
    if (await save(back.store)) {
      setKind(undo.kind);
      setTab(undo.slot);
    } else {
      undoTimer.current = window.setTimeout(() => setUndo(undefined), UNDO_MS);
    }
  };

  const diff = slot && resolved ? versionDiff(resolved.version, advice, model) : [];
  const advisedAt = sheet && advice ? advice.pages[sheet.page]?.fields[sheet.cell] : undefined;
  const currentAt = sheet ? pages[sheet.page]?.[sheet.cell] : undefined;

  return (
    <div className="animate-page-in flex flex-col gap-5 px-4 pb-10 pt-6">
      <PageHeader eyebrow="Je horloge" title="Datavelden" fallback="/koppelen/horloge" />

      <div className="flex flex-wrap gap-2" role="group" aria-label="Soort training">
        {WATCH_KINDS.map((k) => (
          <Chip key={k.id} selected={k.id === kind} onClick={() => pickKind(k.id)}>{k.label}</Chip>
        ))}
      </div>

      {state === 'noAdvice' || !advice ? (
        <Card className="flex flex-col gap-2">
          <p className="font-display text-xl" style={{ color: 'var(--color-ink)' }}>Voor deze training is er geen advies.</p>
          <p className="text-sm" style={{ color: 'var(--color-ink-dim)' }}>Kies een soort die erop lijkt.</p>
        </Card>
      ) : (
        <>
          <Segmented<Tab>
            tall
            label="Advies of eigen versie"
            value={tab}
            onChange={changeTab}
            options={[{ value: 'advice', label: 'Advies' }, { value: 'v2', label: 'Versie 2' }, { value: 'v3', label: 'Versie 3' }]}
          />

          {slot && !resolved ? (
            <Card className="flex flex-col gap-3">
              <p className="text-sm" style={{ color: 'var(--color-ink-dim)' }}>{SLOT_NAME[slot]} is nog leeg.</p>
              <div className="flex"><SecondaryButton onClick={() => void save(storeWith(store, advice.kind, slot, copyOfAdvice(advice)))}>Begin met een kopie van het advies</SecondaryButton></div>
            </Card>
          ) : (
            <section key={`${kind}-${tab}`} className="mx-row-in flex flex-col gap-3" aria-label="Het horloge">
              <div>
                {slot && <p className="text-sm" style={{ color: 'var(--color-ink-dim)' }}>Jouw versie. Advies voor deze pagina:</p>}
                <p className="text-base" style={{ color: 'var(--color-ink)' }}>
                  {advice.pages[shownPage]?.why ?? 'Deze pagina staat niet in het advies.'}
                </p>
              </div>
              <WatchPager
                model={model}
                pages={pages}
                page={shownPage}
                onPageChange={setPage}
                selected={sheet ?? undefined}
                onPick={openCell}
                contentKey={`${kind}-${tab}`}
              />
              <p className="text-center text-xs" style={{ color: 'var(--color-ink-dim)' }}>De cijfers zijn voorbeelden. Je horloge kan een veld op een andere plek zetten.</p>
              {replaced && <p className="text-sm" style={{ color: 'var(--color-warning)' }}>{replaced}</p>}
            </section>
          )}

          {notice && <p role="status" className="text-sm" style={{ color: 'var(--color-ink)' }}>{notice}</p>}

          {slot && resolved && (
            <Card className="flex flex-col gap-3">
              <Eyebrow>Velden op deze pagina</Eyebrow>
              <Segmented<number>
                tall
                label="Aantal velden"
                value={resolved.version.pages[shownPage]?.length}
                onChange={(n) => void edit(withFieldCount(resolved.version, shownPage, n, model, advice))}
                options={[1, 2, 3, 4].map((n) => ({ value: n, label: String(n) }))}
              />
              <div className="flex items-center justify-between gap-3">
                <SecondaryButton
                  disabled={resolved.version.pages.length >= model.maxPages}
                  onClick={() => {
                    const added = resolved.version.pages.length;
                    // The new page appears only once it is stored.
                    void edit(withPageAdded(resolved.version, model)).then((ok) => ok && setPage(added));
                  }}
                >
                  Pagina erbij
                </SecondaryButton>
                {resolved.version.pages.length > 1 && (
                  <TextButton tone="dim" onClick={() => void edit(withPageRemoved(resolved.version, shownPage))}>Pagina weghalen</TextButton>
                )}
              </div>
              {diff.length > 0 ? (
                <div className="flex flex-col gap-1.5 border-t pt-3" style={{ borderColor: 'var(--color-card-border)' }}>
                  <Eyebrow>Anders dan het advies</Eyebrow>
                  {diff.map((line) => <p key={line} className="text-sm" style={{ color: 'var(--color-ink)' }}>{line}</p>)}
                </div>
              ) : (
                <p className="text-sm" style={{ color: 'var(--color-ink-dim)' }}>Je versie is gelijk aan het advies.</p>
              )}
            </Card>
          )}

          {slot && resolved && <div className="flex"><TextButton onClick={() => void resetToAdvice()}>Terug naar advies</TextButton></div>}
          {undo && (
            <p role="status" className="flex items-center gap-2 text-sm" style={{ color: 'var(--color-ink)' }}>
              Teruggezet.
              <TextButton tone="dim" onClick={() => void undoReset()}>Ongedaan maken</TextButton>
            </p>
          )}
          {saveLine(saveState) && <p role="alert" className="text-sm" style={{ color: 'var(--color-warning)' }}>{saveLine(saveState)}</p>}

          {pages.length > 0 && <WatchStepsCard pages={pages} model={model} advice={advice} />}
        </>
      )}

      {sheet && currentAt && (
        <WatchFieldSheet
          model={model}
          page={sheet.page}
          cell={sheet.cell}
          current={currentAt}
          advised={advisedAt}
          onPick={(id) => void applyField(id)}
          onClose={() => setSheet(null)}
        />
      )}
    </div>
  );
}
