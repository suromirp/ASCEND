import { useState } from 'react';
import type { RowRef } from '../../../engine/forge/session/forgeInput';

export function useForgeSheets(startFinishing: boolean, startShort = false) {
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [swapFor, setSwapFor] = useState<string | null>(null);
  // The exercise you pick a superset for.
  const [supersetFor, setSupersetFor] = useState<string | null>(null);
  const [noteFor, setNoteFor] = useState<string | null>(null);
  // The same sheet as the card in the header.
  const [artFor, setArtFor] = useState<string | null>(null);
  const [rirFor, setRirFor] = useState<{ slot: string; rowId: string } | null>(null);
  const [fillFor, setFillFor] = useState<string | null>(null);
  const [addOnFor, setAddOnFor] = useState<string | null>(null);
  // The weights of your gym: opened for one exercise, or for the whole training (`null` slot).
  const [gearFor, setGearFor] = useState<{ slot: string | null } | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const [spotterInfo, setSpotterInfo] = useState(false);
  const [workoutMenu, setWorkoutMenu] = useState(false);
  // "Verkorte versie", from the menu of the training or from "Minder tijd vandaag" on Vandaag.
  const [shortOpen, setShortOpen] = useState(startShort);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [finishing, setFinishing] = useState(startFinishing);
  const [showGuide, setShowGuide] = useState(false);
  const [rowMenu, setRowMenu] = useState<RowRef | null>(null);
  return { menuFor, setMenuFor, swapFor, setSwapFor, supersetFor, setSupersetFor, noteFor, setNoteFor, artFor, setArtFor, rirFor, setRirFor, fillFor, setFillFor, addOnFor, setAddOnFor, gearFor, setGearFor, logOpen, setLogOpen, spotterInfo, setSpotterInfo, workoutMenu, setWorkoutMenu, shortOpen, setShortOpen, confirmDiscard, setConfirmDiscard, finishing, setFinishing, showGuide, setShowGuide, rowMenu, setRowMenu };
}

export type ForgeSheetState = ReturnType<typeof useForgeSheets>;
