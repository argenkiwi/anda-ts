import type { Node } from "anda";
import type { State } from "../state";

export type RememberOutcome = "Done";

/**
 * Records the entered number as `original` before doubling starts.
 * Pure: works with any environment.
 */
export class RememberNode implements Node<State, void, RememberOutcome> {
  run(state: State): [State, RememberOutcome] {
    state.original = state.current;
    return [state, "Done"];
  }
}
