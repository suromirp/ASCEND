// Type guards for reading JSON from outside: backups, files and APIs.

export const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
