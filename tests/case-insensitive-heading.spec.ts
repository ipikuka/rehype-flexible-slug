import { describe, it, expect, vi } from "vitest";
import { unified } from "unified";
import type { Element, Root } from "hast";

import plugin from "../src/index.js";

describe("case-insensitive heading recognition", () => {
  // ******************************************
  it("recognizes all heading levels regardless of tag name casing", async () => {
    const tagNames = ["H1", "H2", "H3", "H4", "H5", "H6", "h2"];
    const nodes = tagNames.map((tagName): Element => ({
      type: "element",
      tagName,
      properties: {},
      children: [{ type: "text", value: "Intro" }],
    }));
    const tree: Root = { type: "root", children: nodes };

    await unified().use(plugin).run(tree);

    expect(nodes.map((node) => node.properties.id)).toEqual([
      "intro",
      "intro-1",
      "intro-2",
      "intro-3",
      "intro-4",
      "intro-5",
      "intro-6",
    ]);
    expect(nodes.map((node) => node.tagName)).toEqual(tagNames);
  });

  // ******************************************
  it("preserves custom IDs and ignores non-heading tags regardless of casing", async () => {
    const tagNames = ["H2", "H2", "h2", "H0", "H7", "H12", "HEADER", "H2x", "h2\n"];
    const nodes = tagNames.map((tagName, index): Element => ({
      type: "element",
      tagName,
      properties: index === 0 ? { id: "Custom-ID" } : {},
      children: [{ type: "text", value: "Intro" }],
    }));
    const tree: Root = { type: "root", children: nodes };
    const original = structuredClone(nodes.slice(3));
    const prefix = vi.fn((node: Element) => `${node.tagName}-`);

    await unified().use(plugin, { prefix }).run(tree);

    expect(nodes.slice(0, 3).map((node) => node.properties.id)).toEqual([
      "Custom-ID",
      "h2-intro",
      "h2-intro-1",
    ]);
    expect(prefix).toHaveBeenCalledTimes(2);
    expect(prefix.mock.calls[0][0]).toBe(nodes[1]);
    expect(prefix.mock.calls[1][0]).toBe(nodes[2]);
    expect(nodes.slice(3)).toEqual(original);
    expect(nodes.map((node) => node.tagName)).toEqual(tagNames);
  });
});
