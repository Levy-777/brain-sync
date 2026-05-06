/**
 * Brain Sync — Configuration manager
 * Handles loading .env, resolving paths, and validating config.
 */

import { config as dotenvConfig } from "dotenv";
import { existsSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { randomUUID } from "crypto";
import { readFile, writeFile, mkdir } from "fs/promises";
import type { BrainSyncConfig } from "./types.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/** Path to the extension root (one level up from dist/) */
const EXTENSION_ROOT = join(__dirname, "..");

/** Path to the sync state file */
const SYNC_STATE_PATH = join(EXTENSION_ROOT, ".sync_state.json");

/**
 * Resolves the Antigravity data directory path.
 * On Windows: C:\Users\<user>\.gemini\antigravity
 * On macOS/Linux: ~/.gemini/antigravity
 */
export function getAntigravityPath(): string {
  const home = process.env.HOME || process.env.USERPROFILE || "";
  return join(home, ".gemini", "antigravity");
}

/**
 * Loads configuration from .env file and environment variables.
 * Returns null if required fields are missing.
 */
export function loadConfig(): BrainSyncConfig | null {
  // Load .env from extension root
  const envPath = join(EXTENSION_ROOT, ".env");
  if (existsSync(envPath)) {
    dotenvConfig({ path: envPath });
  }

  const githubToken = process.env.GITHUB_TOKEN || "";
  const githubOwner = process.env.GITHUB_OWNER || "";
  const githubRepo = process.env.GITHUB_REPO || "antigravity-brain-sync";
  const githubBranch = process.env.GITHUB_BRANCH || "main";
  const antigravityPath = getAntigravityPath();

  if (!githubToken || !githubOwner) {
    return null;
  }

  return {
    githubToken,
    githubOwner,
    githubRepo,
    githubBranch,
    antigravityPath,
  };
}

/**
 * Saves configuration to .env file.
 */
export async function saveConfig(
  token: string,
  owner: string,
  repo: string = "antigravity-brain-sync",
  branch: string = "main"
): Promise<void> {
  const envContent = [
    `GITHUB_TOKEN=${token}`,
    `GITHUB_OWNER=${owner}`,
    `GITHUB_REPO=${repo}`,
    `GITHUB_BRANCH=${branch}`,
  ].join("\n");

  await writeFile(join(EXTENSION_ROOT, ".env"), envContent, "utf-8");
}

/** Unique machine identifier, persisted across syncs */
export async function getMachineId(): Promise<string> {
  const stateFile = SYNC_STATE_PATH;

  if (existsSync(stateFile)) {
    try {
      const state = JSON.parse(await readFile(stateFile, "utf-8"));
      if (state.machineId) return state.machineId;
    } catch {
      // Corrupted file, regenerate
    }
  }

  const machineId = randomUUID();
  await saveSyncState({ machineId, lastSync: null });
  return machineId;
}

/** Reads the local sync state */
export async function getSyncState(): Promise<{
  machineId: string;
  lastSync: string | null;
  lastManifestHash?: string;
}> {
  if (existsSync(SYNC_STATE_PATH)) {
    try {
      return JSON.parse(await readFile(SYNC_STATE_PATH, "utf-8"));
    } catch {
      // Corrupted
    }
  }
  return { machineId: await getMachineId(), lastSync: null };
}

/** Persists sync state locally */
export async function saveSyncState(state: {
  machineId: string;
  lastSync: string | null;
  lastManifestHash?: string;
}): Promise<void> {
  const dir = dirname(SYNC_STATE_PATH);
  if (!existsSync(dir)) {
    await mkdir(dir, { recursive: true });
  }
  await writeFile(SYNC_STATE_PATH, JSON.stringify(state, null, 2), "utf-8");
}

/** Get the extension version from package.json */
export function getExtensionVersion(): string {
  try {
    const pkgPath = join(EXTENSION_ROOT, "package.json");
    if (existsSync(pkgPath)) {
      // Use require-like sync read for simplicity
      const fs = require("fs");
      const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf-8"));
      return pkg.version || "1.0.0";
    }
  } catch {
    // Fallback
  }
  return "1.0.0";
}
