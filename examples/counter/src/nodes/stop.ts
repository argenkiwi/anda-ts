import type { NodeFn } from "anda";
import type { Console } from "anda-shared";
import type { State } from "../state";

export type StopOutcome = "Done";

type StopNode = NodeFn<State, Console, StopOutcome>;

/**
 * Displays the final count. Its only outcome is meant to be left unbound,
 * which ends the program.
 */
export const stopNode = (): StopNode => (state, console) => {
  console.writeLine(`Final count: ${state.count}`);
  return [state, "Done"];
};
