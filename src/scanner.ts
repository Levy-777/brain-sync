/**
 * Brain Sync — Antigravity Data Scanner
 * Scans the local Antigravity directory and collects files for sync.
 * Applies exclusion filters to avoid syncing raw logs, images, and temp files.
 */

import { readFile, readdir, stat } from "fs/promises";
import { join, relative, extname } from "path";
import { createHash } from "crypto";
import { existsSync } from "fs";
import type {
  FileEntry,
  ExtensionInfo,
  ConversationSummary,
  SyncManifest,
} from "./types.js";
import { getMachineId, getExtensionVersion } from "./config.js";

/** File extensions to EXCLUDE from sync */
const EXCLUDED_EXTENSIONS = new Set([
  ".pb",
  ".png",
  ".webp",
  ".jpg",
  ".jpeg",
  ".gif",
  ".mp4",
  ".webm",
  ".wav",
  ".mp3",
]);

/** Directory names to EXCLUDE from sync */
const EXCLUDED_DIRS = new Set([
  ".system_generated",
  "browser",
  "tempmediaStorage",
  ".tempmediaStorage",
  "browser_recordings",
  "html_artifacts",
  "scratch",
  "node_modules",
]);

/** Top-level directories/files that should NOT be scanned */
const EXCLUDED_TOP_LEVEL = new Set([
  "conversations",
  "implicit",
  "browser_recordings",
  "html_artifacts",
  "annotations",
  "installation_id",
]);

/**
 * Computes SHA-256 hash of a string.
 */
function sha256(content: string): string {
  return createHash("sha256").update(content, "utf-8").digest("hex");
}

/**
 * Recursively scans a directory and collects text files as FileEntry[].
 * Applies exclusion filters for dirs and extensions.
 */
async function scanDirectory(
  dirPath: string,
  basePath: string
): Promise<FileEntry[]> {
  const entries: FileEntry[] = [];

  if (!existsSync(dirPath)) return entries;

  const items = await readdir(dirPath, { withFileTypes: true });

  for (const item of items) {
    const fullPath = join(dirPath, item.name);
    const relPath = relative(basePath, fullPath).replace(/\\/g, "/");

    if (item.isDirectory()) {
      // Skip excluded directories
      if (EXCLUDED_DIRS.has(item.name)) continue;
      // Recurse into subdirectories
      const subEntries = await scanDirectory(fullPath, basePath);
      entries.push(...subEntries);
    } else if (item.isFile()) {
      // Skip excluded extensions
      const ext = extname(item.name).toLowerCase();
      if (EXCLUDED_EXTENSIONS.has(ext)) continue;

      // Skip scratchpad files
      if (item.name.startsWith("scratchpad_")) continue;

      // Skip .resolved files (they're duplicates of the original)
      if (item.name.includes(".resolved")) continue;

      try {
        const content = await readFile(fullPath, "utf-8");
        const fileStat = await stat(fullPath);
        entries.push({
          relativePath: relPath,
          content,
          sha256: sha256(content),
          sizeBytes: fileStat.size,
        });
      } catch {
        // Skip files that can't be read (binary, locked, etc.)
      }
    }
  }

  return entries;
}

/**
 * Scans the knowledge/ directory for Knowledge Items.
 */
export async function scanKnowledge(
  antigravityPath: string
): Promise<FileEntry[]> {
  const knowledgePath = join(antigravityPath, "knowledge");
  return scanDirectory(knowledgePath, antigravityPath);
}

/**
 * Scans brain/<id>/ directories for artifact .md and .metadata.json files.
 * Excludes .system_generated, browser scratchpads, images, and .pb files.
 */
export async function scanArtifacts(
  antigravityPath: string
): Promise<FileEntry[]> {
  const brainPath = join(antigravityPath, "brain");
  if (!existsSync(brainPath)) return [];

  const entries: FileEntry[] = [];
  const conversationDirs = await readdir(brainPath, { withFileTypes: true });

  for (const dir of conversationDirs) {
    if (!dir.isDirectory()) continue;
    // Skip the tempmediaStorage directory
    if (dir.name === "tempmediaStorage") continue;

    const convPath = join(brainPath, dir.name);
    const artifactFiles = await scanDirectory(convPath, antigravityPath);
    entries.push(...artifactFiles);
  }

  return entries;
}

/**
 * Scans for installed Gemini CLI extensions.
 * Looks in the standard extensions directory.
 */
