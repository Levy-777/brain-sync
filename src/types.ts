/**
 * Brain Sync — Type definitions
 * Interfaces for scanning, syncing, and managing Antigravity brain data.
 */

/** A file entry ready for sync */
export interface FileEntry {
  /** Relative path from the antigravity root (e.g., "knowledge/my-ki/metadata.json") */
  relativePath: string;
  /** File content as UTF-8 string */
  content: string;
  /** SHA-256 hash of the content for change detection */
  sha256: string;
  /** File size in bytes */
  sizeBytes: number;
}

/** Info about an installed Gemini CLI extension */
export interface ExtensionInfo {
  name: string;
  version: string;
  description?: string;
  /** URL to install from (GitHub repo URL) */
  installUrl?: string;
  /** Path where the extension is installed locally */
  localPath: string;
}

/** Lightweight conversation summary (no raw logs) */
export interface ConversationSummary {
  id: string;
  title: string;
  summary: string;
  lastModified: string;
}

/** The complete payload to push/pull */
export interface SyncManifest {
  /** ISO timestamp of when this manifest was generated */
  timestamp: string;
  /** Unique ID for the machine that generated this manifest */
  machineId: string;
  /** Brain-sync extension version */
  version: string;
  /** Knowledge Items files */
  knowledge: FileEntry[];
  /** Artifact files (.md, .metadata.json) from conversations */
  artifacts: FileEntry[];
  /** Installed extensions */
  extensions: ExtensionInfo[];
  /** MCP configuration */
  mcpConfig: string;
  /** Conversation summaries (lightweight) */
  conversationSummaries: ConversationSummary[];
}

/** Sync status result */
export interface SyncStatus {
  lastSync: string | null;
  machineId: string;
  pendingChanges: {
    newFiles: string[];
    modifiedFiles: string[];
    deletedFiles: string[];
  };
  remoteExists: boolean;
}

/** Result of a push/pull operation */
export interface SyncResult {
  success: boolean;
  filesProcessed: number;
  errors: string[];
  timestamp: string;
  details: string;
}

/** GitHub tree entry for multi-file commits */
export interface GitTreeEntry {
  path: string;
  mode: "100644";
  type: "blob";
  content: string;
}

/** Configuration for the extension */
export interface BrainSyncConfig {
  githubToken: string;
  githubOwner: string;
  githubRepo: string;
  githubBranch: string;
  antigravityPath: string;
}
