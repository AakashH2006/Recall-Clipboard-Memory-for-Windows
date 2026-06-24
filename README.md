# Recall — Clipboard Memory for Windows

A lightweight desktop app that lives in your system tray and remembers everything you copy — from any app. Items auto-delete after 24 hours unless you save them to the Vault.

---

## Requirements

- Windows 10 or 11
- [Node.js](https://nodejs.org/) v18 or newer

---

## First-Time Setup

Do this once only.

```
1. Download and unzip recall-app anywhere (e.g. C:\Users\YourName\recall-app)
2. Open a terminal inside that folder
3. Run: npm install
4. Follow the Electron binary steps below
```

### Installing the Electron binary (required)

npm cannot auto-download the Electron binary on most machines, so do it manually:

1. Download this file in your browser (~90MB):
   https://github.com/electron/electron/releases/download/v28.3.3/electron-v28.3.3-win32-x64.zip

2. Extract the zip. Copy all the files inside into:
   recall-app\node_modules\electron\dist\
   (electron.exe should end up at node_modules\electron\dist\electron.exe)

3. Run this in your terminal to register the path:
   node -e "require('fs').writeFileSync('node_modules/electron/path.txt', 'electron.exe')"

---

## Launching Recall

### With terminal (for testing)
```
npm start
```

### Without terminal (normal use)
Double-click `start.vbs` in the recall-app folder.
Recall starts silently in the background with no window.

### Auto-start with Windows
1. Press Win+R, type shell:startup, press Enter
2. Right-click inside the folder → New → Shortcut
3. Point the shortcut to: C:\Users\YourName\recall-app\start.vbs
4. Recall will now launch automatically on every login

---

## How to Use

**Opening the app**
- Click the purple clipboard icon in the system tray (bottom-right, near the clock)
- Or press Ctrl+Shift+V from anywhere

**Copying**
- Copy text normally in any app (Ctrl+C)
- It appears in Recall's Recent tab instantly
- Works with: browsers, VS Code, terminals, Notepad, File Explorer, anything

**Recent tab**
- Shows everything copied in the last 24 hours
- Each item has a progress bar showing time remaining
- Hover an item to see Copy / Save / Delete buttons
- Click an item to open a full preview

**Vault tab**
- Items saved here never expire
- Pin items to keep them at the top
- Rename items to something memorable
- Export your entire Vault as a JSON backup

**Search**
- Type in the search bar to filter across Recent and Vault instantly

**Closing**
- The X button hides the window — Recall keeps running in the tray
- To fully quit: right-click the tray icon → Quit

---

## Features

| Feature | Details |
|---|---|
| Global clipboard monitor | Catches copies from every app on your system |
| 24h auto-expiry | Recent items delete themselves — no manual cleanup |
| Smart labels | Auto-detects Links, GitHub Repos, Code Snippets, plain text |
| Source tracking | Remembers which URL you copied from; click to reopen |
| Duplicate detection | Copying the same thing resets its 24h timer |
| Full preview | Click any item to read it in full; text is selectable |
| The Vault | Permanent storage for things you want to keep |
| Pin to top | Keep important Vault items surfaced |
| Rename | Give Vault items meaningful names |
| Search | Live search across Recent and Vault |
| Export | Download your Vault as a JSON file |
| Expiry warnings | Windows notification when an item has under 1 hour left |
| Inactivity nudges | Vault items unused for 7+ days prompt you to keep or delete |
| System tray | Always accessible, no taskbar clutter |
| Global hotkey | Ctrl+Shift+V opens Recall from anywhere |
| Fully offline | No accounts, no internet, no telemetry |

---

## Notifications

Recall sends two kinds of Windows notifications:

- **Expiry warning** — fires once when a Recent item has less than 1 hour left
- **Vault nudge** — fires when a Vault item hasn't been used in 7+ days

Both also appear as an in-app banner at the top of the popup.

---

## Data & Privacy

All data is stored locally in:
```
C:\Users\YourName\AppData\Roaming\recall\recall-data.json
```

Nothing ever leaves your machine. No network requests, no accounts, no telemetry.

To reset everything, delete that file.

---

## Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| Ctrl+Shift+V | Open / close Recall |
| Escape | Close the expanded preview |
| Enter | Confirm rename |

---

## Project Structure

```
recall-app/
├── start.vbs          Double-click to launch without a terminal
├── package.json
└── src/
    ├── main.js        Main process: tray, clipboard polling, notifications
    ├── preload.js     Secure bridge between main process and UI
    ├── popup.html     UI layout
    ├── popup.css      Styling
    ├── popup.js       UI logic: tabs, search, preview, vault actions
    └── icons/
        ├── icon.ico   App icon (multi-size)
        └── tray.png   System tray icon
```

---

## Troubleshooting

**Tray icon not visible**
Click the ^ arrow in the taskbar to see hidden tray icons. You can drag the Recall icon out to always show it.

**App closes when I close the terminal**
Use start.vbs to launch instead of npm start.

**Copies from some apps not appearing**
Apps that use custom clipboard handling (e.g. some password managers, RDP sessions) may not trigger standard clipboard events. The 800ms poll should catch most cases.

**To fully reinstall**
Delete the node_modules folder and run npm install again, then redo the Electron binary step.
