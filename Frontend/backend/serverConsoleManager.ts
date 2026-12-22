// Frontend/backend/serverConsoleManager.ts

import { BrowserWindow, ipcMain } from "electron";

import {
    executeServerCommand,
    sendServerChat,
    getRconStatus
} from "./serverRconManager";

// -------------------------------------------------------
// TYPES
// -------------------------------------------------------

export type ConsoleSource =
    | "stdout"
    | "stderr"
    | "rcon"
    | "system";

export interface ConsoleEntry {
    id: number;
    timestamp: string;
    source: ConsoleSource;
    message: string;
}

// -------------------------------------------------------
// CONSOLE HISTORY
// -------------------------------------------------------

const MAX_CONSOLE_ENTRIES = 5000;

const consoleHistory: ConsoleEntry[] = [];

let nextEntryId = 1;

// -------------------------------------------------------
// BROADCAST
// -------------------------------------------------------

function broadcastConsoleEntry(entry: ConsoleEntry): void {

    for (const window of BrowserWindow.getAllWindows()) {

        if (!window.isDestroyed()) {

            window.webContents.send(
                "serverconsole:output",
                entry
            );
        }
    }
}

// -------------------------------------------------------
// ADD CONSOLE ENTRY
// -------------------------------------------------------

export function addConsoleEntry(
    source: ConsoleSource,
    message: string
): void {

    if (!message) {
        return;
    }

    const entry: ConsoleEntry = {
        id: nextEntryId++,
        timestamp: new Date().toISOString(),
        source,
        message
    };

    consoleHistory.push(entry);

    if (consoleHistory.length > MAX_CONSOLE_ENTRIES) {
        consoleHistory.splice(
            0,
            consoleHistory.length - MAX_CONSOLE_ENTRIES
        );
    }

    broadcastConsoleEntry(entry);
}

// -------------------------------------------------------
// GET CONSOLE HISTORY
// -------------------------------------------------------

export function getConsoleHistory(): ConsoleEntry[] {

    return [...consoleHistory];
}

// -------------------------------------------------------
// CLEAR CONSOLE HISTORY
// -------------------------------------------------------

export function clearConsoleHistory(): void {

    consoleHistory.length = 0;

    for (const window of BrowserWindow.getAllWindows()) {

        if (!window.isDestroyed()) {

            window.webContents.send(
                "serverconsole:cleared"
            );
        }
    }
}

// -------------------------------------------------------
// ELECTRON IPC HANDLERS
// -------------------------------------------------------

export function registerServerConsoleHandlers(): void {

    ipcMain.handle(
        "serverconsole:history",
        () => getConsoleHistory()
    );

    ipcMain.handle(
        "serverconsole:clear",
        () => {
            clearConsoleHistory();
            return { success: true };
        }
    );

    ipcMain.handle(
        "serverconsole:execute",
        (_event, command: string) =>
            executeServerCommand(command)
    );

    ipcMain.handle(
        "serverconsole:chat",
        (_event, message: string) =>
            sendServerChat(message)
    );

    ipcMain.handle(
        "serverconsole:rconStatus",
        () => getRconStatus()
    );
}