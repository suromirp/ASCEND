// One map for the quiet map of the Briefing and the screen it grows into, so the map never starts a second time. The
// MapLibre box is a div of its own that moves to whoever holds the map: the highest level, and within a level the one
// that came last. Who does not hold it keeps his own data and gets the map back as he left it.

import type { MapBase } from '../../engine/route/routeMap';
import { growFrame, onScreen, type Box } from '../../engine/route/mapGrow';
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
  // The quiet map as it lies on the screen; undefined when there is none, or it is scrolled out of view.
  origin(viewport: { width: number; height: number }): Box | undefined;
  // The holder frames its loops where the quiet map lies, in `ms`.
  frameAt(spot: Box, ms: number): void;
  // Holds the fits of the holder until `enter`, which then fits in `ms`.
  hold(): void;
  enter(ms: number): void;
}

interface Member extends ShareUser {
  cover?: number;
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
}

export function createMapShare(): MapShare {
  let entry: Entry | undefined;

  const topOf = (e: Entry) => e.members.reduce<Member | undefined>((top, m) => (!top || m.level >= top.level ? m : top), undefined);

  function drop(e: Entry) {
    if (entry === e) entry = undefined;
    e.view.destroy();
    e.host.remove();
  }

  // Moves the map to the one who holds it now.
  function hand(e: Entry) {
    const next = topOf(e);
    if (!next || (next === e.holder && e.host.parentElement === next.box)) return;
    const first = e.holder === undefined;
    e.holder = next;
    next.box.appendChild(e.host);
    if (first) return;
    e.view.adopt(next.padding);
    e.view.update(next.data);
    if (next.photo !== e.photo) {
      e.photo = next.photo;
      e.view.setPhoto(next.photo);
    }
    if (next.cover !== undefined) e.view.setCover(next.cover);
    // The quiet map fits again as it was; a screen fits by itself once it knows its panel.
    if (next.level === 0) e.view.fitAll(false);
    e.view.redraw();
    next.events.onMove?.();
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
      goTo: (point) => view()?.goTo(point),
      tapAt: (x, y) => view()?.tapAt(x, y),
      project: (point) => view()?.project(point),
      otherAt: (x, y) => view()?.otherAt(x, y),
      adopt: (padding) => view()?.adopt(padding),
      redraw: () => view()?.redraw(),
      frame: (spot, padding, ms) => view()?.frame(spot, padding, ms),
      hold: () => view()?.hold(),
      enter: (ms) => view()?.enter(ms),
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
    origin(viewport) {
      const quiet = entry?.members.filter((m) => m.level === 0).at(-1);
      if (!quiet || !quiet.box.isConnected || entry?.state?.kind !== 'ready') return undefined;
      const r = quiet.box.getBoundingClientRect();
      const spot = { left: r.left, top: r.top, width: r.width, height: r.height };
      return onScreen(spot, viewport) ? spot : undefined;
    },
    hold: () => entry?.view.hold(),
    enter: (ms) => entry?.view.enter(ms),
    frameAt(spot, ms) {
      const e = entry;
      if (!e?.holder) return;
      const r = e.host.getBoundingClientRect();
      const quiet = e.members.filter((m) => m.level === 0).at(-1);
      e.view.frame(growFrame(spot, r), quiet?.padding, ms);
    },
  };
}
