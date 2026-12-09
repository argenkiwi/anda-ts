import { describe, expect, test } from "bun:test";
import {
  BuildError,
  type Cursor,
  defineGraph,
  END,
  node,
  type Node,
  type NodeFn,
  type StepResult,
} from "../src";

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

describe("recovery and stepping", () => {
  test("cursor and step advance one node at a time to END", async () => {
    const g = defineGraph<string[]>()({
      entry: "a",
      nodes: {
        a: node(() => tagNode("a"), { Done: "b" }),
        b: node(() => tagNode("b"), { Done: "c" }),
        c: node(() => tagNode("c"), { Done: END }),
      },
    });

    const c0 = g.cursor([]);
    expect(c0).toEqual({ node: "a", state: [], steps: 0 });

    const s1 = await g.step(c0, undefined);
    expect(s1).toEqual({
      done: false,
      cursor: { node: "b", state: ["a"], steps: 1 },
      lastNode: "a",
      outcome: "Done",
    });
    if (s1.done) throw new Error("expected non-terminal step");

    const s2 = await g.step(s1.cursor, undefined);
    expect(s2).toEqual({
      done: false,
      cursor: { node: "c", state: ["a", "b"], steps: 2 },
      lastNode: "b",
      outcome: "Done",
    });
    if (s2.done) throw new Error("expected non-terminal step");

    const s3 = await g.step(s2.cursor, undefined);
    expect(s3).toEqual({
      done: true,
      exit: {
        state: ["a", "b", "c"],
        lastNode: "c",
        outcome: "Done",
        steps: 3,
      },
    });
  });

  test("recovers across isolate restarts from persisted JSON checkpoint after a mid-node crash", async () => {
    const makeGraph = (crashOnB: boolean) =>
      defineGraph<string[]>()({
        entry: "a",
        nodes: {
          a: node(() => tagNode("a"), { Done: "b" }),
          b: node(
            () => (trace) => {
              if (crashOnB) throw new Error("isolate evicted");
              return [[...trace, "b"], "Done"] as [string[], DoneOutcome];
            },
            { Done: "c" }
          ),
          c: node(() => tagNode("c"), { Done: END }),
        },
      });

    let storedJson: string | null = null;

    // First isolate run: persist initial cursor, step through 'a', then crash inside 'b'.
    const g1 = makeGraph(true);
    const initial = g1.cursor([]);
    storedJson = JSON.stringify(initial);

    await expect(
      g1.resume(initial, undefined, {
        onStep: (res) => {
          storedJson = res.done ? null : JSON.stringify(res.cursor);
        },
      })
    ).rejects.toThrow("isolate evicted");

    // Failed node 'b' did not call onStep; checkpoint stays at 'b' with post-'a' state.
    const recovered: Cursor<string[]> = JSON.parse(storedJson!);
    expect(recovered).toEqual({ node: "b", state: ["a"], steps: 1 });

    // Second isolate run: rebuild graph and resume from persisted cursor.
    const g2 = makeGraph(false);
    const seenSteps: StepResult<string[]>[] = [];
    const final = await g2.resume(recovered, undefined, {
      onStep: (res) => {
        seenSteps.push(res);
        storedJson = res.done ? null : JSON.stringify(res.cursor);
      },
    });

    expect(final).toEqual({
      done: true,
      exit: { state: ["a", "b", "c"], lastNode: "c", outcome: "Done", steps: 3 },
    });
    expect(storedJson).toBeNull();
    expect(seenSteps.map((s) => (s.done ? s.exit.lastNode : s.lastNode))).toEqual(["b", "c"]);
  });

  test("resume pauses cleanly when AbortSignal is already aborted", async () => {
    let ran = 0;
    const g = defineGraph<number>()({
      entry: "count",
      nodes: {
        count: node(
          () => (n) => {
            ran += 1;
            return [n + 1, "Done"] as [number, DoneOutcome];
          },
          { Done: END }
        ),
      },
    });

    const controller = new AbortController();
    controller.abort();

    const start = g.cursor(10);
    const res = await g.resume(start, undefined, { signal: controller.signal });
    expect(res).toEqual({ done: false, cursor: start });
    expect(ran).toBe(0);
  });

  test("resume commits a node that triggers AbortSignal via env, then pauses before next node", async () => {
    const g = defineGraph<number, { schedulePause: () => void }>()({
      entry: "a",
      nodes: {
        a: node(
          () => (n, env) => {
            env.schedulePause();
            return [n + 1, "Done"] as [number, DoneOutcome];
          },
          { Done: "b" }
        ),
        b: node(() => (n) => [n + 10, "Done"] as [number, DoneOutcome], { Done: END }),
      },
    });

    const controller = new AbortController();
    const checkpoints: Cursor<number>[] = [];

    const paused = await g.resume(
      g.cursor(0),
      { schedulePause: () => controller.abort() },
      {
        signal: controller.signal,
        onStep: (res) => {
          if (!res.done) checkpoints.push(res.cursor);
        },
      }
    );

    expect(paused).toEqual({ done: false, cursor: { node: "b", state: 1, steps: 1 } });
    expect(checkpoints).toEqual([{ node: "b", state: 1, steps: 1 }]);
    if (paused.done) throw new Error("expected paused result");

    const resumed = await g.resume(paused.cursor, { schedulePause: () => {} });
    expect(resumed).toEqual({
      done: true,
      exit: { state: 11, lastNode: "b", outcome: "Done", steps: 2 },
    });
  });

  test("resume returns done even if signal aborts during the final node", async () => {
    const controller = new AbortController();
    const g = defineGraph<number>()({
      entry: "last",
      nodes: {
        last: node(
          () => (n) => {
            controller.abort();
            return [n + 1, "Done"] as [number, DoneOutcome];
          },
          { Done: END }
        ),
      },
    });

    const observed: StepResult<number>[] = [];
    const res = await g.resume(g.cursor(5), undefined, {
      signal: controller.signal,
      onStep: (step) => {
        observed.push(step);
        return false;
      },
    });

    expect(res).toEqual({
      done: true,
      exit: { state: 6, lastNode: "last", outcome: "Done", steps: 1 },
    });
    expect(observed).toHaveLength(1);
    expect(observed[0]?.done).toBe(true);
  });

  test("resume respects maxSteps and onStep returning false", async () => {
    const g = defineGraph<number>()({
      entry: "count",
      nodes: {
        count: node(() => countToNode(5), { Again: "count", Finished: END }),
      },
    });

    const zero = await g.resume(g.cursor(0), undefined, { maxSteps: 0 });
    expect(zero).toEqual({ done: false, cursor: { node: "count", state: 0, steps: 0 } });

    const part1 = await g.resume(g.cursor(0), undefined, { maxSteps: 2 });
    expect(part1).toEqual({ done: false, cursor: { node: "count", state: 2, steps: 2 } });
    if (part1.done) throw new Error("expected paused result");

    // Pause via async onStep returning false after 1 more step.
    const events: string[] = [];
    const part2 = await g.resume(part1.cursor, undefined, {
      onStep: async (res) => {
        await Promise.resolve();
        events.push(`step:${res.done ? res.exit.steps : res.cursor.steps}`);
        return false;
      },
    });
    expect(events).toEqual(["step:3"]);
    expect(part2).toEqual({ done: false, cursor: { node: "count", state: 3, steps: 3 } });
    if (part2.done) throw new Error("expected paused result");

    const part3 = await g.resume(part2.cursor, undefined);
    expect(part3).toEqual({
      done: true,
      exit: { state: 5, lastNode: "count", outcome: "Finished", steps: 5 },
    });
  });

  test("step and resume reject unknown cursor nodes", async () => {
    const g = defineGraph<number>()({
      entry: "a",
      nodes: { a: node(() => countToNode(1), { Again: "a", Finished: END }) },
    });

    const stale: Cursor<number> = { node: "removed", state: 0, steps: 1 };
    await expect(g.step(stale, undefined)).rejects.toThrow("unknown node 'removed'");

    const controller = new AbortController();
    controller.abort();
    await expect(
      g.resume(stale, undefined, { signal: controller.signal, maxSteps: 0 })
    ).rejects.toThrow("unknown node 'removed'");
  });

  test("a failed load is retried on the next step", async () => {
    let attempts = 0;
    const g = defineGraph<number>()({
      entry: "a",
      nodes: {
        a: node(
          async () => {
            attempts += 1;
            if (attempts === 1) throw new Error("import failed");
            return countToNode(1);
          },
          { Again: "a", Finished: END }
        ),
      },
    });

    await expect(g.resume(g.cursor(0), undefined)).rejects.toThrow("import failed");
    expect(await g.resume(g.cursor(0), undefined)).toEqual({
      done: true,
      exit: { state: 1, lastNode: "a", outcome: "Finished", steps: 1 },
    });
    expect(attempts).toBe(2);
  });

  test("resume rejects an invalid maxSteps", async () => {
    const g = defineGraph<number>()({
      entry: "a",
      nodes: { a: node(() => countToNode(1), { Again: "a", Finished: END }) },
    });
    for (const maxSteps of [NaN, -1, 1.5]) {
      await expect(g.resume(g.cursor(0), undefined, { maxSteps })).rejects.toThrow(RangeError);
    }
  });

  test("step and resume reject cursors with invalid steps", async () => {
    const g = defineGraph<number>()({
      entry: "a",
      nodes: { a: node(() => countToNode(1), { Again: "a", Finished: END }) },
    });
    for (const steps of [undefined, "1", -1, NaN]) {
      const bad = { node: "a", state: 0, steps } as unknown as Cursor<number>;
      await expect(g.step(bad, undefined)).rejects.toThrow("invalid cursor steps");
      await expect(g.resume(bad, undefined)).rejects.toThrow("invalid cursor steps");
    }
  });
});
