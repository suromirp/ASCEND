// What the rest day says per choice of the setting "Rustdag": real rest with nothing to tick, or a light recovery
// that you tick and that never counts as a training or as load.

export type RestDayMode = 'rest' | 'active';

export const ACTIVE_RECOVERY_MINUTES = 25;

/** `valley` is the one sentence on the quiet card of Vandaag. */
export const REST_DAY_COPY: Record<RestDayMode, { title: string; line: string; badge: string; body: string; detail: string; valley: string }> = {
  rest: {
    title: 'Rustdag',
    line: 'Wandelen mag, niets af te vinken',
    badge: 'rustdag',
    valley: 'Rust hoort bij trainen. Wandelen mag, traplopen telt ook.',
    body: 'Geen training vandaag. Rust hoort bij trainen.',
    detail: 'Wandelen mag, rustig, een kwartier tot een uur. Ook je wandeling in de pauze telt. Er valt niets af te vinken.',
  },
  active: {
    title: 'Hersteldag',
    line: '20 tot 30 min heel rustig wandelen of fietsen',
    badge: 'herstel',
    valley: 'Licht bewegen kan helpen om je benen los te maken, zonder nieuwe vermoeidheid. Het telt niet als training.',
    body: 'Licht bewegen kan helpen om je benen los te maken, zonder nieuwe vermoeidheid. Het telt niet als training.',
    detail: '20 tot 30 minuten heel rustig wandelen of fietsen. Je moet makkelijk kunnen praten. Voel je je moe, dan is gewoon rust ook goed.',
  },
};
