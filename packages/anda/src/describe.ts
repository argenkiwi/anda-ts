/**
 * Plain-data description of a graph's declared topology. `null` targets mean
 * END. Nodes are listed in declaration order.
 */
export interface Description {
  entry: string;
  nodes: ReadonlyArray<{
    name: string;
    on: Readonly<Record<string, string | null>>;
  }>;
}

/** A structural problem found by {@link validate}. */
export type Problem =
  | { kind: "unreachable"; node: string }
  | { kind: "noPathToEnd"; node: string };

/**
 * Checks a description structurally. Returns problems ordered by node
 * declaration order (`unreachable` before `noPathToEnd` for the same node);
 * empty when valid. Pure and deterministic.
 */
export function validate(description: Description): Problem[] {
  const forward = new Map<string, string[]>();
  const backward = new Map<string, string[]>();
  const enders: string[] = [];
  for (const { name } of description.nodes) {
    forward.set(name, []);
    backward.set(name, []);
  }
  for (const { name, on } of description.nodes) {
    let ends = false;
    for (const to of Object.values(on)) {
      if (to === null) ends = true;
      else if (forward.has(to)) {
        forward.get(name)!.push(to);
        backward.get(to)!.push(name);
      }
    }
    if (ends) enders.push(name);
  }

  const reach = (starts: string[], edges: Map<string, string[]>): Set<string> => {
    const seen = new Set<string>(starts);
    const queue = [...starts];
    while (queue.length > 0) {
      for (const next of edges.get(queue.shift()!) ?? []) {
        if (!seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    }
    return seen;
  };

  const reachable = reach([description.entry], forward);
  const canEnd = reach(enders, backward);

  const problems: Problem[] = [];
  for (const { name } of description.nodes) {
    if (!reachable.has(name)) problems.push({ kind: "unreachable", node: name });
    if (!canEnd.has(name)) problems.push({ kind: "noPathToEnd", node: name });
  }
  return problems;
}
