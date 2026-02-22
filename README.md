# Screen Recorder (Electron + TypeScript)

An Electron desktop app that lets users record a selected screen/window and optionally record webcam at the same time.  
Each recording session is saved in its own UUID-based folder, with screen and webcam stored as separate files.

## Overview

This project builds a real-world style desktop recorder with the following capabilities:

- View available screens and windows.
- Select one source to record.
- Optionally enable webcam recording.
- Start/stop recording from a simple UI.
- Save recordings per session into a unique UUID folder.
- Store `screen.webm` and `webcam.webm` as separate files (not merged).

## Project Goals

- Build a clean and functional UI in Electron (no Figma dependency).
- Support cross-platform desktop workflow through Electron.
- Allow source preview and source selection.
- Allow webcam toggle on/off.
- Record screen and webcam independently.
- Save output into `videos/<uuid>` style session folders with:
  - `screen.webm`
  - `webcam.webm` (if webcam is enabled)

## How This Repo Uses the 4 Key Files

- `index.html`
  - Contains the complete UI layout, styling, source grid, controls, recording bar, and completion section.
  - Loads renderer logic via `<script type="module" src="/src/renderer.ts"></script>`.

- `src/main.ts`
  - Electron main process entry.
  - Creates the BrowserWindow and loads renderer content.
  - Exposes IPC handlers for:
    - source discovery (`get-sources`)
    - session folder creation (`start-recording`)
    - recording persistence (`save-recording`)
    - folder open (`open-folder`)
  - Saves files under Electron `userData/videos/<uuid>/...`.

- `src/preload.ts`
  - Secure bridge between renderer and main process.
  - Uses `contextBridge` + `ipcRenderer` to expose safe APIs on `window.electronAPI`.

- `src/renderer.ts`
  - Frontend app logic.
  - Loads sources, handles source selection, webcam toggle, recording lifecycle, timer, completion state, and open-folder action.
  - Uses `MediaRecorder` to capture and buffer:
    - selected screen/window stream
    - webcam stream (optional)
  - Sends final ArrayBuffers to main process for saving.

## Recording Output Structure

Each recording creates a UUID session folder:

```text
videos/
|-- 4a12ffac-b243-4fa3-8c9f-1123dfeaa342/
|   |-- screen.webm
|   `-- webcam.webm
`-- ...
```

In this implementation, `videos/` is created under Electron's `app.getPath('userData')` directory.

## Setup

### Prerequisites

- Node.js 18+ recommended
- npm 9+ recommended

### Install

```bash
npm install
```

### Run (Development)

```bash
npm start
```

### Lint

```bash
npm run lint
```

### Package

```bash
npm run package
```

### Build Installers

```bash
npm run make
```

## Usage Flow

1. Open the app.
2. Click a source card (screen/window) to select it.
3. Optionally enable webcam.
4. Click `Start Recording`.
5. Click `Stop & Save`.
6. Use `Open My Recordings Folder` to open the saved session directory.

## Implemented Stretch Behaviors

- Recording complete section is shown after stop.
- Button to open the current session folder.
- Live recording timer in the UI.

## Known Limitations / Edge Cases

- Screen capture currently requests `audio: false`; system audio is not recorded.
- Webcam permissions may be denied by OS/browser policy; app falls back to screen-only recording and shows an alert.
- If the app is force-closed mid-recording, partial chunks may not be finalized into files.
- Output format is `webm` only in the current version.
- Screen and webcam are stored separately; no merged final video is generated.

## Deliverables Checklist

- Full working source code in repository.
- README with setup and run instructions (`npm install`, `npm start`).
- Notes on limitations/edge cases (above).
- Optional: add a demo recording/GIF to this README showing end-to-end flow.

