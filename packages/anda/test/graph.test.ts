import { describe, expect, test } from "bun:test";
import { BuildError, GraphBuilder, type Node } from "../src";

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
  test("linear graph ends on unbound outcome", async () => {
    const g = new GraphBuilder<string[], void>();
    const a = g.add("a", new TagNode("a"));
    const b = g.add("b", new TagNode("b"));
    const c = g.add("c", new TagNode("c"));

    g.on(a, "Done", b).on(b, "Done", c).entry(a);

    const exit = await g.build().run([], undefined);
    expect(exit.state).toEqual(["a", "b", "c"]);
    expect(exit.lastNode).toBe("c");
    expect(exit.outcome).toBe("Done");
    expect(exit.steps).toBe(3);
  });

  test("self loop runs until unbound", async () => {
    const g = new GraphBuilder<number, void>();
    const count = g.add("count", new CountToNode(1000));
    g.on(count, "Again", count).entry(count);

    const exit = await g.build().run(0, undefined);
    expect(exit.state).toBe(1000);
    expect(exit.steps).toBe(1000);
    expect(exit.outcome).toBe("Finished");
  });

  test("branching follows outcome", async () => {
    const build = () => {
      const g = new GraphBuilder<string[], void>();
      const check = g.add("check", new CheckParityNode());
      const even = g.add("even", new TagNode("even"));
      const odd = g.add("odd", new TagNode("odd"));

      g.on(check, "Even", even).on(check, "Odd", odd).entry(check);
      return g.build();
    };

    const res1 = await build().run([], undefined);
    expect(res1.state).toEqual(["even"]);

    const res2 = await build().run(["x"], undefined);
    expect(res2.state).toEqual(["x", "odd"]);
  });

  test("missing entry is an error", () => {
    const g = new GraphBuilder<number, void>();
    g.add("count", new CountToNode(1));
    expect(() => g.build()).toThrow(BuildError);
    expect(() => g.build()).toThrow("graph has no entry node");
  });

  test("rebinding replaces previous edge", async () => {
    const g = new GraphBuilder<string[], void>();
    const a = g.add("a", new TagNode("a"));
    const b = g.add("b", new TagNode("b"));
    const c = g.add("c", new TagNode("c"));

    g.on(a, "Done", b).on(a, "Done", c).entry(a);

    const exit = await g.build().run([], undefined);
    expect(exit.state).toEqual(["a", "c"]);
  });

  test("entry with unbound outcome runs once", async () => {
    const g = new GraphBuilder<string[], void>();
    const a = g.add("a", new TagNode("a"));
    g.entry(a);

    const exit = await g.build().run([], undefined);
    expect(exit.state).toEqual(["a"]);
    expect(exit.lastNode).toBe("a");
    expect(exit.steps).toBe(1);
  });

  test("environment is shared across nodes", async () => {
    const g = new GraphBuilder<void, string[]>();
    const a = g.add("a", new LogNode("a"));
    const b = g.add("b", new LogNode("b"));
    g.on(a, "Done", b).entry(a);

    const log: string[] = [];
    await g.build().run(undefined, log);
    expect(log).toEqual(["a", "b"]);
  });

  test("supports function nodes", async () => {
    const g = new GraphBuilder<number, void>();
    const inc = g.add("inc", (n) => [n + 1, n >= 2 ? "Done" : "Again"]);
    g.on(inc, "Again", inc).entry(inc);

    const exit = await g.build().run(0, undefined);
    expect(exit.state).toBe(3);
    expect(exit.steps).toBe(3);
    expect(exit.outcome).toBe("Done");
  });
});
