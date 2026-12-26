// "Bewaar als plek" for a point of your own, on the map: only a name is asked, with a plain one filled in. It saves a
// place and moves nothing: the route stays as it is.

import { useState } from 'react';
import { PLACE_NAME_MAX } from '../../models/place';
import { TextButton } from '../core/TextButton';
import { routeWayText } from '../../text/routeWay';
import { routeStartText } from '../../text/routeStart';

export function KeepPlaceForm({ suggested, busy, onSave, onCancel, extra }: { suggested: string; busy: boolean; onSave: (name: string) => void; onCancel: () => void;
  // Another choice for the same point, such as "Maak dit Thuis".
  extra?: React.ReactNode }) {
  const [name, setName] = useState(suggested);
  return (
    <form
      className="flex flex-col gap-1 py-1"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(name.trim() || suggested);
      }}
    >
      <input
        type="text"
        enterKeyHint="done"
        autoComplete="off"
        maxLength={PLACE_NAME_MAX}
        aria-label={routeWayText.place.name}
        value={name}
        onChange={(e) => setName(e.target.value)}
        onFocus={(e) => e.currentTarget.select()}
        className="min-h-[44px] w-full rounded-lg border bg-transparent px-2.5 py-2 text-base"
        style={{ borderColor: 'var(--color-control-border)', color: 'var(--color-ink)' }}
      />
      <div className="flex flex-wrap gap-x-5">
        <TextButton tone="dim" disabled={busy} style={{ color: 'var(--color-ink)' }} onClick={() => onSave(name.trim() || suggested)}>{routeStartText.save}</TextButton>
        {extra}
        <TextButton tone="dim" disabled={busy} onClick={onCancel}>{routeWayText.map.cancel}</TextButton>
      </div>
    </form>
  );
}
