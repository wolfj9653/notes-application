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

export { MAX_TAGS, MAX_TAG_LENGTH } from "@/lib/validation";
import { MAX_TAG_LENGTH } from "@/lib/validation";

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

// Storage paths (<user id>/<file>) of the note-images files an HTML body points at.
export function noteImagePaths(html: string) {
  const paths = new Set<string>();
  const re = /\/storage\/v1\/object\/public\/note-images\/([0-9a-f-]{36}\/[0-9a-f-]{36}\.(?:png|jpg|gif|webp))/gi;
  for (const m of html.matchAll(re)) paths.add(m[1]);
  return [...paths];
}

// Checks the first bytes of a file for a real PNG/JPEG/GIF/WebP signature, so a file
// can't pass just by being renamed or by claiming an image type. (Client-side only: the
// bucket itself restricts type and size on the server.)
export async function looksLikeImage(file: Blob) {
  const b = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const at = (i: number, ...bytes: number[]) => bytes.every((v, k) => b[i + k] === v);
  return (
    at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a) || // PNG
    at(0, 0xff, 0xd8, 0xff) || // JPEG
    at(0, 0x47, 0x49, 0x46, 0x38) || // GIF
    (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) // WebP
  );
}
