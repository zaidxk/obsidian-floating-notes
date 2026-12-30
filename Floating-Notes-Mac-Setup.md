# Floating Notes for Mac

This unofficial build of Floating Notes adds automatic window sizing and a translucent Scratchpad to Obsidian Desktop.

## Install

1. Double-click **Obsidian-Scratchpad-Dynamic.zip** to extract it.
2. Quit Obsidian with **⌘ Q**.
3. In Finder, open the folder where you keep your Obsidian vault. Press **⌘ ⇧ .** (Command + Shift + period) to show hidden folders.
4. Open `.obsidian`, then `plugins`. Create the `plugins` folder if it’s missing.
5. Copy the extracted **floating-notes** folder into `plugins`. Check that the file path ends in `.obsidian/plugins/floating-notes/main.js`.
6. Reopen Obsidian. Go to **Settings → Community plugins** and enable **Floating Notes**. If Restricted Mode is on, review Obsidian’s prompt before enabling community plugins.

> **Already have Floating Notes?** Back up your existing `floating-notes` folder outside the vault first. Copy the new files into the existing folder and keep `data.json` to preserve your settings. An official plugin update may replace this custom build.

## Open your Scratchpad

Press **⌘ P**, search for **Floating Notes: Toggle popout**, and press **Return**. Run the same command again to hide the window. To assign a shortcut, search for the command under **Settings → Hotkeys**.

A fresh install opens or creates `Scratchpad.md` at the top level of your vault. To use a different note, set **Settings → Floating Notes → Fixed note path** before opening the popout.

## Adjust the appearance

In **Settings → Floating Notes**, use these settings to match the shared build.

| Setting | Value |
|---|---|
| Capture mode | Fixed note |
| Dynamic height | On |
| Hide tab bar | On |
| Scratchpad translucency | On |
| Scratchpad background opacity | 30% |

**Scratchpad background opacity** adjusts the tint over the blur in every capture mode. Text stays fully opaque. Turn off translucency for a solid background.

The top-right Dynamic height switch starts on. The window stays 220 points tall until your text needs more space. Switch it off to resize by hand and scroll inside the note. It restores your last manual height, initially 220 points. Switch it on to fit existing text immediately. The plugin remembers your choice.

Long notes scroll once the window reaches its height limit.

## If macOS blocks the blur helper

The optional `scratch-effect.node` helper keeps the blur active when you click another app. It supports Intel and Apple silicon Macs and is locally built and unnotarized.

If macOS blocks it, quit Obsidian, move just `scratch-effect.node` out of the plugin folder, and reopen Obsidian. The plugin will still work, but the blur may change when the window loses focus.
