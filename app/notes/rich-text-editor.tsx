"use client";

import { useEditor, useEditorState, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import { Placeholder } from "@tiptap/extensions";
import { useEffect, useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";

type Props = {
  /** Initial HTML. The editor owns its content after mount; re-key it to load another note. */
  initialHtml: string;
  /** Called with the new HTML on every edit ("" when the note is empty). */
  onChange: (html: string) => void;
  /** False shows the note read-only (used for notes in the trash). */
  editable: boolean;
  /** Uploads an image and resolves to its public URL. */
  onUploadImage: (file: File) => Promise<string>;
  onError: (message: string) => void;
};

function ToolbarButton({
  label,
  active = false,
  disabled = false,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Button
      type="button"
      variant={active ? "secondary" : "ghost"}
      size="sm"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      // Keep the text selection in the editor while clicking toolbar buttons.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={active ? "min-w-8 font-semibold" : "min-w-8"}
    >
      {children}
    </Button>
  );
}

const Divider = () => (
  <Separator orientation="vertical" className="mx-1 h-5" />
);

export function RichTextEditor({
  initialHtml,
  onChange,
  editable,
  onUploadImage,
  onError,
}: Props) {
  // Keep the latest callbacks without re-creating the editor.
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);
  const fileInput = useRef<HTMLInputElement>(null);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        link: { openOnClick: false, autolink: true },
      }),
      Image.configure({ allowBase64: false }),
      Placeholder.configure({ placeholder: "Start writing here…" }),
    ],
    content: initialHtml,
    editable,
    // Avoids a server/client HTML mismatch when Next.js pre-renders this component.
    immediatelyRender: false,
    editorProps: {
      attributes: {
        "aria-label": "Note body",
        class: "tiptap-content min-h-full px-4 py-3 outline-none",
      },
    },
    onUpdate: ({ editor }) => {
      onChangeRef.current(editor.isEmpty ? "" : editor.getHTML());
    },
  });

  useEffect(() => {
    // Second argument false: don't fire onUpdate (which would trigger a save).
    if (editor && editor.isEditable !== editable) editor.setEditable(editable, false);
  }, [editor, editable]);

  const state = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor?.isActive("bold") ?? false,
      italic: editor?.isActive("italic") ?? false,
      underline: editor?.isActive("underline") ?? false,
      strike: editor?.isActive("strike") ?? false,
      h1: editor?.isActive("heading", { level: 1 }) ?? false,
      h2: editor?.isActive("heading", { level: 2 }) ?? false,
      h3: editor?.isActive("heading", { level: 3 }) ?? false,
      bulletList: editor?.isActive("bulletList") ?? false,
      orderedList: editor?.isActive("orderedList") ?? false,
      blockquote: editor?.isActive("blockquote") ?? false,
      codeBlock: editor?.isActive("codeBlock") ?? false,
      link: editor?.isActive("link") ?? false,
      canUndo: editor?.can().undo() ?? false,
      canRedo: editor?.can().redo() ?? false,
    }),
  });

  if (!editor || !state) return <div className="flex-1" />;

  function setLink() {
    if (!editor) return;
    const previous = editor.getAttributes("link").href as string | undefined;
    const url = window.prompt("Link URL (leave empty to remove)", previous ?? "");
    if (url === null) return;
    if (url.trim() === "") {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    // Tiptap's Link extension rejects unsafe protocols such as javascript:.
    editor
      .chain()
      .focus()
      .extendMarkRange("link")
      .setLink({ href: url.trim() })
      .run();
  }

  async function insertImage(file: File) {
    try {
      const src = await onUploadImage(file);
      editor?.chain().focus().setImage({ src, alt: file.name }).run();
    } catch (e) {
      // uploadImage only throws our own plain-language messages.
      onError(e instanceof Error ? e.message : "Couldn't upload the image.");
    }
  }

  const chain = () => editor.chain().focus();

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {editable && (
        <div
          role="toolbar"
          aria-label="Formatting"
          className="flex flex-wrap items-center gap-0.5 border-y px-3 py-1"
        >
          <ToolbarButton label="Bold" active={state.bold} onClick={() => chain().toggleBold().run()}>
            <span className="font-bold">B</span>
          </ToolbarButton>
          <ToolbarButton label="Italic" active={state.italic} onClick={() => chain().toggleItalic().run()}>
            <span className="italic">I</span>
          </ToolbarButton>
          <ToolbarButton label="Underline" active={state.underline} onClick={() => chain().toggleUnderline().run()}>
            <span className="underline">U</span>
          </ToolbarButton>
          <ToolbarButton label="Strikethrough" active={state.strike} onClick={() => chain().toggleStrike().run()}>
            <span className="line-through">S</span>
          </ToolbarButton>
          <Divider />
          <ToolbarButton label="Heading 1" active={state.h1} onClick={() => chain().toggleHeading({ level: 1 }).run()}>
            H1
          </ToolbarButton>
          <ToolbarButton label="Heading 2" active={state.h2} onClick={() => chain().toggleHeading({ level: 2 }).run()}>
            H2
          </ToolbarButton>
          <ToolbarButton label="Heading 3" active={state.h3} onClick={() => chain().toggleHeading({ level: 3 }).run()}>
            H3
          </ToolbarButton>
          <Divider />
          <ToolbarButton label="Bulleted list" active={state.bulletList} onClick={() => chain().toggleBulletList().run()}>
            •
          </ToolbarButton>
          <ToolbarButton label="Numbered list" active={state.orderedList} onClick={() => chain().toggleOrderedList().run()}>
            1.
          </ToolbarButton>
          <ToolbarButton label="Quote" active={state.blockquote} onClick={() => chain().toggleBlockquote().run()}>
            ❝
          </ToolbarButton>
          <ToolbarButton label="Code block" active={state.codeBlock} onClick={() => chain().toggleCodeBlock().run()}>
            {"</>"}
          </ToolbarButton>
          <ToolbarButton label="Link" active={state.link} onClick={setLink}>
            Link
          </ToolbarButton>
          <ToolbarButton label="Insert image" onClick={() => fileInput.current?.click()}>
            Image
          </ToolbarButton>
          <Divider />
          <ToolbarButton label="Undo" disabled={!state.canUndo} onClick={() => chain().undo().run()}>
            ↶
          </ToolbarButton>
          <ToolbarButton label="Redo" disabled={!state.canRedo} onClick={() => chain().redo().run()}>
            ↷
          </ToolbarButton>
          <input
            ref={fileInput}
            type="file"
            accept="image/png,image/jpeg,image/gif,image/webp"
            className="hidden"
            aria-label="Choose an image to insert"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void insertImage(file);
            }}
          />
        </div>
      )}
      <EditorContent editor={editor} className="min-h-0 flex-1 overflow-y-auto" />
    </div>
  );
}
