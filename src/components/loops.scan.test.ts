import { describe, expect, it } from 'vitest';
const nodeFs = (await import('node:' + 'fs')) as { readFileSync: (url: URL, encoding: string) => string };
const css = nodeFs.readFileSync(new URL('../index.css', import.meta.url), 'utf8');

// Bewegen als lus mag alleen op drie plekken, elk een besluit van de eigenaar: de adem van de missiekaart
// (2026-10-24-beweging.md), de stip in de pil van een lopende training (2026-10-29-forge-als-sessie.md) en het
// openingsscherm (2026-10-25-openingsscherm-terug.md). Elke lus staat in Rustig, in Uit en bij beperkte
// beweging van het systeem stil op de eindstand (I-369).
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

describe('lussen in index.css', () => {
  const all = rules();

  it('alleen de bekende lussen', () => {
    const looping = all.filter((r) => /\binfinite\b/.test(r.body)).flatMap((r) => r.selector.split(',').map((s) => s.trim()));
    for (const s of looping) expect(LOOPS.map((l) => l.selector), `onbekende lus: ${s}`).toContain(s);
  });

  it('elke lus staat stil in Rustig (alleen de lus), Uit en bij beperkte beweging', () => {
    const stops = (probe: (sel: string) => boolean) => all.filter((r) => probe(r.selector) && /animation:\s*none/.test(r.body));
    const classOf = (selector: string) => selector.split(' ').pop()!.replace('::after', '');
    for (const loop of LOOPS) {
      const cls = classOf(loop.selector);
      // Elke lus heeft een eigen stop per stand; `.alogo-play :is(...)` telt voor alle teken-elementen.
      const named = (sel: string) => sel.includes(cls) || (cls.startsWith('.alogo-') && sel.includes(`${cls}`));
      expect(stops((s) => /data-motion='calm'/.test(s) && named(s)).length, `${loop.name}: Rustig`).toBeGreaterThan(0);
      expect(stops((s) => /data-motion='off'/.test(s) && (named(s) || s.includes('.alogo-play :is('))).length, `${loop.name}: Uit`).toBeGreaterThan(0);
    }
  });
});
