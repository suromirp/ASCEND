import { afterAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { brokenPointers, check } from './pointers.mjs';

const top = mkdtempSync(join(tmpdir(), 'pointers-'));
afterAll(() => rmSync(top, { recursive: true, force: true }));
const write = (path, content = 'x') => {
  mkdirSync(dirname(join(top, path)), { recursive: true });
  writeFileSync(join(top, path), content);
};
write('admin/docs/decisions/2026-01-01-there.md');
write('admin/background/vision/A design.md');
const admin = join(top, 'admin');

describe('pointers to the private repository', () => {
  it('accepts a decision by its path or its name, and a report with a space', () => {
    expect(brokenPointers('`ascend-admin/docs/decisions/2026-01-01-there.md`, `2026-01-01-there.md`, `ascend-admin/background/vision/A design.md`', admin)).toEqual([]);
    expect(brokenPointers('`ascend-admin/background/maintenance/YYYY-MM-DD-pathfinder.md`, `ascend-admin/docs/decisions/`', admin)).toEqual([]);
  });

  it('reports a decision and a report that do not exist, and a right name in a wrong folder', () => {
    expect(brokenPointers('See 2026-01-01-gone.md.', admin)).toEqual(['2026-01-01-gone.md']);
    expect(brokenPointers("source: 'ascend-admin/docs/decisions/2026-01-01-gone.md, decision 3'", admin)).toEqual(['docs/decisions/2026-01-01-gone.md']);
    expect(brokenPointers('`ascend-admin/background/vision/Gone design.md`', admin)).toEqual(['background/vision/Gone design.md']);
    expect(brokenPointers('`ascend-admin/docs/2026-01-01-there.md`', admin)).toEqual(['docs/2026-01-01-there.md']);
  });

  it('names the file that points to nothing', () => {
    write('app/src/a.ts', '// Decision: 2026-01-01-gone.md.\n');
    write('app/docs/b.md', '`2026-01-01-there.md`\n');
    const app = join(top, 'app');
    execFileSync('git', ['init', '-q'], { cwd: app });
    execFileSync('git', ['add', '.'], { cwd: app });
    expect(check(admin, app)).toEqual(['src/a.ts: 2026-01-01-gone.md']);
  });
});
