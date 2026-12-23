// Frontend/backend/serverAdminManager.ts

import fs from "node:fs";
import path from "node:path";

import {
    getInstallationStatus
} from "./installationManager";

import {
    getServerLaunchConfig
} from "./serverConfigManager";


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

function parseAdminLine(
    line: string
): ServerAdmin | null {

    const match = line.match(
        /^\s*(ownerid|moderatorid)\s+(\d{17})\s+"((?:\\.|[^"\\])*)"(?:\s+"((?:\\.|[^"\\])*)")?\s*$/i
    );

    if (!match) {
        return null;
    }

    const role: AdminRole =
        match[1].toLowerCase() === "ownerid"
            ? "owner"
            : "moderator";

    return {
        id: match[2],
        steamID: match[2],
        username: match[3],
        role,
        reason: match[4] ?? ""
    };
}


// -------------------------------------------------------
// LOAD ADMINISTRATORS
// -------------------------------------------------------

export function loadServerAdmins():
    ServerAdminSettings {

    const filePath = getUsersCfgPath();

    if (!fs.existsSync(filePath)) {

        return {
            entries: []
        };
    }

    const content = fs.readFileSync(
        filePath,
        "utf8"
    );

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
        entries
    };
}