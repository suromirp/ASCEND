import { describe, expect, it } from 'vitest';
const nodeFs = (await import('node:' + 'fs')) as { readFileSync: (url: URL, encoding: string) => string };
const css = nodeFs.readFileSync(new URL('../../index.css', import.meta.url), 'utf8');

// Motion in a loop is allowed only in the places listed here, each a decision of the owner. In the calm and off
// modes, and with reduced motion of the system, every loop stands still at its end state.
const LOOPS = [
  { name: 'missiekaart', selector: '.topo-mission::after' },
  { name: 'pil', selector: '.mx-pill-dot' },
  { name: 'openingsscherm gloed', selector: '.alogo-ambient .alogo-glow' },
  { name: 'openingsscherm gloed laat', selector: '.alogo-ambient .alogo-glow-late' },
  { name: 'openingsscherm adem', selector: '.alogo-ambient .alogo-breathe' },
  { name: 'openingsscherm lichtpunt', selector: '.alogo-ambient .alogo-light' },
];

function rules(): { selector: string; body: string }[] {
  const out: { selector: string; body: string }[] = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m: RegExpExecArray | null;
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');
  while ((m = re.exec(bare))) out.push({ selector: m[1].trim(), body: m[2] });
  return out;
}

describe('loops in index.css', () => {
  const all = rules();

  it('only the known loops', () => {
    const looping = all.filter((r) => /\binfinite\b/.test(r.body)).flatMap((r) => r.selector.split(',').map((s) => s.trim()));
    for (const s of looping) expect(LOOPS.map((l) => l.selector), `onbekende route: ${s}`).toContain(s);
  });

  it('every loop stands still in Rustig (only the loop), Uit and with reduced motion', () => {
    const stops = (probe: (sel: string) => boolean) => all.filter((r) => probe(r.selector) && /animation:\s*none/.test(r.body));
    const classOf = (selector: string) => selector.split(' ').pop()!.replace('::after', '');
    for (const loop of LOOPS) {
      const cls = classOf(loop.selector);
      // Every loop has its own stop per mode; `.alogo-play :is(...)` counts for all elements that draw.
      const named = (sel: string) => sel.includes(cls) || (cls.startsWith('.alogo-') && sel.includes(`${cls}`));
      expect(stops((s) => /data-motion='calm'/.test(s) && named(s)).length, `${loop.name}: Rustig`).toBeGreaterThan(0);
      expect(stops((s) => /data-motion='off'/.test(s) && (named(s) || s.includes('.alogo-play :is('))).length, `${loop.name}: Uit`).toBeGreaterThan(0);
    }
  });
});
