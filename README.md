# anda-ts

> Programs as graphs: atomic nodes connected declaratively by their outcomes.

A TypeScript port of [anda](https://github.com/argenkiwi/anda) using the [Bun](https://bun.com) runtime.

- A **Node** is an atomic unit of domain logic: it takes an input and returns an output plus an *outcome*.
- Each node type declares its own outcome types (as TypeScript string literal unions, e.g. `'Continue' | 'Stop' | 'Overflow'`).
- `defineGraph` declares the whole graph as one record of named nodes. Each node lists where *every* outcome leads (another node's name, or `END`); the compiler rejects missing outcomes, unknown outcomes and unknown targets.
- Nodes are created lazily by a loader (`() => new X()` or `() => import("./x")`), the first time they are reached.
- A program ends when a node produces an outcome routed to `END`.
- All nodes in a graph share one state type `S`.

## Example

```typescript
import { defineGraph, END, node, type Node } from "anda";

type IncOutcome = "Again" | "Done";

class Inc implements Node<number, void, IncOutcome> {
  run(n: number): [number, IncOutcome] {
    const next = n + 1;
    return [next, next < 3 ? "Again" : "Done"];
  }
}

const g = defineGraph<number, void>()({
  entry: "inc",
  nodes: {
    inc: node(() => new Inc(), { Again: "inc", Done: END }),
    // Deferred import: a module whose default export is a node (or a factory result).
    // other: node(() => import("./other"), { Done: END }),
  },
});

const exit = await g.run(0, undefined);
console.log(exit.state);   // 3
console.log(exit.outcome); // "Done"
```

## Structure

- `packages/anda`: Core library (`defineGraph`, `node`, `END`, `Graph`, `Node`, `Exit`, `BuildError`).
- `examples/shared`: Shared ports (`Console`, `Clock`, `Chance`), environments (`SystemEnv`, `ScriptedEnv`), reusable nodes (`StartNode`, `TickNode`), and state capability (`Value`).
- `examples/counter`: Counter program (`specs/counter.md`).
- `examples/countdown`: Countdown program (`specs/countdown.md`).
- `examples/doubler`: Doubler program (`specs/doubler.md`).

## Running & Testing

```bash
# Run all unit tests
bun test

# Run example programs
bun run counter
bun run countdown
bun run doubler
```
