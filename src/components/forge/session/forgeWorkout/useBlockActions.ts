// The actions of the table as one fixed set, so that an exercise only draws again when it changes itself.

import { useEffect, useMemo, useRef, type Dispatch, type SetStateAction } from 'react';
import { restoreDropped } from '../../../../engine/forge/session/forgeRows';
import type { BlockActions } from '../forgeWorkoutHelpers';
import type { useForgeDock } from '../useForgeDock';
import type { useForgeRowEdits } from '../useForgeRowEdits';
import type { ForgeSheetState } from '../useForgeSheets';
import type { exerciseActions } from './exerciseActions';
import type { tickActions } from './tickActions';
import type { ForgeHints } from './useForgeHints';

type Handlers = Omit<ReturnType<typeof tickActions>, 'answerLeft'>
  & Pick<ReturnType<typeof exerciseActions>, 'savePounds' | 'stepTo' | 'goToTurn'>
  & Pick<ReturnType<typeof useForgeRowEdits>, 'setExercise' | 'addSetLogged' | 'removeSetLogged' | 'undoRemove'>
  & Pick<ReturnType<typeof useForgeDock>, 'openField'>
  & { learnedUndo: () => void };

interface BlockActionDeps {
  // The handlers of this render; the actions always call the last ones.
  handlers: Handlers;
  sheets: ForgeSheetState;
  hints: ForgeHints;
  setColumn: Dispatch<SetStateAction<'target' | 'previous'>>;
  setFolded: Dispatch<SetStateAction<Record<string, boolean>>>;
  setBodyLoadSlot: (slot: string) => void;
}

export function useBlockActions({ handlers, sheets, hints, setColumn, setFolded, setBodyLoadSlot }: BlockActionDeps) {
  const { setCleanAsk, setPoundKept, setHeavier, setWhyOpen, setLighter, setNoFit } = hints;
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });
  const { setMenuFor, setRowMenu, setRirFor, setFillFor, setSpotterInfo, setSwapFor } = sheets;
  const actions = useMemo<BlockActions>(
    () => ({
      column: () => setColumn((c) => (c === 'target' ? 'previous' : 'target')),
      fold: (slot) => setFolded((f) => ({ ...f, [slot]: !f[slot] })),
      menu: (slot) => setMenuFor(slot),
      tick: (slot, rowId) => latest.current.tick(slot, rowId),
      open: (slot, rowId, name) => {
        setCleanAsk((c) => (c?.slot === slot ? null : c));
        latest.current.openField(slot, rowId, name);
      },
      take: (slot, rowId) => latest.current.take(slot, rowId),
      rowMenu: (slot, rowId) => setRowMenu({ slot, rowId }),
      rir: (slot, rowId) => setRirFor({ slot, rowId }),
      quickRir: (slot, rowId, rir) => latest.current.chooseQuickRir(slot, rowId, rir),
      poundSave: (slot) => latest.current.savePounds(slot),
      poundKeep: (slot) => setPoundKept((k) => ({ ...k, [slot]: true })),
      add: (slot) => latest.current.addSetLogged(slot, 'work'),
      remove: (slot, rowId) => latest.current.removeSetLogged(slot, rowId),
      restore: (slot) => latest.current.setExercise(slot, restoreDropped),
      undo: () => latest.current.undoRemove(),
      lighter: (slot) => latest.current.takeLighter(slot),
      heavier: (slot) => latest.current.takeHeavier(slot),
      keepHeavier: (slot) => setHeavier((l) => Object.fromEntries(Object.entries(l).filter(([k]) => k !== slot))),
      undoHeavier: (slot) => latest.current.undoHeavier(slot),
      heavierWhy: (slot) => setWhyOpen((w) => (w === slot ? null : slot)),
      unraise: (slot) => latest.current.takeBack(slot),
      keep: (slot) => setLighter((l) => Object.fromEntries(Object.entries(l).filter(([k]) => k !== slot))),
      fill: (slot) => setFillFor(slot),
      keepFit: (slot) => setNoFit((l) => Object.fromEntries(Object.entries(l).filter(([k]) => k !== slot))),
      spotter: () => setSpotterInfo(true),
      learnedUndo: () => latest.current.learnedUndo(),
      step: (slot, exerciseId) => latest.current.stepTo(slot, exerciseId),
      turn: (slot) => latest.current.goToTurn(slot),
      bodyLoad: (slot) => setBodyLoadSlot(slot),
      swapSheet: (slot) => setSwapFor(slot),
      band: (slot, band) => latest.current.chooseBand(slot, band),
      clean: (slot, rowId, clean) => latest.current.chooseClean(slot, rowId, clean),
    }),
    [setMenuFor, setRowMenu, setRirFor, setFillFor, setSpotterInfo, setSwapFor, setBodyLoadSlot, setColumn, setFolded, setCleanAsk, setPoundKept, setHeavier, setWhyOpen, setLighter, setNoFit],
  );
  return actions;
}
