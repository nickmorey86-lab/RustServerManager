// Frontend/backend/serverAdminManager.ts

import fs from "node:fs";
import path from "node:path";

import {
    getInstallationStatus
} from "./installationManager";

import {
    getServerLaunchConfig
} from "./serverConfigManager";

import {
    assertServerStoppedForFileEditing
} from "./serverProcessManager";

import { createHash } from "node:crypto";


// -------------------------------------------------------
// TYPES
// -------------------------------------------------------

export type AdminRole = "owner" | "moderator";

export interface ServerAdmin {
    id: string;
    steamID: string;
    username: string;
    role: AdminRole;
    reason: string;
}

export interface ServerAdminSettings {
    entries: ServerAdmin[];
    revision: string;
}

// -------------------------------------------------------
// FILE REVISION
// -------------------------------------------------------

function calculateRevision(content: string): string {

    return createHash("sha256")
        .update(content)
        .digest("hex");
}


function readUsersCfg(): string {

    const filePath = getUsersCfgPath();

    try {

        return fs.readFileSync(filePath, "utf8");

    } catch (error) {

        if (
            (error as NodeJS.ErrnoException).code === "ENOENT"
        ) {
            return "";
        }

        throw error;
    }
}

// -------------------------------------------------------
// RESOLVE USERS.CFG
// -------------------------------------------------------

export function getUsersCfgPath(): string {

    const installation = getInstallationStatus();

    if (
        !installation.configured ||
        !installation.rustInstalled
    ) {
        throw new Error(
            "Rust Dedicated Server must be installed before managing administrators."
        );
    }

    const config = getServerLaunchConfig();

    return path.join(
        installation.serverPath,
        "server",
        config.identity,
        "cfg",
        "users.cfg"
    );
}


// -------------------------------------------------------
// PARSE ADMINISTRATOR ENTRY
// -------------------------------------------------------

// -------------------------------------------------------
// PARSE ADMINISTRATOR ENTRY
// -------------------------------------------------------

function parseAdminLine(
    line: string
): ServerAdmin | null {

    const match = line.match(
        /^\s*(ownerid|moderatorid)\s+(\d{17})(?:\s+("[^"\r\n]*"|[^\s"]+))?(?:\s+("[^"\r\n]*"|[^\s"]+))?\s*$/i
    );

    if (!match) {
        return null;
    }

    const role: AdminRole =
        match[1].toLowerCase() === "ownerid"
            ? "owner"
            : "moderator";

    const unquote = (value?: string): string => {

        if (!value) {
            return "";
        }

        if (
            value.startsWith('"') &&
            value.endsWith('"')
        ) {
            return value.slice(1, -1);
        }

        return value;
    };

    const steamID = match[2];

    return {
        id: steamID,
        steamID,
        username: unquote(match[3]),
        role,
        reason: unquote(match[4])
    };
}

// -------------------------------------------------------
// CHECK USERS.CFG ADMIN ENTRIES
// -------------------------------------------------------

function assertValidAdminEntries(
    content: string
): void {

    const seen = new Set<string>();

    const lines = content.split(/\r?\n/);

    for (let index = 0; index < lines.length; index++) {

        const line = lines[index];
        const trimmed = line.trim();

        if (
            !trimmed ||
            trimmed.startsWith("#") ||
            trimmed.startsWith("//")
        ) {
            continue;
        }

        const isAdminEntry =
            /^(ownerid|moderatorid)(?:\s|$)/i.test(trimmed);

        if (!isAdminEntry) {
            continue;
        }

        const admin = parseAdminLine(line);

        if (!admin) {

            throw new Error(
                `Cannot safely interpret administrator entry ` +
                `on line ${index + 1} of users.cfg. ` +
                `Please correct the entry manually before saving.`
            );
        }

        if (seen.has(admin.steamID)) {

            throw new Error(
                `Duplicate administrator SteamID ` +
                `${admin.steamID} found in users.cfg. ` +
                `Please resolve the duplicate before saving.`
            );
        }

        seen.add(admin.steamID);
    }
}



// -------------------------------------------------------
// LOAD ADMINISTRATORS
// -------------------------------------------------------

export function loadServerAdmins():
    ServerAdminSettings {

    const content = readUsersCfg();

    assertValidAdminEntries(content);

    const entries: ServerAdmin[] = [];

    for (const line of content.split(/\r?\n/)) {

        const trimmed = line.trim();

        if (!trimmed || trimmed.startsWith("#")) {
            continue;
        }

        const admin = parseAdminLine(line);

        if (admin) {
            entries.push(admin);
        }
    }

    return {
        entries,
        revision: calculateRevision(content)
    };
}

// -------------------------------------------------------
// ADMIN VALIDATION
// -------------------------------------------------------

