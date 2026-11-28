import type { Node } from "anda";
import type { Clock, Console, Value } from "anda-shared";

export type StepOutcome = "Continue" | "Done";

/**
 * Prints the remaining value. At zero or below it is done; otherwise it
 * waits `delayMs` and decrements.
 */
export class StepNode<S extends Value = Value>
  implements Node<S, Console & Clock, StepOutcome>
{
  constructor(public delayMs: number) {}

  async run(state: S, env: Console & Clock): Promise<[S, StepOutcome]> {
    env.writeLine(state.value.toString());
    if (state.value <= 0) {
      return [state, "Done"];
    }
    await env.sleep(this.delayMs);
    state.value -= 1;
    return [state, "Continue"];
  }
}
