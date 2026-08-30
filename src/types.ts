export type Severity = "error" | "warning" | "info";
export type DiagSource = "ruff" | "flake8" | "bandit" | "gap";

export interface RuffEdit {
  content: string;
  location: { row: number; column: number };
  end_location: { row: number; column: number };
}

export interface Diagnostic {
  id: string;
  source: DiagSource;
  path: string;
  line: number; // 1-based
  col: number; // 1-based
  endLine?: number;
  endCol?: number;
  code: string;
  message: string;
  severity: Severity;
  fixable: boolean;
  /** raw ruff fix, present when source === "ruff" */
  fix?: { message: string | null; edits: RuffEdit[] } | null;
}

export interface FileEntry {
  path: string; // relative, posix separators
  name: string;
  dir: string; // relative dir or ""
  ext: string;
  isPython: boolean;
  isText: boolean;
  size: number;
  handle: FileSystemFileHandle | null;
}

export interface GapFinding {
  kind: string;
  label: string;
  severity: Severity;
  line: number;
  message: string;
  weight: number;
}

export interface FileGap {
  path: string;
  score: number;
  grade: string;
  findings: GapFinding[];
  lines: number;
}

export interface DimScores {
  lint: number;
  style: number;
  security: number;
  structure: number;
}

export interface QualityReport {
  overall: number;
  grade: string;
  dims: DimScores;
  kloc: number;
  files: number;
  pyFiles: number;
  totalDiags: number;
  fixable: number;
  errors: number;
  warnings: number;
  fileGaps: FileGap[];
  generatedAt: number;
}

export type ChatKind = "plain" | "prompt" | "proposal";

export interface ChatMsg {
  id: string;
  role: "user" | "agent" | "system";
  text: string;
  kind?: ChatKind;
  title?: string;
  proposalId?: string;
  at: number;
}

export interface EditProposal {
  id: string;
  path: string;
  search: string;
  replace: string;
  status: "pending" | "applied" | "rejected";
  origin: "llm" | "agent";
}

export interface ConsoleLine {
  kind: "stdout" | "stderr" | "sys" | "error";
  text: string;
}

export interface DiagnoseResult {
  ok: boolean;
  stdout: string;
  stderr: string;
  error: { type: string; message: string; line: number | null } | null;
  timedOut?: boolean;
  durationMs: number;
}

export interface LogLine {
  at: number;
  level: "info" | "ok" | "warn" | "err";
  text: string;
}

export interface Toast {
  id: string;
  kind: "ok" | "err" | "info" | "warn";
  text: string;
}

export type Provider = "openai" | "anthropic" | "openrouter" | "custom";

export interface Settings {
  lineLength: number;
  ruleGroups: Record<string, boolean>;
  extendedEngines: boolean; // flake8 + bandit in sandbox
  loopMax: number;
  timeoutSec: number;
  provider: Provider;
  baseUrl: string;
  apiKey: string;
  model: string;
}

export type ToolStatus = "off" | "idle" | "loading" | "ready" | "error";

export interface JumpTarget {
  path: string;
  line: number;
  nonce: number;
}

/** Capabilities the agent engine can invoke — implemented by the app shell. */
export interface AgentCtx {
  hasWorkspace(): boolean;
  fileCount(): number;
  openPath(): string | null;
  listFiles(): FileEntry[];
  getContent(path: string): string | null;
  scanAll(): Promise<{ files: number; diags: number; fixable: number }>;
  fixAll(): Promise<{ fixed: number; files: number }>;
  fixFile(pathLike: string): Promise<{ fixed: number; path: string }>;
  fixRule(code: string, pathLike?: string): Promise<{ fixed: number; scope: string }>;
  removeUnusedImports(): Promise<{ fixed: number }>;
  sortImports(): Promise<{ fixed: number }>;
  renameSymbol(from: string, to: string, pathLike?: string): Promise<{ replacements: number; files: number }>;
  addDocstrings(pathLike?: string): Promise<{ added: number; files: number }>;
  scaffoldTests(pathLike?: string): Promise<{ path: string; tests: number }>;
  runDiagnose(pathLike?: string): Promise<DiagnoseResult | null>;
  gapReport(): QualityReport | null;
  saveAll(): Promise<{ saved: number }>;
  backendPrompt(): string;
  uiPrompt(): string;
  reviewBrief(): string;
  toolStatus(): string;
  explainRule(code: string): string | null;
}
