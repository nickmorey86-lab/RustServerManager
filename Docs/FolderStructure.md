# Rust Server Manager - Folder Structure

The project contains an Electron/React/Vite frontend, an ASP.NET Core backend,
documentation, SteamCMD resources, and repository workflow metadata.

```text
RustServerManager/
|-- .github/
|   `-- upgrades/
|       `-- scenarios/
|           `-- dotnet-version-upgrade/
|               |-- assessment/
|               |-- assessment.csv
|               |-- assessment.json
|               |-- assessment.md
|               |-- dependencies-health.json
|               |-- extender-properties.json
|               |-- plan.md
|               |-- scenario.json
|               `-- scenario-instructions.md
|-- Docs/
|   |-- Architecture.md
|   |-- BugFixLog.md
|   |-- Changelog.md
|   |-- Cleanup.md
|   |-- DesignPrinciples.md
|   |-- FolderStructure.md
|   |-- FutureIdeas.md
|   |-- GITcommands.md
|   |-- GlobalButtonAudit.css
|   |-- PersistenceMap.md
|   |-- SETTINGS_ISSUES.md
|   |-- SprintBoard.md
|   |-- Temp.md
|   `-- localButtonAudit.css
|-- Frontend/
|   |-- Backups/
|   |   `-- chatSettings.tsx.backup
|   |-- public/
|   |   |-- fonts/
|   |   |   |-- inter.ttf
|   |   |   |-- montserrat.ttf
|   |   |   |-- orbitron.ttf
|   |   |   `-- rust.ttf
|   |   |-- icons/
|   |   |   |-- midnight/
|   |   |   |-- rust/
|   |   |   `-- slate/
|   |   |-- images/
|   |   |   |-- midnight-logo.png
|   |   |   |-- rust-logo.png
|   |   |   `-- slate-logo.png
|   |   `-- vite.svg
|   |-- src/
|   |   |-- app.tsx
|   |   |-- global.d.ts
|   |   |-- main.tsx
|   |   |-- types.d.ts
|   |   |-- vite-env.d.ts
|   |   |-- assets/
|   |   |   `-- react.svg
|   |   |-- components/
|   |   |   |-- adminWhitelistModal/
|   |   |   |   |-- adminWhitelistModal.css
|   |   |   |   `-- adminWhitelistModal.tsx
|   |   |   |-- notificationsModal/
|   |   |   |   |-- errorModal.tsx
|   |   |   |   |-- notificationsModal.css
|   |   |   `-- saveModal.tsx
|   |   |   `-- sidebar/
|   |   |       |-- sidebar.css
|   |   |       `-- sidebar.tsx
|   |   |-- contexts/
|   |   |-- pages/
|   |   |   |-- carbonmod/
|   |   |   |   |-- carbon.css
|   |   |   |   `-- carbon.tsx
|   |   |   |-- console/
|   |   |   |   |-- console.css
|   |   |   |   `-- console.tsx
|   |   |   |-- dashboard/
|   |   |   |   |-- dashboard.css
|   |   |   |   `-- dashboard.tsx
|   |   |   |-- oxideinstaller/
|   |   |   |   |-- oxideinstaller.css
|   |   |   |   `-- oxideinstaller.tsx
|   |   |   |-- playeradmin/
|   |   |   |   |-- players.css
|   |   |   |   `-- players.tsx
|   |   |   |-- pluginmanager/
|   |   |   |   |-- pluginManager.css
|   |   |   |   `-- pluginManager.tsx
|   |   |   |-- serverinfo/
|   |   |   |   |-- serverDetails/
|   |   |   |   |   |-- serverdetails.css
|   |   |   |   |   `-- serverDetails.tsx
|   |   |   |   `-- serverList/
|   |   |   |       |-- modals/
|   |   |   |       |   |-- addServerModal.tsx
|   |   |   |       |   |-- deleteServerModal.tsx
|   |   |   |       |   `-- modal.css
|   |   |   |       |-- serverlist.css
|   |   |   |       `-- serverList.tsx
|   |   |   |-- serverinstaller/
|   |   |   |   |-- serverInstaller.css
|   |   |   |   `-- serverInstaller.tsx
|   |   |   `-- settings/
|   |   |       |-- settings.css
|   |   |       |-- settings.tsx
|   |   |       `-- settingsTabs/
|   |   |           |-- settingsTabs.css
|   |   |           |-- settingsTabs.tsx
|   |   |           |-- adminWhitelist/
|   |   |           |   |-- adminWhitelist.css
|   |   |           |   `-- adminWhitelist.tsx
|   |   |           |-- general/
|   |   |           |   |-- generalSettings.css
|   |   |           |   |-- generalSettings.tsx
|   |   |           |   `-- bulkSettings/
|   |   |           |       |-- bulkSettings.css
|   |   |           |       |-- bulkSettings.tsx
|   |   |           |       `-- generalSubPages/
|   |   |           |           |-- antiCheatSettings/
|   |   |           |           |-- apiServices/
|   |   |           |           |-- chatRules/
|   |   |           |           |   `-- antiChatSpamRules/
|   |   |           |           |-- languageFilter/
|   |   |           |           `-- otherStuff/
|   |   |           |-- serverMessages/
|   |   |           |   |-- serverMessages.css
|   |   |           |   `-- serverMessages.tsx
|   |   |           `-- themes/
|   |   |               |-- themeBuilder/
|   |   |               |-- midnight/
|   |   |               |-- rust/
|   |   |               |-- slate/
|   |   |               |-- themeCard.css
|   |   |               |-- themeCard.tsx
|   |   |               |-- themeContext.tsx
|   |   |               |-- themes.css
|   |   |               |-- themes.tsx
|   |   |               |-- themeStorage.ts
|   |   |               `-- themeTypes.ts
|   |   |-- styles/
|   |   |   |-- app.css
|   |   |   |-- index.css
|   |   |   `-- core/
|   |   |       |-- animations.css
|   |   |       |-- buttons.css
|   |   |       |-- containers.css
|   |   |       |-- effects.css
|   |   |       |-- forms.css
|   |   |       |-- layout.css
|   |   |       |-- navigationBars.css
|   |   |       |-- notifications.css
|   |   |       |-- scrollbars.css
|   |   |       |-- tabs.css
|   |   |       `-- wrappers.css
|   |   `-- utils/
|   |       |-- adminWhitelistAPI.ts
|   |       |-- antiCheatSettingsAPI.ts
|   |       |-- apiServicesAPI.ts
|   |       |-- apiServicesBrowseAPI.ts
|   |       |-- languageFilterAPI.ts
|   |       |-- otherStuffAPI.ts
|   |       |-- rulesAPI.ts
|   |       |-- safeHex.ts
|   |       `-- serverMessagesAPI.ts
|   |-- dist/
|   |-- dist-electron/
|   |   `-- app-data/
|   |-- electron.ts
|   |-- esbuild.electron.cjs
|   |-- eslint.config.js
|   |-- index.html
|   |-- package.json
|   |-- package-lock.json
|   |-- preload.ts
|   |-- README.md
|   |-- tsconfig.app.json
|   |-- tsconfig.base.json
|   |-- tsconfig.electron.json
|   |-- tsconfig.json
|   |-- tsconfig.node.json
|   `-- vite.config.ts
|-- ServerBackend/
|   |-- Properties/
|   |   `-- launchSettings.json
|   |-- appsettings.Development.json
|   |-- appsettings.json
|   |-- Program.cs
|   |-- ServerBackend.csproj
|   |-- ServerBackend.csproj.lscache
|   `-- ServerBackend.http
|-- steamcmd/
|   `-- steamcmd.exe
|-- RustServerManager.sln
|-- steamcmd.zip
`-- Frontend/dist/ and dist-electron/ are generated build output
```

## Directory Overview

### Frontend

The frontend is an Electron application built with React and Vite. Source code is
under `Frontend/src`, with pages grouped by feature, shared components under
`components`, reusable API calls under `utils`, and core CSS under
`src/styles/core`. Electron entry points and build configuration remain at the
frontend root. Static fonts, icons, and images are in `Frontend/public`.

`Frontend/dist-electron` contains generated Electron bundles and runtime app
data. `Frontend/dist` contains generated Vite output. `Frontend/node_modules`,
backend `bin`, and backend `obj` are dependency/build folders and are not listed
in detail here.

### ServerBackend

The backend is an ASP.NET Core project. `Program.cs` is the application entry
point, `ServerBackend.csproj` defines the project, `appsettings*.json` contains
configuration, and `Properties/launchSettings.json` defines local launch profiles.

### Docs

The `Docs` directory contains architecture, design, changelog, cleanup,
maintenance, settings, persistence, and sprint documentation.

### Supporting Resources

`RustServerManager.sln` connects the solution. `steamcmd/` contains the SteamCMD
executable, and `steamcmd.zip` is the source archive. `.github/upgrades/` contains
modernisation workflow metadata and assessment artifacts.
