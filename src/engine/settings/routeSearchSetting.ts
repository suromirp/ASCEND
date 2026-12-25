// Whether the Briefing looks for a loop when it opens (the advice, only for today and tomorrow) or only after a tap. A
// missing or damaged value means the advice. A small file of its own, so the summary of the settings does not load the
// Briefing.

export type RouteSearchSetting = 'open' | 'tap';

export const resolveRouteSearch = (raw: unknown): RouteSearchSetting => (raw === 'tap' ? 'tap' : 'open');
