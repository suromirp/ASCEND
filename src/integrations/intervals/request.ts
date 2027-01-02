// One request to intervals.icu, with its time limits and errors.

import { IntervalsError, MESSAGES, type IntervalsConnection, normalizeConnection, basicAuthHeader } from './connection';

// The headers must come within WAIT_MS, and after that every piece of the body may take WAIT_MS too, so that a large
// answer over a slow but living line still arrives. The whole call never takes longer than TOTAL_MS, also when it keeps
// dripping.
const INTERVALS_WAIT_MS = 15_000;
export const INTERVALS_TOTAL_MS = 120_000;

export interface FetchOptions {
  fetchImpl?: typeof fetch;
  // Stops a download nobody waits for any more.
  signal?: AbortSignal;
}

// `alive` says that something just came in, so the clock of WAIT_MS starts again. The limit does not wait for the
// abort: a read that ignores the signal does not hang either.
async function withinLimit<T>(work: (signal: AbortSignal, alive: () => void) => Promise<T>, stop?: AbortSignal): Promise<T> {
  const controller = new AbortController();
  let idle: ReturnType<typeof setTimeout> | undefined;
  let over = false;
  let fire: () => void = () => undefined;
  const limit = new Promise<never>((_, reject) => {
    fire = () => {
      if (over) return;
      over = true;
      // Reject first: the abort makes the work fail too, and the time-out is the answer that counts.
      reject(new IntervalsError('network', MESSAGES.network));
      controller.abort();
    };
  });
  const alive = () => {
    if (over) return;
    clearTimeout(idle);
    idle = setTimeout(fire, INTERVALS_WAIT_MS);
  };
  alive();
  const total = setTimeout(fire, INTERVALS_TOTAL_MS);
  stop?.addEventListener('abort', fire, { once: true });
  try {
    return await Promise.race([work(controller.signal, alive), limit]);
  } finally {
    over = true;
    clearTimeout(idle);
    clearTimeout(total);
  }
}

// Read piece by piece, so that every piece extends the clock. An answer without a readable stream (made up in a test)
// is read at once, under the same clock.
async function readBody(response: Response, alive: () => void): Promise<string> {
  const reader = response.body && typeof response.body.getReader === 'function' ? response.body.getReader() : undefined;
  try {
    if (!reader) return await response.text();
    const decoder = new TextDecoder();
    let text = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      alive();
      text += decoder.decode(value, { stream: true });
    }
    return text + decoder.decode();
  } catch {
    throw new IntervalsError('response', MESSAGES.response);
  }
}

async function readBytes(response: Response, alive: () => void, maxBytes: number): Promise<Uint8Array> {
  const reader = response.body && typeof response.body.getReader === 'function' ? response.body.getReader() : undefined;
  try {
    if (!reader) return new Uint8Array(await response.arrayBuffer());
    const parts: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      alive();
      size += value.length;
      if (size > maxBytes) throw new Error('too large');
      parts.push(value);
    }
    const all = new Uint8Array(size);
    let at = 0;
    for (const part of parts) {
      all.set(part, at);
      at += part.length;
    }
    return all;
  } catch {
    throw new IntervalsError('response', MESSAGES.response);
  }
}

// The error mapping is the same for every endpoint, so that the user reads the same sentence for the same problem.
async function getBody<T>(
  connection: IntervalsConnection,
  urlFor: (athleteId: string) => string,
  options: FetchOptions,
  accept: string,
  read: (response: Response, alive: () => void) => Promise<T>,
): Promise<T> {
  const { athleteId, apiKey } = normalizeConnection(connection);
  const doFetch = options.fetchImpl ?? fetch;
  return withinLimit(async (signal, alive) => {
    let response: Response;
    try {
      response = await doFetch(urlFor(athleteId), {
        method: 'GET',
        headers: { Authorization: basicAuthHeader(apiKey), Accept: accept },
        signal,
      });
    } catch {
      // Offline, blocked, timed out: all the same to the user.
      throw new IntervalsError('network', MESSAGES.network);
    }

    if (response.status === 401) throw new IntervalsError('auth', MESSAGES.auth);
    if (response.status === 403 || response.status === 404) throw new IntervalsError('athlete', MESSAGES.athlete);
    if (response.status === 429) throw new IntervalsError('rate', MESSAGES.rate);
    if (response.status >= 500) throw new IntervalsError('server', MESSAGES.server);
    if (!response.ok) throw new IntervalsError('response', MESSAGES.response);

    // The headers are in: from now on the clock counts per piece of the body.
    alive();
    return read(response, alive);
  }, options.signal);
}

export function getJson(connection: IntervalsConnection, urlFor: (athleteId: string) => string, options: FetchOptions): Promise<unknown> {
  return getBody(connection, urlFor, options, 'application/json', async (response, alive) => {
    const text = await readBody(response, alive);
    try {
      return JSON.parse(text) as unknown;
    } catch {
      throw new IntervalsError('response', MESSAGES.response);
    }
  });
}

/** A file, never larger than `maxBytes`. */
export function getFile(connection: IntervalsConnection, urlFor: (athleteId: string) => string, options: FetchOptions, maxBytes: number): Promise<Uint8Array> {
  return getBody(connection, urlFor, options, '*/*', (response, alive) => readBytes(response, alive, maxBytes));
}

// The parsed body, when there is one. 404 on a delete is no error: the event is gone.
export async function writeRequest(
  connection: IntervalsConnection,
  url: string,
  method: 'POST' | 'PUT' | 'DELETE',
  body: unknown,
  options: FetchOptions,
  accept404 = false,
): Promise<{ status: number; body: unknown }> {
  const { apiKey } = normalizeConnection(connection);
  const doFetch = options.fetchImpl ?? fetch;
  return withinLimit(async (signal, alive) => {
    let response: Response;
    try {
      response = await doFetch(url, {
        method,
        headers: { Authorization: basicAuthHeader(apiKey), Accept: 'application/json', 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal,
      });
    } catch {
      throw new IntervalsError('network', MESSAGES.network);
    }
    if (response.status === 401) throw new IntervalsError('auth', MESSAGES.auth);
    if (response.status === 403) throw new IntervalsError('write', MESSAGES.write);
    if (response.status === 404) {
      if (accept404) return { status: 404, body: undefined };
      throw new IntervalsError('athlete', MESSAGES.athlete);
    }
    if (response.status === 429) throw new IntervalsError('rate', MESSAGES.rate);
    if (response.status >= 500) throw new IntervalsError('server', MESSAGES.server);
    if (response.status === 400 || response.status === 422) throw new IntervalsError('rejected', MESSAGES.rejected);
    if (!response.ok) throw new IntervalsError('response', MESSAGES.response);
    alive();
    const text = await readBody(response, alive);
    let parsed: unknown;
    try {
      parsed = text ? (JSON.parse(text) as unknown) : undefined;
    } catch {
      throw new IntervalsError('response', MESSAGES.response);
    }
    return { status: response.status, body: parsed };
  });
}