function validateAdmin(admin: ServerAdmin): ServerAdmin {

    if (!admin || typeof admin !== "object") {
        throw new Error("Invalid administrator.");
    }

    const steamID = admin.steamID?.trim();
    const username = admin.username?.trim();
    const reason = admin.reason?.trim() ?? "";

    if (!/^\d{17}$/.test(steamID ?? "")) {
        throw new Error(
            "SteamID must contain exactly 17 digits."
        );
    }

    if (!username) {
        throw new Error(
            "Please enter an administrator username."
        );
    }

    if (
        admin.role !== "owner" &&
        admin.role !== "moderator"
    ) {
        throw new Error(
            "Please select Owner or Moderator."
        );
    }

    // Prevent malformed users.cfg entries.
    for (const value of [username, reason]) {

        if (/["\\\r\n]/.test(value)) {
            throw new Error(
                "Username and Reason cannot contain quotes, " +
                "backslashes or line breaks."
            );
        }
    }

    return {
        id: steamID,
        steamID,
        username,
        role: admin.role,
        reason
    };
}


// -------------------------------------------------------
// FORMAT RUST ADMIN ENTRY
// -------------------------------------------------------

function formatAdminLine(admin: ServerAdmin): string {

    const command =
        admin.role === "owner"
            ? "ownerid"
            : "moderatorid";

    return (
        `${command} ${admin.steamID} ` +
        `"${admin.username}" "${admin.reason}"`
    );
}

// -------------------------------------------------------
// PROTECTED USERS.CFG WRITE
// -------------------------------------------------------

function writeUsersCfg(
    content: string,
    expectedRevision: string
): void {

    assertServerStoppedForFileEditing();

    const filePath = getUsersCfgPath();

    const currentContent = readUsersCfg();

    const currentRevision =
        calculateRevision(currentContent);

    if (currentRevision !== expectedRevision) {

        throw new Error(
            "users.cfg has changed since the Admin list was loaded. " +
            "Refresh the list before saving."
        );
    }

    const directory = path.dirname(filePath);

    fs.mkdirSync(directory, {
        recursive: true
    });

    const temporaryPath = `${filePath}.rsm-tmp`;

    try {

        fs.writeFileSync(
            temporaryPath,
            content,
            "utf8"
        );

        // Recheck immediately before replacing the file.
        assertServerStoppedForFileEditing();

        if (
            calculateRevision(readUsersCfg()) !==
            expectedRevision
        ) {
            throw new Error(
                "users.cfg changed during the save. " +
                "Nothing was overwritten."
            );
        }

        fs.renameSync(
            temporaryPath,
            filePath
        );

    } finally {

        if (fs.existsSync(temporaryPath)) {

            fs.unlinkSync(temporaryPath);
        }
    }
}

// -------------------------------------------------------
// ADD ADMINISTRATOR
// -------------------------------------------------------

export function addServerAdmin(
    input: ServerAdmin,
    expectedRevision: string
): ServerAdminSettings {

    assertServerStoppedForFileEditing();

    const admin = validateAdmin(input);

    const content = readUsersCfg();

    assertValidAdminEntries(content);

    if (
        calculateRevision(content) !== expectedRevision
    ) {
        throw new Error(
            "users.cfg has changed. Refresh before saving."
        );
    }

    const lines = content.split(/\r?\n/);

    for (const line of lines) {

        const existing = parseAdminLine(line);

        if (existing?.steamID === admin.steamID) {

            throw new Error(
                "An administrator with this SteamID already exists."
            );
        }
    }

    const newline = content.includes("\r\n")
        ? "\r\n"
        : "\n";

    const updated =
        content.replace(/\s*$/, "") +
        (content.trim() ? newline : "") +
        formatAdminLine(admin) +
        newline;

    writeUsersCfg(updated, expectedRevision);

    return loadServerAdmins();
}

// -------------------------------------------------------
// UPDATE ADMINISTRATOR
// -------------------------------------------------------

export function updateServerAdmin(
    originalSteamID: string,
    input: ServerAdmin,
    expectedRevision: string
): ServerAdminSettings {

    assertServerStoppedForFileEditing();

    const admin = validateAdmin(input);

    const content = readUsersCfg();

    assertValidAdminEntries(content);

    if (
        calculateRevision(content) !== expectedRevision
    ) {
        throw new Error(
            "users.cfg has changed. Refresh before saving."
        );
    }

    const lines = content.split(/\r?\n/);

    let found = false;

    const updatedLines = lines.map(line => {

        const existing = parseAdminLine(line);

        if (!existing) {
            return line;
        }

        if (
            existing.steamID === admin.steamID &&
            existing.steamID !== originalSteamID
        ) {
            throw new Error(
                "Another administrator already uses that SteamID."
            );
        }

        if (existing.steamID !== originalSteamID) {
            return line;
        }

        if (found) {
            throw new Error(
                "Duplicate administrator records were found. " +
                "Please correct users.cfg manually."
            );
        }

        found = true;

        return formatAdminLine(admin);
    });

    if (!found) {
        throw new Error(
            "The original administrator could not be found."
        );
    }

    const newline = content.includes("\r\n")
        ? "\r\n"
        : "\n";

    writeUsersCfg(
        updatedLines.join(newline),
        expectedRevision
    );

    return loadServerAdmins();
}

// -------------------------------------------------------
// REMOVE ADMINISTRATOR
// -------------------------------------------------------

export function removeServerAdmin(
    steamID: string,
    expectedRevision: string
): ServerAdminSettings {

    assertServerStoppedForFileEditing();

    const content = readUsersCfg();

    assertValidAdminEntries(content);

    if (
        calculateRevision(content) !== expectedRevision
    ) {
        throw new Error(
            "users.cfg has changed. Refresh before deleting."
        );
    }

    const lines = content.split(/\r?\n/);

    let removed = 0;

    const remaining = lines.filter(line => {

        const existing = parseAdminLine(line);

        if (existing?.steamID === steamID) {

            removed++;

            return false;
        }

        return true;
    });

    if (removed !== 1) {

        throw new Error(
            removed === 0
                ? "Administrator could not be found."
                : "Duplicate administrator records were found. " +
                  "Please correct users.cfg manually."
        );
    }

    const newline = content.includes("\r\n")
        ? "\r\n"
        : "\n";

    writeUsersCfg(
        remaining.join(newline),
        expectedRevision
    );

    return loadServerAdmins();
}
