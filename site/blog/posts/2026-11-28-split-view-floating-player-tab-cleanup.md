---
title: "Split view, floating video player and one-sweep tab cleanup: a tour of Zak"
description: "A tour of Zak's everyday features: two tabs side by side, a video that follows you when you switch tabs, a broom that clears the tab bar, and private windows."
date: 2026-11-28
tags: [features, tabs, picture-in-picture]
---

Zak's promise is a simple, light browser that goes straight to the point. In practice, that means a handful of features you use every day without thinking about them. This tour goes through the ones that make the biggest difference: split view, the floating video player, the broom that clears your tabs, and the details around them.

## Two tabs side by side

Comparing two documents, following a tutorial while you code, keeping a chat open next to a page: split view puts two tabs in one window.

There are two ways to start one:

- **Drag a tab onto the middle of another tab.** The tab bar stops moving, the target tab gets a violet outline, and when you let go the two pages sit side by side. (Dropping on the edges of a tab still reorders, as usual.)
- **Right-click a tab** and choose **Show side by side with ›**, then pick one of your other tabs or a new tab.

The pair shows as a single pill with two halves in the tab bar, but each half stays a real tab: click in a page to make it the active one, and Cmd+W (Ctrl+W on Windows) closes just that one. The divider between them moves from 20 % to 80 % of the width, and a double-click puts it back in the middle.

A small touch: both pages are zoomed out a little automatically, since each one has half the room. That zoom belongs to the split tab only, so your other tabs on the same site keep theirs, and the pages get their usual zoom back when you leave split view. To undo a pair, drag one half elsewhere, choose **Separate tabs**, or close one of them. Splits are restored with your session.

## A video that follows you

You're watching a video, and you need to check something in another tab. In most browsers the video either keeps playing out of sight or you have to find a picture-in-picture button first. In Zak, it just follows you.

When you leave a tab where a video is playing, by switching tabs or minimizing the window, the video moves into a small floating player that stays above your other windows. When you come back to the tab, the video goes back into its page.

A few details make it pleasant rather than intrusive:

- **Only videos you started.** Zak watches whether a video began after a click or a key press in the page. Videos that start by themselves in a feed don't follow you around, unless you turn on **Also videos that start by themselves**.
- **Zak's own player.** By default it isn't the system's picture-in-picture window but Zak's: a small frameless window with rounded corners, on top of everything and on every desktop, which doesn't steal the focus. It opens at the bottom right of the screen, or wherever you left the previous one. The page isn't reloaded: Zak lends the tab's view to that window, so playback simply continues.
- **Controls on hover.** Play and pause, a progress bar you can click or drag (except for live streams), **Back to the tab**, and close, which pauses the video. Drag the player to move it; double-click to go back to the tab.
- **Your rules.** You can switch to the system's floating player instead, exclude sites where it should never start, or turn the feature off.

The same idea shows up in the sidebar: when a tab plays sound, a "now playing" card appears at the bottom with the artwork, title, play/pause and a volume slider, so you can control the music without hunting for its tab.

## One sweep, and the tab bar is clear

Tabs pile up. An article you meant to read, a map, a recipe, three search results. Zak's answer is a broom at the left of the tab bar, an idea borrowed from Arc.

One click on the broom closes **every tab except the one you're reading and your pinned tabs**. There is no confirmation dialog, on purpose; if you swept too fast, Cmd+Shift+T (Ctrl+Shift+T on Windows) reopens closed tabs. The broom also has a shortcut: Cmd+Shift+W, or Ctrl+Shift+W on Windows.

The broom works best with the rest of Zak's tab tools:

- **Pinned tabs** shrink to their icon, sit at the left of the bar before the broom, and survive every sweep. Hover one and it widens to show the site's name.
- **Tab groups** work like Chrome's: a colored label before the group's tabs, a click to fold or unfold it.
- **Tabs in the sidebar**, if you prefer vertical tabs: one setting moves them from the top of the window into the sidebar, under your folders, with the same drag and drop.
- **Tab sleep**, off by default, unloads tabs you haven't visited for a while (from 15 minutes to 2 hours) and reloads them when you come back. It never puts to sleep a tab that plays sound or is still loading.

## Favorites you recognize

The sidebar is where your favorite sites live: square tiles, each showing an emoji you choose, an image of your own or the site's icon, plus folders for everything else. Each favorite has its own tab, as in Arc: click the tile and you find the page where you left it; click it again and it goes back to the favorite's address. The broom never closes those.

You can bring your favorites and history over from Chrome, Edge, Brave, Arc or Vivaldi, or import a bookmarks file from any browser.

## Private windows that keep nothing

Cmd+Shift+N (Ctrl+Shift+N) opens a private window. The whole window is private, its cookies, cache and storage live in memory and disappear when you close it, and nothing is written to your history or your saved session. A dark frame and a "Private" badge make it hard to mistake for a normal window. Extensions are off in private windows.

## Small things that add up

A few built-in tools round out the everyday experience, each with its own switch in Settings → Extensions:

- **Cookie banners** are answered for you, with "reject all" by default, using DuckDuckGo's open-source rules. You can choose to accept instead, or leave some sites alone.
- **Screenshots** (Cmd+Shift+2) of an area, the visible page or the full page, copied to the clipboard.
- **Screen recording** (Cmd+Shift+E) with a camera bubble and your microphone, Loom-style. Recordings stay on your computer.
- **Translation** of a selection with a right-click, and an eyedropper that picks a color anywhere on screen.

And you keep your Chrome extensions, installed straight from the Chrome Web Store.

## Try it

Zak is free and open source, for macOS 12+ and Windows 10+. It's a preview release: builds aren't signed yet, so your system warns you the first time ([here's how to open it anyway](/en/#first-launch)), and protected streaming like Netflix isn't supported yet.

Everything above can also be changed by asking. If you'd like Claude Code or Codex to set it up for you, read [how to customize Zak by just asking](/en/blog/customize-your-browser-with-claude-code-or-codex/), and browse the [mods gallery](/en/mods/) for themes and new tab pages. Wondering how this compares with what you use today? See [Zak vs Arc vs Chrome](/en/blog/zak-vs-arc-vs-chrome/).
