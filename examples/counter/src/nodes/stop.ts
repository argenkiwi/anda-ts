import type { Node } from "anda";
import type { Console } from "anda-shared";
import type { State } from "../state";

export type StopOutcome = "Done";

/**
 * Displays the final count. Its only outcome is meant to be left unbound,
 * which ends the program.
 */
export class StopNode implements Node<State, Console, StopOutcome> {
  run(state: State, console: Console): [State, StopOutcome] {
    console.writeLine(`Final count: ${state.count}`);
    return [state, "Done"];
  }
}
