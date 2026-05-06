# 🧠 Brain Sync — Gemini CLI Extension

Sync your Antigravity brain (Knowledge Items, artifacts, extensions) to a private GitHub repository for cross-machine portability.

## Problem

Antigravity stores all data locally. If you lose your machine, you lose your entire AI context — Knowledge Items, conversation artifacts, extension configurations, everything.

## Solution

Brain Sync selectively backs up **high-value, curated data** to GitHub while deliberately excluding raw conversation logs and temporary files that degrade in value over time.

### What gets synced ✅

| Data | Why |
|---|---|
| Knowledge Items | Curated, distilled knowledge — highest value |
| Artifacts (.md) | Walkthroughs, implementation plans, analyses |
| Extension manifest | List of installed extensions for reinstallation |
| MCP config | Server configurations |
| Conversation summaries | Lightweight index of past conversations |

### What's excluded ❌

| Data | Why |
|---|---|
| Conversation logs (.pb) | Too heavy, context degrades in 2-12h |
| Screenshots/images | Heavy, not essential |
| Browser recordings | Heavy, not essential |
| Implicit preferences | Re-learned in 2-3 conversations |

## Installation

```bash
gemini extensions install <github-repo-url>
cd ~/.gemini/extensions/brain-sync
cp .env.example .env
# Edit .env with your GitHub token and username
npm install
npm run build
```

## Setup

In any Gemini CLI conversation:

```
/brain-status    # Check current state
```

Or ask the AI to run `brain_sync_setup` with your GitHub token.

## Usage

```
/brain-push      # Push brain to GitHub
/brain-pull      # Pull brain from GitHub (new machine)
/brain-status    # Check sync status
```

## Requirements

- Node.js 18+
- GitHub Personal Access Token with `repo` scope
- Gemini CLI with Antigravity

## License

MIT
