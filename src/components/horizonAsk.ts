// ASCEND: of een voorstel eerst gevraagd wordt (useHorizonChange.tsx). Puur, zodat de regel een test heeft.
//
// Verandert er niets (geen rij, geen lengte), dan direct bewaard. 'always' vraagt altijd. 'lengths' (Tijd per training,
// I-247) vraagt zodra er een rij of een lengte verandert: een kortere training is een verandering van je plan, geen
// melding. 'setting' volgt Wijzigingen: een andere lengte alleen is daar een melding.
export function horizonAsk(o: {
  items: number;
  lengths: number;
  ask: 'always' | 'setting' | 'lengths';
  alwaysAsk?: boolean;
  settingAsks: () => boolean;
}): boolean {
  if (o.items === 0 && o.lengths === 0 && !o.alwaysAsk) return false;
  if (o.ask === 'setting') return o.settingAsks();
  return true;
}
