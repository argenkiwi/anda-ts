# anda-ts

> Programs as graphs: atomic nodes connected declaratively by their outcomes.

A TypeScript port of [anda](https://github.com/argenkiwi/anda) using the [Bun](https://bun.com) runtime.

- A **Node** is an atomic unit of domain logic: it takes an input and returns an output plus an *outcome*.
- Each node type declares its own outcome types (as TypeScript string literal unions, e.g. `'Continue' | 'Stop' | 'Overflow'`).
- A **GraphBuilder** declaratively binds `(node, outcome) -> node` with full compile-time outcome type checking.
- A program ends as soon as a node produces an outcome that isn't bound to any other node.
- All nodes in a graph share one state type `S`.

## Example

```typescript
import { GraphBuilder, type Node } from "anda";

type IncOutcome = "Again" | "Done";

class Inc implements Node<number, void, IncOutcome> {
  run(n: number): [number, IncOutcome] {
    const next = n + 1;
    return [next, next < 3 ? "Again" : "Done"];
  }
}

const g = new GraphBuilder<number, void>();
const inc = g.add("inc", new Inc());

g.on(inc, "Again", inc) // "Done" is unbound -> program ends
 .entry(inc);

const exit = await g.build().run(0, undefined);
console.log(exit.state);   // 3
console.log(exit.outcome); // "Done"
```

## Structure

- `packages/anda`: Core library (`GraphBuilder`, `Graph`, `Node`, `NodeHandle`, `Exit`, `BuildError`).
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
