// A pace in Dutch words, for a cue on the watch: digits there can be read as the duration of the step.

const ONES = ['nul', 'een', 'twee', 'drie', 'vier', 'vijf', 'zes', 'zeven', 'acht', 'negen', 'tien', 'elf', 'twaalf', 'dertien', 'veertien', 'vijftien', 'zestien', 'zeventien', 'achttien', 'negentien'];
const TENS = ['', '', 'twintig', 'dertig', 'veertig', 'vijftig'];

function inWords(n: number): string {
  if (n < 20) return ONES[n];
  const one = n % 10;
  const ten = TENS[Math.floor(n / 10)];
  if (one === 0) return ten;
  return `${ONES[one]}${one === 2 || one === 3 ? 'ën' : 'en'}${ten}`;
}

/** 340 seconds is "vijf veertig", 365 is "zes nul vijf". */
export function paceInWords(secKm: number): string {
  const total = Math.round(secKm);
  const seconds = total % 60;
  const minutes = inWords(Math.floor(total / 60));
  return seconds < 10 ? `${minutes} nul ${inWords(seconds)}` : `${minutes} ${inWords(seconds)}`;
}
