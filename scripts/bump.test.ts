import { describe, expect, test } from "bun:test";
import { bump } from "./bump";

describe("bump", () => {
  test("patch", () => expect(bump("1.2.3", "patch")).toBe("1.2.4"));
  test("minor resets patch", () => expect(bump("1.2.3", "minor")).toBe("1.3.0"));
  test("major resets minor and patch", () => expect(bump("1.2.3", "major")).toBe("2.0.0"));
  test("major from 0.x goes to 1.0.0", () => expect(bump("0.1.0", "major")).toBe("1.0.0"));
  test("rejects bad version", () => expect(() => bump("1.2", "patch")).toThrow());
  test("rejects pre-release versions", () => expect(() => bump("1.2.3-beta.1", "patch")).toThrow());
  test("rejects bad level", () => expect(() => bump("1.2.3", "huge")).toThrow());
});
