import { describe, it, expect } from "vitest";
import dedent from "dedent";
import { unified, type Plugin } from "unified";
import type { Heading, Root } from "mdast";
import remarkParse from "remark-parse";
import gfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypeParse from "rehype-parse";
import rehypeStringify from "rehype-stringify";
import rehypeSlug from "rehype-slug";
import rehypeAutolinkHeadings from "rehype-autolink-headings";
import remarkFlexibleToc, { type TocItem } from "remark-flexible-toc";
import { visit } from "unist-util-visit";

import plugin from "../src/index.js";
import { ids, processFromHtml } from "./util/index.js";

const customId: Plugin<[], Root> = () => (tree) => {
  visit(tree, "heading", (node) => {
    if (node.depth !== 1) return;
    const data: NonNullable<Heading["data"]> & { hProperties: { id: string } } = {
      ...node.data,
      hProperties: { id: "Custom-ID" },
    };
    node.data = data;
  });
};

const input = dedent`
  # Introduction

  ## Introduction

  ### Introduction

  ## Introduction

  ## **Strong** and *emphasis* and ~~strike~~

  ## \`inline code\` and [link](https://example.com) and [reference][ref]

  ## Image ![ignored alt](image.png) and ![ignored reference][image]

  ## <em>Inline HTML</em> and <!-- ignored --> text

  ## **Nested *rich [link][ref]*** and &amp; Café Türkçe!

  ## Two  spaces

  Soft line
  break
  --------

  ## Footnote[^note]

  ## Footnote

  [ref]: https://example.com
  [image]: image.png
  [^note]: Note content.
`;

describe("compatibility", () => {
  // ******************************************
  it("matches remark-flexible-toc with a static prefix and rich Markdown content", async () => {
    const tocRef: TocItem[] = [];
    const prefix = "Chapter-1-";
    const file = await unified()
      .use(remarkParse)
      .use(gfm)
      .use(customId)
      .use(remarkFlexibleToc, { prefix, tocRef, skipLevels: [] })
      .use(remarkRehype)
      .use(plugin, { prefix })
      .use(rehypeStringify)
      .process(input);
    const html = String(file);
    const headingIds = ids(html).filter((id) => id !== "footnote-label");
    expect(headingIds.map((id) => `#${id}`)).toEqual(tocRef.map((item) => item.href));
    expect(headingIds.slice(0, 4)).toEqual([
      "Custom-ID",
      "Chapter-1-introduction",
      "Chapter-1-introduction-1",
      "Chapter-1-introduction-2",
    ]);
    expect(headingIds.slice(-2)).toEqual(["Chapter-1-footnote", "Chapter-1-footnote-1"]);
    expect(html).toContain('id="footnote-label"');
  });

  // ******************************************
  it("matches remark-flexible-toc with equivalent dynamic prefix policies", async () => {
    const tocRef: TocItem[] = [];
    const file = await unified()
      .use(remarkParse)
      .use(gfm)
      .use(customId)
      .use(remarkFlexibleToc, {
        prefix: (node) => `h${node.depth}-`,
        tocRef,
        skipLevels: [],
      })
      .use(remarkRehype)
      .use(plugin, { prefix: (node) => `${node.tagName}-` })
      .use(rehypeStringify)
      .process(input);
    const headingIds = ids(String(file)).filter((id) => id !== "footnote-label");
    expect(headingIds.map((id) => `#${id}`)).toEqual(tocRef.map((item) => item.href));
    expect(headingIds.slice(0, 4)).toEqual([
      "Custom-ID",
      "h2-introduction",
      "h3-introduction",
      "h2-introduction-1",
    ]);
    expect(headingIds.slice(-2)).toEqual(["h2-footnote", "h2-footnote-1"]);
  });

  // ******************************************
  it("matches TOC hrefs when headings are excluded from the TOC", async () => {
    const tocRef: TocItem[] = [];
    const file = await unified()
      .use(remarkParse)
      .use(remarkFlexibleToc, { tocRef, skipLevels: [1] })
      .use(remarkRehype)
      .use(plugin)
      .use(rehypeStringify)
      .process("# Intro\n\n## Intro\n\n## Intro");
    expect(ids(String(file))).toEqual(["intro", "intro-1", "intro-2"]);
    expect(tocRef.map((item) => item.href)).toEqual(["#intro-1", "#intro-2"]);
  });

  // ******************************************
  it("matches ordinary rehype-slug behavior, including empty and custom IDs", async () => {
    const html = dedent`
      <h1 id="Custom">Intro</h1>
      <h2 id="">Intro</h2>
      <h3>Intro</h3>
      <h4>Intro-1</h4>
      <h5>Café &amp; <em>text</em><img src="a.png" alt="ignore"></h5>
      <h6></h6>
    `;
    const prefix = "Chapter-1-";
    const reference = await unified()
      .use(rehypeParse, { fragment: true })
      .use(rehypeSlug, { prefix })
      .use(rehypeStringify)
      .process(html);
    expect(String(await processFromHtml(html, { prefix }))).toBe(String(reference));
  });

  // ******************************************
  it("intentionally differs from rehype-slug for generated footnote references", async () => {
    const markdown = "## Intro[^a]\n\n[^a]: A note.";
    const reference = await unified()
      .use(remarkParse)
      .use(gfm)
      .use(remarkRehype)
      .use(rehypeSlug)
      .use(rehypeStringify)
      .process(markdown);
    const file = await unified()
      .use(remarkParse)
      .use(gfm)
      .use(remarkRehype)
      .use(plugin)
      .use(rehypeStringify)
      .process(markdown);
    expect(ids(String(reference))).toEqual(["intro1", "footnote-label"]);
    expect(ids(String(file))).toEqual(["intro", "footnote-label"]);
  });

  // ******************************************
  it("works with rehype-autolink-headings after slug generation", async () => {
    const tocRef: TocItem[] = [];
    const file = await unified()
      .use(remarkParse)
      .use(remarkFlexibleToc, { tocRef, prefix: "Docs-" })
      .use(remarkRehype)
      .use(plugin, { prefix: "Docs-" })
      .use(rehypeAutolinkHeadings)
      .use(rehypeStringify)
      .process("## Intro\n\n## Intro");
    const html = String(file);
    expect(ids(html)).toEqual(["Docs-intro", "Docs-intro-1"]);
    expect(tocRef.map((item) => item.href)).toEqual(["#Docs-intro", "#Docs-intro-1"]);
    expect(html).toContain('href="#Docs-intro"');
    expect(html).toContain('href="#Docs-intro-1"');
  });
});
