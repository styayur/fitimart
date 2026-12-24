import { XMLParser, XMLValidator } from "fast-xml-parser";
import type { FeedContentType, FeedSource, FeedSubscription } from "@/types/feed";
import { FeedServiceError, assertSafeFeedUrl, canonicalizeUrl, safeHttpUrl } from "./url.ts";
import { sanitizeFeedText, sanitizeFeedTitle } from "./sanitize.ts";

/** Absolute ceiling on OPML file size, well below the 6 MiB feed limit. */
export const OPML_MAX_BYTES = 2 * 1024 * 1024;
/** Upper bound on feeds accepted from a single OPML import. */
export const OPML_MAX_FEEDS = 200;

export interface OpmlFeedEntry {
  title: string;
  feedUrl: string;
  htmlUrl?: string;
  category?: string;
}

export interface OpmlRejectedEntry {
  title?: string;
  reference: string;
  reason: string;
}

export interface OpmlParseResult {
  feeds: OpmlFeedEntry[];
  rejected: OpmlRejectedEntry[];
  duplicates: number;
}

export interface OpmlCategory {
  title: string;
  feeds: Array<{ title: string; feedUrl: string; htmlUrl?: string }>;
}

export interface OpmlSerializeInput {
  title?: string;
  categories: OpmlCategory[];
  now?: () => Date;
}

interface OpmlOutline {
  "@title"?: string;
  "@text"?: string;
  "@xmlUrl"?: string;
  "@htmlUrl"?: string;
  "@type"?: string;
  outline?: OpmlOutline | OpmlOutline[];
}

const opmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@",
  trimValues: true,
  parseTagValue: false,
  parseAttributeValue: false,
  processEntities: true,
  ignoreDeclaration: true,
  ignorePiTags: true,
  removeNSPrefix: false,
});

