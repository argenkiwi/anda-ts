import type { NodeFn } from "anda";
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

type TickNode<S extends Value> = NodeFn<
  S,
  Console & Clock & Chance,
  TickOutcome
>;

/**
 * Prints the value, waits `delayMs`, applies `op` to it, then randomly
 * decides whether to continue or stop.
 *
 * `op` is what makes one graph count and another double: the node itself is
 * the same.
 */
export const tickNode =
  <S extends Value = Value>({
    op,
    delayMs,
    stopProbability,
  }: TickNodeOptions): TickNode<S> =>
  async (state, env) => {
    env.writeLine(state.value.toString());
    await env.sleep(delayMs);

    const next = op(state.value);
    if (next === null || !Number.isSafeInteger(next)) {
      env.writeLine("Stopping: the next value would overflow.");
      return [state, "Overflow"];
    }

    state.value = next;
    const outcome: TickOutcome = env.roll(stopProbability)
      ? "Stop"
      : "Continue";
    return [state, outcome];
  };
