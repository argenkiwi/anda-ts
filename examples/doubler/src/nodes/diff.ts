import type { NodeFn } from "anda";
import type { Console } from "anda-shared";
import type { State } from "../state";

export type DiffOutcome = "Done";

type DiffNode = NodeFn<State, Console, DiffOutcome>;

/**
 * Prints the difference between the final and the original number. Its only
 * outcome is meant to be left unbound, which ends the program.
 */
export const diffNode = (): DiffNode => (state, console) => {
  const diff = state.current - state.original;
  console.writeLine(`${state.current} - ${state.original} = ${diff}`);
  return [state, "Done"];
};
