// The one place where a TrainingPrescriptionCandidate of a specialist becomes a row that can be stored. The link
// stays one-directional: PlannedSession gets no field that points back.

import type { TrainingPrescription, TrainingPrescriptionCandidate } from '../../../models/prescription';
import { makeId } from '../../../utils/id';

export function writeTrainingPrescription(candidate: TrainingPrescriptionCandidate): TrainingPrescription {
  return { ...candidate, id: makeId('prescription'), createdAt: new Date().toISOString() };
}
