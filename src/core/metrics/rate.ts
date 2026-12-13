import type { Rate } from "@/contracts";
import { wilson } from "./wilson";

/** k of n as a contract Rate with a Wilson 95% interval. Rejects impossible counts instead of clamping them. */
export function toRate(k: number, n: number): Rate {
  if (!Number.isInteger(k) || !Number.isInteger(n) || k < 0 || n < 0 || k > n) {
    throw new RangeError(`Invalid rate counts k=${k} n=${n}`);
  }
  const w = wilson(k, n);
  return { k, n, rate: w.rate, ciLow: w.low, ciHigh: w.high };
}
