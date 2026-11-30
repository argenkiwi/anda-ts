import type { NodeFn } from "anda";
import type { State } from "../state";

export type RememberOutcome = "Done";

type RememberNode = NodeFn<State, unknown, RememberOutcome>;

/**
 * Records the entered number as `original` before doubling starts.
 * Pure: works with any environment.
 */
export const rememberNode = (): RememberNode => (state) => {
  state.original = state.current;
  return [state, "Done"];
};
