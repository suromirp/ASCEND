// The search field for an address or a place, and the list of hits under it.

import type { RefObject } from 'react';
import { placeWhere, type FoundPlace } from '../../../engine/route/placeSearch';
import { routeWayText } from '../../../text/routeWay';
import { startSpotText as text } from '../../../text/startSpot';
import { Icon, type IconName } from '../../core/icons';
import { SheetRow, SheetRows } from '../../core/SheetRows';
import type { PlaceSearchUi } from './usePlaceSearch';

export function PlaceSearchField({ search, field, onFocus }: { search: PlaceSearchUi; field: RefObject<HTMLInputElement | null>; onFocus?: () => void }) {
  return (
    <form
      role="search"
      className="search-field flex min-h-[52px] items-center rounded-xl border pl-4 pr-1"
      style={{ background: 'var(--color-charcoal)', borderColor: 'var(--color-control-border)' }}
      onSubmit={(e) => {
        e.preventDefault();
        search.submit();
        // The keyboard goes, so the hits are in sight.
        field.current?.blur();
      }}
    >
      <span aria-hidden className="shrink-0" style={{ color: 'var(--color-ink)' }}><Icon name="zoeken" size={20} /></span>
      <input
        ref={field}
        type="text"
        inputMode="search"
        enterKeyHint="search"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        aria-label={routeWayText.place.search}
        placeholder={routeWayText.place.search}
        value={search.text}
        onFocus={onFocus}
        onChange={(e) => search.type(e.target.value)}
        className="min-h-[50px] min-w-0 flex-1 bg-transparent px-3 text-base"
        style={{ color: 'var(--color-ink)' }}
      />
      {search.text.length > 0 && (
        <button type="button" aria-label={text.clear} onClick={() => { search.type(''); field.current?.focus(); }} className="flex h-11 w-11 shrink-0 items-center justify-center" style={{ color: 'var(--color-ink-dim)' }}>
          <Icon name="sluiten" size={18} />
        </button>
      )}
    </form>
  );
}

// A summit is the one hit you recognise by a picture.
const ICON = (found: FoundPlace): IconName => (found.kind === 'peak' ? 'ascend' : 'locatie');

export function PlaceHits({ results, onPick }: { results: readonly FoundPlace[]; onPick: (found: FoundPlace) => void }) {
  return (
    <div data-no-sheet-drag="" data-place-hits="">
      <SheetRows>
        {results.map((r) => <SheetRow key={`${r.name}-${r.lat}-${r.lon}`} icon={ICON(r)} title={r.name} {...(placeWhere(r) ? { sub: placeWhere(r) } : {})} onClick={() => onPick(r)} />)}
      </SheetRows>
    </div>
  );
}
