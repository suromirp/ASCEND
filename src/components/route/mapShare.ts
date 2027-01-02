// One map for the quiet map of the Briefing and the screen it grows into, so the map never starts a second time. The
// MapLibre box is a div of its own that moves to whoever holds the map: the highest level, and within a level the one
// that came last. Who does not hold it keeps his own data and gets the map back as he left it.

import type { MapBase } from '../../engine/route/routeMap';
import { middle, mixLook, sameLook, wellSeen, type Box, type Look } from '../../engine/route/mapGrow';
import type { MapViewData, MapViewEvents, MapViewState, Padding, RouteMapView } from './routeMapView';

export interface ShareUser {
  // Where the map stands while this one holds it.
  box: HTMLElement;
  // 0 the quiet map in the page, 1 the screen over it.
  level: 0 | 1;
  base: MapBase;
  data: MapViewData;
  photo: boolean;
  padding?: Padding;
  events: MapViewEvents;
}

interface Lease {
  view: RouteMapView;
  leave: () => void;
}

export interface MapShare {
  join(user: ShareUser, create: (host: HTMLElement, events: MapViewEvents) => RouteMapView): Lease;
  // The quiet map as it lies on the screen; undefined when there is none, or too little of it shows above `floor`.
  origin(viewport: { width: number; height: number }, floor?: number): Box | undefined;
  // The camera of the screen from the quiet view (0) to its own fit (1). No fit of its own until `release`.
  opening(): (p: number) => void;
  // The camera from where it is (0) to the quiet view at `spot` (1). At 1 the quiet map has the map again, at rest,
  // without waiting for the screen to be taken down. Both do nothing once the screen no longer holds the map.
  closing(spot: Box): (p: number) => void;
  release(): void;
  // The quiet map has the map again, at rest, before the screen is taken down.
  handBack(): void;
}

interface Member extends ShareUser {
  cover?: number;
}

// The quiet view as the screen took it over: what it showed, where on the screen, and what a fit showed then.
interface Taken {
  look: Look;
  fit: Look | undefined;
  box: Box;
  still?: HTMLElement;
}

interface Entry {
  view: RouteMapView;
  host: HTMLElement;
  base: MapBase;
  members: Member[];
  holder?: Member;
  state?: MapViewState;
  // The photo layer as the map has it now.
  photo: boolean;
  taken?: Taken;
}

const rectOf = (el: HTMLElement): Box => {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
};

// A picture of the map that stays behind in the quiet box, so the page under the screen never shows a hole.
function stillOf(host: HTMLElement): HTMLElement | undefined {
  const canvas = host.querySelector('canvas');
  if (!canvas || canvas.width === 0 || canvas.height === 0) return undefined;
  const copy = document.createElement('canvas');
  copy.width = canvas.width;
  copy.height = canvas.height;
  // Painted by the processor, so it shows in the same frame as the layout around it.
  const pen = copy.getContext('2d', { willReadFrequently: true });
  if (!pen) return undefined;
  pen.drawImage(canvas, 0, 0);
  // Out of the flow, at the top left of its box: a picture that comes or goes never moves the page (scroll anchoring).
  copy.style.position = 'absolute';
  copy.style.left = copy.style.top = '0';
  copy.style.width = '100%';
  copy.style.height = '100%';
  return copy;
}

// A map canvas that moved to another box can show its old drawing stretched for one frame. A picture of the new drawing
// lies over it until the canvas has caught up.
function shield(host: HTMLElement) {
  const still = stillOf(host);
  if (!still) return;
  still.style.pointerEvents = 'none';
  host.appendChild(still);
  requestAnimationFrame(() => requestAnimationFrame(() => still.remove()));
}

