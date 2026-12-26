import type { Plugin } from "unified";
import type { Root, Element, Nodes } from "hast";
import type { Node } from "unist";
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
 * keepExpressionsAsText (default: false) — in MDX, use the code of the expressions in the
 * headings, like {name}, as text in slug generation; not the value of the expression
 *
 * existing IDs bypass slug generation, and prefix handling unless prefixExistingIds is true
 */
export type FlexibleSlugOptions = {
  prefix?: string | ((node: Element) => string);
  prefixExistingIds?: boolean;
  keepExpressionsAsText?: boolean;
};

const isHeading = (node: Element) => /^h[1-6]$/i.test(node.tagName);

const isFootnoteSection = (node: Nodes) =>
  node.type === "element" && node.tagName === "section" && "dataFootnotes" in node.properties;

// the node of an MDX expression is not in the types of hast
interface MdxTextExpression extends Node {
  type: "mdxTextExpression";
  value: string;
  data?: { estree?: { body: unknown[] } };
}

const isExpression = (node: Node): node is MdxTextExpression =>
  node.type === "mdxTextExpression";

// the code of an expression as text, like "{name}"; nothing for the empty ones and the comments
const expressionText = (node: Node): string =>
  isExpression(node) && node.data?.estree?.body.length !== 0 ? `{${node.value}}` : "";

/**
 *
 * add IDs to heading elements with customizable prefixes
 *
 */
const plugin: Plugin<[FlexibleSlugOptions?], Root> = (options) => {
  const { prefix, prefixExistingIds = false, keepExpressionsAsText = false } = options ?? {};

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
        if (keepExpressionsAsText) value += expressionText(child);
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
