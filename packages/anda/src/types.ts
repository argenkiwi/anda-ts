/**
 * An atomic unit of domain logic.
 *
 * A node takes the program state as input and returns the (possibly
 * updated) state together with one of its outcomes. The graph uses the
 * outcome to decide which node runs next.
 *
 * `E` is the environment through which the node performs side effects.
 */
export interface Node<S, E = void, TOutcome extends string = string> {
  run(state: S, env: E): [S, TOutcome] | Promise<[S, TOutcome]>;
}

/**
 * Functional representation of a Node.
 */
export type NodeFn<S, E = void, TOutcome extends string = string> = (
  state: S,
  env: E
) => [S, TOutcome] | Promise<[S, TOutcome]>;

/**
 * Anything a loader may produce: a node, a node function, or an ES module
 * whose `default` export is one (so `() => import("./step")` works directly).
 */
export type NodeLike<S, E, TOutcome extends string> =
  | Node<S, E, TOutcome>
  | NodeFn<S, E, TOutcome>
  | { default: Node<S, E, TOutcome> | NodeFn<S, E, TOutcome> };

/**
 * Creates (or imports) a node. Called at most once per graph, the first time
 * the node is invoked.
 */
export type NodeLoader<S, E, TOutcome extends string> = () =>
  | NodeLike<S, E, TOutcome>
  | Promise<NodeLike<S, E, TOutcome>>;

/**
 * How a program ended.
 */
export interface Exit<S> {
  /** Output of the last node that ran. */
  state: S;
  /** Name of the last node that ran. */
  lastNode: string;
  /** The outcome (routed to {@link END}) that ended the program. */
  outcome: string;
  /** How many node executions happened. */
  steps: number;
}

/**
 * Error thrown when graph building fails.
 */
export class BuildError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BuildError";
  }

  static unknownEntry(name: string): BuildError {
    return new BuildError(`graph entry '${name}' is not a declared node`);
  }

  static unknownTarget(from: string, outcome: string, to: string): BuildError {
    return new BuildError(
      `outcome '${outcome}' of node '${from}' targets undeclared node '${to}'`
    );
  }
}
