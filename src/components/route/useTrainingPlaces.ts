// The saved choices of where you train: last known at once, then what is on the device, then
// each tap on the training screen. Undefined until read.

import { useEffect, useState } from 'react';
import { getTrainingPlaces, onTrainingPlaceChange, peekTrainingPlaces } from '../../storage/route/trainingPlace';

export function useTrainingPlaces(): Record<string, string> | undefined {
  const [places, setPlaces] = useState(peekTrainingPlaces);
  useEffect(() => {
    let live = true;
    void getTrainingPlaces().then((found) => {
      // A fresh tap wins over what was still on the device.
      if (live) setPlaces(peekTrainingPlaces() ?? found);
    });
    const off = onTrainingPlaceChange(() => setPlaces(peekTrainingPlaces()));
    return () => {
      live = false;
      off();
    };
  }, []);
  return places;
}
