// The shared row of sheets and moments that open by themselves (2026-11-26-important-advice-as-sheet.md).
// The important-advice sheet never opens while another sheet or moment is up: those register here while open.
// The first to register is in front; only the advice waits until it is in front. Nothing is stored.

import { useEffect, useId, useSyncExternalStore } from 'react';

let row: readonly string[] = [];
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

function joinSheetRow(id: string): () => void {
  if (!row.includes(id)) {
    row = [...row, id];
    emit();
  }
  return () => {
    if (!row.includes(id)) return;
    row = row.filter((x) => x !== id);
    emit();
  };
}

function sheetRowSnapshot(): readonly string[] {
  return row;
}

function subscribeSheetRow(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Register a sheet while `open` is true. Returns its own id (name plus one per place), so two places with the same
// sheet do not unregister each other.
export function useInSheetRow(name: string, open = true): string {
  const id = `${name}:${useId()}`;
  useEffect(() => (open ? joinSheetRow(id) : undefined), [id, open]);
  return id;
}

// The row as it is now.
export function useSheetRow(): readonly string[] {
  return useSyncExternalStore(subscribeSheetRow, sheetRowSnapshot, sheetRowSnapshot);
}
