// Bumps the version in the given package.json files according to a semver level.
// Usage: bun scripts/bump.ts <patch|minor|major> <source package.json> [more package.json...]
// The first file is the source of truth; every file is rewritten with the new version.
import { readFileSync, writeFileSync } from "node:fs";

export type Level = "patch" | "minor" | "major";

export function bump(version: string, level: string): string {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (!m) throw new Error(`Invalid version: ${version}`);
  const [major, minor, patch] = m.slice(1).map(Number);
  switch (level) {
    case "major":
      return `${major + 1}.0.0`;
    case "minor":
      return `${major}.${minor + 1}.0`;
    case "patch":
      return `${major}.${minor}.${patch + 1}`;
    default:
      throw new Error(`Invalid level: ${level}`);
  }
}

if (import.meta.main) {
  const [level, source, ...others] = process.argv.slice(2);
  if (!level || !source) {
    console.error("Usage: bump.ts <patch|minor|major> <package.json> [more...]");
    process.exit(1);
  }
  const next = bump(JSON.parse(readFileSync(source, "utf8")).version, level);
  for (const file of [source, ...others]) {
    const pkg = JSON.parse(readFileSync(file, "utf8"));
    pkg.version = next;
    writeFileSync(file, JSON.stringify(pkg, null, 2) + "\n");
  }
  console.log(next);
}
