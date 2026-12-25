// The setting "Figuur": a man or a woman on the Lichaam screen. No source gives the sex yet, so 'auto' falls back on a
// man and the row says so. A missing or damaged value means 'auto'.

export type FigureSetting = 'auto' | 'man' | 'vrouw';
export type Figure = 'man' | 'vrouw';

const FIGURE_SETTINGS: FigureSetting[] = ['auto', 'man', 'vrouw'];
const DEFAULT_FIGURE: FigureSetting = 'auto';
// What 'auto' shows while no source knows the sex.
const FALLBACK_FIGURE: Figure = 'man';

export function resolveFigureSetting(raw: { figure?: unknown } | undefined): FigureSetting {
  return FIGURE_SETTINGS.find((s) => s === raw?.figure) ?? DEFAULT_FIGURE;
}

export interface ResolvedFigure {
  setting: FigureSetting;
  figure: Figure;
  // Where the figure comes from: your choice, the source or the fallback.
  source: 'chosen' | 'linked' | 'fallback';
}

// `linkedSex`: what a source knows about the user. None gives it yet.
export function resolveFigure(raw: { figure?: unknown } | undefined, linkedSex?: Figure | null): ResolvedFigure {
  const setting = resolveFigureSetting(raw);
  if (setting === 'man' || setting === 'vrouw') return { setting, figure: setting, source: 'chosen' };
  if (linkedSex) return { setting, figure: linkedSex, source: 'linked' };
  return { setting, figure: FALLBACK_FIGURE, source: 'fallback' };
}
