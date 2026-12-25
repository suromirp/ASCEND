import { describe, it, expect } from 'vitest';
import { describeStorageError, describeWriteError, ABORTED_WHILE_SAVING, LOG_STORED_FOLLOW_UP_FAILED, LogStoredFollowUpFailed, PlanStoredFollowUpFailed } from './storageError';
import { BOOT_LOCK_BUSY_TEXT } from '../../engine/core/bootWatch';

describe('an error of storage in words', () => {
  it('a transaction aborted on putting away is no private window', () => {
    const err = new DOMException('The transaction was aborted', 'AbortError');
    expect(describeStorageError(err)).toBe(ABORTED_WHILE_SAVING);
    expect(describeStorageError(err)).not.toContain('privévenster');
    expect(describeWriteError(err)).toBe(ABORTED_WHILE_SAVING);
  });

  it('the text is short and says what you do', () => {
    expect(ABORTED_WHILE_SAVING).toBe('Weggelegd tijdens het opslaan. Probeer het opnieuw.');
  });

  it('full storage and blocked storage keep their own text', () => {
    expect(describeStorageError(new DOMException('vol', 'QuotaExceededError'))).toContain('vol');
    expect(describeWriteError(new DOMException('vol', 'QuotaExceededError'))).toContain('vol');
    expect(describeStorageError(new DOMException('nee', 'SecurityError'))).toContain('privévenster');
  });
});

describe('a log that is there while a step after it failed', () => {
  it('says the training is saved, never that saving failed', () => {
    const text = describeWriteError(new LogStoredFollowUpFailed(new DOMException('vol', 'QuotaExceededError')));
    expect(text).toBe(LOG_STORED_FOLLOW_UP_FAILED);
    expect(text).toContain('is opgeslagen');
    expect(text).not.toContain('niet gelukt');
    expect(text).not.toContain('Probeer het opnieuw');
  });
});

describe('a change of the plan that is written', () => {
  it('is never called a failed save', () => {
    const text = describeWriteError(new PlanStoredFollowUpFailed(new DOMException('dicht', 'InvalidStateError')));
    expect(text).toContain('is opgeslagen');
    expect(text).not.toContain('Opslaan is niet gelukt');
  });
});

describe('the lock of opening', () => {
  it('taken over by another window: an own short text, no private window', () => {
    const err = new Error('stolen');
    err.name = 'BootLockStolen';
    expect(describeStorageError(err)).toBe('Al geopend in een ander venster.');
  });

  it('held by another window: the text with Toch openen', () => {
    const err = new Error('busy');
    err.name = 'BootLockBusy';
    expect(describeStorageError(err)).toBe(BOOT_LOCK_BUSY_TEXT);
  });
});

describe('a sentence made by a screen that is gone', () => {
  it('is shown as it is', () => {
    const err = Object.assign(new Error('Je blok is niet opgeslagen. Controleer straks of je blok klopt.'), { name: 'ShownSaveNote' });
    expect(describeWriteError(err)).toBe(err.message);
  });
});
