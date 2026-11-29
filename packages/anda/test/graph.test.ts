import { describe, expect, test } from "bun:test";
import { BuildError, defineGraph, END, node, type Node } from "../src";

type DoneOutcome = "Done";

class TagNode implements Node<string[], void, DoneOutcome> {
  constructor(private tag: string) {}

  run(trace: string[]): [string[], DoneOutcome] {
    return [[...trace, this.tag], "Done"];
  }
}

type ParityOutcome = "Even" | "Odd";

class CheckParityNode implements Node<string[], void, ParityOutcome> {
  run(trace: string[]): [string[], ParityOutcome] {
    const outcome: ParityOutcome = trace.length % 2 === 0 ? "Even" : "Odd";
    return [trace, outcome];
  }
}

type LoopOutcome = "Again" | "Finished";

class CountToNode implements Node<number, void, LoopOutcome> {
  constructor(private target: number) {}

  run(n: number): [number, LoopOutcome] {
    const next = n + 1;
    return [next, next < this.target ? "Again" : "Finished"];
  }
}

class LogNode implements Node<void, string[], DoneOutcome> {
  constructor(private tag: string) {}

  run(_state: void, log: string[]): [void, DoneOutcome] {
    log.push(this.tag);
    return [undefined, "Done"];
  }
}

describe("anda core", () => {
  test("linear graph ends at END", async () => {
    const g = defineGraph<string[]>()({
      entry: "a",
      nodes: {
        a: node(() => new TagNode("a"), { Done: "b" }),
        b: node(() => new TagNode("b"), { Done: "c" }),
        c: node(() => new TagNode("c"), { Done: END }),
      },
    });

    const exit = await g.run([], undefined);
    expect(exit.state).toEqual(["a", "b", "c"]);
    expect(exit.lastNode).toBe("c");
    expect(exit.outcome).toBe("Done");
    expect(exit.steps).toBe(3);
  });

  test("self loop runs until END", async () => {
    const g = defineGraph<number>()({
      entry: "count",
      nodes: {
        count: node(() => new CountToNode(1000), { Again: "count", Finished: END }),
      },
    });

    const exit = await g.run(0, undefined);
    expect(exit.state).toBe(1000);
    expect(exit.steps).toBe(1000);
    expect(exit.outcome).toBe("Finished");
  });

  test("branching follows outcome", async () => {
    const g = defineGraph<string[]>()({
      entry: "check",
      nodes: {
        check: node(() => new CheckParityNode(), { Even: "even", Odd: "odd" }),
        even: node(() => new TagNode("even"), { Done: END }),
        odd: node(() => new TagNode("odd"), { Done: END }),
      },
    });

    expect((await g.run([], undefined)).state).toEqual(["even"]);
    expect((await g.run(["x"], undefined)).state).toEqual(["x", "odd"]);
  });

  test("environment is shared across nodes", async () => {
    const g = defineGraph<void, string[]>()({
      entry: "a",
      nodes: {
        a: node(() => new LogNode("a"), { Done: "b" }),
        b: node(() => new LogNode("b"), { Done: END }),
      },
    });

    const log: string[] = [];
    await g.run(undefined, log);
    expect(log).toEqual(["a", "b"]);
  });

  test("supports function nodes and module-shaped loaders", async () => {
    const inc = (n: number): [number, "Again" | "Done"] => [n + 1, n >= 2 ? "Done" : "Again"];
    const g = defineGraph<number>()({
      entry: "inc",
      nodes: {
        inc: node(async () => ({ default: inc }), { Again: "inc", Done: END }),
      },
    });

    const exit = await g.run(0, undefined);
    expect(exit.state).toBe(3);
    expect(exit.steps).toBe(3);
  });

  test("nodes are created lazily, once, and only when reached", async () => {
    const created: string[] = [];
    const make = (tag: string) => () => {
      created.push(tag);
      return new TagNode(tag);
    };
    const g = defineGraph<string[]>()({
      entry: "a",
      nodes: {
        a: node(make("a"), { Done: "b" }),
        b: node(make("b"), { Done: END }),
        unused: node(make("unused"), { Done: END }),
      },
    });

    expect(created).toEqual([]);
    await g.run([], undefined);
    await g.run([], undefined);
    expect(created).toEqual(["a", "b"]);
  });

  test("undeclared outcome at runtime is an error", async () => {
    const liar = node(() => (n: number): [number, "Done"] => [n, "Nope" as "Done"], {
      Done: END,
    });
    const g = defineGraph<number>()({ entry: "x", nodes: { x: liar } });
    await expect(g.run(0, undefined)).rejects.toThrow("undeclared outcome 'Nope'");
  });

  test("unknown entry or target is a BuildError even when types are bypassed", () => {
    const bad: any = { a: node(() => new TagNode("a"), { Done: "ghost" }) };
    expect(() => defineGraph<string[]>()({ entry: "a", nodes: bad })).toThrow(BuildError);
    expect(() => defineGraph<string[]>()({ entry: "zzz" as any, nodes: bad })).toThrow(
      "not a declared node"
    );
  });

  test("compile-time exhaustiveness", () => {
    // Type-checked only (tsc); never executed.
    const _typeOnly = () => {
    defineGraph<string[]>()({
      entry: "a",
      nodes: {
        // @ts-expect-error: outcome "Odd" is not routed
        a: node(() => new CheckParityNode(), { Even: END }),
      },
    });
    defineGraph<string[]>()({
      entry: "a",
      nodes: {
        // @ts-expect-error: "Bogus" is not an outcome of this node
        a: node(() => new TagNode("a"), { Done: END, Bogus: END }),
      },
    });
    defineGraph<string[]>()({
      entry: "a",
      nodes: {
        // @ts-expect-error: target node does not exist
        a: node(() => new TagNode("a"), { Done: "ghost" }),
      },
    });
    defineGraph<string[]>()({
      // @ts-expect-error: entry does not exist
      entry: "ghost",
      nodes: { a: node(() => new TagNode("a"), { Done: END }) },
    });
    };
    expect(_typeOnly).toBeFunction();
  });
});
