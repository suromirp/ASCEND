// Every advice is one trigger (what happened), one fixed rule and one effect, optionally a proposal the user can
// accept. No AI: the same input always gives the same advice. An effect never removes history.

export type { AdviceTrigger, Advice, AdviceOption, AdviceInputs } from './adviceShared';
export { testMoveAdvice } from './adviceTestRun';
export { legEaseMoveAdvice, laterMoveAdvice, legCardSessionOf, previewLegCard, previewMorningAdvice, describeMorningPreview } from '../body/adviceMorning';
export { carryTargetTimeAnswers } from './adviceBlock';
export { retryTestRows, computeAdvice } from './adviceCompute';
