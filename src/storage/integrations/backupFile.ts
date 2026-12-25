// Writes the same data as the envelope in a smaller file. An explanation that returns in many proposals is written once
// in `proposalTexts` (storage/core/migrationsCompact.ts), and only the top layers are indented: one record per line
// stays readable and searchable, while most of the indentation sat in the deep records.

import { CURRENT_BACKUP_SCHEMA_VERSION, type AscendBackupEnvelope } from './backupTypes';
import { packProposalTexts } from '../core/migrationsCompact';

// Up to this depth every part stands on its own line; deeper it is one line per record.
const READABLE_DEPTH = 3;

// Above READABLE_DEPTH this writes the text itself and knows no `toJSON` (a Date) and no holes in a list. An envelope
// has neither, because dates are text. Below that depth JSON.stringify does the work.
function write(value: unknown, depth: number, indent: string): string | undefined {
  if (depth >= READABLE_DEPTH || value === null || typeof value !== 'object') return JSON.stringify(value);
  const inner = indent + '  ';
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    const parts = value.map((v) => write(v, depth + 1, inner) ?? 'null');
    return `[\n${parts.map((p) => inner + p).join(',\n')}\n${indent}]`;
  }
  const parts: string[] = [];
  for (const [key, v] of Object.entries(value)) {
    const text = write(v, depth + 1, inner);
    // As JSON.stringify does: a field without a value (undefined, a function) is left out.
    if (text !== undefined) parts.push(`${inner}${JSON.stringify(key)}: ${text}`);
  }
  if (parts.length === 0) return '{}';
  return `{\n${parts.join(',\n')}\n${indent}}`;
}

/** The envelope with the texts of the proposals as references. The envelope passed in is not changed. */
export function packBackupEnvelope(envelope: AscendBackupEnvelope): AscendBackupEnvelope {
  const payload = envelope.payload as unknown as Record<string, unknown>;
  const proposals = payload.planChangeProposals;
  if (!Array.isArray(proposals) || proposals.length === 0) return envelope;
  const packed = packProposalTexts(proposals);
  if (Object.keys(packed.texts).length === 0) return envelope;
  // The table stands right before the proposals, so that whoever reads the file sees it first.
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(payload)) {
    if (key === 'planChangeProposals') {
      out.proposalTexts = packed.texts;
      out.planChangeProposals = packed.proposals;
    } else out[key] = v;
  }
  // Only schema 6 and higher can read references, so an older pre-import copy gets that number as soon as it holds one.
  return { ...envelope, backupSchemaVersion: Math.max(envelope.backupSchemaVersion, CURRENT_BACKUP_SCHEMA_VERSION), payload: out as unknown as AscendBackupEnvelope['payload'] };
}

/** The text of the file for "Back-up maken", the automatic backup and a pre-import copy. */
export function backupFileText(envelope: AscendBackupEnvelope): string {
  return write(packBackupEnvelope(envelope), 0, '') ?? '{}';
}
