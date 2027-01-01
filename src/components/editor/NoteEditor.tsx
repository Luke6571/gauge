"use client";

import "@blocknote/core/fonts/inter.css";
import "@blocknote/mantine/style.css";
import "katex/dist/katex.min.css";

import { filterSuggestionItems, insertOrUpdateBlockForSlashMenu } from "@blocknote/core";
import { en } from "@blocknote/core/locales";
import { BlockNoteView } from "@blocknote/mantine";
import { Selection } from "@tiptap/pm/state";
import { FormattingToolbarController, getDefaultReactSlashMenuItems, SuggestionMenuController, useCreateBlockNote } from "@blocknote/react";
import { createPortal } from "react-dom";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createForInteractAction, createParticleAction, rejectLinkAction, saveNoteAction, searchHadronsAction, searchLinkTargetsAction } from "@/app/actions";
import { TREE_CHANGED } from "../Sidebar";
import { INTERACTIONS_CHANGED } from "../Interactions";
import type { LinkTarget } from "@/lib/notes";
import { PAGE_CHANGED } from "@/lib/page-changed";
import { uploadFile } from "@/lib/upload-client";
import { InteractPicker, type CreateRequest, type Here } from "./link-picker";
import { GaugeFormattingToolbar, type SelectionForLink } from "./link-toolbar";
import { groupItems } from "./menu-groups";
import { ExistingPagesContext, type ExistingTargets } from "./node-link";
import { ensureNeutrinoLines, ensureQuarkBlocks, pageBlock } from "@/lib/note-blocks";
import { ensureTabsShape, tabsBlock } from "@/lib/tabs-shape";
import { ParticlesContext, type ParticleInfo } from "./particle-page";
import { toPlainText } from "./plain-text";
import { newLattice } from "@/lib/lattice/model";
import { schema, type GaugeEditor } from "./schema";
import { findSuggestionRange, setSuggestions, suggestionsPlugin, type OpenSuggestion, type PendingSuggestion } from "./suggestions";
import { useAutosave } from "./use-autosave";
import { useSaveQueue, type SaveResult } from "./use-save-queue";
import { useUnsavedGuard } from "./use-unsaved-guard";
import { popIn, showPlace } from "../motion";
import { useTheme } from "../use-theme";
import { ContentsStrip } from "./contents-strip";
import { DollarMath } from "./dollar-math";
import { TabsKeys } from "./tabs";
import { EquationIcon, InlineMathIcon, LatticeIcon, PdfIcon, TabsIcon } from "./icons";
import { ParticleGlyph } from "../ParticleGlyph";


/** Turn the selected words into a link to `t`, keeping the user's own wording. */
function linkSelection(editor: GaugeEditor, sel: SelectionForLink, t: LinkTarget) {
  editor._tiptapEditor.chain().focus().setTextSelection({ from: sel.from, to: sel.to }).run();
  editor.insertInlineContent([
    { type: "nodeLink", props: { targetId: t.nodeId, targetBlockId: t.blockId, label: t.heading || t.nodeTitle }, content: sel.text },
  ]);
}

