import { useMemo, useState } from "react";
import type { FileEntry } from "../types";
import { useWB } from "../store";
import { downloadText, formatBytes } from "../lib/fs";
import { IconChevron, IconDownload, IconFile, IconFilePy, IconFolder, IconFolderOpen, IconPlus, IconSave, IconSearch, Led } from "./ui";

interface TreeNode {
  name: string;
  path: string;
  file?: FileEntry;
  children: Map<string, TreeNode>;
}

function buildTree(files: FileEntry[]): Map<string, TreeNode> {
  const root = new Map<string, TreeNode>();
  for (const f of files) {
    const parts = f.path.split("/");
    let cur = root;
    let acc = "";
    for (let i = 0; i < parts.length; i++) {
      acc = acc ? `${acc}/${parts[i]}` : parts[i];
      let node = cur.get(parts[i]);
      if (!node) {
        node = { name: parts[i], path: acc, children: new Map() };
        cur.set(parts[i], node);
      }
      if (i === parts.length - 1) node.file = f;
      cur = node.children;
    }
  }
  return root;
}

export default function FileTree() {
  const wb = useWB();
  const { s } = wb;
  const [filter, setFilter] = useState("");

  const tree = useMemo(() => buildTree(s.files), [s.files]);

  const diagCount = (path: string) => {
    const d = s.diagnostics[path] ?? [];
    return { err: d.filter((x) => x.severity === "error").length, warn: d.filter((x) => x.severity !== "error").length };
  };

  const matches = (f: FileEntry) => !filter || f.path.toLowerCase().includes(filter.toLowerCase());
  const filtered = filter ? s.files.filter(matches) : null;

  const dirtyCount = Object.values(s.dirty).filter(Boolean).length;

  return (
    <aside className="flex h-full w-[248px] flex-none flex-col border-r border-line-800 bg-ink-900/60">
      <div className="border-b border-line-800 px-3.5 pb-2.5 pt-3">
        <div className="flex items-center gap-2">
          <IconFolder size={14} className="text-ember-400" />
          <span className="truncate font-display text-[13.5px] font-bold text-fog-100" title={s.rootName}>{s.rootName}</span>
          <span className="ml-auto flex items-center gap-1.5" title={`permission: ${s.perm}`}>
            <Led tone={s.perm === "granted" ? "ok" : s.fsMode === "fallback" ? "warn" : "warn"} />
            <span className="font-mono text-[9.5px] uppercase tracking-wider text-fog-500">{s.fsMode === "fallback" ? "ro" : s.perm === "granted" ? "rw" : s.perm}</span>
          </span>
        </div>
        <div className="mt-2 flex items-center gap-1.5">
          <div className="input flex h-7 min-w-0 flex-1 items-center gap-1.5 px-2">
            <IconSearch size={12} className="flex-none text-fog-600" />
            <input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="filter files…"
              className="w-full bg-transparent font-mono text-[11.5px] text-fog-200 outline-none placeholder:text-fog-600"
            />
          </div>
          <button className="btn btn-ghost h-7 w-7 justify-center !p-0" title="New file" onClick={() => wb.patch({ newFileOpen: true })}>
            <IconPlus size={13} />
          </button>
          <button className="btn btn-ghost relative h-7 w-7 justify-center !p-0" title="Save all dirty files (⌘S)" onClick={() => void wb.saveAll()}>
            <IconSave size={13} />
            {dirtyCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-ember-500 px-0.5 font-mono text-[8.5px] font-bold text-ink-950">
                {dirtyCount}
              </span>
            )}
          </button>
        </div>
        {s.fsMode === "fallback" && (
          <div className="mt-2 rounded-md border border-warn-400/30 bg-warn-400/10 px-2 py-1 text-[10.5px] leading-snug text-warn-300">
            Read-only browser mode — download dirty files with the ⤓ buttons.
          </div>
        )}
      </div>

      <div className="scroll-slim min-h-0 flex-1 overflow-y-auto py-1.5 pr-1">
        {filtered ? (
          filtered.map((f) => <FileRow key={f.path} f={f} depth={0} diag={diagCount(f.path)} />)
        ) : (
          [...tree.values()].map((n) => <NodeView key={n.path} node={n} depth={0} diag={diagCount} />)
        )}
        {s.files.length === 0 && <div className="px-4 py-6 text-center text-[12px] text-fog-500">Empty folder.</div>}
      </div>

      <div className="border-t border-line-800 px-3.5 py-2 font-mono text-[10.5px] text-fog-600">
        {s.files.length} files · {s.files.filter((f) => f.isPython).length} py · {dirtyCount} dirty
      </div>
    </aside>
  );
}

