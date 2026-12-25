// "12,5 kg", "20 kg". One decimal by default; strength training and plates use two.
import { formatNumberNL } from './number';

export function kgLabel(kg: number, decimals = 1): string {
  return `${formatNumberNL(kg, decimals)} kg`;
}
