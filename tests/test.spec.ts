import { describe, it, expect, vi } from "vitest";
import dedent from "dedent";
import * as prettier from "prettier";
import { unified } from "unified";
import rehypeParse from "rehype-parse";
import type { Element, Root } from "hast";

import plugin from "../src/index.js";
import {
  compilerCreatorFromMarkdown,
  processFromMarkdown,
  processFromHtml,
  ids,
} from "./util/index.js";

describe("rehype-flexible-slug", () => {
  // ******************************************
  it("adds IDs to all six heading levels", async () => {
    const input = dedent`
      # One
      ## Two
      ### Three
      #### Four
      ##### Five
      ###### Six
    `;
    const html = String(await processFromMarkdown(input));
    expect(await prettier.format(html, { parser: "mdx" })).toMatchInlineSnapshot(`
      "<h1 id="one">One</h1>
      <h2 id="two">Two</h2>
      <h3 id="three">Three</h3>
      <h4 id="four">Four</h4>
      <h5 id="five">Five</h5>
      <h6 id="six">Six</h6>
      "
    `);
  });

  // ******************************************
  it("effectless for documents without headings", async () => {
    const html = '<p id="keep">Text <strong>bold</strong></p>';
    expect(String(await processFromHtml(html))).toBe(html);
    expect(String(await processFromMarkdown(""))).toBe("");
  });

  // ******************************************
  it("works with nested headings in document order", async () => {
    const input = dedent`
      ## Introduction

      > ## Introduction

      - ## Introduction
    `;
    const html = String(await processFromMarkdown(input));
    expect(ids(html)).toEqual(["introduction", "introduction-1", "introduction-2"]);
  });

  // ******************************************
  it("works with empty headings", async () => {
    const html = String(await processFromHtml("<h1></h1><h2></h2>"));
    expect(html).toBe('<h1 id=""></h1><h2 id="-1"></h2>');
  });

  // ******************************************
  it("handles duplicate headings and natural numerical collisions", async () => {
    const input = "## Same\n\n## Same-1\n\n## Same\n\n## Same-1";
    expect(ids(String(await processFromMarkdown(input)))).toEqual([
      "same",
      "same-1",
      "same-2",
      "same-1-1",
    ]);
  });

  // ******************************************
  it("works with unicode, punctuation and whitespace", async () => {
    const html = String(await processFromMarkdown("## Café & Türkçe!\n\n## Two  spaces"));
    expect(ids(html)).toEqual(["café--türkçe", "two--spaces"]);
  });

  // ******************************************
  it("with omitted, empty and static string prefixes", async () => {
    const input = "## Introduction\n\n## Introduction";
    let html = String(await processFromMarkdown(input));
    expect(ids(html)).toEqual(["introduction", "introduction-1"]);

    html = String(await processFromMarkdown(input, { prefix: "" }));
    expect(ids(html)).toEqual(["introduction", "introduction-1"]);

    html = String(await processFromMarkdown(input, { prefix: "Chapter-1-" }));
    expect(ids(html)).toEqual(["Chapter-1-introduction", "Chapter-1-introduction-1"]);

    html = String(await processFromMarkdown(input, { prefix: "A!_" }));
    expect(ids(html)).toEqual(["A!_introduction", "A!_introduction-1"]);
  });

  // ******************************************
  it("normalizes constant function prefixes together with the heading text", async () => {
    const input = "## Introduction\n\n## Introduction";
    let html = String(await processFromMarkdown(input, { prefix: () => "Chapter-1-" }));
    expect(ids(html)).toEqual(["chapter-1-introduction", "chapter-1-introduction-1"]);

    html = String(await processFromMarkdown(input, { prefix: () => "A!_" }));
    expect(ids(html)).toEqual(["a_introduction", "a_introduction-1"]);

    html = String(await processFromMarkdown(input, { prefix: () => "" }));
    expect(ids(html)).toEqual(["introduction", "introduction-1"]);
  });

  // ******************************************
  it("with function prefixes based on heading levels", async () => {
    const input = "## Introduction\n\n### Introduction\n\n## Introduction";
    const html = String(
      await processFromMarkdown(input, { prefix: (node) => `${node.tagName}-` }),
    );
    expect(ids(html)).toEqual(["h2-introduction", "h3-introduction", "h2-introduction-1"]);
  });

  // ******************************************
  it("uses the same slugger for different prefix and heading combinations", async () => {
    const input = "## Intro\n\n### A-Intro\n\n## Intro";
    const html = String(
      await processFromMarkdown(input, {
        prefix: (node) => (node.tagName === "h2" ? "A-" : ""),
      }),
    );
    expect(ids(html)).toEqual(["a-intro", "a-intro-1", "a-intro-2"]);
  });

  // ******************************************
  it("with function prefixes based on existing properties", async () => {
    const input = dedent`
      <h2 data-prefix="First-">Intro</h2>
      <h2 data-prefix="Second-">Intro</h2>
      <h2 data-prefix="First-">Intro</h2>
    `;
    const html = String(
      await processFromHtml(input, { prefix: (node) => String(node.properties.dataPrefix) }),
    );
    expect(ids(html)).toEqual(["first-intro", "second-intro", "first-intro-1"]);
  });

  // ******************************************
  it("passes the original element and preserves metadata, properties and children", async () => {
    const prefix = vi.fn((node: Element) => {
      return node.data && "section" in node.data && typeof node.data.section === "string"
        ? `${node.data.section}-`
        : "";
    });
    const processor = unified().use(rehypeParse, { fragment: true }).use(plugin, { prefix });
    const tree = processor.parse('<h2 class="intro"><strong>Intro</strong></h2>');
    const first = tree.children[0];
    if (first.type !== "element") throw new Error("Expected heading element");
    const data: NonNullable<Element["data"]> & { section: string } = {
      ...first.data,
      position: first.data?.position ?? {},
      section: "Getting Started",
    };
    first.data = data;
    const original = structuredClone(first);

    await processor.run(tree);

    expect(prefix).toHaveBeenCalledTimes(1);
    expect(prefix.mock.calls).toEqual([[first]]);
    expect(prefix.mock.calls[0][0]).toBe(first);
    expect(first).toEqual({
      ...original,
      properties: { ...original.properties, id: "getting-started-intro" },
    });
    expect(first.data).toBe(data);
  });

  // ******************************************
  it("preserves custom IDs without consuming slugs or applying a string prefix", async () => {
    const input = '<h2 id="Custom-ID!">Intro</h2><h2>Intro</h2><h2>Intro</h2>';
    let html = String(await processFromHtml(input));
    expect(ids(html)).toEqual(["Custom-ID!", "intro", "intro-1"]);

    html = String(await processFromHtml(input, { prefix: "Chapter-" }));
    expect(ids(html)).toEqual(["Custom-ID!", "Chapter-intro", "Chapter-intro-1"]);
  });

  // ******************************************
  it("does not reserve an existing ID in the slugger", async () => {
    const input = '<h2 id="intro">Other</h2><h2>Intro</h2>';
    expect(ids(String(await processFromHtml(input)))).toEqual(["intro", "intro"]);
  });

  // ******************************************
  it("does not call the prefix callback for existing IDs or non-heading elements", async () => {
    const input = '<p>Intro</p><h2 id="Custom">Intro</h2><h2>Intro</h2><h2>Intro</h2>';
    const prefix = vi.fn((node: Element) => `${node.tagName}-`);
    const html = String(await processFromHtml(input, { prefix }));
    expect(ids(html)).toEqual(["Custom", "h2-intro", "h2-intro-1"]);
    expect(prefix).toHaveBeenCalledTimes(2);
    expect(prefix.mock.calls.map((args) => args.length)).toEqual([1, 1]);
  });

  // ******************************************
  it("generates an ID for an empty existing ID", async () => {
    const input = '<h2 id="">Intro</h2><h2>Intro</h2>';
    const prefix = vi.fn(() => "H-");
    const html = String(await processFromHtml(input, { prefix }));
    expect(ids(html)).toEqual(["h-intro", "h-intro-1"]);
    expect(prefix).toHaveBeenCalledTimes(2);
  });

  // ******************************************
  it("prefixes existing IDs without normalization, with prefixExistingIds", async () => {
    const input = '<h2 id="custom">Intro</h2><h2 id="My_ID">Intro</h2><h2>Usage</h2>';
    const expected = ["note-custom", "note-My_ID", "note-usage"];

    for (const prefix of ["note-", () => "note-"]) {
      const on = String(await processFromHtml(input, { prefix, prefixExistingIds: true }));
      expect(ids(on)).toEqual(expected);

      for (const prefixExistingIds of [false, undefined]) {
        const off = String(await processFromHtml(input, { prefix, prefixExistingIds }));
        expect(ids(off)).toEqual(["custom", "My_ID", "note-usage"]);
      }
    }
  });

  // ******************************************
  it("prefixes existing IDs without consuming slugs", async () => {
    const input = '<h2 id="intro">Intro</h2><h2>Intro</h2><h2>Intro</h2>';
    const prefix = vi.fn((node: Element) => `${node.tagName}-`);
    const html = String(await processFromHtml(input, { prefix, prefixExistingIds: true }));
    expect(ids(html)).toEqual(["h2-intro", "h2-intro", "h2-intro-1"]);
    expect(prefix).toHaveBeenCalledTimes(3);
  });

  // ******************************************
  it("keeps existing IDs if the prefix is empty or omitted, with prefixExistingIds", async () => {
    const input = '<h2 id="Custom">Intro</h2><h2 id="keep">Intro</h2>';

    for (const prefix of [undefined, "", () => ""]) {
      const html = String(await processFromHtml(input, { prefix, prefixExistingIds: true }));
      expect(ids(html)).toEqual(["Custom", "keep"]);
    }

    const prefix = (node: Element) => (node.properties.id === "keep" ? "" : "note-");
    const html = String(await processFromHtml(input, { prefix, prefixExistingIds: true }));
    expect(ids(html)).toEqual(["note-Custom", "keep"]);
  });

  // ******************************************
  it("does not prefix the IDs of non-heading elements", async () => {
    const input = '<div id="x"><section id="y"><h2 id="z">Intro</h2></section></div>';
    const html = String(
      await processFromHtml(input, { prefix: "note-", prefixExistingIds: true }),
    );
    expect(html).toBe('<div id="x"><section id="y"><h2 id="note-z">Intro</h2></section></div>');
  });

  // ******************************************
  it("does not prefix existing IDs in the footnote section", async () => {
    const input = "## Intro[^a]\n\n[^a]: A note.\n\n    ## In the note";

    for (const prefix of ["note-", () => "note-"]) {
      const html = String(
        await processFromMarkdown(input, { prefix, prefixExistingIds: true }),
      );
      // a heading without an ID gets one as usual
      expect(ids(html)).toEqual(["note-intro", "footnote-label", "note-in-the-note"]);
      expect(html).toContain('aria-describedby="footnote-label"');
    }

    // deeper in the section too
    const nested =
      '<section data-footnotes><div><h2 id="a">A</h2></div></section><h2 id="b">B</h2>';
    const html = String(
      await processFromHtml(nested, { prefix: "note-", prefixExistingIds: true }),
    );
    expect(ids(html)).toEqual(["a", "note-b"]);
  });

  // ******************************************
  it("ignores image alt text and comments but preserves other content", async () => {
    const input = '<h2>A<img src="a.png" alt="Ignore"><!-- comment --><em>B</em></h2>';
    const html = String(await processFromHtml(input));
    expect(html).toBe(
      '<h2 id="ab">A<img src="a.png" alt="Ignore"><!-- comment --><em>B</em></h2>',
    );
  });

  // ******************************************
  it("ignores generated footnote reference text, not normal link text", async () => {
    const input =
      '<h2>A<sup><a data-footnote-ref href="#fn">1</a></sup><a href="#x">B</a></h2>';
    const html = String(await processFromHtml(input));
    expect(ids(html)).toEqual(["ab"]);
  });

  // ******************************************
  it("isolates slugger state across repeated processing and separate processors", async () => {
    const input = "## Intro\n\n## Intro";
    const processor = compilerCreatorFromMarkdown();
    const second = compilerCreatorFromMarkdown({ prefix: "Other-" });
    const expected = ["intro", "intro-1"];
    expect(ids(String(await processor.process(input)))).toEqual(expected);
    expect(ids(String(await second.process(input)))).toEqual(["Other-intro", "Other-intro-1"]);
    expect(ids(String(await processor.process(input)))).toEqual(expected);
    expect(ids(String(await processFromMarkdown(input)))).toEqual(expected);
  });

  // ******************************************
  it("does not change non-heading nodes in a HAST tree", async () => {
    const processor = unified().use(rehypeParse, { fragment: true }).use(plugin);
    const tree: Root = processor.parse('<p data-x="keep"><em>Text</em></p><h2>Intro</h2>');
    const original = structuredClone(tree.children[0]);
    await processor.run(tree);
    expect(tree.children[0]).toEqual(original);
  });
});