function NodeView({ node, depth, diag }: { node: TreeNode; depth: number; diag: (p: string) => { err: number; warn: number } }) {
  const wb = useWB();
  const { s } = wb;
  if (node.file) return <FileRow f={node.file} depth={depth} diag={diag(node.file.path)} />;
  const open = !!s.expanded[node.path];
  const kids = [...node.children.values()].sort((a, b) => (a.file === b.file ? a.name.localeCompare(b.name) : a.file ? 1 : -1));
  const counts = countDiags(node, diag);
  return (
    <div>
      <button
        onClick={() => wb.patch({ expanded: { ...s.expanded, [node.path]: !open } })}
        className="group flex w-full items-center gap-1.5 rounded-md px-2 py-[4.5px] text-left transition-colors hover:bg-ink-700/60"
        style={{ paddingLeft: 8 + depth * 13 }}
      >
        <IconChevron size={11} className={`flex-none text-fog-600 transition-transform duration-150 ${open ? "rotate-90" : ""}`} />
        {open ? <IconFolderOpen size={13} className="flex-none text-ember-400/80" /> : <IconFolder size={13} className="flex-none text-fog-500" />}
        <span className="truncate font-display text-[12.5px] font-semibold text-fog-300 group-hover:text-fog-100">{node.name}</span>
        {counts.err > 0 && <CountPill n={counts.err} tone="err" />}
        {counts.warn > 0 && <CountPill n={counts.warn} tone="warn" />}
      </button>
      {open && kids.map((k) => <NodeView key={k.path} node={k} depth={depth + 1} diag={diag} />)}
    </div>
  );
}

function countDiags(node: TreeNode, diag: (p: string) => { err: number; warn: number }): { err: number; warn: number } {
  let err = 0, warn = 0;
  if (node.file) {
    const c = diag(node.file.path);
    err += c.err; warn += c.warn;
  }
  for (const k of node.children.values()) {
    const c = countDiags(k, diag);
    err += c.err; warn += c.warn;
  }
  return { err, warn };
}

function CountPill({ n, tone }: { n: number; tone: "err" | "warn" }) {
  return (
    <span
      className={`ml-auto flex h-[15px] min-w-[19px] flex-none items-center justify-center rounded-full px-1 font-mono text-[9.5px] font-bold ${
        tone === "err" ? "bg-err-500/20 text-err-300" : "bg-warn-400/15 text-warn-300"
      }`}
    >
      {n}
    </span>
  );
}

function FileRow({ f, depth, diag }: { f: FileEntry; depth: number; diag: { err: number; warn: number } }) {
  const wb = useWB();
  const { s } = wb;
  const active = s.openPath === f.path;
  const dirty = !!s.dirty[f.path];
  return (
    <div
      className={`group flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-[4.5px] transition-colors ${
        active ? "bg-ember-500/12 text-fog-100" : "text-fog-400 hover:bg-ink-700/60 hover:text-fog-200"
      }`}
      style={{ paddingLeft: 8 + depth * 13 + 15 }}
      onClick={() => wb.openFile(f.path)}
      title={f.path}
    >
      {f.isPython ? <IconFilePy size={13} className={`flex-none ${active ? "text-ember-400" : "text-arc-400/70"}`} /> : <IconFile size={13} className="flex-none text-fog-600" />}
      <span className={`truncate font-mono text-[12px] ${active ? "font-semibold text-fog-100" : ""}`}>{f.name}</span>
      {dirty && <span className="h-[7px] w-[7px] flex-none rounded-full bg-ember-500 shadow-[0_0_6px_rgba(255,138,61,0.8)]" title="unsaved changes" />}
      {!dirty && diag.err > 0 && <CountPill n={diag.err} tone="err" />}
      {!dirty && diag.err === 0 && diag.warn > 0 && <CountPill n={diag.warn} tone="warn" />}
      {s.fsMode === "fallback" && dirty && (
        <button
          className="ml-auto flex-none rounded p-0.5 text-fog-500 opacity-0 transition-opacity hover:text-arc-400 group-hover:opacity-100"
          title="Download this file"
          onClick={(e) => { e.stopPropagation(); downloadText(f.name, s.contents[f.path] ?? ""); wb.toast("ok", `Downloading ${f.name}`); }}
        >
          <IconDownload size={12} />
        </button>
      )}
      <span className={`${dirty ? "" : "ml-auto"} hidden flex-none font-mono text-[9.5px] text-fog-600 group-hover:inline ${s.fsMode === "fallback" && dirty ? "!hidden" : ""}`}>
        {formatBytes(f.size)}
      </span>
    </div>
  );
}
