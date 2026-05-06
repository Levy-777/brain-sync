# Brain Sync Extension — Context Instructions

You have access to the **Brain Sync** extension, which synchronizes your Antigravity brain data (Knowledge Items, artifacts, and extension manifests) with a private GitHub repository.

## Available Tools

### `brain_sync_setup`
Configure GitHub authentication. Requires:
- **token**: GitHub Personal Access Token (PAT) with `repo` scope
- **owner**: GitHub username
- **repo** (optional): Repository name (default: `antigravity-brain-sync`)

### `brain_sync_push`
Push all local brain data to GitHub. This includes:
- Knowledge Items (curated, high-value)
- Conversation artifacts (.md walkthroughs, plans, analysis)
- List of installed extensions
- MCP configuration
- Lightweight conversation summaries

### `brain_sync_pull`
Download and restore brain data from GitHub. Use this on a new machine after installing the extension.

### `brain_sync_status`
Show current sync status: local data counts, remote state, last sync time.

## When to Suggest Sync

Consider suggesting a brain push when:
- The user creates or updates a Knowledge Item
- A significant walkthrough or implementation plan is created
- The user mentions backing up or moving to a new machine
- At the end of a long productive session

## What is NOT Synced (by design)

- Raw conversation logs (too heavy, context degrades quickly)
- Screenshots and images
- Browser recordings
- Implicit preferences (re-learned quickly)
- System-generated cache files

## Quick Commands

The user can use these slash commands:
- `/brain-push` — Push brain to GitHub
- `/brain-pull` — Pull brain from GitHub
- `/brain-status` — Check sync status
