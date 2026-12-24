import type { Plugin } from "unified";
import type { Root, Element } from "hast";
import { visit, SKIP, type VisitorResult } from "unist-util-visit";
import { visitParents } from "unist-util-visit-parents";
import GithubSlugger from "github-slugger";

/**
 * prefix is a string prepended to the slug without normalization, or a callback taking
 * the heading element whose return value is prepended to the heading text before slug
 * generation
 *
 * prefixExistingIds (default: false) — prepend the prefix to the existing heading IDs too,
 * without normalization; except in the footnote section, since the footnote references
 * point to its heading by ID
 *
 * existing IDs bypass slug generation, and prefix handling unless prefixExistingIds is true
 */
export type FlexibleSlugOptions = {
  prefix?: string | ((node: Element) => string);
  prefixExistingIds?: boolean;
};

const isHeading = (node: Element) => /^h[1-6]$/i.test(node.tagName);

const isFootnoteSection = (node: Root | Element) =>
  node.type === "element" && node.tagName === "section" && "dataFootnotes" in node.properties;

/**
 *
 * add IDs to heading elements with customizable prefixes
 *
 */
const plugin: Plugin<[FlexibleSlugOptions?], Root> = (options) => {
  const { prefix, prefixExistingIds = false } = options ?? {};

  return (tree: Root): undefined => {
    const slugger = new GithubSlugger();

    visitParents(tree, "element", function (node, ancestors): VisitorResult {
      if (!isHeading(node)) return;

      if (node.properties.id) {
        if (prefixExistingIds && !ancestors.some(isFootnoteSection)) {
          const value = typeof prefix === "function" ? prefix(node) : (prefix ?? "");
          node.properties.id = value + String(node.properties.id);
        }
        return;
      }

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
