export type Note = {
  id: string;
  title: string;
  /** Rich text, stored as HTML. */
  body: string;
  pinned: boolean;
  tags: string[];
  /** Set when the note is in the trash. */
  deleted_at: string | null;
  updated_at: string;
};

export const NOTE_COLUMNS = "id, title, body, pinned, tags, deleted_at, updated_at";

export const MAX_TAGS = 20;
export const MAX_TAG_LENGTH = 30;

// Plain-text version of an HTML body, for previews, search and word counts.
export function htmlToText(html: string) {
  return html
    .replace(/<\/(p|h[1-6]|li|blockquote|pre)>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

export function countWords(html: string) {
  const text = htmlToText(html);
  return text ? text.split(" ").length : 0;
}

// Tags are lowercase, trimmed and length-limited. Returns "" for an unusable tag.
export function normalizeTag(raw: string) {
  return raw.trim().replace(/^#/, "").toLowerCase().slice(0, MAX_TAG_LENGTH);
}
