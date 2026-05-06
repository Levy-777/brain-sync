/**
 * Brain Sync — MCP Server
 * Entry point for the Gemini CLI extension.
 * Exposes tools for pushing, pulling, and checking brain sync status.
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { setupBrainSync } from "./tools/setup.js";
import { pushBrain } from "./tools/push.js";
import { pullBrain } from "./tools/pull.js";
import { getBrainStatus } from "./tools/status.js";

// Create MCP server instance
const server = new McpServer({
  name: "brain-sync",
  version: "1.0.0",
});

// ─── Tool: brain_sync_setup ────────────────────────────────────────────────────
server.tool(
  "brain_sync_setup",
  "Configure GitHub authentication and create the sync repository. Requires a GitHub Personal Access Token with 'repo' scope.",
  {
    token: z
      .string()
      .describe(
        "GitHub Personal Access Token (PAT) with 'repo' scope. Generate at https://github.com/settings/tokens/new"
      ),
    owner: z
      .string()
      .describe("GitHub username or organization name"),
    repo: z
      .string()
      .optional()
      .describe(
        "Repository name (default: 'antigravity-brain-sync'). Will be created as private if it doesn't exist."
      ),
  },
  async (args) => {
    const result = await setupBrainSync({
      token: args.token,
      owner: args.owner,
      repo: args.repo,
    });

    return {
      content: [
        {
          type: "text" as const,
          text: result.details,
        },
      ],
    };
  }
);

// ─── Tool: brain_sync_push ─────────────────────────────────────────────────────
server.tool(
  "brain_sync_push",
  "Push local Antigravity brain data (Knowledge Items, artifacts, extension list) to GitHub. Creates a single commit with all syncable files.",
  {},
  async () => {
    const result = await pushBrain();

    return {
      content: [
        {
          type: "text" as const,
          text: result.details,
        },
      ],
    };
  }
);

// ─── Tool: brain_sync_pull ─────────────────────────────────────────────────────
server.tool(
  "brain_sync_pull",
  "Pull brain data from GitHub and restore it locally. Downloads Knowledge Items, artifacts, and extension manifest. Shows which extensions need to be reinstalled.",
  {},
  async () => {
    const result = await pullBrain();

    return {
      content: [
        {
          type: "text" as const,
          text: result.details,
        },
      ],
    };
  }
);

// ─── Tool: brain_sync_status ───────────────────────────────────────────────────
server.tool(
  "brain_sync_status",
  "Show brain sync status: local data counts, remote repository state, last sync time, and machine info.",
  {},
  async () => {
    const result = await getBrainStatus();

    return {
      content: [
        {
          type: "text" as const,
          text: result.details,
        },
      ],
    };
  }
);

// ─── Start the server ──────────────────────────────────────────────────────────
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((error) => {
  console.error("Brain Sync MCP server failed to start:", error);
  process.exit(1);
});
