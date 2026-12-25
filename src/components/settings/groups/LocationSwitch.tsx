import { useRef, useState } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import { locationFailureText, locationKeepsSearchedPlace, searchedPlaceNote } from '../../../engine/settings/locationSetting';
import { myLocation } from '../../../engine/weather/weatherLocation';
import { askForLocation } from '../../../storage/settings/locationSwitch';

// Turns "Je locatie" on and off. Only turning it on asks for permission, and it finds your place once within ten
// seconds. When that fails the setting stays off with the reason. The place is not stored here, apart from the rounded
// one the weather already keeps (homeLocation).

interface Note { text: string; warn?: boolean }

export function useLocationSwitch() {
  const { settings, updateSettings } = useAppData();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note | null>(null);
  const running = useRef(false);

  async function onChange(on: boolean) {
    if (running.current) return;
    setNote(null);
    if (!on) {
      await updateSettings({ locationOn: false });
      setNote({ text: 'Uit. Geen vraag meer om je plek. Het weer blijft op de laatste plek.' });
      return;
    }
    running.current = true;
    setBusy(true);
    try {
      const result = await askForLocation();
      if (result.status === 'failed') {
        // The setting stays off, with a visible reason.
        if (settings.locationOn) await updateSettings({ locationOn: false });
        setNote({ text: locationFailureText(result.reason), warn: true });
        return;
      }
      const searched = locationKeepsSearchedPlace(settings.homeLocation);
      await updateSettings({ locationOn: true, ...(searched ? {} : { homeLocation: myLocation(result.position.lat, result.position.lon) }) });
      setNote({ text: searched ? `Aan. ${searchedPlaceNote(searched)}` : 'Aan. Het weer staat nu op je plek.' });
    } catch {
      setNote({ text: locationFailureText('unavailable'), warn: true });
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  const status = busy ? (
    <p className="st-hint" role="status">Je plek wordt bepaald. Dit duurt hoogstens tien seconden.</p>
  ) : note ? (
    <p className={note.warn ? 'st-hint warn' : 'st-hint'} role="status">{note.text}</p>
  ) : null;

  return { onChange, status };
}
