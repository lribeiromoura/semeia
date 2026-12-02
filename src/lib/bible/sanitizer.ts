const HTML_ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&nbsp;": " ",
  "&mdash;": "—",
  "&ndash;": "–",
};

/**
 * Removes Strong's concordance tags (<S>...</S>), strips inline HTML tags,
 * decodes basic HTML entities, and collapses redundant whitespace.
 */
export function sanitizeVerseHtml(rawText: string): string {
  if (!rawText) return "";

  let cleaned = rawText
    // Remove Strong's numbers completely (e.g. <S>2316</S>)
    .replace(/<S>[\s\S]*?<\/S>/gi, "")
    // Convert <br> tags to spaces so words don't glue together
    .replace(/<br\s*\/?>/gi, " ")
    // Strip all remaining HTML tags
    .replace(/<\/?[^>]+(>|$)/g, "");

  // Decode named HTML entities
  cleaned = cleaned.replace(
    /&(amp|lt|gt|quot|#39|apos|nbsp|mdash|ndash);/gi,
    (match) => HTML_ENTITIES[match.toLowerCase()] ?? match
  );

  // Decode numeric entities (&#123; or &#x1A;)
  cleaned = cleaned
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) =>
      String.fromCharCode(parseInt(hex, 16))
    );

  return cleaned.replace(/\s+/g, " ").trim();
}
