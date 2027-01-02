// One search for a place or an address, for every sheet that has the field: what you typed, the hits for exactly that
// text and the line about it. Closing the sheet stops it, so no request goes out any more.

import { useEffect, useRef, useState } from 'react';
import { createPlaceSearch, type PlaceSearchSession } from '../../../integrations/placeSearchSession';
import { placeSearchLine, type FoundPlace, type PlaceSearchView } from '../../../engine/route/placeSearch';

export interface PlaceSearchUi {
  text: string;
  typing: boolean;
  view: PlaceSearchView;
  /** Only for the word now in the field, never a list for another word. */
  results: FoundPlace[];
  line: string;
  type: (raw: string) => void;
  submit: () => void;
}

export function usePlaceSearch(closing: boolean): PlaceSearchUi {
  const [text, setText] = useState('');
  const [view, setView] = useState<PlaceSearchView>({ kind: 'idle' });
  const session = useRef<PlaceSearchSession | undefined>(undefined);

  useEffect(() => {
    const s = createPlaceSearch(setView);
    session.current = s;
    return () => s.close();
  }, []);
  useEffect(() => {
    if (closing) session.current?.close();
  }, [closing]);

  return {
    text,
    typing: text.trim().length > 0,
    view,
    results: view.kind === 'results' && view.query === text.trim() ? view.results : [],
    line: placeSearchLine(view),
    type: (raw) => { setText(raw); session.current?.type(raw); },
    submit: () => session.current?.submit(),
  };
}
