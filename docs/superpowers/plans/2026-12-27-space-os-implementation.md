# SpaceOS Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and package **SpaceOS** (`dev.spaceos.computer`), a signed, sideloadable `arm64-v8a` Android APK tuned for the **Xiaomi Pad 7** (Snapdragon 7+ Gen 3, 11.2" 3:2 `3200×2136` 144 Hz, 8 GB / 128 GB UFS 3.1, Android 15 / HyperOS 2) delivering an isolated, macOS-style personal computer ready to run `aryanspaceconnect/Project-Zero` (*Hux / hatcherhux*).

**Architecture:** A minimal-permission Kotlin Android host (`SpaceEngineService` foreground service + `MainActivity` loading a bundled React/Vite macOS desktop shell via `WebViewAssetLoader`) communicates over an authenticated `127.0.0.1` Ktor CIO daemon (`SpaceBridgeDaemon`) with a jailed rootfs inside `filesDir/spaceos_root`, a native JNI `libspacepty.so` PTY wrapper, and `libproot.so`/`libbusybox.so` executed from `nativeLibraryDir`. Untrusted web browsing runs in a separate `:browser` process (`BrowserActivity`) with its own `WebView` data directory and a loopback port firewall.

**Tech Stack:** Kotlin, Gradle (Kotlin DSL), Android SDK 35 (`minSdk 28`, `arm64-v8a`), Android NDK r27 + CMake (16 KB page alignment), Ktor Server CIO + WebSockets + `kotlinx.serialization`, React 19 + TypeScript + Vite + Vitest, `xterm.js`, CodeMirror 6, `proot`, `busybox`, Ubuntu 24.04 LTS ARM64 rootfs, Node.js 22 + `sqlite3` (optional PostgreSQL 16 + `code-server`).

