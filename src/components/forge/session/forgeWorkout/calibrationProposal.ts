// The proposal for the calibration set at the top of the training: the texts and what each button does.

import { CALIBRATION_ACCEPT_FACT, hasCalibrationRow, syncAutoCalibration } from '../../../../engine/forge/session/calibration';
import type { WorkoutExercise } from '../../../../engine/forge/session/forgeWorkout/workoutRow';
import type { SessionVariant } from '../../../../models/training';
import type { ForgeEvent } from '../../../../models/forgeLog';
import { makeId } from '../../../../utils/id';
import { rememberTrainingReturn } from '../../../../utils/forgeSessionStore';
import type { useNavigate } from 'react-router-dom';
import { jumpRoute } from '../../../settings/jump';

// First the screen closes, then the jump follows.
const AFTER_SCREEN_MS = 280;

interface CalibrationDeps {
  calSlot: string | undefined;
  calState: { phase: 'open' | 'added'; name: string };
  setCalState: (next: { phase: 'open' | 'added'; name: string }) => void;
  setCalLater: (later: boolean) => void;
  setCalAccepted: (accepted: boolean) => void;
  workout: WorkoutExercise[];
  setWorkout: (next: WorkoutExercise[]) => void;
  forgeLog: ForgeEvent[];
  setForgeLog: (next: ForgeEvent[]) => void;
  begin: () => number;
  templateId: string;
  plannedSessionId: string | undefined;
  scheduledDate: string | undefined;
  initialVariant: SessionVariant;
  onClose: () => void;
  navigate: ReturnType<typeof useNavigate>;
}

export function calibrationProposal({ calSlot, calState, setCalState, setCalLater, setCalAccepted, workout, setWorkout, forgeLog, setForgeLog, begin, templateId, plannedSessionId, scheduledDate, initialVariant, onClose, navigate }: CalibrationDeps) {
  const calEx = calSlot ? workout.find((w) => w.slot === calSlot) : undefined;
  return calState.phase !== 'open' ? { name: calState.name, phase: calState.phase === 'added' && !hasCalibrationRow(workout) ? 'gone' as const : calState.phase, onAccept: async () => undefined, onLater: () => undefined, onSettings: () => undefined }
    : calEx ? {
      name: calEx.name,
      phase: 'open' as const,
      onAccept: async () => {
        setCalState({ phase: 'added', name: calEx.name });
        setCalAccepted(true);
        // The set gets the fixed id of the calibration set. Its day only counts at "Afronden" with the set ticked, so
        // that "Lichter" can take the set away without losing the turn.
        const synced = syncAutoCalibration(workout, forgeLog, true, Date.now(), () => makeId('fe'), CALIBRATION_ACCEPT_FACT);
        begin();
        setWorkout(synced.workout);
        setForgeLog(synced.log);
      },
      onLater: () => setCalLater(true),
      // To the setting, and back into this training with the back button. First the screen closes and only then the
      // navigation follows, because the back step of the screen must not overtake the jump. The timer is not cleared
      // on purpose: this screen is gone by then and `navigate` keeps working.
      onSettings: () => {
        rememberTrainingReturn({ templateId, plannedSessionId, scheduledDate, variant: initialVariant });
        onClose();
        window.setTimeout(() => {
          const r = jumpRoute('forge', { jumpTo: 'forge-ijkset', openSheet: true });
          navigate(r.to, { state: r.state });
        }, AFTER_SCREEN_MS);
      },
    } : undefined;
}
