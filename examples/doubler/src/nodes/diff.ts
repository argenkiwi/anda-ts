import type { Node } from "anda";
import type { Console } from "anda-shared";
import type { State } from "../state";

export type DiffOutcome = "Done";

/**
 * Prints the difference between the final and the original number. Its only
 * outcome is meant to be left unbound, which ends the program.
 */
export class DiffNode implements Node<State, Console, DiffOutcome> {
  run(state: State, console: Console): [State, DiffOutcome] {
    const diff = state.current - state.original;
    console.writeLine(`${state.current} - ${state.original} = ${diff}`);
    return [state, "Done"];
  }
}
