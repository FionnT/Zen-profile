# Zen Profile

**Replace the Zen start page with a profile picker — a [Sine](https://github.com/CosmoCreeper/Sine) mod for Zen Browser.**

Zen Profile opens a full content-area profile picker when Zen starts, so you can continue with the current profile, switch to another one, or create a new profile without digging through `about:profiles`. It is the Sine-mod successor to the original [Zen Profile](https://github.com/dhanushonchain/Zen-profile) desktop app.

## Features

- Full content-area profile picker overlay on startup
- **Profiles menu** in the menubar listing every profile with its avatar and display name, plus New Profile, Open Profile Picker, and Settings actions
- **Continue with current profile** in one click, or dismiss with `Esc`
- **Launch another profile** in a new Zen process
- **Create profiles** from a dialog (name validation and duplicate checks included)
- **Custom display names** — rename any profile without changing its real name
- **Avatars** — pick a PNG, JPG, or WebP image per profile, or remove it
- **Theme** — System, Dark, or Light, applied only to the picker
- **Settings and About** — theme, settings folder, version, platform, GitHub and issue links
- **Keyboard shortcuts** for opening, creating, settings, and closing

### Keyboard shortcuts

| Shortcut | Action |
|----------|--------|
| `Alt+Shift+P` | Reopen or toggle the profile picker |
| `Ctrl/Cmd+N` | Create a new profile (while the picker is open) |
| `Ctrl/Cmd+,` | Open Settings (while the picker is open) |
| `Esc` | Close the create-profile dialog, go back from Settings, or close the picker |

## Important limitation

Sine mods run **inside** Zen Browser. The picker therefore appears **after Zen has started** — it is not a cold-start launcher and cannot replace Zen's own startup before a window exists.

When you choose another profile, the mod spawns a new Zen process with `-P <canonicalName>`. On macOS it runs the executable directly by default, or uses `/usr/bin/open -na <Zen.app> --args -P <canonicalName>` when the launch mode is set to `open`. The newly launched process is not shown the picker again: the launch sets the `ZEN_PROFILE_PICKER_SUPPRESS=1` environment variable and writes a short-lived `launch-token.json` keyed by profile ID, which the new instance consumes at startup. You can also restrict the picker to a single launcher profile with the `launcher-profile` preference.

## Requirements

- [Zen Browser](https://zen-browser.app/)
- [Sine](https://github.com/CosmoCreeper/Sine), installed into Zen

## Installation

Install Zen Profile through Sine:

1. Install and enable [Sine](https://github.com/CosmoCreeper/Sine) in Zen Browser.
2. Open Sine's mod marketplace and install **Zen Profile**, or add the custom GitHub repository URL:

   ```
   FionnT/Zen-profile
   ```

3. For mods installed from a custom URL, Sine requires `sine.allow-unsafe-js = true` in `about:config` (or the equivalent option in Sine settings) before it will run JavaScript. Store mods run JavaScript without that preference.

> **Trust note:** Zen Profile runs privileged chrome JavaScript inside Zen and has full browser-level access (filesystem, preferences, process spawning, profile service). Review the source before enabling it, especially when installing from a custom URL.

## Migrating from the desktop app

Zen Profile reuses the old Tauri app's data directory, so existing custom names, avatars, and theme carry over automatically:

| Platform | Data directory |
|----------|----------------|
| macOS | `~/Library/Application Support/zen-profile` |
| Windows | `%APPDATA%\zen-profile` |
| Linux | `${XDG_CONFIG_HOME:-~/.config}/zen-profile` |

The mod reads and writes the same `settings.json` (including the legacy flat formats), `avatars/` folder, and `app_config.json` (used once to migrate the theme if the theme preference has not been set). If a profile has no avatar mapping in `settings.json`, it also falls back to the legacy `<profile-folder>.<ext>` file in `avatars/`. Old launch-at-login behavior is dropped; the mod does not register itself to start with the OS.

## Preferences

These preferences are declared in `preferences.json` and appear in Sine's settings UI:

| Preference | Type | Default | Description |
|------------|------|---------|-------------|
| `sine.zen-profile.picker.enabled` | checkbox | `true` | Show the profile picker on startup |
| `sine.zen-profile.close-window-after-launch` | checkbox | `true` | Close the current window after launching another profile |
| `sine.zen-profile.theme` | dropdown | `system` | Picker theme: `system`, `dark`, or `light` |
| `sine.zen-profile.launch.mode` | dropdown | `direct` | macOS launch method: `direct` (executable) or `open` (`open -na`) |
| `sine.zen-profile.launch.extra-args` | string | *(empty)* | Extra arguments appended to the launch command (shell-style quoting supported) |
| `sine.zen-profile.zen.path` | string | *(empty)* | Custom Zen executable path; empty uses the running Zen executable |
| `sine.zen-profile.launcher-profile` | string | *(empty)* | Optional canonical profile name or profile ID; when set, the picker only appears in that profile |

## How it works

Zen Profile is a set of classic Sine `.uc.js` scripts that share a single `window.ZenProfile` namespace and are listed in `theme.json` with a `loadOrder`:

- **Core** (`src/core/`) — pure, Node-testable modules for paths, validation, `profiles.ini` parsing, settings store, legacy app config migration, profile model merging, launch argument building, and theme resolution.
- **Platform** (`src/chrome/platform.uc.js`) — the only file that touches privileged browser APIs, including `nsIToolkitProfileService`, `Subprocess`, `IOUtils`, `PathUtils`, `nsIFilePicker`, and `Services.prefs`.
- **Services** (`src/services/`) — profiles, settings, avatars, file picker, and launcher. Profiles are listed and created through `nsIToolkitProfileService`; `profiles.ini` is never edited by hand.
- **UI** (`src/ui/`) — the `#zen-profile-overlay` overlay, profile cards, picker view, create-profile modal, and settings view.
- **Controller and bootstrap** (`src/controller.uc.js`, `src/bootstrap.uc.js`) — the controller wires views to services and handles shortcuts; the bootstrap waits for Zen startup, claims a one-shot per-process startup slot, checks preferences, the launcher profile, and suppression, then opens the picker.

`style.css` contains all overlay styles, scoped under `#zen-profile-overlay` so Zen's own chrome is untouched. The mod also unhides and populates Zen's built-in `#profiles-menu` (normally disabled by `browser.profiles.enabled=false`) with the profile list and actions.

Launching a profile from the Profiles menu opens it without closing the current window, so you can keep multiple profile windows open side by side. Each running profile is a separate Zen process, so macOS shows one Dock tile per open profile.

## Development

The repository requires Node.js 20+ for checks and tests; the mod itself runs inside Zen.

```bash
npm test            # run the Node test suite (test/)
npm run validate    # validate theme.json, preferences.json, assets, versions
npm run check-syntax # node --check over src/, scripts/, test/
npm run check       # validate + syntax + tests
npm run bump -- x.y.z # bump version in theme.json, package.json, controller VERSION
```

### Repository layout

```
assets/            store icon and screenshot
scripts/           validate.js, check-syntax.js, bump.js
src/core/          pure logic modules
src/chrome/        privileged platform wrapper
src/services/      profile, settings, avatar, file picker, launcher services
src/ui/            overlay, cards, picker, modal, settings views, icons
src/controller.uc.js
src/bootstrap.uc.js
style.css          overlay stylesheet
theme.json         Sine mod manifest
preferences.json   Sine preference definitions
test/              Node tests for core, services, and controller/bootstrap
```

Tests cover the core modules, services, controller/bootstrap wiring, and manifest validation against fake browser APIs; UI is exercised in Zen.

## Known limitations and troubleshooting

- **Picker does not appear:** confirm `sine.zen-profile.picker.enabled` is `true`, that `sine.zen-profile.launcher-profile` is empty or matches the current profile, and that the picker was not suppressed. A stale `launch-token.json` (60-second lifetime) or a `ZEN_PROFILE_PICKER_SUPPRESS=1` environment variable also suppresses it. For custom-URL installs, verify `sine.allow-unsafe-js = true` in `about:config` and that the mod is enabled in Sine.
- **“Zen's profile list changed on disk” when creating a profile:** Zen detected an external change to its profile list. Restart Zen and try again.
- **Picker only appears once per Zen process:** sibling restored windows do not reopen it; use `Alt+Shift+P` to reopen it anytime.
- **Launch method on macOS:** `direct` runs the executable with `-P <name>`; if that fails (for example with a custom install or bundle quirks), switch `sine.zen-profile.launch.mode` to `open`. You can also point `sine.zen-profile.zen.path` at the Zen executable.
- **Profile already open:** launching a profile that is already running is handed off to Zen's existing instance rather than starting a second copy.
- **No cold-start launch:** the mod cannot show a picker before Zen starts, and it does not use Sine native messaging or any external helper.
- **Uninstall/disable:** remove or disable the mod from Sine. Its settings remain in the data directory listed above until deleted manually.

## Credits and license

Zen Profile is based on the original [Zen Profile](https://github.com/dhanushonchain/Zen-profile) by Dhanush ([@dhanushonchain](https://github.com/dhanushonchain)). This Sine mod fork is maintained by FionnT at [FionnT/Zen-profile](https://github.com/FionnT/Zen-profile).

Licensed under the MIT License. See [LICENSE](LICENSE) — Copyright (c) 2026 Dhanush (@dhanushonchain).
