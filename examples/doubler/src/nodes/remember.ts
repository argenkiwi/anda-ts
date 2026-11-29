import type { NodeFn } from "anda";
import type { State } from "../state";

export type RememberOutcome = "Done";

/**
 * Records the entered number as `original` before doubling starts.
 * Pure: works with any environment.
 */
export function rememberNode(): NodeFn<State, unknown, RememberOutcome> {
  return (state) => {
    state.original = state.current;
    return [state, "Done"];
  };
}
