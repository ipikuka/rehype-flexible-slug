import { unified } from "unified";
import remarkParse from "remark-parse";
import rehypeParse from "rehype-parse";
import gfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypeStringify from "rehype-stringify";
import type { VFileCompatible, VFile } from "vfile";
import { visit } from "unist-util-visit";
import { headingRank } from "hast-util-heading-rank";

import plugin, { type FlexibleSlugOptions } from "../../src/index.js";

/**
 *
 * process with remark parse from markdown source
 *
 */
export const compilerCreatorFromMarkdown = (options?: FlexibleSlugOptions) =>
  unified()
    .use(remarkParse)
    .use(gfm)
    .use(remarkRehype)
    .use(plugin, options)
    .use(rehypeStringify);

export const processFromMarkdown = async (
  content: VFileCompatible,
  options?: FlexibleSlugOptions,
): Promise<VFile> => {
  return compilerCreatorFromMarkdown(options).process(content);
};

/**
 *
 * process with rehype parse from html source
 *
 */
const compilerCreatorFromHtml = (options?: FlexibleSlugOptions) =>
  unified().use(rehypeParse, { fragment: true }).use(plugin, options).use(rehypeStringify);

export const processFromHtml = async (
  content: VFileCompatible,
  options?: FlexibleSlugOptions,
): Promise<VFile> => {
  return compilerCreatorFromHtml(options).process(content);
};

// Read the IDs from the resulting HTML, not from another slugging implementation.
export function ids(html: string): string[] {
  const tree = unified().use(rehypeParse, { fragment: true }).parse(html);
  const results: string[] = [];
  visit(tree, "element", (node) => {
    if (headingRank(node)) results.push(String(node.properties.id));
  });
  return results;
}
