// Numbers for what a person sees and types. In Dutch a dot groups thousands and a comma separates decimals; in
// English the two change places. The rules below are written for Dutch, and English goes through them with both
// signs swapped. Never read input with Number(): "30.000" would become 30. Backups hold plain JSON numbers.

import { round as roundTo } from './round';
import { decimalSign as signOfLanguage } from '../text/language';
import { coreText } from '../text/core';

export interface ParsedNumber {
  value: number | undefined;
  /** Set when the text was readable but not in the notation of the language, such as "1.5" in Dutch where decimals are allowed. */
  warning?: string;
}

const swapSigns = (text: string) => text.replace(/[.,]/g, (sign) => (sign === ',' ? '.' : ','));
const inNotation = (text: string) => (signOfLanguage() === '.' ? swapSigns(text) : text);

/** The sign before the decimals, as the keys of the app and the text show it. */
export function decimalSign(): ',' | '.' {
  return signOfLanguage();
}

const THOUSANDS_PATTERN = /^\d{1,3}(\.\d{3})+$/;

// A point in a whole field can still be meant as a decimal: "7.5" is not 75 (in English "7,5"). A last group without
// three digits becomes the decimals, which a whole field rounds with a warning, and so does a sign in front; undefined
// when an earlier group is odd.
function decimalInWholeField(text: string): string | undefined {
  const [first, ...groups] = text.split('.');
  const odd = groups.findIndex((group) => group.length !== 3);
  if (odd < 0 && first !== '') return text;
  return odd < 0 || odd === groups.length - 1 ? text.replace(/\.(\d*)$/, ',$1') : undefined;
}

/** `maxDecimals` is 0 for a field with whole numbers, such as metres or days. */
export function parseNumberNL(raw: string, maxDecimals = 0): ParsedNumber {
  const typed = inNotation(raw.trim().replace(/\s/g, ''));
  const groupsOnly = maxDecimals === 0 && /^[\d.]*\d[\d.]*$/.test(typed);
  const text = groupsOnly ? decimalInWholeField(typed) : typed;
  if (text === undefined) return { value: undefined, warning: coreText.wholeNumbers };
  if (text === '') return { value: undefined };

  if (text.includes(',')) {
    const [intPart, decPart = '', ...rest] = text.split(',');
    if (rest.length > 0) return { value: undefined, warning: coreText.oneSeparator };
    const intDigits = intPart.replace(/\./g, '');
    if (!/^\d*$/.test(intDigits) || !/^\d*$/.test(decPart)) return { value: undefined };
    const value = Number(`${intDigits || '0'}.${decPart || '0'}`);
    if (maxDecimals === 0) {
      return { value: Math.round(value), warning: decPart ? coreText.wholeNumbers : undefined };
    }
    return { value: roundTo(value, maxDecimals) };
  }

  if (/^\d+$/.test(text)) return { value: Number(text) };
  if (THOUSANDS_PATTERN.test(text)) return { value: Number(text.replace(/\./g, '')) };
  // Every group after the first has three digits, so the points of a whole number only group.
  if (maxDecimals === 0 && /^[\d.]+$/.test(text) && /\d/.test(text)) return { value: Number(text.replace(/\./g, '')) };

  // One dot that is no thousands separator ("1.5", "12.75").
  if (/^\d*\.\d+$/.test(text)) {
    const asDecimal = Number(text);
    return { value: roundTo(asDecimal, maxDecimals), warning: coreText.didYouMean(formatNumberNL(asDecimal, maxDecimals)) };
  }

  return { value: undefined };
}

/**
 * Groups while you type ("30000" becomes "30.000"). What it cannot read comes back untouched, so a half-typed value
 * never turns into something else. `previous` is the text before this key: it tells a group you are typing in or
 * deleting from apart from a decimal in a field for whole numbers. Without it a group of four or more is grouped on.
 */
export function formatWhileTypingNL(raw: string, maxDecimals = 0, previous?: string): string {
  const text = inNotation(raw.replace(/\s/g, ''));
  if (maxDecimals === 0 && !editsGrouped(inNotation(previous ?? ''), text) && pointIsNoGrouping(text, previous !== undefined)) return inNotation(text);
  return inNotation(groupTyped(text, maxDecimals));
}

function pointIsNoGrouping(text: string, typed: boolean): boolean {
  const groups = text.split('.').slice(1);
  return text.startsWith('.') || groups.some((group) => (typed ? group.length !== 3 : group.length < 3));
}

// One change in a number that was grouped, which puts in at most one digit: a key, a deletion or a key over a selection.
function editsGrouped(before: string, after: string): boolean {
  if (!THOUSANDS_PATTERN.test(before)) return false;
  let start = 0;
  while (start < before.length && before[start] === after[start]) start++;
  let end = 0;
  while (end < Math.min(before.length, after.length) - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end++;
  return /^\d?$/.test(after.slice(start, after.length - end));
}

function groupTyped(text: string, maxDecimals: number): string {
  if (text === '') return '';
  if (text.includes(',')) {
    if (maxDecimals === 0) return text;
    const [intPart, decPart = ''] = text.split(',', 2);
    const intDigits = intPart.replace(/\./g, '');
    if (!/^\d*$/.test(intDigits) || !/^\d*$/.test(decPart)) return text;
    return `${groupThousands(intDigits || '0')},${decPart.slice(0, maxDecimals)}`;
  }
  if (/^\d+$/.test(text) || THOUSANDS_PATTERN.test(text)) {
    return groupThousands(text.replace(/\./g, ''));
  }
  if (/^[\d.]+$/.test(text)) {
    // Typing on after a grouping gives "3.0000". Every group after the first still has three or more digits, so the
    // dots are ours and no decimal point.
    const groups = text.split('.');
    if (maxDecimals === 0 || groups.slice(1).every((g) => g.length >= 3)) {
      const digits = text.replace(/\./g, '');
      return digits === '' ? '' : groupThousands(digits);
    }
  }
  return text;
}

/** Groups by hand from 1.000 up: Intl with nl-NL leaves numbers of four digits ungrouped on some engines. */
export function formatNumberNL(value: number, maxDecimals = 1): string {
  const factor = 10 ** maxDecimals;
  const rounded = Math.round(value * factor) / factor;
  const negative = rounded < 0;
  const [intPart, decPart] = Math.abs(rounded).toString().split('.');
  const grouped = groupThousands(intPart);
  return inNotation(`${negative ? '-' : ''}${grouped}${decPart ? `,${decPart}` : ''}`);
}

function groupThousands(digits: string): string {
  const trimmed = digits.replace(/^0+(?=\d)/, '');
  return trimmed.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
