/**
 * Brain Sync — Push Tool
 * Scans local Antigravity data and pushes it to GitHub.
 */

import { loadConfig } from "../config.js";
import { scanAll, calculateSyncSize } from "../scanner.js";
import { pushToGitHub, repoExists } from "../github.js";
import { saveSyncState, getMachineId } from "../config.js";
import type { SyncResult } from "../types.js";

/**
 * Pushes local brain data to GitHub.
 * Scans knowledge items, artifacts, extensions, and summaries,
 * then commits everything in a single multi-file commit.
 */
export async function pushBrain(): Promise<SyncResult> {
  try {
    // 1. Load config
    const config = loadConfig();
    if (!config) {
      return {
        success: false,
        filesProcessed: 0,
        errors: ["Configuration not found. Run brain_sync_setup first."],
        timestamp: new Date().toISOString(),
        details:
          "❌ No GitHub configuration found. Use brain_sync_setup to configure your token and repository.",
      };
    }

    // 2. Check repo exists
    const exists = await repoExists(config);
    if (!exists) {
      return {
        success: false,
        filesProcessed: 0,
        errors: ["Repository does not exist. Run brain_sync_setup first."],
        timestamp: new Date().toISOString(),
        details: `❌ Repository ${config.githubOwner}/${config.githubRepo} not found. Run brain_sync_setup first.`,
      };
    }

    // 3. Scan local data
    const manifest = await scanAll(config.antigravityPath);
    const totalSize = calculateSyncSize(manifest);

    // 4. Push to GitHub
    const result = await pushToGitHub(config, manifest);

    // 5. Save sync state
    const machineId = await getMachineId();
    await saveSyncState({
      machineId,
      lastSync: new Date().toISOString(),
      lastManifestHash: result.commitSha,
    });

    // 6. Build summary
    const sizeKB = (totalSize / 1024).toFixed(1);
    const details = [
      `✅ Brain pushed successfully!`,
      ``,
      `📊 Summary:`,
      `  • Knowledge Items: ${manifest.knowledge.length} files`,
      `  • Artifacts: ${manifest.artifacts.length} files`,
      `  • Extensions: ${manifest.extensions.length} registered`,
      `  • Conversation summaries: ${manifest.conversationSummaries.length}`,
      `  • Total size: ${sizeKB} KB`,
      ``,
      `🔗 Commit: ${result.commitSha.substring(0, 7)}`,
      `📁 Repository: https://github.com/${config.githubOwner}/${config.githubRepo}`,
    ].join("\n");

    return {
      success: true,
      filesProcessed: result.filesCount,
      errors: [],
      timestamp: new Date().toISOString(),
      details,
    };
  } catch (error: any) {
    return {
      success: false,
      filesProcessed: 0,
      errors: [error.message || String(error)],
      timestamp: new Date().toISOString(),
      details: `❌ Push failed: ${error.message || error}`,
    };
  }
}
