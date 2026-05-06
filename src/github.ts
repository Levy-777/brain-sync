/**
 * Brain Sync — GitHub API Client
 * Handles all interactions with GitHub: repo creation, push (multi-file commit),
 * pull (download files), and status checking via Octokit.
 */

import { Octokit } from "octokit";
import type {
  BrainSyncConfig,
  GitTreeEntry,
  SyncManifest,
  FileEntry,
} from "./types.js";

/**
 * Creates an authenticated Octokit instance.
 */
function createOctokit(token: string): Octokit {
  return new Octokit({ auth: token });
}

/**
 * Checks if the sync repository exists on GitHub.
 */
export async function repoExists(config: BrainSyncConfig): Promise<boolean> {
  const octokit = createOctokit(config.githubToken);
  try {
    await octokit.rest.repos.get({
      owner: config.githubOwner,
      repo: config.githubRepo,
    });
    return true;
  } catch (error: any) {
    if (error.status === 404) return false;
    throw error;
  }
}

/**
 * Creates a new private repository for brain sync.
 */
export async function createRepo(
  config: BrainSyncConfig
): Promise<string> {
  const octokit = createOctokit(config.githubToken);

  const { data } = await octokit.rest.repos.createForAuthenticatedUser({
    name: config.githubRepo,
    description:
      "🧠 Antigravity Brain Sync — Knowledge Items, artifacts, and extension manifests",
    private: true,
    auto_init: true, // Creates initial commit with README
  });

  return data.html_url;
}

/**
 * Pushes a SyncManifest to GitHub as a single commit with multiple files.
 * Uses the Git Trees API for efficient multi-file commits.
 */
