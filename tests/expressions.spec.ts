import { describe, it, expect } from "vitest";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkMdx from "remark-mdx";
import remarkRehype from "remark-rehype";
import type { Element, Root } from "hast";

import plugin, { type FlexibleSlugOptions } from "../src/index.js";

async function getIds(source: string, options?: FlexibleSlugOptions) {
  const processor = unified()
    .use(remarkParse)
    .use(remarkMdx)
    .use(remarkRehype, { passThrough: ["mdxTextExpression", "mdxJsxTextElement"] })
    .use(plugin, options);

  const tree = (await processor.run(processor.parse(source))) as Root;

  return tree.children
    .filter((node): node is Element => node.type === "element")
    .map((node) => node.properties.id);
}

const keepExpressionsAsText = true;

describe("keepExpressionsAsText", () => {
  // ******************************************
  it.each([
    ["## Hi {name}", "hi-", "hi-name"],
    ["## {name}", "", "name"],
    ["## {frontmatter.title}", "", "frontmattertitle"],
    ["## **{a}** and _{b}_", "-and-", "a-and-b"],
    ["## Hi {/* comment */}", "hi-", "hi-"],
    ["## Hi {}", "hi-", "hi-"],
    ["## Plain", "plain", "plain"],
    ["## Hi <Comp />", "hi-", "hi-"],
  ])("%s", async (source, byDefault, withOption) => {
    expect(await getIds(source)).toEqual([byDefault]);
    expect(await getIds(source, { keepExpressionsAsText: false })).toEqual([byDefault]);
    expect(await getIds(source, { keepExpressionsAsText })).toEqual([withOption]);
  });

  // ******************************************
  it("makes the duplicate IDs unique", async () => {
    const source = "## Hi {a}\n\n## Hi {b}\n\n## Hi {a}";

    expect(await getIds(source)).toEqual(["hi-", "hi--1", "hi--2"]);
    expect(await getIds(source, { keepExpressionsAsText })).toEqual(["hi-a", "hi-b", "hi-a-1"]);
  });

  // ******************************************
  it("works with the prefix", async () => {
    const source = "## Hi {name}";

    expect(await getIds(source, { keepExpressionsAsText, prefix: "Doc-" })).toEqual([
      "Doc-hi-name",
    ]);
    expect(await getIds(source, { keepExpressionsAsText, prefix: () => "Doc-" })).toEqual([
      "doc-hi-name",
    ]);
  });
});
