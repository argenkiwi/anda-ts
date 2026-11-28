/**
 * Untyped identifier of a node inside one graph.
 */
export type NodeId = number;

/**
 * Typed handle to a node added to a {@link GraphBuilder}.
 *
 * The type parameter makes sure {@link GraphBuilder.on} only accepts outcomes
 * that belong to this node.
 */
export class NodeHandle<TOutcome extends string = string> {
  readonly id: NodeId;
  /** Phantom property to ensure compile-time outcome safety */
  declare readonly _outcome?: TOutcome;

  constructor(id: NodeId) {
    this.id = id;
  }
}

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
 * How a program ended.
 */
export interface Exit<S> {
  /** Output of the last node that ran. */
  state: S;
  /** Name of the last node that ran. */
  lastNode: string;
  /** The unbound outcome that ended the program. */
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

  static noEntry(): BuildError {
    return new BuildError("graph has no entry node");
  }
}