export async function pushToGitHub(
  config: BrainSyncConfig,
  manifest: SyncManifest
): Promise<{ commitSha: string; filesCount: number }> {
  const octokit = createOctokit(config.githubToken);
  const { githubOwner: owner, githubRepo: repo, githubBranch: branch } = config;

  // 1. Get the latest commit SHA on the branch
  let latestCommitSha: string;
  let baseTreeSha: string;

  try {
    const { data: ref } = await octokit.rest.git.getRef({
      owner,
      repo,
      ref: `heads/${branch}`,
    });
    latestCommitSha = ref.object.sha;

    const { data: commit } = await octokit.rest.git.getCommit({
      owner,
      repo,
      commit_sha: latestCommitSha,
    });
    baseTreeSha = commit.tree.sha;
  } catch (error: any) {
    if (error.status === 409 || error.status === 404) {
      // Empty repo — create initial commit
      const initialResult = await createInitialCommit(octokit, config, manifest);
      return initialResult;
    }
    throw error;
  }

  // 2. Build the tree entries from the manifest
  const treeEntries: GitTreeEntry[] = [];

  // Knowledge Items
  for (const file of manifest.knowledge) {
    treeEntries.push({
      path: file.relativePath,
      mode: "100644",
      type: "blob",
      content: file.content,
    });
  }

  // Artifacts (under artifacts/ prefix in the repo)
  for (const file of manifest.artifacts) {
    // Remap brain/<id>/file.md → artifacts/<id>/file.md
    const repoPath = file.relativePath.replace(/^brain\//, "artifacts/");
    treeEntries.push({
      path: repoPath,
      mode: "100644",
      type: "blob",
      content: file.content,
    });
  }

  // Extensions manifest
  treeEntries.push({
    path: "extensions/manifest.json",
    mode: "100644",
    type: "blob",
    content: JSON.stringify(manifest.extensions, null, 2),
  });

  // MCP config
  if (manifest.mcpConfig && manifest.mcpConfig.trim()) {
    treeEntries.push({
      path: "config/mcp_config.json",
      mode: "100644",
      type: "blob",
      content: manifest.mcpConfig,
    });
  }

  // Conversation summaries
  treeEntries.push({
    path: "summaries/conversations.json",
    mode: "100644",
    type: "blob",
    content: JSON.stringify(manifest.conversationSummaries, null, 2),
  });

  // Sync metadata
  treeEntries.push({
    path: ".sync_metadata.json",
    mode: "100644",
    type: "blob",
    content: JSON.stringify(
      {
        lastSync: manifest.timestamp,
        machineId: manifest.machineId,
        version: manifest.version,
        totalFiles:
          manifest.knowledge.length + manifest.artifacts.length,
      },
      null,
      2
    ),
  });

  // 3. Create the new tree
  const { data: newTree } = await octokit.rest.git.createTree({
    owner,
    repo,
    base_tree: baseTreeSha,
    tree: treeEntries as any,
  });

  // 4. Create the commit
  const { data: newCommit } = await octokit.rest.git.createCommit({
    owner,
    repo,
    message: `🧠 Brain sync — ${new Date().toISOString()}\n\nKIs: ${manifest.knowledge.length} files\nArtifacts: ${manifest.artifacts.length} files\nExtensions: ${manifest.extensions.length}\nMachine: ${manifest.machineId.substring(0, 8)}`,
    tree: newTree.sha,
    parents: [latestCommitSha],
  });

  // 5. Update the branch reference
  await octokit.rest.git.updateRef({
    owner,
    repo,
    ref: `heads/${branch}`,
    sha: newCommit.sha,
  });

  return {
    commitSha: newCommit.sha,
    filesCount: treeEntries.length,
  };
}

/**
 * Creates the initial commit for an empty repository.
 */
async function createInitialCommit(
  octokit: Octokit,
  config: BrainSyncConfig,
  manifest: SyncManifest
): Promise<{ commitSha: string; filesCount: number }> {
  const { githubOwner: owner, githubRepo: repo, githubBranch: branch } = config;

  const treeEntries: GitTreeEntry[] = [];

  // README
  treeEntries.push({
    path: "README.md",
    mode: "100644",
    type: "blob",
    content: [
      "# 🧠 Antigravity Brain Sync",
      "",
      "This repository stores your Antigravity brain data for cross-machine portability.",
      "",
      "## Contents",
      "- `knowledge/` — Curated Knowledge Items",
      "- `artifacts/` — Conversation artifacts (walkthroughs, plans)",
      "- `extensions/` — Installed extensions manifest",
      "- `config/` — MCP configuration",
      "- `summaries/` — Lightweight conversation summaries",
      "",
      "## Usage",
      "This repo is managed by the [brain-sync](https://github.com/your-user/brain-sync) Gemini CLI extension.",
      "",
      "> ⚠️ Do not manually edit files in this repository.",
    ].join("\n"),
  });

  // Add all manifest files
  for (const file of manifest.knowledge) {
    treeEntries.push({
      path: file.relativePath,
      mode: "100644",
      type: "blob",
      content: file.content,
    });
  }

  for (const file of manifest.artifacts) {
    const repoPath = file.relativePath.replace(/^brain\//, "artifacts/");
    treeEntries.push({
      path: repoPath,
      mode: "100644",
      type: "blob",
      content: file.content,
    });
  }

  treeEntries.push({
    path: "extensions/manifest.json",
    mode: "100644",
    type: "blob",
    content: JSON.stringify(manifest.extensions, null, 2),
  });

  treeEntries.push({
    path: "summaries/conversations.json",
    mode: "100644",
    type: "blob",
    content: JSON.stringify(manifest.conversationSummaries, null, 2),
  });

  treeEntries.push({
    path: ".sync_metadata.json",
    mode: "100644",
    type: "blob",
    content: JSON.stringify(
      {
        lastSync: manifest.timestamp,
        machineId: manifest.machineId,
        version: manifest.version,
        totalFiles:
          manifest.knowledge.length + manifest.artifacts.length,
      },
      null,
      2
    ),
  });

  // Create tree
  const { data: tree } = await octokit.rest.git.createTree({
    owner,
    repo,
    tree: treeEntries as any,
  });

  // Create commit (no parents for initial)
  const { data: commit } = await octokit.rest.git.createCommit({
    owner,
    repo,
    message: "🧠 Initial brain sync",
    tree: tree.sha,
    parents: [],
  });

  // Create or update branch ref
  try {
    await octokit.rest.git.createRef({
      owner,
      repo,
      ref: `refs/heads/${branch}`,
      sha: commit.sha,
    });
  } catch {
    await octokit.rest.git.updateRef({
      owner,
      repo,
      ref: `heads/${branch}`,
      sha: commit.sha,
    });
  }

  return {
    commitSha: commit.sha,
    filesCount: treeEntries.length,
  };
}

/**
 * Pulls files from the GitHub repository.
 * Returns the files organized by category.
 */
export async function pullFromGitHub(
  config: BrainSyncConfig
): Promise<{
  knowledge: FileEntry[];
  artifacts: FileEntry[];
  extensions: string;
  mcpConfig: string;
  summaries: string;
  syncMetadata: string;
}> {
  const octokit = createOctokit(config.githubToken);
  const { githubOwner: owner, githubRepo: repo, githubBranch: branch } = config;

  // Get the tree recursively
  const { data: ref } = await octokit.rest.git.getRef({
    owner,
    repo,
    ref: `heads/${branch}`,
  });

  const { data: commit } = await octokit.rest.git.getCommit({
    owner,
    repo,
    commit_sha: ref.object.sha,
  });

  const { data: tree } = await octokit.rest.git.getTree({
    owner,
    repo,
    tree_sha: commit.tree.sha,
    recursive: "1",
  });

  const knowledge: FileEntry[] = [];
  const artifacts: FileEntry[] = [];
  let extensions = "[]";
  let mcpConfig = "{}";
  let summaries = "[]";
  let syncMetadata = "{}";

  // Download each file
  for (const item of tree.tree) {
    if (item.type !== "blob" || !item.path || !item.sha) continue;

    // Get file content
    const { data: blob } = await octokit.rest.git.getBlob({
      owner,
      repo,
      file_sha: item.sha,
    });

    const content =
      blob.encoding === "base64"
        ? Buffer.from(blob.content, "base64").toString("utf-8")
        : blob.content;

    const fileEntry: FileEntry = {
      relativePath: item.path,
      content,
      sha256: "",
      sizeBytes: blob.size ?? 0,
    };

    // Categorize
    if (item.path.startsWith("knowledge/")) {
      knowledge.push(fileEntry);
    } else if (item.path.startsWith("artifacts/")) {
      // Remap artifacts/<id>/file.md → brain/<id>/file.md for local restoration
      fileEntry.relativePath = item.path.replace(
        /^artifacts\//,
        "brain/"
      );
      artifacts.push(fileEntry);
    } else if (item.path === "extensions/manifest.json") {
      extensions = content;
    } else if (item.path === "config/mcp_config.json") {
      mcpConfig = content;
    } else if (item.path === "summaries/conversations.json") {
      summaries = content;
    } else if (item.path === ".sync_metadata.json") {
      syncMetadata = content;
    }
  }

  return { knowledge, artifacts, extensions, mcpConfig, summaries, syncMetadata };
}

/**
 * Gets the remote sync metadata (last sync info) from GitHub.
 */
export async function getRemoteSyncMetadata(
  config: BrainSyncConfig
): Promise<{
  lastSync: string;
  machineId: string;
  version: string;
  totalFiles: number;
} | null> {
  const octokit = createOctokit(config.githubToken);

  try {
    const { data } = await octokit.rest.repos.getContent({
      owner: config.githubOwner,
      repo: config.githubRepo,
      path: ".sync_metadata.json",
      ref: config.githubBranch,
    });

    if ("content" in data && data.content) {
      const content = Buffer.from(data.content, "base64").toString("utf-8");
      return JSON.parse(content);
    }
  } catch {
    // File doesn't exist or repo is empty
  }

  return null;
}
