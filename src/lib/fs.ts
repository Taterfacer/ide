import type { FileEntry } from "../types";

export const TEXT_EXTS = new Set([
  "py", "pyi", "pyw", "ipynb", "js", "jsx", "ts", "tsx", "mjs", "cjs",
  "json", "toml", "yaml", "yml", "ini", "cfg", "conf", "md", "rst", "txt",
  "html", "htm", "css", "scss", "sh", "bash", "zsh", "env", "sql", "xml",
  "lock", "gitignore", "dockerignore", "dockerfile", "makefile", "csv",
]);

export const IGNORE_DIRS = new Set([
  "node_modules", ".git", "__pycache__", ".venv", "venv", "env", ".env",
  "dist", "build", ".idea", ".vscode", ".mypy_cache", ".pytest_cache",
  ".ruff_cache", ".tox", "site-packages", ".next", "target", ".eggs",
  "egg-info", ".terraform", ".cache",
]);

const MAX_FILE_BYTES = 1_500_000;

export function supportsFsAccess(): boolean {
  return typeof window !== "undefined" && "showDirectoryPicker" in window;
}

export function extOf(name: string): string {
  const i = name.lastIndexOf(".");
  return i === -1 ? name.toLowerCase() : name.slice(i + 1).toLowerCase();
}

export async function pickDirectory(): Promise<FileSystemDirectoryHandle> {
  const w = window as unknown as {
    showDirectoryPicker: (opts: { mode: string }) => Promise<FileSystemDirectoryHandle>;
  };
  return w.showDirectoryPicker({ mode: "readwrite" });
}

export async function pickFiles(): Promise<FileSystemFileHandle[]> {
  const w = window as unknown as {
    showOpenFilePicker: (opts: {
      multiple: boolean;
      types: { description: string; accept: Record<string, string[]> }[];
    }) => Promise<FileSystemFileHandle[]>;
  };
  return w.showOpenFilePicker({
    multiple: true,
    types: [{ description: "Code", accept: { "text/plain": [".py", ".js", ".ts", ".json", ".md", ".toml", ".yaml"] } }],
  });
}

export type PermissionState = "granted" | "prompt" | "denied" | "na";

export async function queryDirPermission(root: FileSystemDirectoryHandle): Promise<PermissionState> {
  try {
    const fn = (root as unknown as { queryPermission?: (d: { mode: string }) => Promise<string> }).queryPermission;
    if (!fn) return "na";
    return (await fn.call(root, { mode: "readwrite" })) as PermissionState;
  } catch {
    return "na";
  }
}

export async function requestDirPermission(root: FileSystemDirectoryHandle): Promise<PermissionState> {
  try {
    const fn = (root as unknown as { requestPermission?: (d: { mode: string }) => Promise<string> }).requestPermission;
    if (!fn) return "na";
    return (await fn.call(root, { mode: "readwrite" })) as PermissionState;
  } catch {
    return "denied";
  }
}

function isDirHandle(x: unknown): x is FileSystemDirectoryHandle {
  return !!x && (x as FileSystemDirectoryHandle).kind === "directory";
}
function isFileHandle(x: unknown): x is FileSystemFileHandle {
  return !!x && (x as FileSystemFileHandle).kind === "file";
}

export interface IndexedProject {
  name: string;
  entries: FileEntry[];
}

/** Recursively index a directory tree into FileEntry records (contents not yet read). */
export async function indexDirectory(
  root: FileSystemDirectoryHandle,
  onProgress?: (visited: number) => void
): Promise<IndexedProject> {
  const entries: FileEntry[] = [];
  let visited = 0;

  async function walk(dir: FileSystemDirectoryHandle, rel: string) {
    const iter = (dir as unknown as { values(): AsyncIterableIterator<FileSystemHandle> }).values();
    for await (const child of iter) {
      visited++;
      if (onProgress && visited % 25 === 0) onProgress(visited);
      if (isDirHandle(child)) {
        if (IGNORE_DIRS.has(child.name) || child.name.startsWith(".") && child.name !== ".github") continue;
        await walk(child, rel ? `${rel}/${child.name}` : child.name);
      } else if (isFileHandle(child)) {
        const ext = extOf(child.name);
        const isText = TEXT_EXTS.has(ext) || TEXT_EXTS.has(child.name.toLowerCase());
        let size = 0;
        try {
          size = (await child.getFile()).size;
        } catch {
          size = 0;
        }
        if (isText && size > MAX_FILE_BYTES) continue;
        entries.push({
          path: rel ? `${rel}/${child.name}` : child.name,
          name: child.name,
          dir: rel,
          ext,
          isPython: ext === "py" || ext === "pyi",
          isText,
          size,
          handle: child,
        });
      }
    }
  }

  await walk(root, "");
  entries.sort((a, b) => a.path.localeCompare(b.path));
  return { name: root.name, entries };
}