/** Scroll to `#<blockId>` (from a section link) once the document is on screen, and light it. */
function useScrollToHash() {
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (!id) return;
    const t = setTimeout(() => {
      const el = document.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`);
      if (el) showPlace(el);
    }, 300);
    return () => clearTimeout(t);
  }, []);
}

/** Where the caret is on screen, to open a small box there. */
function caretBox(editor: GaugeEditor) {
  const view = editor.prosemirrorView!;
  const c = view.coordsAtPos(view.state.selection.from);
  return { top: c.bottom + 8, above: c.top - 8, left: c.left };
}

/** A box beside words: under them, or above where there is more room, and always whole on the screen. */
function beside(at: { top: number; above: number; left: number }, width: number, height: number): CSSProperties {
  const under = window.innerHeight - at.top - 8;
  const over = at.above - 8;
  const below = under >= height || under >= over;
  return {
    position: "fixed",
    left: Math.max(8, Math.min(at.left, window.innerWidth - width - 8)),
    ...(below ? { top: at.top } : { bottom: window.innerHeight - at.above }),
    maxHeight: Math.max(below ? under : over, 120),
    overflowY: "auto",
  };
}

type Naming = { kind: "neutrino" | "quark"; top: number; above: number; left: number };

/** `/neutrino`: name it, and it is created here with its name as highlighted words. `/quark` (in a hadron): a new quark, as a block right here. */
function particleItems(editor: GaugeEditor, inHadron: boolean, setNaming: (n: Naming) => void) {
  const items = [
    {
      title: "Neutrino",
      icon: <ParticleGlyph kind="neutrino" size={18} />,
      subtext: "A small fact, highlighted in the text; opens beside it",
      aliases: ["neutrino", "nu", "fact"],
      group: "Particles",
      onItemClick: () => setNaming({ kind: "neutrino", ...caretBox(editor) }),
    },
  ];
  if (inHadron)
    items.push({
      title: "Quark",
      icon: <ParticleGlyph kind="quark" size={18} />,
      subtext: "A new quark of this hadron, right here",
      aliases: ["quark", "page", "subpage"],
      group: "Particles",
      onItemClick: () => setNaming({ kind: "quark", ...caretBox(editor) }),
    });
  return items;
}

function mathItems(editor: GaugeEditor) {
  return [
    {
      title: "PDF",
      icon: PdfIcon,
      subtext: "Show a PDF right here",
      aliases: ["pdf", "slides", "lecture"],
      group: "Media",
      onItemClick: () => insertOrUpdateBlockForSlashMenu(editor, { type: "pdf" }),
    },
    {
      title: "Tabs",
      icon: TabsIcon,
      subtext: "Several texts in one place, one behind another",
      aliases: ["tab", "tabs"],
      group: "Basic blocks",
      onItemClick: () => {
        const b = tabsBlock(["Tab 1", "Tab 2", "Tab 3"]) as { id: string; children: { children: { id: string }[] }[] };
        const here = editor.getTextCursorPosition().block;
        const empty = here.type === "paragraph" && Array.isArray(here.content) && here.content.length === 0;
        if (empty) editor.replaceBlocks([here], [b as never]);
        else editor.insertBlocks([b as never], here, "after");
        editor.setTextCursorPosition(b.children[0].children[0].id, "start");
      },
    },
    {
      title: "Lattice",
      icon: LatticeIcon,
      subtext: "A table with observables, sorting and filters",
      aliases: ["lattice", "table", "database", "observable"],
      group: "Basic blocks",
      onItemClick: () => insertOrUpdateBlockForSlashMenu(editor, { type: "lattice", props: { data: JSON.stringify(newLattice()) } }),
    },
    {
      title: "Equation",
      icon: EquationIcon,
      subtext: "LaTeX on its own line; or type $$…$$",
      aliases: ["latex", "math", "formula", "equation"],
      group: "Math",
      onItemClick: () => insertOrUpdateBlockForSlashMenu(editor, { type: "equation" }),
    },
    {
      title: "Inline math",
      icon: InlineMathIcon,
      subtext: "LaTeX inside the line; or type $…$",
      aliases: ["inline latex", "inline equation"],
      group: "Math",
      onItemClick: () => editor.insertInlineContent([{ type: "math", props: { tex: "" } }]),
    },
  ];
}

export function NoteEditor({
  noteId,
  nodeId,
  initialContent,
  existing: existingAtLoad,
  suggestions = [],
  updatedAt,
  here,
  neutrinos = [],
  quarks,
  contents = false,
}: {
  /** Show the side contents strip (the particle's own screen, not a side peek). */
  contents?: boolean;
  /** A hadron's quarks: each has one block in its text (a missing one is added at the end when it opens). */
  quarks?: { id: string; title: string; symbol: string | null }[];
  here: Here;
  /** This particle's neutrinos: any with no words in the note get a line at the end when it opens. */
  neutrinos?: { id: string; title: string }[];
  updatedAt?: string;
  noteId: string;
  nodeId: string;
  initialContent: unknown[];
  existing: ExistingTargets;
  suggestions?: PendingSuggestion[];
}) {
  // Pages known to exist: those linked when the page loaded, plus any linked since ("Link to page").
  const [linked, setLinked] = useState<ExistingTargets>({});
  const existing = useMemo(() => ({ ...existingAtLoad, ...linked }), [existingAtLoad, linked]);
  const [naming, setNaming] = useState<Naming | null>(null);
  const [madeQuarks, setMadeQuarks] = useState<Record<string, ParticleInfo>>({});
  const particles = useMemo(
    () => ({ ...Object.fromEntries((quarks ?? []).map((q) => [q.id, { title: q.title, symbol: q.symbol, kind: "quark" as const }])), ...madeQuarks }),
    [quarks, madeQuarks],
  );
  const [linking, setLinking] = useState<SelectionForLink | null>(null);
  useEffect(() => {
    if (!linking) return;
    const close = () => setLinking(null);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [linking]);
  useEffect(() => {
    if (!naming) return;
    const close = () => setNaming(null);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [naming]);
  const search = useCallback(
    async (q: string) => {
      const res = await searchLinkTargetsAction(q, nodeId);
      return res.ok ? res.data : [];
    },
    [nodeId],
  );
  const searchHadrons = useCallback(async (q: string) => {
    const res = await searchHadronsAction(q);
    return res.ok ? res.data : [];
  }, []);
  const createTarget = useCallback(
    async (req: CreateRequest) => {
      const res = await createForInteractAction(here, req);
      if (!res.ok) throw new Error(res.error);
      window.dispatchEvent(new Event(TREE_CHANGED));
      return res.data;
    },
    [here],
  );
  useScrollToHash();
  const [doc, setDoc] = useState<unknown[]>(initialContent);
  const [first] = useState(doc);

  const theme = useTheme();
  const editor = useCreateBlockNote({
    schema,
    _tiptapOptions: { extensions: [TabsKeys, DollarMath] },
    // "Code" reads like a code block: the button makes inline code.
    dictionary: { ...en, formatting_toolbar: { ...en.formatting_toolbar, code: { ...en.formatting_toolbar.code, tooltip: "Inline code" } } },
    initialContent: initialContent.length ? (initialContent as never) : undefined,
    uploadFile: async (file: File) => {
      const stored = await uploadFile(file, { noteId, nodeId });
      return `/api/files/${stored.id}`;
    },
  });

  // When it opens: a neutrino whose words were deleted gets a line at the end, and a hadron has exactly one
  // block per quark (missing ones at the end), so neither is ever lost. Saved like any edit.
  const repaired = useRef(false);
  useEffect(() => {
    if (repaired.current) return;
    repaired.current = true;
    const t = ensureTabsShape(editor.document as unknown[]);
    const q = quarks ? ensureQuarkBlocks(t.content, quarks.map((x) => x.id)) : { content: t.content, changed: false };
    const n = ensureNeutrinoLines(q.content, neutrinos);
    if (!t.changed && !q.changed && !n.changed) return;
    editor.replaceBlocks(editor.document, n.content as never);
    // Replacing everything can leave a whole block selected, which pops up the toolbar: put a plain cursor in the text.
    const view = editor.prosemirrorView;
    const cursor = view && Selection.findFrom(view.state.doc.resolve(0), 1, true);
    if (view && cursor) view.dispatch(view.state.tr.setSelection(cursor));
  }, [editor, neutrinos, quarks]);

  // Saves run one at a time and carry the version this editor last saw, so a page changed elsewhere
  // (another tab, or a link accepted on Review) is never silently overwritten.
  const version = useRef(updatedAt);
  const send = useCallback(
    async (blocks: unknown[]): Promise<SaveResult> => {
      const res = await saveNoteAction(noteId, nodeId, blocks, toPlainText(blocks as never), version.current);
      if (!res.ok) return res.error === PAGE_CHANGED ? "conflict" : "error";
      version.current = res.data.updatedAt;
      window.dispatchEvent(new CustomEvent(INTERACTIONS_CHANGED, { detail: nodeId }));
      return "saved";
    },
    [noteId, nodeId],
  );
  const { state, edited, save } = useSaveQueue(doc, send);
  useAutosave(doc, save, 1000);

  // Claude's link suggestions: dotted highlights in the text; click one to accept or reject it.
  const [pending, setPending] = useState<PendingSuggestion[]>(suggestions);
  const [open, setOpen] = useState<OpenSuggestion | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const add = () => {
      editor._tiptapEditor.registerPlugin(suggestionsPlugin(setOpen));
      setReady(true);
    };
    if (editor.domElement) add();
    else return editor.onMount(add);
  }, [editor]);
  useEffect(() => {
    if (ready) setSuggestions(editor.prosemirrorView, pending);
  }, [editor, ready, pending]);
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(null);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  const acceptSuggestion = (o: OpenSuggestion) => {
    const s = o.suggestion;
    // Look the words up again: typing since the popup opened moves them.
    const range = findSuggestionRange(editor.prosemirrorView.state, s.id);
    setOpen(null);
    if (!range) return;
    const text = editor.prosemirrorView.state.doc.textBetween(range.from, range.to);
    setLinked((prev) => ({ ...prev, [s.targetId]: prev[s.targetId] ?? { level: "concept" } })); // its kind shows correctly after the next load
    linkSelection(editor, { ...range, text, top: o.top, above: o.above, left: o.left }, {
      nodeId: s.targetId,
      blockId: s.targetBlockId,
      nodeTitle: s.targetTitle,
      heading: "",
      level: "concept",
    });
    // Saving the page (autosave) turns the suggested link into an approved one.
    setPending((prev) => prev.filter((p) => p.id !== s.id));
    setOpen(null);
  };
  const rejectSuggestion = async (o: OpenSuggestion) => {
    setPending((prev) => prev.filter((p) => p.id !== o.suggestion.id));
    setOpen(null);
    const res = await rejectLinkAction(o.suggestion.id);
    if (!res.ok) setPending((prev) => [...prev, o.suggestion]);
  };
  useUnsavedGuard(state !== "saved");

  return (
    <div className="relative">
      {contents && <ContentsStrip doc={doc} />}
      <span className="gauge-saved" data-state={doc === first ? "quiet" : state} aria-live="polite">
        {state === "conflict" ? (
          <span className="text-[var(--warn)]">
            {PAGE_CHANGED}{" "}
            <button className="underline" onClick={() => window.location.reload()}>
              Reload
            </button>
          </span>
        ) : state === "saving" ? "Saving…" : state === "unsaved" ? "Unsaved changes" : state === "error" ? "Not saved yet. Trying again…" : "Saved"}
      </span>
      <ExistingPagesContext.Provider value={existing}>
      <ParticlesContext.Provider value={particles}>
      <BlockNoteView editor={editor} slashMenu={false} formattingToolbar={false} theme={theme} onChange={() => {
          const now = editor.document as unknown[];
          edited(now);
          setDoc(now);
          // An indent, paste or delete that bent a tabs block's shape is put right at once.
          const t = ensureTabsShape(editor.document as unknown[]);
          // Kept out of undo history, so ⌘Z steps over it instead of undoing it and having it redone.
          if (t.changed)
            queueMicrotask(() =>
              editor.transact((tr) => {
                tr.setMeta("addToHistory", false);
                editor.replaceBlocks(editor.document, t.content as never);
              }),
            );
        }}>
        <SuggestionMenuController
          triggerCharacter="/"
          getItems={async (query) =>
            filterSuggestionItems(groupItems([...getDefaultReactSlashMenuItems(editor), ...mathItems(editor), ...particleItems(editor, here.kind === "hadron", setNaming)]), query)
          }
        />
        <FormattingToolbarController formattingToolbar={() => <GaugeFormattingToolbar onLink={setLinking} />} />
      </BlockNoteView>
      </ParticlesContext.Provider>
      </ExistingPagesContext.Provider>
      {linking &&
        createPortal(
          <InteractPicker
            initialQuery={linking.text}
            here={here}
            search={search}
            searchHadrons={searchHadrons}
            create={createTarget}
            style={beside(linking, 320, 400)}
            onClose={() => setLinking(null)}
            onPick={(t) => {
              setLinked((prev) => ({ ...prev, [t.nodeId]: { level: t.level, title: t.nodeTitle } }));
              linkSelection(editor, linking, t);
              setLinking(null);
            }}
          />,
          document.body,
        )}
      {naming &&
        createPortal(
          <NameBox
            label={`New ${naming.kind} name`}
            placeholder={`Name the ${naming.kind}…`}
            style={beside(naming, 288, 64)}
            onClose={() => {
              setNaming(null);
              editor.focus();
            }}
            onSubmit={async (name) => {
              if (naming.kind === "quark") {
                const res = await createParticleAction({ title: name, parentId: here.id, kind: "quark" });
                if (!res.ok) throw new Error(res.error);
                const q = res.data;
                setMadeQuarks((prev) => ({ ...prev, [q.id]: { title: q.title, symbol: q.symbol ?? null, kind: "quark" } }));
                window.dispatchEvent(new Event(TREE_CHANGED));
                setNaming(null);
                editor.focus();
                // Where "/quark" was typed: an empty line becomes the block; otherwise it goes just after.
                const at = editor.getTextCursorPosition().block;
                const empty = at.type === "paragraph" && Array.isArray(at.content) && at.content.length === 0;
                if (empty) editor.replaceBlocks([at], [pageBlock(q.id) as never]);
                else editor.insertBlocks([pageBlock(q.id) as never], at, "after");
                return;
              }
              const t = await createTarget({ kind: "neutrino", name });
              if (!t) return;
              setLinked((prev) => ({ ...prev, [t.nodeId]: { level: t.level, title: t.nodeTitle } }));
              setNaming(null);
              editor.focus();
              editor.insertInlineContent([
                { type: "nodeLink", props: { targetId: t.nodeId, targetBlockId: "", label: t.nodeTitle }, content: t.nodeTitle },
                " ",
              ]);
            }}
          />,
          document.body,
        )}
      {open &&
        createPortal(
          <div
            ref={popIn}
            role="dialog"
            aria-label="Suggested link"
            className="gauge-pop z-50 w-72 p-3 text-sm"
            style={beside(open, 288, 190)}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <p className="font-medium">Link to {open.suggestion.targetTitle}</p>
            {open.suggestion.rationale && <p className="mt-1 text-[var(--muted)]">{open.suggestion.rationale}</p>}
            <div className="mt-3 flex gap-2">
              <button className="gauge-do" onClick={() => acceptSuggestion(open)}>
                ✓ Accept
              </button>
              <button className="gauge-skip" onClick={() => rejectSuggestion(open)}>
                ✕ Reject
              </button>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

/** A one-line box for naming something made from the slash menu. */
function NameBox({ label, placeholder, style, onSubmit, onClose }: { label: string; placeholder: string; style: CSSProperties; onSubmit: (name: string) => Promise<void>; onClose: () => void }) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div ref={popIn} className="gauge-pop z-50 w-72 p-2 text-sm" style={style} onMouseDown={(e) => e.stopPropagation()}>
      <input
        autoFocus
        aria-label={label}
        value={name}
        placeholder={placeholder}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={async (e) => {
          if (e.key === "Escape") onClose();
          if (e.key !== "Enter" || !name.trim() || busy) return;
          e.preventDefault();
          setBusy(true);
          try {
            await onSubmit(name.trim());
          } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn’t create it");
          } finally {
            setBusy(false);
          }
        }}
        className="w-full gauge-box outline-none"
      />
      {error && <p role="alert" className="pt-1 text-[var(--bad)]">{error}</p>}
    </div>
  );
}
