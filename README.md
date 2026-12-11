# anda-ts

> Programs as graphs: atomic nodes connected declaratively by their outcomes.

A TypeScript port of [anda](https://github.com/argenkiwi/anda) using the [Bun](https://bun.com) runtime.

- A **Node** is an atomic unit of domain logic: it takes an input and returns an output plus an *outcome*.
- Each node type declares its own outcome types (as TypeScript string literal unions, e.g. `'Continue' | 'Stop' | 'Overflow'`).
- `defineGraph` declares the whole graph as one record of named nodes. Each node lists where *every* outcome leads (another node's name, or `END`); the compiler rejects missing outcomes, unknown outcomes and unknown targets.
- Nodes are created lazily by a loader (`() => xNode()` or `() => import("./x")`), the first time they are reached.
- A program ends when a node produces an outcome routed to `END`.
- All nodes in a graph share one state type `S`.
- A run can be checkpointed between nodes and resumed later, even on a new `Graph` instance (see [Stepping and resuming](#stepping-and-resuming)).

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

## Stepping and resuming

`run()` goes from the entry to `END` in one go. To survive interruptions (an evicted isolate, a CPU budget, a deploy), drive the graph a node at a time with a **cursor**: the next node to run, its input state, and how many steps have run so far.

- `cursor(input)` creates a cursor at the entry node.
- `step(cursor, env)` runs one node and returns either `{ done: false, cursor, lastNode, outcome }` or `{ done: true, exit }`.
- `resume(cursor, env, options)` steps until `END`, or until it pauses cleanly and returns `{ done: false, cursor }`.

`resume` pauses before the next node when any of these options asks it to:

| Option     | Pauses when                                                          |
| ---------- | -------------------------------------------------------------------- |
| `signal`   | the `AbortSignal` is aborted (a node already running still finishes) |
| `maxSteps` | this call has run that many nodes (non-negative integer, default `Infinity`) |
| `onStep`   | the callback returns `false`; it runs after every node, so use it to save the cursor |

```ts
const g = countdownGraph();
const saved = await storage.get<Cursor<State>>("cursor");

const res = await g.resume(saved ?? g.cursor(initialState), env, {
  maxSteps: 100,
  onStep: async (r) => {
    if (r.done) await storage.delete("cursor");
    else await storage.put("cursor", r.cursor);
  },
});

if (!res.done) scheduleContinuation(); // picks up from the saved cursor
```

Checkpoints happen only between completed nodes, so a crash mid-node replays that node from its saved cursor: each node runs at least once, not exactly once. If a node fails to load (e.g. a flaky dynamic `import()`), calling `step` or `resume` again retries the load. A stored cursor that names an unknown node or has an invalid `steps` count is rejected.

> [!IMPORTANT]
> Nodes that a run may replay should have idempotent side effects. This includes the case where `onStep` throws: `resume` rejects even though the node ran, and recovery replays it from the previous cursor.

> [!WARNING]
> A cursor is serialisable only if `S` is plain data. Structured clone and JSON drop class prototypes, methods and getters, so rehydrate class-based state before passing a stored cursor to `step` or `resume`.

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

- `packages/anda`: Core library (`defineGraph`, `node`, `END`, `Graph`, `Node`, `Exit`, `Cursor`, `StepResult`, `ResumeOptions`, `ResumeResult`, `BuildError`, `Description`, `validate`).
- `examples/shared`: Shared ports (`Console`, `Clock`, `Chance`), environments (`SystemEnv`, `ScriptedEnv`), reusable nodes (`startNode`, `tickNode`), and state capability (`Value`).
- `examples/counter`, `examples/countdown`, `examples/doubler`: Example programs.

Every program follows the same layout, so the graph can be read, tested and described without running anything:

```
examples/<program>/
├── SPECS.md          # what the program does, node by node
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

## Releases

Every pull request into `main` must carry exactly one label declaring its semver impact:

| Label | Effect on merge |
| --- | --- |
| `semver:patch` | `x.y.Z+1`, new release |
| `semver:minor` | `x.Y+1.0`, new release |
| `semver:major` | `X+1.0.0`, new release |
| `semver:none` | no version change, no release (docs, CI, tests) |

On merge, a workflow bumps the version in both `package.json` files, commits it, tags `vX.Y.Z` and creates a GitHub Release with generated notes.
