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
 * Execution position between node steps. Serializable only if `S` is plain
 * data: class instances lose their prototype (methods, getters) when stored.
 */
export interface Cursor<S> {
  /** Name of the next node to execute. */
  node: string;
  /** Input state to pass to `node`. */
  state: S;
  /** Cumulative number of node executions completed so far. */
  steps: number;
}

/**
 * Result of executing a single node via `Graph.step`.
 */
export type StepResult<S> =
  | { done: true; exit: Exit<S> }
  | { done: false; cursor: Cursor<S>; lastNode: string; outcome: string };

/**
 * Options for `Graph.resume`.
 */
export interface ResumeOptions<S> {
  /** Stops cleanly before executing the next node once aborted. */
  signal?: AbortSignal;
  /** Maximum number of steps to execute in this invocation (defaults to Infinity). */
  maxSteps?: number;
  /**
   * Invoked and awaited after each node transitions, before the next node starts.
   * Use this to persist `result.cursor` (or clean up on `result.done`).
   * Returning `false` pauses execution cleanly after the checkpoint.
   *
   * If it throws, `resume` rejects with that error even though the node has
   * already run. Treat the last persisted cursor as current: recovering from
   * it replays that node, so its side effects should be idempotent.
   */
  onStep?: (result: StepResult<S>) => void | boolean | Promise<void | boolean>;
}

/**
 * Result of `Graph.resume`.
 */
export type ResumeResult<S> =
  | { done: true; exit: Exit<S> }
  | { done: false; cursor: Cursor<S> };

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
