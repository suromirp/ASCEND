import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { useLocation } from 'react-router-dom';
import { pageMemory, pageStateKey, restoredPageValue } from '../../utils/pageMemory';

// Like useState, but the value belongs to the step in the history (utils/pageMemory.ts): after coming back the page
// is as you left it, and a new tap on the same page starts clean. Only for values that can become JSON (no functions,
// Set or Date). A stored value of another type, or one that `isValid` refuses, is ignored and the initial value is
// used.
export function usePageState<T>(name: string, initial: T, isValid?: (value: unknown) => boolean): [T, Dispatch<SetStateAction<T>>] {
  const location = useLocation();
  const key = pageStateKey(location, name);
  const [value, setValue] = useState<T>(() => restoredPageValue(pageMemory.get<unknown>(key), initial, isValid));
  // Store only after a real change; the initial value is not needed.
  const changed = useRef(false);
  const set = useCallback<Dispatch<SetStateAction<T>>>((next) => {
    changed.current = true;
    setValue(next);
  }, []);
  useEffect(() => {
    if (changed.current) pageMemory.set(key, value);
  }, [key, value]);
  return [value, set];
}
