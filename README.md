# anda-ts

> Programs as graphs: atomic nodes connected declaratively by their outcomes.

A TypeScript port of [anda](https://github.com/argenkiwi/anda) using the [Bun](https://bun.com) runtime.

- A **Node** is an atomic unit of domain logic: it takes an input and returns an output plus an *outcome*.
- Each node type declares its own outcome types (as TypeScript string literal unions, e.g. `'Continue' | 'Stop' | 'Overflow'`).
- `defineGraph` declares the whole graph as one record of named nodes. Each node lists where *every* outcome leads (another node's name, or `END`); the compiler rejects missing outcomes, unknown outcomes and unknown targets.
- Nodes are created lazily by a loader (`() => xNode()` or `() => import("./x")`), the first time they are reached.
- A program ends when a node produces an outcome routed to `END`.
- All nodes in a graph share one state type `S`.

## Example

```typescript
import { defineGraph, END, node, type NodeFn } from "anda";

type IncOutcome = "Again" | "Done";

function inc(): NodeFn<number, void, IncOutcome> {
  return (n) => {
    const next = n + 1;
    return [next, next < 3 ? "Again" : "Done"];
  };
}

const g = defineGraph<number, void>()({
  entry: "inc",
  nodes: {
    inc: node(() => inc(), { Again: "inc", Done: END }),
    // Deferred import: a module whose default export is a node (or a factory result).
    // other: node(() => import("./other"), { Done: END }),
  },
});

const exit = await g.run(0, undefined);
console.log(exit.state);   // 3
console.log(exit.outcome); // "Done"
```

## Visualising a graph

A graph can describe itself as a Mermaid flowchart (e.g. for docs). It uses only the declared topology, so no node is loaded or run:

```ts
console.log(countdownGraph().toMermaid({ direction: "LR" }));
```

Paste the output into a ```` ```mermaid ```` block (GitHub renders it) or <https://mermaid.live>.

## Describing and validating a graph

`describe()` returns the declared topology as plain data (the same data `toMermaid` renders), again without loading any node. `validate()` checks it structurally and returns a list of problems, empty when valid:

```ts
const g = countdownGraph();
g.describe(); // { entry: "start", nodes: [{ name: "start", on: { Started: "step" } }, ...] }
g.validate(); // [] or e.g. [{ kind: "unreachable", node: "orphan" }]
```

- `unreachable`: no path from the entry reaches the node.
- `noPathToEnd`: no path from the node reaches `END` (including cycles with no exit).

Problems are ordered by node declaration order. The standalone `validate(description)` is also exported.

## Structure

- `packages/anda`: Core library (`defineGraph`, `node`, `END`, `Graph`, `Node`, `Exit`, `BuildError`, `Description`, `validate`).
- `examples/shared`: Shared ports (`Console`, `Clock`, `Chance`), environments (`SystemEnv`, `ScriptedEnv`), reusable nodes (`startNode`, `tickNode`), and state capability (`Value`).
- `examples/counter`, `examples/countdown`, `examples/doubler`: Example programs.

Every program follows the same layout, so the graph can be read, tested and described without running anything:

```
examples/<program>/
├── specs.md          # what the program does, node by node
├── package.json
├── src/
│   ├── graph.ts      # topology: defineGraph, tuning constants (no I/O, no process wiring)
│   ├── state.ts      # shared state type
│   ├── nodes/        # one file per program-specific node (factory returning a NodeFn)
│   ├── main.ts       # entrypoint only: build env, run the graph, clean up
│   └── index.ts      # public surface (graph, state)
└── test/             # node tests, graph runs with ScriptedEnv, and graph validation
```

## Running & Testing

```bash
# Run all unit tests
bun test

# Run example programs
bun run counter
bun run countdown
bun run doubler
```
