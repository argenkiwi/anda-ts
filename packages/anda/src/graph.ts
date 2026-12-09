import {
  BuildError,
  type Cursor,
  type Exit,
  type Node,
  type NodeFn,
  type NodeLike,
  type NodeLoader,
  type ResumeOptions,
  type ResumeResult,
  type StepResult,
} from "./types";
import { type MermaidOptions, toMermaid as renderMermaid } from "./mermaid";
import {
  type Description,
  type Problem,
  validate as validateDescription,
} from "./describe";

/**
 * Edge target that ends the program.
 */
export const END = null;
export type End = typeof END;

/**
 * Declaration of one node: how to obtain it and where each outcome leads.
 * Create with {@link node}.
 */
export interface NodeDef<
  S,
  E,
  TOutcome extends string,
  TEdges extends Record<TOutcome, string | End>,
> {
  load: NodeLoader<S, E, TOutcome>;
  on: TEdges;
}

/**
 * Declares a node. `on` must have exactly one entry per outcome of the node
 * (as inferred from `load`); each value is a node name or {@link END}.
 */
export function node<
  S,
  E,
  TOutcome extends string,
  const TEdges extends Record<TOutcome, string | End>,
>(
  load: NodeLoader<S, E, TOutcome>,
  on: TEdges & { [K in Exclude<keyof TEdges, TOutcome>]: never }
): NodeDef<S, E, TOutcome, TEdges> {
  return { load, on };
}

/** Rejects edge targets that are not declared nodes. */
type CheckTargets<T> = {
  [K in keyof T]: T[K] extends { on: infer R }
    ? { on: { [O in keyof R]: keyof T | End } }
    : never;
};

/**
 * Declares a graph. Node names are the keys of `nodes`; the compiler checks
 * that `entry` and every edge target is one of them and that every outcome
 * of every node is routed somewhere (possibly to {@link END}).
 *
 * ```ts
 * const g = defineGraph<State, Env>()({
 *   entry: "a",
 *   nodes: {
 *     a: node(() => new A(), { Ok: "b", Fail: END }),
 *     b: node(() => import("./b"), { Done: END }),
 *   },
 * });
 * ```
 */
export function defineGraph<S, E = void>() {
  return <
    const T extends Record<string, NodeDef<S, E, any, any>>,
  >(spec: {
    entry: keyof T & string;
    nodes: T & CheckTargets<T>;
  }): Graph<S, E> => new Graph<S, E>(spec.nodes, spec.entry);
}

interface Slot<S, E> {
  load: NodeLoader<S, E, string>;
  on: Record<string, string | End>;
  /** Memoised so the node is created once, on first use. */
  loaded?: Promise<NodeFn<S, E, string>>;
}

function toFn<S, E>(like: NodeLike<S, E, string>): NodeFn<S, E, string> {
  const inner = typeof like === "object" && "default" in like ? like.default : like;
  if (typeof inner === "function") return inner;
  const obj: Node<S, E, string> = inner;
  return (state, env) => obj.run(state, env);
}

/**
 * A built, runnable program.
 */
export class Graph<S, E = void> {
  private slots = new Map<string, Slot<S, E>>();

  /** Prefer {@link defineGraph}; throws {@link BuildError} on undeclared names. */
  constructor(
    nodes: Record<string, { load: NodeLoader<S, E, any>; on: Record<string, string | End> }>,
    private entry: string
  ) {
    for (const [name, def] of Object.entries(nodes)) {
      this.slots.set(name, { load: def.load, on: def.on });
    }
    if (!this.slots.has(entry)) throw BuildError.unknownEntry(entry);
    for (const [name, slot] of this.slots) {
      for (const [outcome, to] of Object.entries(slot.on)) {
        if (to !== END && !this.slots.has(to)) {
          throw BuildError.unknownTarget(name, outcome, to);
        }
      }
    }
  }

  /**
   * Describes the graph as a Mermaid flowchart. Uses only the declared
   * topology, so no node is loaded or run.
   */
  toMermaid(options?: MermaidOptions): string {
    return renderMermaid(this.describe(), options);
  }

  /**
   * Returns the declared topology as plain data. Uses only the entry and each
   * node's `on` map, so no node is loaded or run.
   */
  describe(): Description {
    return {
      entry: this.entry,
      nodes: [...this.slots].map(([name, slot]) => ({ name, on: { ...slot.on } })),
    };
  }

  /** Structural problems in the declared topology; empty when valid. */
  validate(): Problem[] {
    return validateDescription(this.describe());
  }

  /**
   * Creates an initial {@link Cursor} at the graph's entry node.
   */
  cursor(input: S): Cursor<S> {
    return { node: this.entry, state: input, steps: 0 };
  }

  /**
   * Executes a single node from `cursor`.
   * Nodes are loaded lazily, the first time they are reached.
   */
  async step(cursor: Cursor<S>, env: E): Promise<StepResult<S>> {
    const slot = this.checkCursor(cursor);
    // A failed load is not memoised, so retrying the step retries the load.
    slot.loaded ??= Promise.resolve()
      .then(() => slot.load())
      .then(toFn)
      .catch((e) => {
        slot.loaded = undefined;
        throw e;
      });
    const [output, outcome] = await (await slot.loaded)(cursor.state, env);
    const steps = cursor.steps + 1;

    if (!Object.hasOwn(slot.on, outcome)) {
      throw new Error(`node '${cursor.node}' returned undeclared outcome '${outcome}'`);
    }
    const next = slot.on[outcome]!;
    if (next === END) {
      return {
        done: true,
        exit: { state: output, lastNode: cursor.node, outcome, steps },
      };
    }
    return {
      done: false,
      cursor: { node: next, state: output, steps },
      lastNode: cursor.node,
      outcome,
    };
  }

  /**
   * Runs from `start` until {@link END} or a cooperative interruption
   * (`signal`, `maxSteps`, or `onStep` returning `false`).
   */
  async resume(
    start: Cursor<S>,
    env: E,
    options: ResumeOptions<S> = {}
  ): Promise<ResumeResult<S>> {
    this.checkCursor(start);
    const { signal, maxSteps = Infinity, onStep } = options;
    if (maxSteps !== Infinity && !(Number.isInteger(maxSteps) && maxSteps >= 0)) {
      throw new RangeError(`maxSteps must be a non-negative integer or Infinity, got ${maxSteps}`);
    }
    let cursor = start;
    let executed = 0;

    while (true) {
      if (signal?.aborted || executed >= maxSteps) {
        return { done: false, cursor };
      }

      const res = await this.step(cursor, env);
      executed += 1;

      const cont = await onStep?.(res);
      if (res.done) {
        return { done: true, exit: res.exit };
      }
      cursor = res.cursor;
      if (cont === false) {
        return { done: false, cursor };
      }
    }
  }

  /** Rejects a cursor that does not fit this graph; returns its node's slot. */
  private checkCursor(cursor: Cursor<S>): Slot<S, E> {
    const slot = this.slots.get(cursor.node);
    if (!slot) {
      throw new Error(`unknown node '${cursor.node}'`);
    }
    if (!Number.isInteger(cursor.steps) || cursor.steps < 0) {
      throw new Error(`invalid cursor steps '${String(cursor.steps)}'`);
    }
    return slot;
  }

  /**
   * Runs from the entry node until an outcome routed to {@link END}.
   * Nodes are loaded lazily, the first time they are reached.
   */
  async run(input: S, env: E): Promise<Exit<S>> {
    let cursor = this.cursor(input);
    while (true) {
      const res = await this.step(cursor, env);
      if (res.done) return res.exit;
      cursor = res.cursor;
    }
  }
}
