import {
  BuildError,
  type Exit,
  type Node,
  type NodeFn,
  NodeHandle,
  type NodeId,
} from "./types";
import { Graph, type Step } from "./graph";

interface BoundStep<S, E, TOutcome extends string> extends Step<S, E> {
  edges: Map<string, NodeId>;
}

/**
 * Declares nodes and the bindings between their outcomes.
 */
export class GraphBuilder<S, E = void> {
  private nodes: BoundStep<S, E, any>[] = [];
  private entryId: NodeId | undefined = undefined;

  /**
   * Adds a node and returns a typed handle to it.
   * `name` is used in {@link Exit} for diagnostics.
   */
  add<TOutcome extends string>(
    name: string,
    node: Node<S, E, TOutcome> | NodeFn<S, E, TOutcome>
  ): NodeHandle<TOutcome> {
    const id = this.nodes.length;
    const nodeObj: Node<S, E, TOutcome> =
      typeof node === "function" ? { run: node } : node;

    const bound: BoundStep<S, E, TOutcome> = {
      name,
      edges: new Map(),
      async step(input: S, env: E): Promise<[S, NodeId | undefined, string]> {
        const [output, outcome] = await nodeObj.run(input, env);
        const next = this.edges.get(outcome);
        return [output, next, outcome];
      },
    };

    this.nodes.push(bound);
    return new NodeHandle<TOutcome>(id);
  }

  /**
   * Binds `outcome` of node `from` to node `to`.
   * Binding the same `(from, outcome)` again replaces the earlier binding.
   */
  on<TOutcome extends string>(
    from: NodeHandle<TOutcome>,
    outcome: TOutcome,
    to: NodeHandle<any> | NodeId
  ): this {
    const toId = typeof to === "number" ? to : to.id;
    const bound = this.nodes[from.id];
    if (!bound) {
      throw new Error(`NodeHandle (${from.id}) does not belong to this GraphBuilder`);
    }
    bound.edges.set(outcome, toId);
    return this;
  }

  /**
   * Sets the node the program starts from.
   */
  entry(node: NodeHandle<any> | NodeId): this {
    this.entryId = typeof node === "number" ? node : node.id;
    return this;
  }

  /**
   * Builds the runnable {@link Graph}. Throws {@link BuildError} if configuration is invalid.
   */
  build(): Graph<S, E> {
    if (this.entryId === undefined) {
      throw BuildError.noEntry();
    }
    return new Graph<S, E>(this.nodes, this.entryId);
  }
}
