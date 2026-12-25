import { describe, expect, it } from 'vitest';

// Words the owner does not want to read or hear anywhere in the app. The name of a research file may hold one.
const BANNED = /dribb/i;
const ALLOWED = /Wandelen en dribbelen voor beginners\.md/g;

const sources = import.meta.glob(['../**/*.{ts,tsx}', '!../**/*.test.{ts,tsx}'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

describe('words the app never uses', () => {
  it('no source file holds one', () => {
    const found = Object.entries(sources)
      .filter(([, source]) => BANNED.test(source.replace(ALLOWED, '')))
      .map(([file]) => file);
    expect(found).toEqual([]);
  });
});
