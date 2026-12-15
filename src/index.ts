import type { Plugin } from "unified";
import type { Root, Element } from "hast";
import { visit, SKIP, type VisitorResult } from "unist-util-visit";
import GithubSlugger from "github-slugger";

/**
 * prefix is a string prepended to the slug without normalization, or a callback taking
 * the heading element whose return value is prepended to the heading text before slug
 * generation
 *
 * existing IDs bypass both prefix handling and slug generation
 */
export type FlexibleSlugOptions = {
  prefix?: string | ((node: Element) => string);
};

/**
 *
 * add IDs to heading elements with customizable prefixes
 *
 */
const plugin: Plugin<[FlexibleSlugOptions?], Root> = (options) => {
  const prefix = options?.prefix;

  return (tree: Root): undefined => {
    const slugger = new GithubSlugger();

    visit(tree, "element", function (node): VisitorResult {
      if (node.properties.id || !/^h[1-6]$/i.test(node.tagName)) return;

      // collect heading text without image alt text or generated footnote reference labels.
      let value = "";
      visit(node, function (child): VisitorResult {
        if (
          child.type === "element" &&
          child.tagName === "a" &&
          "dataFootnoteRef" in child.properties
        ) {
          return SKIP;
        }
        if (child.type === "text") value += child.value;
        return;
      });

      node.properties.id =
        typeof prefix === "function"
          ? slugger.slug(prefix(node) + value)
          : (prefix ?? "") + slugger.slug(value);
    });
  };
};

export default plugin;
