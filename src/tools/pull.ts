/**
 * Brain Sync — Pull Tool
 * Downloads brain data from GitHub and restores it locally.
 */

import { writeFile, mkdir } from "fs/promises";
import { join, dirname } from "path";
import { existsSync } from "fs";
import { loadConfig } from "../config.js";
import { pullFromGitHub, repoExists } from "../github.js";
import { saveSyncState, getMachineId } from "../config.js";
import type { SyncResult } from "../types.js";

/**
 * Pulls brain data from GitHub and restores it to the local Antigravity directory.
 * Creates directories as needed, writes files, and updates sync state.
 */
export async function pullBrain(): Promise<SyncResult> {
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
        errors: ["Repository does not exist."],
        timestamp: new Date().toISOString(),
        details: `❌ Repository ${config.githubOwner}/${config.githubRepo} not found. Nothing to pull.`,
      };
    }

    // 3. Pull from GitHub
    const remoteData = await pullFromGitHub(config);

    let filesRestored = 0;
    const errors: string[] = [];

    // 4. Restore Knowledge Items
    for (const file of remoteData.knowledge) {
      try {
        const localPath = join(config.antigravityPath, file.relativePath);
        const dir = dirname(localPath);
        if (!existsSync(dir)) {
          await mkdir(dir, { recursive: true });
        }
        await writeFile(localPath, file.content, "utf-8");
        filesRestored++;
      } catch (err: any) {
        errors.push(`Failed to restore ${file.relativePath}: ${err.message}`);
      }
    }

    // 5. Restore Artifacts
    for (const file of remoteData.artifacts) {
      try {
        const localPath = join(config.antigravityPath, file.relativePath);
        const dir = dirname(localPath);
        if (!existsSync(dir)) {
          await mkdir(dir, { recursive: true });
        }
        await writeFile(localPath, file.content, "utf-8");
        filesRestored++;
      } catch (err: any) {
        errors.push(`Failed to restore ${file.relativePath}: ${err.message}`);
      }
    }

    // 6. Restore MCP config (only if not empty)
    if (remoteData.mcpConfig && remoteData.mcpConfig.trim() !== "{}") {
      try {
        const mcpPath = join(config.antigravityPath, "mcp_config.json");
        await writeFile(mcpPath, remoteData.mcpConfig, "utf-8");
        filesRestored++;
      } catch (err: any) {
        errors.push(`Failed to restore mcp_config.json: ${err.message}`);
      }
    }

    // 7. Save sync state
    const machineId = await getMachineId();
    await saveSyncState({
      machineId,
      lastSync: new Date().toISOString(),
    });

    // 8. Parse extension manifest for display
    let extensionsList = "";
    try {
      const extensions = JSON.parse(remoteData.extensions);
      if (extensions.length > 0) {
        extensionsList =
          "\n\n📦 Extensions to reinstall:\n" +
          extensions
            .map(
              (ext: any) =>
                `  • ${ext.name} v${ext.version}${
                  ext.installUrl ? ` — ${ext.installUrl}` : ""
                }`
            )
            .join("\n") +
          "\n\n  Use 'gemini extensions install <url>' to reinstall each one.";
      }
    } catch {
      /* skip */
    }

    const details = [
      `✅ Brain pulled successfully!`,
      ``,
      `📊 Summary:`,
      `  • Knowledge Items: ${remoteData.knowledge.length} files restored`,
      `  • Artifacts: ${remoteData.artifacts.length} files restored`,
      `  • Total files restored: ${filesRestored}`,
      errors.length > 0
        ? `  • Errors: ${errors.length} (see below)`
        : `  • Errors: none`,
      extensionsList,
      errors.length > 0
        ? `\n⚠️ Errors:\n${errors.map((e) => `  • ${e}`).join("\n")}`
        : "",
    ].join("\n");

    return {
      success: errors.length === 0,
      filesProcessed: filesRestored,
      errors,
      timestamp: new Date().toISOString(),
      details,
    };
  } catch (error: any) {
    return {
      success: false,
      filesProcessed: 0,
      errors: [error.message || String(error)],
      timestamp: new Date().toISOString(),
      details: `❌ Pull failed: ${error.message || error}`,
    };
  }
}
