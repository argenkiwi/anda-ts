import type { NodeFn } from "anda";
import type { Clock, Console, Value } from "anda-shared";

export type StepOutcome = "Continue" | "Done";

/**
 * Prints the remaining value. At zero or below it is done; otherwise it
 * waits `delayMs` and decrements.
 */
export function stepNode<S extends Value = Value>(
  delayMs: number,
): NodeFn<S, Console & Clock, StepOutcome> {
  return async (state, env) => {
    env.writeLine(state.value.toString());
    if (state.value <= 0) {
      return [state, "Done"];
    }
    await env.sleep(delayMs);
    state.value -= 1;
    return [state, "Continue"];
  };
}
