/**
 * Brain Sync — Setup Tool
 * Configures GitHub authentication and creates the sync repository.
 */

import { saveConfig, loadConfig } from "../config.js";
import { repoExists, createRepo } from "../github.js";
import type { BrainSyncConfig, SyncResult } from "../types.js";

/**
 * Sets up the brain-sync extension with GitHub credentials.
 * Creates the private repository if it doesn't exist.
 */
export async function setupBrainSync(args: {
  token: string;
  owner: string;
  repo?: string;
}): Promise<SyncResult> {
  const { token, owner, repo = "antigravity-brain-sync" } = args;

  try {
    // 1. Save config to .env
    await saveConfig(token, owner, repo);

    // 2. Load the config to validate
    const config: BrainSyncConfig = {
      githubToken: token,
      githubOwner: owner,
      githubRepo: repo,
      githubBranch: "main",
      antigravityPath: "",
    };

    // 3. Check if repo exists, create if not
    const exists = await repoExists(config);

    let repoUrl: string;
    if (!exists) {
      repoUrl = await createRepo(config);
    } else {
      repoUrl = `https://github.com/${owner}/${repo}`;
    }

    return {
      success: true,
      filesProcessed: 0,
      errors: [],
      timestamp: new Date().toISOString(),
      details: [
        `✅ Configuration saved successfully`,
        `✅ Repository: ${repoUrl}`,
        exists
          ? `ℹ️ Repository already existed`
          : `✅ Created new private repository`,
        ``,
        `You can now use:`,
        `  /brain-push  — Push your brain to GitHub`,
        `  /brain-pull  — Pull your brain from GitHub`,
        `  /brain-status — Check sync status`,
      ].join("\n"),
    };
  } catch (error: any) {
    return {
      success: false,
      filesProcessed: 0,
      errors: [error.message || String(error)],
      timestamp: new Date().toISOString(),
      details: `❌ Setup failed: ${error.message || error}`,
    };
  }
}