export async function readFileContent(handle: FileSystemFileHandle): Promise<string> {
  const file = await handle.getFile();
  return file.text();
}

export async function writeFileContent(handle: FileSystemFileHandle, content: string): Promise<void> {
  const writable = await (handle as unknown as { createWritable(): Promise<FileSystemWritableFileStream> }).createWritable();
  await writable.write(content);
  await writable.close();
}

export async function createFileIn(
  dir: FileSystemDirectoryHandle,
  name: string,
  content = ""
): Promise<FileSystemFileHandle> {
  const fn = (dir as unknown as {
    getFileHandle: (n: string, o: { create: boolean }) => Promise<FileSystemFileHandle>;
  }).getFileHandle;
  return fn.call(dir, name, { create: true }).then(async (h) => {
    if (content !== "") await writeFileContent(h, content);
    return h;
  });
}

/** Resolve a nested relative path to a directory handle, creating folders when requested. */
export async function resolveDir(
  root: FileSystemDirectoryHandle,
  relPath: string,
  create: boolean
): Promise<FileSystemDirectoryHandle | null> {
  let cur: FileSystemDirectoryHandle = root;
  const parts = relPath.split("/").filter(Boolean);
  for (const part of parts) {
    try {
      const fn = (cur as unknown as {
        getDirectoryHandle: (n: string, o: { create: boolean }) => Promise<FileSystemDirectoryHandle>;
      }).getDirectoryHandle;
      cur = await fn.call(cur, part, { create });
    } catch {
      return null;
    }
  }
  return cur;
}

/* ---------- fallback (no File System Access API): plain <input type=file> ---------- */

export function entriesFromFileList(list: FileList): FileEntry[] {
  const entries: FileEntry[] = [];
  for (let i = 0; i < list.length; i++) {
    const f = list[i];
    const rel = (f as unknown as { webkitRelativePath?: string }).webkitRelativePath || f.name;
    const parts = rel.split("/");
    const name = parts[parts.length - 1];
    const dir = parts.slice(0, -1).filter((p) => !IGNORE_DIRS.has(p)).join("/");
    if (parts.some((p) => IGNORE_DIRS.has(p))) continue;
    const ext = extOf(name);
    entries.push({
      path: rel,
      name,
      dir,
      ext,
      isPython: ext === "py" || ext === "pyi",
      isText: TEXT_EXTS.has(ext) || TEXT_EXTS.has(name.toLowerCase()),
      size: f.size,
      handle: null,
    });
  }
  return entries.sort((a, b) => a.path.localeCompare(b.path));
}

export function downloadText(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/* ---------- persist the chosen folder handle in IndexedDB ---------- */

const IDB_NAME = "forge-workbench";
const IDB_STORE = "kv";

function idbOpen(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(IDB_STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveHandleToIdb(handle: FileSystemDirectoryHandle): Promise<void> {
  try {
    const db = await idbOpen();
    const tx = db.transaction(IDB_STORE, "readwrite");
    tx.objectStore(IDB_STORE).put(handle, "rootHandle");
    await new Promise<void>((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
    db.close();
  } catch {
    /* non-fatal */
  }
}

export async function loadHandleFromIdb(): Promise<FileSystemDirectoryHandle | null> {
  try {
    const db = await idbOpen();
    const tx = db.transaction(IDB_STORE, "readonly");
    const req = tx.objectStore(IDB_STORE).get("rootHandle");
    const handle = await new Promise<FileSystemDirectoryHandle | null>((res, rej) => {
      req.onsuccess = () => res((req.result as FileSystemDirectoryHandle) ?? null);
      req.onerror = () => rej(req.error);
    });
    db.close();
    return handle && isDirHandle(handle) ? handle : null;
  } catch {
    return null;
  }
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}
