import type { Description } from "./describe";

export interface MermaidOptions {
  /** Layout direction. Defaults to top-down. */
  direction?: "TD" | "LR";
  /** Optional diagram title (rendered via Mermaid frontmatter). */
  title?: string;
}

function quote(text: string): string {
  return `"${text.replace(/"/g, "#quot;")}"`;
}

/**
 * Renders a topology as a Mermaid flowchart. Pure and deterministic: node
 * order is declaration order, edge order is outcome declaration order.
 */
export function toMermaid(topology: Description, options: MermaidOptions = {}): string {
  const { direction = "TD", title } = options;

  // Always prefixed so names like "end" or "graph" never clash with Mermaid keywords.
  const ids = new Map<string, string>();
  const used = new Set<string>(["__start", "__end"]);
  for (const { name } of topology.nodes) {
    const base = `n_${name.replace(/[^A-Za-z0-9_]/g, "_")}`;
    let id = base;
    for (let i = 2; used.has(id); i++) id = `${base}_${i}`;
    used.add(id);
    ids.set(name, id);
  }

  const lines: string[] = [];
  if (title !== undefined) lines.push("---", `title: ${quote(title)}`, "---");
  lines.push(`flowchart ${direction}`);
  lines.push(`  __start(( )) --> ${ids.get(topology.entry)}`);
  for (const [name, id] of ids) lines.push(`  ${id}[${quote(name)}]`);

  let reachesEnd = false;
  for (const { name, on } of topology.nodes) {
    // Group outcomes by target, in order of first appearance of each target.
    const groups = new Map<string | null, string[]>();
    for (const [outcome, to] of Object.entries(on)) {
      const labels = groups.get(to);
      if (labels) labels.push(outcome);
      else groups.set(to, [outcome]);
    }
    for (const [to, labels] of groups) {
      if (to === null) reachesEnd = true;
      const target = to === null ? "__end" : ids.get(to);
      lines.push(`  ${ids.get(name)} -->|${quote(labels.join(" / "))}| ${target}`);
    }
  }
  if (reachesEnd) lines.push(`  __end(((${quote("END")})))`);
  return lines.join("\n") + "\n";
}
