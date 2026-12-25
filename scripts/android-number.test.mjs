import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { androidNumber } from './android-number.mjs';

const at = (iso) => Date.parse(iso);

describe('the number of an Android build', () => {
  it('is far above every number the run of the workflow ever gave', () => {
    expect(androidNumber(at('2026-12-23T09:00:00Z'), ['refs/tags/apk-943', 'apk-1194'])).toBe(8553);
  });

  it('keeps rising without any earlier release to look at', () => {
    const first = androidNumber(at('2026-12-23T09:00:00Z'), []);
    expect(androidNumber(at('2026-12-23T10:00:00Z'), [])).toBe(first + 1);
    expect(first).toBe(8553);
  });

  it('gives a second release within the hour the next number, and so does a release from a clock ahead', () => {
    expect(androidNumber(at('2026-12-23T09:59:00Z'), ['apk-8553'])).toBe(8554);
    expect(androidNumber(at('2026-12-23T09:59:00Z'), ['apk-8600', 'apk-8553'])).toBe(8601);
  });

  it('reads no number from another tag', () => {
    expect(androidNumber(at('2026-12-23T09:00:00Z'), ['v99999', 'apk-99999-try', 'refs/heads/apk-99999', ''])).toBe(8553);
  });

  it('gives the app and its release one and the same number in the workflow, and never the run number', () => {
    const workflow = readFileSync(new URL('../.github/workflows/android.yml', import.meta.url), 'utf8');
    expect(workflow).not.toContain('github.run_number');
    expect(workflow).toContain('ASCEND_VERSION_CODE: ${{ steps.number.outputs.number }}');
    expect(workflow).toContain('NUMBER: ${{ needs.build.outputs.number }}');
  });
});
