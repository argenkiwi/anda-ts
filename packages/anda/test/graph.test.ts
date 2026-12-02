import { describe, expect, test } from "bun:test";
import { BuildError, defineGraph, END, node, type Node, type NodeFn } from "../src";

type DoneOutcome = "Done";

function tagNode(tag: string): NodeFn<string[], void, DoneOutcome> {
  return (trace) => [[...trace, tag], "Done"];
}

type ParityOutcome = "Even" | "Odd";

function checkParityNode(): NodeFn<string[], void, ParityOutcome> {
  return (trace) => {
    const outcome: ParityOutcome = trace.length % 2 === 0 ? "Even" : "Odd";
    return [trace, outcome];
  };
}

type MergeOutcome = "Empty" | "Bad" | "Valid" | "Other" | "Retry";

type LoopOutcome = "Again" | "Finished";

function countToNode(target: number): NodeFn<number, void, LoopOutcome> {
  return (n) => {
    const next = n + 1;
    return [next, next < target ? "Again" : "Finished"];
  };
}

// Deliberately a class: covers the object form of `Node`, which loaders still accept.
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
        a: node(() => tagNode("a"), { Done: "b" }),
        b: node(() => tagNode("b"), { Done: "c" }),
        c: node(() => tagNode("c"), { Done: END }),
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
        count: node(() => countToNode(1000), { Again: "count", Finished: END }),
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
        check: node(() => checkParityNode(), { Even: "even", Odd: "odd" }),
        even: node(() => tagNode("even"), { Done: END }),
        odd: node(() => tagNode("odd"), { Done: END }),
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
      return tagNode(tag);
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
    const bad: any = { a: node(() => tagNode("a"), { Done: "ghost" }) };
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
        a: node(() => checkParityNode(), { Even: END }),
      },
    });
    defineGraph<string[]>()({
      entry: "a",
      nodes: {
        // @ts-expect-error: "Bogus" is not an outcome of this node
        a: node(() => tagNode("a"), { Done: END, Bogus: END }),
      },
    });
    defineGraph<string[]>()({
      entry: "a",
      nodes: {
        // @ts-expect-error: target node does not exist
        a: node(() => tagNode("a"), { Done: "ghost" }),
      },
    });
    defineGraph<string[]>()({
      // @ts-expect-error: entry does not exist
      entry: "ghost",
      nodes: { a: node(() => tagNode("a"), { Done: END }) },
    });
    };
    expect(_typeOnly).toBeFunction();
  });
});

describe("toMermaid", () => {
  test("renders topology without loading nodes", () => {
    let loads = 0;
    const load = <T>(fn: NodeFn<number, void, T & string>) => () => {
      loads += 1;
      return fn;
    };
    const g = defineGraph<number>()({
      entry: "count",
      nodes: {
        count: node(load(countToNode(3)), { Again: "count", Finished: "end" }),
        end: node(load(() => [0, "Done"] as [number, "Done"]), { Done: END }),
      },
    });
    expect(g.toMermaid()).toBe(
      [
        "flowchart TD",
        "  __start(( )) --> n_count",
        '  n_count["count"]',
        '  n_end["end"]',
        '  n_count -->|"Again"| n_count',
        '  n_count -->|"Finished"| n_end',
        '  n_end -->|"Done"| __end',
        '  __end((("END")))',
        "",
      ].join("\n")
    );
    expect(loads).toBe(0);
  });

  test("escapes names, disambiguates ids, supports options", () => {
    const g = defineGraph<string[]>()({
      entry: "a-b",
      nodes: {
        "a-b": node(() => tagNode("x"), { Done: "a_b" }),
        a_b: node(() => tagNode("y"), { Done: END }),
      },
    });
    const out = g.toMermaid({ direction: "LR", title: 'My "graph"' });
    expect(out).toContain('title: "My #quot;graph#quot;"');
    expect(out).toContain("flowchart LR");
    expect(out).toContain("n_a_b_2");
  });

  test("merges outcomes with the same target into one arrow", () => {
    const g = defineGraph<string[]>()({
      entry: "start",
      nodes: {
        start: node(() => (t) => [t, "Empty"] as [string[], MergeOutcome], {
          Empty: "step",
          Bad: END,
          Valid: "step",
          Other: END,
          Retry: "start",
        }),
        step: node(() => tagNode("y"), { Done: END }),
      },
    });
    expect(g.toMermaid()).toBe(
      [
        "flowchart TD",
        "  __start(( )) --> n_start",
        '  n_start["start"]',
        '  n_step["step"]',
        '  n_start -->|"Empty / Valid"| n_step',
        '  n_start -->|"Bad / Other"| __end',
        '  n_start -->|"Retry"| n_start',
        '  n_step -->|"Done"| __end',
        '  __end((("END")))',
        "",
      ].join("\n")
    );
  });

  test("omits END node when nothing reaches it", () => {
    const g = defineGraph<string[]>()({
      entry: "a",
      nodes: { a: node(() => tagNode("x"), { Done: "a" }) },
    });
    expect(g.toMermaid()).not.toContain("__end");
  });
});

describe("describe", () => {
  test("returns declared topology without loading nodes", () => {
    const throwing = () => {
      throw new Error("loaded");
    };
    const g = defineGraph<number>()({
      entry: "count",
      nodes: {
        count: node(throwing as never, { Again: "count", Finished: "end" } as never),
        end: node(throwing as never, { Done: END } as never),
      },
    });
    expect(g.describe()).toEqual({
      entry: "count",
      nodes: [
        { name: "count", on: { Again: "count", Finished: "end" } },
        { name: "end", on: { Done: null } },
      ],
    });
  });

  test("result is a copy", () => {
    const g = defineGraph<string[]>()({
      entry: "a",
      nodes: { a: node(() => tagNode("x"), { Done: END }) },
    });
    (g.describe().nodes[0]!.on as Record<string, string | null>).Done = "a";
    expect(g.describe().nodes[0]!.on).toEqual({ Done: null });
  });
});

describe("validate", () => {
  test("valid graph has no problems", () => {
    const g = defineGraph<string[]>()({
      entry: "a",
      nodes: {
        a: node(() => checkParityNode(), { Even: "b", Odd: END }),
        b: node(() => tagNode("x"), { Done: END }),
      },
    });
    expect(g.validate()).toEqual([]);
  });

  test("reports unreachable nodes in declaration order", () => {
    const g = defineGraph<string[]>()({
      entry: "a",
      nodes: {
        a: node(() => tagNode("x"), { Done: END }),
        z: node(() => tagNode("y"), { Done: END }),
        m: node(() => tagNode("y"), { Done: "z" }),
      },
    });
    expect(g.validate()).toEqual([
      { kind: "unreachable", node: "z" },
      { kind: "unreachable", node: "m" },
    ]);
  });

  test("reports nodes with no path to END, including exitless cycles", () => {
    const g = defineGraph<string[]>()({
      entry: "a",
      nodes: {
        a: node(() => checkParityNode(), { Even: "b", Odd: END }),
        b: node(() => tagNode("x"), { Done: "c" }),
        c: node(() => tagNode("y"), { Done: "b" }),
        self: node(() => tagNode("z"), { Done: "self" }),
      },
    });
    expect(g.validate()).toEqual([
      { kind: "noPathToEnd", node: "b" },
      { kind: "noPathToEnd", node: "c" },
      { kind: "unreachable", node: "self" },
      { kind: "noPathToEnd", node: "self" },
    ]);
    expect(g.validate()).toEqual(g.validate());
  });
});
