// Every English text, one chunk that loads only when English is chosen. Only loadTexts.ts reaches this file.
import { collect } from './collect';

export const texts = collect(import.meta.glob<Record<string, object>>('./*/en.ts', { eager: true }));