**Spec:** [zero-os-design.md](file:///home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/80d3336a-ae5b-4f39-9542-de5aca5d95e7/zero-os-design.md)

## Global Constraints

- Target device: Xiaomi Pad 7 (Android 15 / HyperOS 2, 3:2 `3200×2136` 144 Hz, 8 GB RAM / 128 GB UFS 3.1). Default UI scale `110%`, plus HyperOS 2 Stability Card in Settings (*Battery → No restrictions*, *Autostart*, *Lock in Recents*, Android 15 Developer Options → *Disable child process restrictions*).
- Package ID: `dev.spaceos.computer`, ABI: `arm64-v8a` only, `minSdk 28`, `compileSdk 35`, `targetSdk 35`.
- Native execution compliance: `android:extractNativeLibs="true"` (`packaging.jniLibs.useLegacyPackaging = true`), native libraries linked with `-Wl,-z,max-page-size=16384`.
- Allowed manifest permissions ONLY: `INTERNET`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_SPECIAL_USE`, `POST_NOTIFICATIONS`, `WAKE_LOCK`. Zero storage, media, contacts, camera, mic, or location permissions.
- All OS state lives strictly inside `Context.getFilesDir()/spaceos_root`. Zero `proot` bind-mounts to `/sdcard`, `/storage`, `/mnt`, `/data`, or Android app dirs.
- Loopback daemon binds strictly to `127.0.0.1:0` with a 256-bit random per-launch token, strict `Host` check, and strict `Origin` check (never CORS `*`).
- Default `Project-Zero` DB mode: `HUX_DB_ENGINE=sqlite` (`HUX_SQLITE_PATH=/home/space/Projects/Project-Zero/data/storage/hux.db`). Optional PostgreSQL 16 pack uses Unix domain socket or mandatory random 256-bit `scram-sha-256` password (never `trust`).
- Browser runs in separate process `:browser` (`WebView.setDataDirectorySuffix("spaceos_browser")`) as fullscreen `BrowserActivity` with loopback port fence.
- Persistent signing keystore stored outside git (`android/keystore/spaceos-release.jks`, gitignored).
- Never edit `aryanspaceconnect/Project-Zero`; keep ARM64 build recipe in SpaceOS's `zero-app.json` (and honestly surface the `bwrap` `CLONE_NEWUSER` limitation for unrooted Android — never silently bypass `bwrap` security).
- Project directory: `/home/antigravity/space-os/` (local git repository).

## Review Focus

1. **Path traversal, URL-encoded traversal & symlink escape** (`../`, `%2e%2e%2f`, symlink to `/sdcard`, Zip-Slip entry `../../evil`) in Finder FS API and Backup Restore → reject with `400`/`403`, never touch host paths. (Tasks 2 & 3.)
2. **Loopback / DNS-rebinding attacks** (Browser fetching `127.0.0.1:<daemonPort>`, `[::1]:<daemonPort>`, `0.0.0.0:5432`, decimal IP `2130706433`, forged `Host: evil.com`) → blocked by `LoopbackFirewall` and rejected by `RequestSecurity`. (Tasks 2 & 6.)
3. **Tampered or truncated rootfs download** (bad SHA-256 or broken `.tar.gz`) → hash verified *before* extracting; temp file removed; existing rootfs untouched. (Task 5.)
4. **Live DB backup corruption or accidental `trust` auth** (`pg_hba.conf` never contains `trust`; Backup runs `pg_dumpall` when PG active and SQLite `.backup` / safe snapshot when SQLite active, never tarring raw live cluster files). (Tasks 3 & 5.)
5. **Viewport shrink / IME / rotation trapping window titlebar off-screen** → dragging/resizing/restoring clamps titlebar within visible bounds. (Task 7.)

---

## Tasks

### Task 1: Project Scaffold, Persistent Keystore, Minimal Manifest & Native `libspacepty.so`
- **Files:** `.gitignore`, `android/{settings,build}.gradle.kts`, `android/gradle.properties`, `android/app/build.gradle.kts`, `android/app/src/main/AndroidManifest.xml`, `android/app/src/main/cpp/{CMakeLists.txt,zeropty.c}` (`libspacepty.so`), `android/app/src/main/java/dev/spaceos/computer/native/SpacePty.kt`, `android/scripts/ensure-keystore.sh`, test `ManifestPolicyTest.kt`.
- **Steps:**
  - [ ] Install NDK `27.2.12479018` & CMake `3.22.1` via `sdkmanager`.
  - [ ] Init git repo `/home/antigravity/space-os/`, copy plan, write Gradle scaffold (`compileSdk/targetSdk 35`, `minSdk 28`, `arm64-v8a`, `useLegacyPackaging = true`, `-Wl,-z,max-page-size=16384`).
  - [ ] Write failing `ManifestPolicyTest.kt` (allowlist of 5 permissions, `extractNativeLibs="true"`, `allowBackup="false"`, `:browser` isolated process, `specialUse` foreground service).
  - [ ] Implement `AndroidManifest.xml`, `zeropty.c`, `CMakeLists.txt`, `SpacePty.kt`, `ensure-keystore.sh`.
  - [ ] Run `gradle testDebugUnitTest assembleDebug` + `readelf -l` 16 KB alignment check → PASS.
  - [ ] Commit.

### Task 2: `SandboxPaths`, `RequestSecurity` & `SpaceBridgeDaemon` Core
- **Files:** `daemon/SandboxPaths.kt`, `daemon/RequestSecurity.kt`, `daemon/SpaceBridgeDaemon.kt`, tests `SandboxPathsTest.kt`, `RequestSecurityTest.kt`.
- **Steps:**
  - [ ] Write failing tests covering traversal, `%2e%2e%2f`, symlink escape, Zip-Slip archive entry checks, constant-time token check, `Host` DNS-rebinding rejection, `Origin` check.
  - [ ] Implement Ktor CIO server bound to `127.0.0.1:0` with `/api/health` and global auth guard.
  - [ ] Run unit tests → PASS, commit.

### Task 3: `FsService`, `TelemetryService` & Consistent `BackupService`
- **Files:** `daemon/FsService.kt`, `daemon/TelemetryService.kt`, `daemon/BackupService.kt`, mount routes in `SpaceBridgeDaemon.kt`, tests `FsServiceTest.kt`, `BackupServiceTest.kt`.
- **Steps:**
  - [ ] Write failing tests for FS CRUD, trash, size cap (`413`), Zip-Slip rejection, SQLite safe snapshot & `pg_dumpall` hook ordering, archive escape rejection.
  - [ ] Implement services + routes (`commons-compress` tar.gz + zip).
  - [ ] Run unit tests → PASS, commit.

### Task 4: `RuntimeLauncher` (`proot`), `PtyManager` WS & `ServiceSupervisor` (`Project-Zero` recipe)
- **Files:** `daemon/RuntimeLauncher.kt`, `daemon/PtyManager.kt`, `daemon/ServiceSupervisor.kt`, `assets/zero-app.json` (real `Project-Zero` ARM64 recipe: `rm -f package-lock.json && npm install --include=optional`, `npm run build`, `node dist/server.cjs`, `PORT=3000`, `GET /api/health`, `HUX_DB_ENGINE=sqlite`, `bwrap` check flag), tests `RuntimeLauncherTest.kt`, `ServiceSupervisorTest.kt`.
- **Steps:**
  - [ ] Write failing tests asserting zero `/sdcard`/`/storage`/`/mnt`/`/data/media` binds in `proot` args, `busybox` fallback, 2,000-line ring buffer cap, `.env` mode `0600`, `zero-app.json` parsing.
  - [ ] Implement classes + mount `/ws/terminal`, `/api/services/*`, `/api/env/*`.
  - [ ] Run unit tests → PASS, commit.

### Task 5: `BootstrapManager`, Pack Scripts, `SpaceEngineService` & `MainActivity`
- **Files:** `daemon/BootstrapManager.kt`, `assets/scripts/{install-dev,install-node22,install-postgres16,install-codeserver,install-qemu}.sh` (`install-node22.sh` also installs `sqlite3` + `bash` + `curl` + `git` + `procps` + `ca-certificates`; `install-qemu.sh` installs `qemu-system-aarch64` + `qemu-utils` + Alpine Linux ARM64 VM image builder for real separate-kernel Linux VMs), `SpaceEngineService.kt`, `MainActivity.kt`, test `BootstrapManagerTest.kt`.
- **Steps:**
  - [ ] Write failing tests for SHA-256 mismatch rejection (temp deleted, rootfs untouched), `scram-sha-256` random PG password (no `trust` anywhere), extraction path safety.
  - [ ] Implement `BootstrapManager`, idempotent pack scripts, `SpaceEngineService`, and `MainActivity` (`WebViewAssetLoader`, `allowFileAccess = false`, origin-locked `SpaceOsBridge`, SAF pickers, clipboard toggle).
  - [ ] Run tests + `assembleDebug` → PASS, commit.

### Task 6: Isolated `:browser` Process (`BrowserActivity`) & `LoopbackFirewall`
- **Files:** `browser/LoopbackFirewall.kt`, `BrowserActivity.kt`, test `LoopbackFirewallTest.kt`.
- **Steps:**
  - [ ] Write failing tests blocking daemon port, `5432`, `[::1]`, `0.0.0.0`, decimal IP `2130706433`, `file://`, `content://`; allowing `https://` and registered preview port `http://127.0.0.1:3000`.
  - [ ] Implement `LoopbackFirewall` (`InetAddress` normalization) and `BrowserActivity` (`:browser`, `setDataDirectorySuffix("spaceos_browser")`, downloads to `/home/space/Downloads`).
  - [ ] Run tests → PASS, commit.

### Task 7: macOS-Style Desktop Shell UI (`desktop-ui/` Core + Window Manager)
- **Files:** `desktop-ui/` scaffold, `theme.css`, `api/client.ts`, `state/{windowStore,osStore}.ts`, components (`MenuBar`, `Dock`, `WindowFrame`, `Spotlight`, `ControlCenter`, `SetupAssistant`, `LockScreen`), test `windowStore.test.ts`.
- **Steps:**
  - [ ] Scaffold Vite + React 19 + TS + Vitest + `lucide-react`.
  - [ ] Write failing `windowStore.test.ts` (focus, minimize/restore, snap rects, `clampAllToViewport(800, 420)` titlebar clamping).
  - [ ] Implement frosted-glass Sequoia/Sonoma UI (default `110%` scale for Pad 7 3:2 3.2K, Dark/Light themes, 144 Hz-smooth transforms).
  - [ ] Run `npx tsc --noEmit && npx vitest run && npm run build` → PASS, commit.

### Task 8: Built-in Apps (Finder, Terminal, Editor, VM Manager, App Hub / Project Zero, Activity Monitor, Settings)
- **Files:** `apps/{FinderApp,TerminalApp,EditorApp,VmManagerApp,ProjectZeroApp,ActivityMonitorApp,SettingsApp}.tsx`, `api/__tests__/client.test.ts`.
- **Steps:**
  - [ ] Install `xterm`, `@xterm/addon-fit`, CodeMirror 6 packages.
  - [ ] Write failing `client.test.ts` (auth header, error handling, WS token URL).
  - [ ] Implement all 7 apps — including `VmManagerApp` (QEMU `qcow2` micro-VM creator/launcher with RAM/CPU sliders, port forwarding, console button, honest TCG vs KVM badge), `ProjectZeroApp` (generic App Hub + `zero-app.json` Project Zero preset, SQLite/Postgres toggle, `.env` editor, live logs, `bwrap`/VM guidance, Open Web UI `:3000`), and `SettingsApp` with **HyperOS 2 Stability Card** & all 5 Software Packs (**Dev Essentials**, **Node 22 + sqlite3**, **PostgreSQL 16**, **VS Code**, **Virtual Machines (QEMU)**).
  - [ ] Run `npx tsc --noEmit && npx vitest run && npm run build` (output synced to `android/app/src/main/assets/desktop/`) → PASS, commit.

### Task 9: Bundle ARM64 `proot`/`busybox`, Verify Signed Release APK & Deliver
- **Files:** `android/app/src/main/jniLibs/arm64-v8a/{libproot.so,libproot_loader.so,libbusybox.so}`, `android/scripts/verify-apk.sh`.
- **Steps:**
  - [ ] Fetch/compile & SHA-256-verify `arm64-v8a` `libproot.so`, `libproot_loader.so`, `libbusybox.so` (16 KB aligned).
  - [ ] Generate/reuse persistent keystore via `android/scripts/ensure-keystore.sh`.
  - [ ] Run full suite: `desktop-ui` (`tsc`, `vitest`, `build`) + `android` (`testDebugUnitTest`, `assembleRelease`).
  - [ ] Run `verify-apk.sh` (`arm64-v8a` only, 16 KB `LOAD` alignment, ONLY 5 allowed permissions, bundled `assets/desktop/index.html` + `assets/zero-app.json`, `apksigner verify`).
  - [ ] Stage deliverable `SpaceOS-arm64-release.apk` + Xiaomi Pad 7 HyperOS 2 sideload & update guide.
  - [ ] Commit.
