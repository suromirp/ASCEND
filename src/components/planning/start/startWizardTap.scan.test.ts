import { describe, expect, it } from 'vitest';
import raw from './StartWizard.tsx?raw';

// Without the comment lines, because the names stand there too.
const src = raw.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');

// A double tap on an answer or on "Volgende" lands on the next question, so one capture handler guards all
// of them.
describe('the start: every button in a question is guarded against a too early tap', () => {
  it('the safety net around the questions reads tooSoon in the capture phase', () => {
    expect(src).toMatch(/onClickCapture=\{\(e\) => \{ if \(tooSoon\(\)\) \{ e\.preventDefault\(\); e\.stopPropagation\(\); \} \}\}/);
  });
  it('all buttons, choices and De rest overslaan are inside the safety net', () => {
    const open = src.indexOf('onClickCapture=');
    const close = src.lastIndexOf('</div>\n        )}\n      </Sheet>');
    expect(open).toBeGreaterThan(0);
    expect(close).toBeGreaterThan(open);
    for (const needle of ['onClick=', 'onPick=', 'De rest overslaan', 'Nog geen datum']) {
      let at = src.indexOf(needle);
      while (at !== -1) {
        expect(at > open && at < close, `${needle} op positie ${at}`).toBe(true);
        at = src.indexOf(needle, at + 1);
      }
    }
  });
});
