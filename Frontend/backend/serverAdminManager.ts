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
    assertServerStoppedForFileEditing,
    getServerProcessStatus
} from "./serverProcessManager";

import {
    connectRcon,
    sendRconCommand
} from "./serverRconManager";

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
// ADMIN OPERATION LOCK
// -------------------------------------------------------

let adminOperationInProgress = false;

// -------------------------------------------------------
// ADMIN RECOVERY ERROR
// -------------------------------------------------------

export class AdminRecoveryRequiredError extends Error {

    constructor(message: string) {

        super(message);

        this.name = "AdminRecoveryRequiredError";
    }
}


// -------------------------------------------------------
// EXECUTE PROTECTED ADMIN OPERATION
// -------------------------------------------------------

async function runAdminOperation<T>(
    operation: () => Promise<T> | T
): Promise<T> {

    if (adminOperationInProgress) {

        throw new Error(
            "Another administrator change is already in progress. " +
            "Please wait for it to finish before trying again."
        );
    }

    adminOperationInProgress = true;

    try {

        return await operation();

    } finally {

        adminOperationInProgress = false;
    }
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

// -------------------------------------------------------
// LIVE ADD ADMINISTRATOR
// -------------------------------------------------------

async function addServerAdminLive(

    input: ServerAdmin,
    expectedRevision: string

): Promise<ServerAdminSettings> {

    // ---------------------------------------------------
    // VALIDATE INPUT
    // ---------------------------------------------------

    const admin = validateAdmin(input);

    if (getServerProcessStatus().state !== "running") {
        throw new Error(
            "Rust must be running before using live administrator management."
        );
    }

    // ---------------------------------------------------
    // CHECK EXISTING FILE
    // ---------------------------------------------------

    const content = readUsersCfg();

    assertValidAdminEntries(content);

    if (
        calculateRevision(content) !== expectedRevision
    ) {
        throw new Error(
            "users.cfg has changed. Refresh the Admin list before saving."
        );
    }

    const existing = loadServerAdmins().entries.some(
        entry => entry.steamID === admin.steamID
    );

    if (existing) {
        throw new Error(
            "An administrator with this SteamID already exists."
        );
    }

    // ---------------------------------------------------
    // CONNECT TO WEBRCON
    // ---------------------------------------------------

    await connectRcon();

    if (getServerProcessStatus().state !== "running") {
        throw new Error(
            "Rust is no longer in the running state. Administrator creation was cancelled."
        );
    }

    // Check again after the asynchronous connection.
    if (
        calculateRevision(readUsersCfg()) !== expectedRevision
    ) {
        throw new Error(
            "users.cfg changed while connecting to WebRCON. Refresh before saving."
        );
    }

    // ---------------------------------------------------
    // EXECUTE RUST COMMAND
    // ---------------------------------------------------

    const command = formatAdminLine(admin);

    await sendRconCommand(command);

    // ---------------------------------------------------
    // PERSIST CHANGES
    // ---------------------------------------------------

    await sendRconCommand("server.writecfg");

    // ---------------------------------------------------
    // VERIFY SAVED ENTRY
    // ---------------------------------------------------

    const updated = loadServerAdmins();

    const saved = updated.entries.find(
        entry => entry.steamID === admin.steamID
    );

    if (
        !saved ||
        saved.role !== admin.role ||
        saved.username !== admin.username ||
        saved.reason !== admin.reason
    ) {
        throw new Error(
            "Rust received the administrator command, but the saved " +
            "users.cfg entry could not be verified. Refresh the Admin " +
            "list and inspect users.cfg before trying again."
        );
    }

    return updated;
}

// -------------------------------------------------------
// MANAGED ADD ADMINISTRATOR
// -------------------------------------------------------

// -------------------------------------------------------
// MANAGED ADD ADMINISTRATOR
// -------------------------------------------------------

export async function addServerAdminManaged(
    input: ServerAdmin,
    expectedRevision: string
): Promise<ServerAdminSettings> {

    return runAdminOperation(async () => {

        const status = getServerProcessStatus();

        if (status.state === "stopped") {

            return addServerAdmin(
                input,
                expectedRevision
            );
        }

        if (status.state === "running") {

            return addServerAdminLive(
                input,
                expectedRevision
            );
        }

        throw new Error(
            "Administrator changes are unavailable while Rust is " +
            `${status.state}. Wait until the server is running or stopped.`
        );

    });
}

// -------------------------------------------------------
// LIVE UPDATE ADMINISTRATOR
// -------------------------------------------------------

async function updateServerAdminLive(
    originalSteamID: string,
    input: ServerAdmin,
    expectedRevision: string
): Promise<ServerAdminSettings> {

    const admin = validateAdmin(input);

    // ---------------------------------------------------
    // CHECK SERVER STATE
    // ---------------------------------------------------

    if (getServerProcessStatus().state !== "running") {
        throw new Error(
            "Rust must be running before using live administrator management."
        );
    }

    // ---------------------------------------------------
    // CHECK CURRENT CONFIGURATION
    // ---------------------------------------------------

    const current = loadServerAdmins();

    if (current.revision !== expectedRevision) {
        throw new Error(
            "users.cfg has changed. Refresh the Admin list before saving."
        );
    }

    const original = current.entries.find(
        entry => entry.steamID === originalSteamID
    );

    if (!original) {
        throw new Error(
            "The original administrator could not be found."
        );
    }

    const duplicate = current.entries.some(
        entry =>
            entry.steamID === admin.steamID &&
            entry.steamID !== originalSteamID
    );

    if (duplicate) {
        throw new Error(
            "Another administrator already uses that SteamID."
        );
    }

    // ---------------------------------------------------
    // CONNECT TO WEBRCON
    // ---------------------------------------------------

    await connectRcon();

    if (getServerProcessStatus().state !== "running") {
        throw new Error(
            "Rust is no longer running. The administrator update was cancelled."
        );
    }

    // Recheck after the asynchronous connection.
    if (
        calculateRevision(readUsersCfg()) !== expectedRevision
    ) {
        throw new Error(
            "users.cfg changed while connecting to WebRCON. Refresh before saving."
        );
    }

    // ---------------------------------------------------
    // PREPARE COMMANDS
    // ---------------------------------------------------

    const removeCommand =
        original.role === "owner"
            ? "removeowner"
            : "removemoderator";

    const removeOriginal =
        `${removeCommand} ${originalSteamID}`;

    const addReplacement =
        formatAdminLine(admin);

    // ---------------------------------------------------
    // APPLY UPDATE
    // ---------------------------------------------------

    let modificationStarted = false;

    try {

        // Remove the original administrator.
        modificationStarted = true;

        await sendRconCommand(removeOriginal);

        // Apply the replacement administrator.
        await sendRconCommand(addReplacement);

        // Persist Rust's configuration.
        await sendRconCommand("server.writecfg");

        // ------------------------------------------------
        // VERIFY RESULT
        // ------------------------------------------------

        const updated = loadServerAdmins();

        const saved = updated.entries.find(
            entry => entry.steamID === admin.steamID
        );

        const oldEntryStillExists =
            originalSteamID !== admin.steamID &&
            updated.entries.some(
                entry => entry.steamID === originalSteamID
            );

        if (
            !saved ||
            saved.role !== admin.role ||
            saved.username !== admin.username ||
            saved.reason !== admin.reason ||
            oldEntryStillExists
        ) {
            throw new Error(
                "The updated administrator could not be verified in users.cfg."
            );
        }

        return updated;

    } catch (error) {

        const message =
            error instanceof Error
                ? error.message
                : String(error);

        if (modificationStarted) {

            throw new AdminRecoveryRequiredError(
                "The live administrator update could not be confirmed. " +
                "Some Rust permissions may already have changed. " +
                "RSM will reload users.cfg. Review the administrator list " +
                "before attempting another change. " +
                `Details: ${message}`
            );
        }

        throw error;
    }
}

// -------------------------------------------------------
// MANAGED UPDATE ADMINISTRATOR
// -------------------------------------------------------

// -------------------------------------------------------
// MANAGED UPDATE ADMINISTRATOR
// -------------------------------------------------------

export async function updateServerAdminManaged(
    originalSteamID: string,
    input: ServerAdmin,
    expectedRevision: string
): Promise<ServerAdminSettings> {

    return runAdminOperation(async () => {

        const status = getServerProcessStatus();

        if (status.state === "stopped") {

            return updateServerAdmin(
                originalSteamID,
                input,
                expectedRevision
            );
        }

        if (status.state === "running") {

            return updateServerAdminLive(
                originalSteamID,
                input,
                expectedRevision
            );
        }

        throw new Error(
            "Administrator changes are unavailable while Rust is " +
            `${status.state}. Wait until the server is running or stopped.`
        );

    });
}

// -------------------------------------------------------
// LIVE REMOVE ADMINISTRATOR
// -------------------------------------------------------

async function removeServerAdminLive(
    steamID: string,
    expectedRevision: string
): Promise<ServerAdminSettings> {

    // ---------------------------------------------------
    // CHECK SERVER STATE
    // ---------------------------------------------------

    if (getServerProcessStatus().state !== "running") {
        throw new Error(
            "Rust must be running before using live administrator management."
        );
    }

    // ---------------------------------------------------
    // VALIDATE STEAM ID
    // ---------------------------------------------------

    if (!/^\d{17}$/.test(steamID)) {
        throw new Error(
            "SteamID must contain exactly 17 digits."
        );
    }

    // ---------------------------------------------------
    // CHECK CURRENT CONFIGURATION
    // ---------------------------------------------------

    const current = loadServerAdmins();

    if (current.revision !== expectedRevision) {
        throw new Error(
            "users.cfg has changed. Refresh the Admin list before deleting."
        );
    }

    const existing = current.entries.find(
        entry => entry.steamID === steamID
    );

    if (!existing) {
        throw new Error(
            "The administrator could not be found."
        );
    }

    // ---------------------------------------------------
    // CONNECT TO WEBRCON
    // ---------------------------------------------------

    await connectRcon();

    if (getServerProcessStatus().state !== "running") {
        throw new Error(
            "Rust is no longer running. Administrator removal was cancelled."
        );
    }

    // Recheck after the asynchronous connection.
    if (
        calculateRevision(readUsersCfg()) !== expectedRevision
    ) {
        throw new Error(
            "users.cfg changed while connecting to WebRCON. Refresh before deleting."
        );
    }

    // ---------------------------------------------------
    // PREPARE REMOVAL COMMAND
    // ---------------------------------------------------

    const command =
        existing.role === "owner"
            ? `removeowner ${steamID}`
            : `removemoderator ${steamID}`;

    // ---------------------------------------------------
    // REMOVE ADMINISTRATOR
    // ---------------------------------------------------

    let modificationStarted = false;

    try {

        modificationStarted = true;

        await sendRconCommand(command);

        // Persist the updated administrator list.
        await sendRconCommand("server.writecfg");

        // ------------------------------------------------
        // VERIFY REMOVAL
        // ------------------------------------------------

        const updated = loadServerAdmins();

        const stillExists = updated.entries.some(
            entry => entry.steamID === steamID
        );

        if (stillExists) {
            throw new Error(
                "The administrator is still present in users.cfg."
            );
        }

        return updated;

    } catch (error) {

        const message =
            error instanceof Error
                ? error.message
                : String(error);

        if (modificationStarted) {

            throw new AdminRecoveryRequiredError(
                "The live administrator removal could not be confirmed. " +
                "Rust may already have changed the administrator's permissions. " +
                "RSM will reload users.cfg. Review the administrator list " +
                "before attempting another change. " +
                `Details: ${message}`
            );
        }

        throw error;
    }
}

// -------------------------------------------------------
// MANAGED REMOVE ADMINISTRATOR
// -------------------------------------------------------

// -------------------------------------------------------
// MANAGED REMOVE ADMINISTRATOR
// -------------------------------------------------------

export async function removeServerAdminManaged(
    steamID: string,
    expectedRevision: string
): Promise<ServerAdminSettings> {

    return runAdminOperation(async () => {

        const status = getServerProcessStatus();

        if (status.state === "stopped") {

            return removeServerAdmin(
                steamID,
                expectedRevision
            );
        }

        if (status.state === "running") {

            return removeServerAdminLive(
                steamID,
                expectedRevision
            );
        }

        throw new Error(
            "Administrator changes are unavailable while Rust is " +
            `${status.state}. Wait until the server is running or stopped.`
        );

    });
}