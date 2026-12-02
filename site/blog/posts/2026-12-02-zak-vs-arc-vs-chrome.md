---
title: "Zak vs Arc vs Chrome: which lightweight browser fits you?"
description: "Zak, Arc and Chrome all run on Chromium but feel very different. A fair look at tabs, extensions, streaming, platforms and maturity, to help you choose."
date: 2026-12-02
tags: [comparison, arc, chrome]
---

Zak, Arc and Chrome have more in common than it seems: all three are built on Chromium, the open-source engine behind Google Chrome, so web pages render in much the same way in each of them, and all three run Chrome extensions. What sets them apart is everything around the page: how tabs are organized, what's built in, which platforms they cover, and how mature they are.

This comparison tries to be fair. Zak is our browser, so we'll be explicit about where it falls short. Browsers change quickly, too: check each project's own site for the current state before you decide.

## The short version

- **Chrome** is the safe default: the most widely used desktop browser, on every platform, with sync through your Google account and full support for streaming services.
- **Arc** reinvented the browser's layout around a sidebar, and many of its ideas are loved. Its maker, The Browser Company, has said it is now focusing on a newer browser, Dia, with Arc maintained rather than actively developed.
- **Zak** is a small, open-source desktop browser that keeps Chrome's familiar tabs, borrows some of Arc's best ideas, and lets you customize it by asking Claude Code or Codex. It's a preview: young, unsigned, and without protected streaming yet.

## At a glance

| | Zak | Arc | Chrome |
| --- | --- | --- | --- |
| Engine | Chromium (castLabs Electron) | Chromium | Chromium |
| Platforms | macOS 12+, Windows 10+ | macOS, Windows | Windows, macOS, Linux, Android, iOS |
| Chrome Web Store extensions | Yes, with some limits | Yes | Yes |
| Tabs | On top, or in the sidebar | Vertical sidebar | On top |
| Open source | Yes (MIT) | No | No (built on open-source Chromium) |
| Netflix and other DRM streaming | Not yet | Yes | Yes |
| Maturity | Preview release | Mature, in maintenance | Mature, actively developed |

## Tabs and layout

**Chrome** puts tabs in a horizontal strip, with tab groups to keep projects together, and a side panel for things like reading lists. It's the layout most people already know.

**Arc** moved tabs into a vertical sidebar, separated pinned and temporary tabs, and introduced Spaces to keep work and personal browsing apart. If you think in sidebars, it can feel like a different way of using the web.

**Zak** starts from Chrome's layout: tabs on top, pinned tabs at the left of the bar, tab groups like Chrome's. If you prefer vertical tabs, one setting moves them into the sidebar. Zak's sidebar is first a place for favorites: emoji tiles and folders, each favorite with its own tab, an idea taken from Arc. So is the broom at the left of the tab bar, which closes everything except the current tab and your pinned ones in one click, and split view, which puts two tabs side by side. Our [tour of Zak's essentials](/en/blog/split-view-floating-player-tab-cleanup/) goes through each of these.

## Video and picture-in-picture

Arc popularized the automatic floating player: leave a tab with a playing video and the video keeps going in a small window. Zak does the same by default, with its own floating player. It only reacts to videos you started yourself, not to autoplaying feeds, and you can exclude sites or switch to the system's player. Chrome also offers picture-in-picture for many videos, mostly when you ask for it.

## Extensions

All three install extensions from the Chrome Web Store. Chrome naturally has the most complete support. In Zak, most extensions work, but its own documentation lists gaps: no extension keyboard shortcuts, no side panel, no network blocking rules (Zak has a built-in ad blocker instead), and extensions are off in private windows. If one extension is essential to your work, try it in Zak before switching.

## Streaming, sync and platforms

This is where the maturity gap shows most.

**Protected streaming.** Chrome and Arc play Netflix, Prime Video, Disney+ and other DRM-protected services. Zak is built on castLabs' version of Electron precisely so it can, but this needs signed builds, and the current preview doesn't support them yet. If streaming is part of your evening, Zak can't replace your current browser for that today.

**Sync and mobile.** Chrome syncs your bookmarks, passwords and history across your devices through your Google account, and runs on phones. Zak is desktop-only, for macOS and Windows; it can import your favorites and history from Chrome, Edge, Brave, Arc or Vivaldi, and passwords from a CSV file, but it doesn't sync them between computers.

**Installation and updates.** Chrome and Arc install like any signed app. Zak's preview builds aren't signed by Apple or Microsoft yet, so your system warns you on first launch, and on Mac the preview doesn't update itself.

## What only Zak does

Two things set Zak apart from both.

First, **you can customize it by asking.** Zak has a built-in MCP server: connect Claude Code, Claude Desktop or Codex, then say "make the browser purple" or "put my favorites bar on the left" and the change shows up in your window. The server is off by default, only listens on your computer, and can't read page content, history, passwords or cookies. [Here's how it works](/en/blog/customize-your-browser-with-claude-code-or-codex/), and the [mods gallery](/en/mods/) shows themes and new tab pages made this way.

Second, **it's open source** under the MIT license. You can read the code, report a bug, or change the browser itself.

It also ships a few tools in the box that the others leave to extensions or apps: cookie banners answered automatically (rejected by default), screenshots, local screen recording with a camera bubble, and an eyedropper.

## Which one fits you?

- **Choose Chrome** if you want the broadest compatibility, use several devices including a phone, or depend on Google's sync. It's the least surprising option.
- **Choose Arc** if you already use it and love its sidebar and Spaces, keeping in mind that it isn't getting new features. Check The Browser Company's announcements for its current status.
- **Choose Zak** if you want a calm, familiar layout with a few of Arc's best ideas, like to shape your tools with an AI agent, and value open source, and you can live with a preview: no protected streaming yet, unsigned builds, desktop only.

Nothing stops you from keeping two. Many people keep Chrome around for streaming and try Zak for everyday browsing; Zak can even become your default browser from its settings when you're ready.

## Try Zak

Zak is free, for macOS 12+ and Windows 10+. Download it from the [home page](/en/), and read [the FAQ](/en/#first-launch) if your system refuses to open it the first time.
