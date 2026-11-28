import type { Node } from "anda";
import type { Chance, Clock, Console } from "../ports";
import type { Value } from "../value";

export type TickOutcome = "Continue" | "Stop" | "Overflow";

export interface TickNodeOptions {
  /** Next value from the current one, or `null` on overflow. */
  op: (n: number) => number | null;
  /** Delay in milliseconds. */
  delayMs: number;
  /** Chance (0.0 <= probability <= 1.0) of returning "Stop". */
  stopProbability: number;
}

/**
 * Prints the value, waits `delayMs`, applies `op` to it, then randomly
 * decides whether to continue or stop.
 *
 * `op` is what makes one graph count and another double: the node itself is
 * the same.
 */
export class TickNode<S extends Value = Value>
  implements Node<S, Console & Clock & Chance, TickOutcome>
{
  readonly op: (n: number) => number | null;
  readonly delayMs: number;
  readonly stopProbability: number;

  constructor(options: TickNodeOptions) {
    this.op = options.op;
    this.delayMs = options.delayMs;
    this.stopProbability = options.stopProbability;
  }

  async run(
    state: S,
    env: Console & Clock & Chance
  ): Promise<[S, TickOutcome]> {
    env.writeLine(state.value.toString());
    await env.sleep(this.delayMs);

    const next = this.op(state.value);
    if (next === null || !Number.isSafeInteger(next)) {
      env.writeLine("Stopping: the next value would overflow.");
      return [state, "Overflow"];
    }

    state.value = next;
    const outcome: TickOutcome = env.roll(this.stopProbability)
      ? "Stop"
      : "Continue";
    return [state, outcome];
  }
}
