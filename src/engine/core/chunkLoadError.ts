// A screen that could not load because the connection was gone, such as a fresh start offline before the service
// worker has everything. Browsers word this differently, hence the patterns.

const CHUNK_PATTERNS = [
  /dynamically imported module/i,
  /importing a module script failed/i,
  /loading (css )?chunk [\w-]+ failed/i,
];

export function isChunkLoadError(error: { message?: string } | null | undefined): boolean {
  const message = error?.message ?? '';
  return CHUNK_PATTERNS.some((p) => p.test(message));
}

export const CHUNK_TITLE = 'Dit scherm kon niet laden';
export const CHUNK_LINE = 'Het kon niet laden, waarschijnlijk omdat je geen verbinding hebt. Zodra je weer online bent, opent het. De rest werkt gewoon.';
