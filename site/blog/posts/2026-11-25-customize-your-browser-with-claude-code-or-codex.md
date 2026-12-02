---
title: "Customize your browser by just asking: Zak with Claude Code or Codex"
description: "Zak's built-in MCP server lets Claude Code or Codex change your browser's colors, layout, tabs and favorites in plain words. How it works and what it can't see."
date: 2026-11-25
tags: [mcp, customization, claude code, codex]
---

Most browsers hide their options in a settings page, a few dozen switches deep. Zak keeps those settings, but adds a shortcut: you can describe the change you want, in your own words, to Claude Code or Codex, and the agent applies it to the browser you have open. "Make the browser purple, with a touch of pink." "Put my favorites bar on the left." "Add Figma and GitHub to my favorites." That is the whole idea.

This post explains how it works, how to connect it, and, just as important, what the connection can't do.

## What MCP is, briefly

MCP, the [Model Context Protocol](https://modelcontextprotocol.io), is an open protocol that lets an AI app call tools that another program offers. Zak has an MCP server built in. Once Claude Code, Claude Desktop or Codex is connected to it, the agent can see a short list of tools ("list the tabs", "add a favorite", "change the appearance"…) and call them when your request needs them.

You don't need any of this to browse. Zak is a normal browser first; connecting an agent is one more way to customize it, when you feel like it.

## Connecting Zak in a few clicks

The server is off by default. To turn it on:

1. In Zak, open Settings and go to **Customize with Claude Code or Codex**.
2. Click **Connect to Claude Code**, **Connect to Codex** or **Connect to Claude Desktop**.
3. If you picked Claude Desktop, restart it.

Zak adds itself to that app's configuration and starts its server. There is no terminal step, and no secret is written into those configuration files: the app starts a small bridge, run by Zak itself, which reads the current address and token from Zak.

If you prefer to do it by hand, **Manual setup** shows what to paste. For Claude Code, it looks like this:

```
claude mcp add --transport http zak http://127.0.0.1:<port>/mcp --header "Authorization: Bearer <token>"
```

## What you can ask for

Once connected, talk to your agent the way you would talk to a friend who knows the settings by heart. A few requests that work:

- "Make the browser sage green, and put the sidebar on the left."
- "Group my tabs by project."
- "Add these five sites to my sidebar in a Reading folder, with emojis."
- "Move my tabs into the sidebar."
- "Switch to the Nuit bleue theme."

Behind the scenes, the agent picks from these tools:

| Tool | What it does |
| --- | --- |
| `list_tabs` | windows, tabs (id, title, address) and tab groups |
| `open_tab`, `close_tabs`, `activate_tab` | open an address or a search, close tabs, show a tab |
| `group_tabs` | put tabs into a named, colored group |
| `list_favorites`, `add_favorite` | read the sidebar, add a favorite with an emoji and a folder |
| `get_appearance`, `update_appearance` | read and change Zak's colors and fonts; the window follows at once |
| `get_settings`, `update_settings` | general settings and layout (sidebar left or right, tabs on top or in the sidebar) |
| `list_mods`, `use_mod` | list the mods, pick a theme or a new tab page |

Your request doesn't need to name a tool. The agent reads your sentence, chooses what to call, and the change shows up in the window you're looking at.

## Beyond settings: mods and home-made extensions

Settings only go so far. For more, Zak has two other doors, and an agent can open both.

**Mods** change Zak itself. A mod is a folder holding a theme (a CSS file that redefines Zak's color tokens), a new tab page of your own, or both. You can download ready-made ones, each with the prompt that made it, from the [mods gallery](/en/mods/), or ask your agent for a new one and pick it in Settings. Zak watches the mods folder, so an edit shows at once.

**Home-made extensions** go further still: anything a Chrome extension can do, like a reader-mode button or a dark mode for a site that has none. With the server connected, the agent first reads Zak's extension guide (the `get_extension_guide` tool, which lists what works in Zak and what doesn't), writes the extension in your profile's `my-extensions` folder, then asks Zak to load it.

Zak then opens its Extensions page and shows what the extension asks for: the sites it can read and change, and its permissions. **Nothing of it runs before you click Allow.** After that, Zak reloads the extension every time a file changes, so you can keep asking for tweaks, and the agent can read the extension's errors (`get_extension_logs`) to fix them on its own. If a later version asks for more, another site or a new permission, Zak unloads it and asks you again.

## What the server can't see

Giving an AI agent a handle on your browser deserves a clear answer to "what can it reach?". Here is what Zak's documentation commits to:

- The server is **off by default**, and only listens on your computer (`127.0.0.1`).
- It needs a token, and it refuses requests coming from web pages. **New token** in Settings disconnects every agent that had the old one.
- On purpose, none of its tools gives access to **the content of pages, your history, your passwords or your cookies**.
- An extension made through it can only reach what you allowed when Zak asked.

Two honest caveats, also from the documentation. First, Zak's question before loading an extension is a safeguard for the MCP tools, not a wall: an agent that can edit files on your computer could also edit Zak's settings file directly. Use agents you trust. Second, an extension can read and change the pages it is allowed on, so read what an agent wrote if it touches sensitive sites. Trying a new extension in a separate profile (File → Profiles) keeps it away from your accounts.

## No server? The settings file works too

If you'd rather not run the MCP server, an agent can still customize Zak through its settings file, `config.json`. Settings → Customize with Claude Code or Codex has buttons to open it or show its folder. On a Mac, it lives at:

```
~/Library/Application Support/Zak/config.json
```

The file points to a JSON schema that describes every key, so your agent (or your code editor) knows what is allowed. Zak applies changes as soon as the file is saved, and an invalid value simply falls back to its default, so a mistake can't break the browser. You can then ask, from a terminal:

```
claude "In ~/Library/Application Support/Zak/config.json, set the search engine to DuckDuckGo,
the theme to dark and tab sleep to 30 minutes. Follow the schema linked in the file."
```

## Getting started

Zak is free and open source, for macOS 12+ and Windows 10+. It is still a preview: builds aren't signed by Apple or Microsoft yet, so your system warns you on first launch (the [FAQ on the home page](/en/#first-launch) explains how to open it), and protected streaming services like Netflix don't work yet.

Once it's installed, connect your agent and start with one sentence. If you want to know what Zak does before any customization, the [tour of its essentials](/en/blog/split-view-floating-player-tab-cleanup/) covers split view, the floating video player and the one-sweep tab cleanup. And if you're weighing it against other browsers, read [Zak vs Arc vs Chrome](/en/blog/zak-vs-arc-vs-chrome/).