export async function scanExtensions(
  antigravityPath: string
): Promise<ExtensionInfo[]> {
  const extensions: ExtensionInfo[] = [];

  // Gemini CLI extensions are typically in ~/.gemini/extensions/
  const home = process.env.HOME || process.env.USERPROFILE || "";
  const extensionsPath = join(home, ".gemini", "extensions");

  if (!existsSync(extensionsPath)) return extensions;

  try {
    const dirs = await readdir(extensionsPath, { withFileTypes: true });

    for (const dir of dirs) {
      if (!dir.isDirectory()) continue;

      const manifestPath = join(extensionsPath, dir.name, "gemini-extension.json");
      const pkgPath = join(extensionsPath, dir.name, "package.json");

      if (existsSync(manifestPath)) {
        try {
          const manifest = JSON.parse(await readFile(manifestPath, "utf-8"));
          let version = manifest.version || "unknown";
          let description = manifest.description || "";

          // Try to get more info from package.json
          if (existsSync(pkgPath)) {
            const pkg = JSON.parse(await readFile(pkgPath, "utf-8"));
            version = pkg.version || version;
            description = pkg.description || description;
          }

          extensions.push({
            name: manifest.name || dir.name,
            version,
            description,
            installUrl: manifest.repository?.url || "",
            localPath: join(extensionsPath, dir.name),
          });
        } catch {
          // Skip malformed extensions
        }
      }
    }
  } catch {
    // Extensions dir might not be readable
  }

  return extensions;
}

/**
 * Reads the MCP configuration file.
 */
export async function scanMcpConfig(
  antigravityPath: string
): Promise<string> {
  const configPath = join(antigravityPath, "mcp_config.json");
  if (!existsSync(configPath)) return "{}";

  try {
    return await readFile(configPath, "utf-8");
  } catch {
    return "{}";
  }
}

/**
 * Generates lightweight conversation summaries.
 * Since we can't read .pb protobuf files, we extract info from
 * the brain/<id>/ directory structure and any .metadata.json files found.
 */
export async function scanConversationSummaries(
  antigravityPath: string
): Promise<ConversationSummary[]> {
  const summaries: ConversationSummary[] = [];
  const brainPath = join(antigravityPath, "brain");

  if (!existsSync(brainPath)) return summaries;

  const dirs = await readdir(brainPath, { withFileTypes: true });

  for (const dir of dirs) {
    if (!dir.isDirectory() || dir.name === "tempmediaStorage") continue;

    const convId = dir.name;
    const convPath = join(brainPath, convId);

    // Try to extract title from artifacts
    let title = `Conversation ${convId.substring(0, 8)}`;
    let summary = "";

    // Check for walkthrough.md or implementation_plan.md for context
    const walkthroughPath = join(convPath, "walkthrough.md");
    const planPath = join(convPath, "implementation_plan.md");

    if (existsSync(walkthroughPath)) {
      try {
        const content = await readFile(walkthroughPath, "utf-8");
        const firstLine = content.split("\n").find((l) => l.startsWith("# "));
        if (firstLine) title = firstLine.replace("# ", "").trim();
        // Take first 200 chars as summary
        summary = content.substring(0, 200).replace(/\n/g, " ").trim();
      } catch {
        /* skip */
      }
    } else if (existsSync(planPath)) {
      try {
        const content = await readFile(planPath, "utf-8");
        const firstLine = content.split("\n").find((l) => l.startsWith("# "));
        if (firstLine) title = firstLine.replace("# ", "").trim();
        summary = content.substring(0, 200).replace(/\n/g, " ").trim();
      } catch {
        /* skip */
      }
    }

    // Get last modified time from directory
    try {
      const dirStat = await stat(convPath);
      summaries.push({
        id: convId,
        title,
        summary,
        lastModified: dirStat.mtime.toISOString(),
      });
    } catch {
      /* skip */
    }
  }

  return summaries;
}

/**
 * Main scan function — collects ALL syncable data into a SyncManifest.
 */
export async function scanAll(
  antigravityPath: string
): Promise<SyncManifest> {
  const [knowledge, artifacts, extensions, mcpConfig, conversationSummaries] =
    await Promise.all([
      scanKnowledge(antigravityPath),
      scanArtifacts(antigravityPath),
      scanExtensions(antigravityPath),
      scanMcpConfig(antigravityPath),
      scanConversationSummaries(antigravityPath),
    ]);

  const machineId = await getMachineId();

  return {
    timestamp: new Date().toISOString(),
    machineId,
    version: getExtensionVersion(),
    knowledge,
    artifacts,
    extensions,
    mcpConfig,
    conversationSummaries,
  };
}

/**
 * Calculates total size of files to sync.
 */
export function calculateSyncSize(manifest: SyncManifest): number {
  let total = 0;
  for (const f of manifest.knowledge) total += f.sizeBytes;
  for (const f of manifest.artifacts) total += f.sizeBytes;
  total += Buffer.byteLength(manifest.mcpConfig, "utf-8");
  total += Buffer.byteLength(
    JSON.stringify(manifest.conversationSummaries),
    "utf-8"
  );
  total += Buffer.byteLength(
    JSON.stringify(manifest.extensions),
    "utf-8"
  );
  return total;
}
