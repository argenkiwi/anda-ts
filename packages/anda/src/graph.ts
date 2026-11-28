import type { Exit, NodeId } from "./types";

/**
 * Type-erased node together with its outgoing edges.
 */
export interface Step<S, E> {
  name: string;
  /**
   * Runs the node; returns the new state, the next node (if the outcome
   * is bound) and the outcome name.
   */
  step(input: S, env: E): Promise<[S, NodeId | undefined, string]>;
}

/**
 * A built, runnable program.
 */
export class Graph<S, E = void> {
  private nodes: Step<S, E>[];
  private entryNode: NodeId;

  constructor(nodes: Step<S, E>[], entry: NodeId) {
    this.nodes = nodes;
    this.entryNode = entry;
  }

  /**
   * Runs from the entry node until a node produces an unbound outcome.
   * Every node performs its side effects through `env`.
   */
  async run(input: S, env: E): Promise<Exit<S>> {
    let current: NodeId = this.entryNode;
    let state = input;
    let steps = 0;

    while (true) {
      const node = this.nodes[current];
      if (!node) {
        throw new Error(`Graph node at index ${current} not found`);
      }
      const [output, next, outcome] = await node.step(state, env);
      steps += 1;

      if (next !== undefined) {
        state = output;
        current = next;
      } else {
        return {
          state: output,
          lastNode: node.name,
          outcome,
          steps,
        };
      }
    }
  }
}