function arrayOf<T>(value: T | T[] | undefined | null): T[] {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

function outlineTitle(node: OpmlOutline): string {
  return sanitizeFeedText(node["@title"] ?? node["@text"] ?? "").slice(0, 200);
}

function walkOutlines(
  nodes: OpmlOutline[],
  categoryStack: string[],
  result: OpmlParseResult,
  seen: Set<string>,
): void {
  for (const node of nodes) {
    if (!node || typeof node !== "object") continue;
    const title = outlineTitle(node);
    const xmlUrl = node["@xmlUrl"];
    const children = arrayOf(node.outline);
    if (xmlUrl) {
      const reference = String(xmlUrl);
      try {
        const safe = assertSafeFeedUrl(reference);
        const canonical = canonicalizeUrl(safe.toString());
        if (seen.has(canonical)) {
          result.duplicates += 1;
          continue;
        }
        if (result.feeds.length >= OPML_MAX_FEEDS) {
          throw new FeedServiceError("OVERSIZED", `The OPML file contains more than ${OPML_MAX_FEEDS} feeds.`);
        }
        seen.add(canonical);
        result.feeds.push({
          title: sanitizeFeedTitle(title) || safe.hostname,
          feedUrl: canonical,
          htmlUrl: safeHttpUrl(node["@htmlUrl"]),
          category: categoryStack[categoryStack.length - 1],
        });
      } catch (error) {
        if (error instanceof FeedServiceError && error.code === "OVERSIZED") throw error;
        result.rejected.push({
          title: sanitizeFeedTitle(title) || undefined,
          reference: reference.slice(0, 500),
          reason: error instanceof FeedServiceError ? error.message : "The feed URL is invalid.",
        });
      }
    }
    if (children.length > 0) {
      const nextStack = title ? [...categoryStack, title] : categoryStack;
      walkOutlines(children, nextStack, result, seen);
    }
  }
}

/** Parses an OPML document into subscription candidates without performing any network requests. */
export function parseOpml(xml: string): OpmlParseResult {
  const byteLength = new TextEncoder().encode(xml).byteLength;
  if (byteLength > OPML_MAX_BYTES) {
    throw new FeedServiceError("OVERSIZED", `The OPML file exceeds the ${Math.round(OPML_MAX_BYTES / 1024 / 1024)} MiB limit.`);
  }
  const trimmed = xml.replace(/^\uFEFF/, "").trim();
  if (!trimmed) throw new FeedServiceError("INVALID_XML", "The OPML file is empty.");
  const validation = XMLValidator.validate(trimmed, { allowBooleanAttributes: true });
  if (validation !== true) {
    throw new FeedServiceError("INVALID_XML", `The OPML file is not valid XML (line ${validation.err.line}, column ${validation.err.col}).`);
  }
  if (/<!doctype|<!entity/i.test(trimmed.replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, ""))) {
    throw new FeedServiceError("MALFORMED_CONTENT", "The OPML file declares a DOCTYPE or entities, which is not accepted.");
  }
  const parsed = opmlParser.parse(trimmed) as { opml?: { body?: { outline?: OpmlOutline | OpmlOutline[] } } };
  const root = parsed.opml ?? (parsed as unknown as { body?: { outline?: OpmlOutline | OpmlOutline[] } });
  const outlines = arrayOf(root?.body?.outline);
  if (outlines.length === 0) {
    throw new FeedServiceError("INVALID_XML", "The OPML file contains no outlines.");
  }
  const result: OpmlParseResult = { feeds: [], rejected: [], duplicates: 0 };
  walkOutlines(outlines, [], result, new Set());
  return result;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function serializeOutline(feed: { title: string; feedUrl: string; htmlUrl?: string }, indent: string): string {
  const parts = [`title="${escapeXml(feed.title)}"`, `type="rss"`, `xmlUrl="${escapeXml(feed.feedUrl)}"`];
  if (feed.htmlUrl) parts.push(`htmlUrl="${escapeXml(feed.htmlUrl)}"`);
  return `${indent}<outline ${parts.join(" ")}/>`;
}

/** Serializes subscription categories into an OPML 2.0 document. */
export function serializeOpml(input: OpmlSerializeInput): string {
  const now = (input.now ?? (() => new Date()))().toISOString();
  const title = escapeXml(sanitizeFeedText(input.title ?? "Fitimart subscriptions") || "Fitimart subscriptions");
  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<opml version="2.0">',
    "  <head>",
    `    <title>${title}</title>`,
    `    <dateCreated>${now}</dateCreated>`,
    "  </head>",
    "  <body>",
  ];
  for (const category of input.categories) {
    if (category.feeds.length === 0) continue;
    lines.push(`    <outline title="${escapeXml(category.title)}">`);
    for (const feed of category.feeds) lines.push(serializeOutline(feed, "      "));
    lines.push("    </outline>");
  }
  lines.push("  </body>", "</opml>");
  return lines.join("\n");
}

const CATEGORY_TITLES: Record<FeedContentType, string> = {
  ARTICLE: "Articles",
  IDEA: "Ideas",
  PRODUCT: "Products",
  RESEARCH: "Research",
  PROJECT: "Projects",
  OTHER: "Other",
};

/** Groups subscriptions into OPML categories suitable for export, preserving source home pages as htmlUrl. */
export function subscriptionsToOpmlInput(subscriptions: FeedSubscription[], sources?: FeedSource[], title?: string): OpmlSerializeInput {
  const sourceById = new Map((sources ?? []).map((source) => [source.id, source]));
  const byCategory = new Map<FeedContentType, OpmlCategory>();
  for (const subscription of subscriptions) {
    const categoryTitle = CATEGORY_TITLES[subscription.category] ?? "Other";
    if (!byCategory.has(subscription.category)) {
      byCategory.set(subscription.category, { title: categoryTitle, feeds: [] });
    }
    const source = sourceById.get(subscription.sourceId);
    byCategory.get(subscription.category)!.feeds.push({
      title: subscription.title,
      feedUrl: subscription.feedUrl,
      htmlUrl: source?.homePageUrl,
    });
  }
  return { title, categories: [...byCategory.values()] };
}

/** Maps an OPML category title back to a FeedContentType for import. */
export function categoryTitleToContentType(title: string | undefined): FeedContentType {
  const normalized = (title ?? "").trim().toLowerCase();
  for (const [type, categoryTitle] of Object.entries(CATEGORY_TITLES)) {
    if (categoryTitle.toLowerCase() === normalized) return type as FeedContentType;
  }
  return "OTHER";
}