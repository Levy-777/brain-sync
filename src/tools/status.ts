/**
 * Brain Sync — Status Tool
 * Shows sync status: last sync, pending changes, remote info.
 */

import { loadConfig, getSyncState } from "../config.js";
import {
  scanKnowledge,
  scanArtifacts,
  scanExtensions,
  scanConversationSummaries,
} from "../scanner.js";
import { repoExists, getRemoteSyncMetadata } from "../github.js";
import type { SyncStatus, SyncResult } from "../types.js";

/**
 * Returns the current sync status with details about local data and remote state.
 */
export async function getBrainStatus(): Promise<SyncResult> {
  try {
    // 1. Load config
    const config = loadConfig();
    if (!config) {
      return {
        success: true,
        filesProcessed: 0,
        errors: [],
        timestamp: new Date().toISOString(),
        details: [
          `⚠️ Brain Sync not configured`,
          ``,
          `Run brain_sync_setup with your GitHub token and username to get started.`,
          ``,
          `Required:`,
          `  • GitHub Personal Access Token (repo scope)`,
          `  • GitHub username`,
        ].join("\n"),
      };
    }

    // 2. Get local state
    const localState = await getSyncState();

    // 3. Scan local data
    const [knowledge, artifacts, extensions, summaries] = await Promise.all([
      scanKnowledge(config.antigravityPath),
      scanArtifacts(config.antigravityPath),
      scanExtensions(config.antigravityPath),
      scanConversationSummaries(config.antigravityPath),
    ]);

    // 4. Check remote
    let remoteInfo = "❌ Repository not found";
    let remoteMetadata: any = null;

    const exists = await repoExists(config);
    if (exists) {
      remoteMetadata = await getRemoteSyncMetadata(config);
      if (remoteMetadata) {
        remoteInfo = [
          `✅ Connected`,
          `     Last sync: ${remoteMetadata.lastSync}`,
          `     From machine: ${remoteMetadata.machineId?.substring(0, 8) || "unknown"}`,
          `     Files: ${remoteMetadata.totalFiles || "unknown"}`,
        ].join("\n");
      } else {
        remoteInfo = `✅ Repository exists but no sync data found`;
      }
    }

    // 5. Calculate sizes
    const knowledgeSize = knowledge.reduce((s, f) => s + f.sizeBytes, 0);
    const artifactsSize = artifacts.reduce((s, f) => s + f.sizeBytes, 0);
    const totalSize = knowledgeSize + artifactsSize;

    // 6. Build report
    const details = [
      `🧠 Brain Sync Status`,
      `${"─".repeat(40)}`,
      ``,
      `📍 Local Data:`,
      `  • Knowledge Items: ${knowledge.length} files (${(knowledgeSize / 1024).toFixed(1)} KB)`,
      `  • Artifacts: ${artifacts.length} files (${(artifactsSize / 1024).toFixed(1)} KB)`,
      `  • Extensions: ${extensions.length} installed`,
      `  • Conversations: ${summaries.length} tracked`,
      `  • Total syncable: ${(totalSize / 1024).toFixed(1)} KB`,
      ``,
      `🔗 Remote (GitHub):`,
      `  ${remoteInfo}`,
      ``,
      `⏱️ Last Local Sync: ${localState.lastSync || "never"}`,
      `🖥️ Machine ID: ${localState.machineId.substring(0, 8)}...`,
      ``,
      `📁 Repository: https://github.com/${config.githubOwner}/${config.githubRepo}`,
    ].join("\n");

    return {
      success: true,
      filesProcessed: knowledge.length + artifacts.length,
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
      details: `❌ Status check failed: ${error.message || error}`,
    };
  }
}