export function createMapShare(): MapShare {
  let entry: Entry | undefined;
  // The screen that opens now grows out of the quiet map, so it covers that box and needs no picture there.
  let grows = false;
  // A draw at full size is what a phone takes longest over: one for each task, before the paint.
  let owed: RouteMapView | undefined;
  let moved: HTMLElement | undefined;
  const draw = (view: RouteMapView) => {
    owed = undefined;
    view.redraw();
    if (moved) shield(moved);
    moved = undefined;
  };
  const drawSoon = (view: RouteMapView) => {
    owed = view;
    queueMicrotask(() => {
      if (owed === view) draw(view);
    });
  };

  const topOf = (e: Entry) => e.members.reduce<Member | undefined>((top, m) => (!top || m.level >= top.level ? m : top), undefined);
  const quietOf = (e: Entry) => e.members.filter((m) => m.level === 0).at(-1);

  function drop(e: Entry) {
    if (entry === e) entry = undefined;
    e.taken?.still?.remove();
    e.view.destroy();
    e.host.remove();
  }

  // What the quiet map shows now that it may hold other loops than when the screen took over.
  function quietLook(e: Entry, quiet: Member, box: Box): Look | undefined {
    const fit = e.view.fitted(quiet.data, box, quiet.padding);
    const t = e.taken;
    return t && (!fit || !t.fit || sameLook(fit, t.fit)) ? t.look : fit;
  }

  // Before the map leaves the quiet box.
  function take(e: Entry): Taken | undefined {
    const quiet = e.holder;
    const look = e.view.look();
    if (!quiet || !look) return undefined;
    const box = rectOf(quiet.box);
    let still: HTMLElement | undefined;
    if (!grows) {
      // Drawn now, or the picture of it is empty.
      e.view.redraw();
      still = stillOf(e.host);
    }
    grows = false;
    return { look, fit: e.view.fitted(quiet.data, box, quiet.padding), box, ...(still ? { still } : {}) };
  }

  // The middle of a box of the screen, in pixels of the map.
  function within(e: Entry, box: Box) {
    const host = rectOf(e.host);
    const at = middle(box);
    return { x: at.x - host.left, y: at.y - host.top };
  }

  // Moves the map to the one who holds it now. The camera is right before the first draw.
  function hand(e: Entry) {
    const next = topOf(e);
    if (!next || (next === e.holder && e.host.parentElement === next.box)) return;
    const from = e.holder;
    if (!from) {
      e.holder = next;
      next.box.appendChild(e.host);
      return;
    }
    const up = next.level === 1 && from.level === 0;
    if (up) {
      e.taken = take(e);
      if (e.taken?.still) from.box.appendChild(e.taken.still);
    }
    e.holder = next;
    next.box.appendChild(e.host);
    e.view.adopt(next.padding);
    e.view.update(next.data);
    if (next.photo !== e.photo) {
      e.photo = next.photo;
      e.view.setPhoto(next.photo);
    }
    if (next.cover !== undefined) e.view.setCover(next.cover);
    if (next.level === 0) {
      e.taken?.still?.remove();
      const look = quietLook(e, next, rectOf(next.box));
      e.taken = undefined;
      if (look) e.view.place(look);
      else e.view.fitAll(false);
    } else if (up && e.taken) e.view.place(e.taken.look, within(e, e.taken.box));
    // What `origin` saw holds for one way up only.
    if (next.level === 0) grows = false;
    moved = e.host;
    drawSoon(e.view);
    next.events.onMove?.();
  }

  // The screen gives the map up; its own `leave` then finds nothing to do.
  function handBack(e: Entry) {
    if (e.holder?.level !== 1 || !quietOf(e)) return;
    e.members.splice(e.members.indexOf(e.holder), 1);
    hand(e);
  }

  function proxy(e: Entry, m: Member): RouteMapView {
    const held = () => entry === e && e.holder === m;
    const view = () => (held() ? e.view : undefined);
    return {
      update: (data) => {
        m.data = data;
        view()?.update(data);
      },
      setPhoto: (on) => {
        m.photo = on;
        if (!held()) return;
        e.photo = on;
        e.view.setPhoto(on);
      },
      setCover: (px) => {
        m.cover = px;
        view()?.setCover(px);
      },
      fitAll: (animate) => view()?.fitAll(animate),
      resize: (turned) => view()?.resize(turned),
      goTo: (point, zoom) => view()?.goTo(point, zoom),
      tapAt: (x, y) => view()?.tapAt(x, y),
      project: (point) => view()?.project(point),
      otherAt: (x, y) => view()?.otherAt(x, y),
      adopt: (padding) => view()?.adopt(padding),
      redraw: () => view()?.redraw(),
      look: () => view()?.look(),
      place: (look, at) => view()?.place(look, at),
      fitted: (data, size, padding) => view()?.fitted(data, size, padding),
      hold: () => view()?.hold(),
      release: () => view()?.release(),
      destroy: () => undefined,
    };
  }

  return {
    join(user, create) {
      // A map that could not start, or one with another ground, is not shared: a new one takes its place.
      if (entry && (entry.base !== user.base || entry.state?.kind === 'failed' || entry.state?.kind === 'unsupported')) drop(entry);
      const member: Member = { ...user };
      let e = entry;
      if (!e) {
        const host = document.createElement('div');
        host.style.width = '100%';
        host.style.height = '100%';
        member.box.appendChild(host);
        const members = [member];
        // The view comes last: it may say at once that there is no map.
        const made = { host, base: user.base, members, holder: member, photo: user.photo } as unknown as Entry;
        made.view = create(host, {
          onState: (state) => {
            made.state = state;
            for (const m of members) m.events.onState(state);
          },
          onRouteTap: (style) => made.holder?.events.onRouteTap(style),
          onMapTap: (point) => made.holder?.events.onMapTap(point),
          onMove: () => made.holder?.events.onMove?.(),
        });
        entry = e = made;
      } else {
        e.members.push(member);
        hand(e);
        if (e.state) member.events.onState(e.state);
      }
      const joined = e;
      return {
        view: proxy(joined, member),
        leave: () => {
          const i = joined.members.indexOf(member);
          if (i < 0) return;
          joined.members.splice(i, 1);
          if (entry !== joined) return;
          if (joined.members.length > 0) return hand(joined);
          // The same screen may join again at once, for example when it starts its effects twice.
          setTimeout(() => {
            if (entry === joined && joined.members.length === 0) drop(joined);
          }, 0);
        },
      };
    },
    origin(viewport, floor) {
      const quiet = entry ? quietOf(entry) : undefined;
      if (!quiet || !quiet.box.isConnected || entry?.state?.kind !== 'ready') return undefined;
      const spot = rectOf(quiet.box);
      grows = wellSeen(spot, viewport, floor);
      return grows ? spot : undefined;
    },
    opening() {
      const e = entry;
      e?.view.hold();
      return (p) => {
        const t = e?.taken;
        if (!e || entry !== e || !t || e.holder?.level !== 1) return;
        const host = rectOf(e.host);
        const to = e.view.fitted(e.holder.data);
        if (!to) return;
        const next = mixLook({ look: t.look, at: within(e, t.box) }, { look: to, at: { x: host.width / 2, y: host.height / 2 } }, p);
        e.view.place(next.look, next.at);
        draw(e.view);
      };
    },
    closing(spot) {
      const e = entry;
      const quiet = e ? quietOf(e) : undefined;
      const from = e?.view.look();
      const to = e && quiet ? quietLook(e, quiet, spot) : undefined;
      if (!e || !from || !to) return () => undefined;
      e.view.hold();
      const host = rectOf(e.host);
      const start = { look: from, at: { x: host.width / 2, y: host.height / 2 } };
      const end = { look: to, at: within(e, spot) };
      return (p) => {
        if (entry !== e || e.holder?.level !== 1) return;
        const next = mixLook(start, end, p);
        e.view.place(next.look, next.at);
        draw(e.view);
        if (p >= 1) handBack(e);
      };
    },
    release: () => entry?.view.release(),
    handBack: () => {
      if (entry) handBack(entry);
    },
  };
}
