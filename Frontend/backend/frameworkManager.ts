import { ipcMain } from "electron";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

import { getInstallationStatus } from "./installationManager";
import {
    validateExistingRustServer
} from "./rustServerInstaller";
import {
    getServerProcessStatus,
    assertServerStoppedForFileEditing,
    beginFrameworkFileOperation,
    endFrameworkFileOperation,
    runFrameworkRestorationStartup
} from "./serverProcessManager";

import https from "node:https";
import os from "node:os";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

// -------------------------------------------------------
// FRAMEWORK UPDATE STATE
// -------------------------------------------------------

let carbonUpdateInProgress = false;


// -------------------------------------------------------
// TYPES
// -------------------------------------------------------

export type FrameworkType =
    | "vanilla"
    | "carbon"
    | "umod"
    | "conflict"
    | "incomplete"
    | "missing";


export interface FrameworkStatus {
    framework: FrameworkType;
    serverPath: string;
    rustPresent: boolean;
    carbonDetected: boolean;
    umodDetected: boolean;
    message: string;
}

// -------------------------------------------------------
// FRAMEWORK INSTALLATION RESULT
// -------------------------------------------------------

type FrameworkInstallResult =
    | { success: true }
    | { success: false; error: string };

// -------------------------------------------------------
// FRAMEWORK SWITCH RESULT
// -------------------------------------------------------

type FrameworkSwitchResult =
    | {
        success: true;
        backupPath: string;
    }
    | {
        success: false;
        error: string;
    };

// -------------------------------------------------------
// FRAMEWORK UNINSTALL RESULT
// -------------------------------------------------------

type FrameworkUninstallResult =
    | {
        success: true;
        backupPath: string;
    }
    | {
        success: false;
        error: string;
    };

// -------------------------------------------------------
// UMOD INSTALLATION MANIFEST
// -------------------------------------------------------

interface UmodInstallationManifest {
    serverPath: string;
    version: string | null;
    managedFiles: string[];
    installedAt: string;
}


// -------------------------------------------------------
// UMOD MANIFEST LOCATION
// -------------------------------------------------------

function getUmodManifestPath(serverPath: string): string {

    const installation = getInstallationStatus();

    return path.join(
        installation.userPreferencesPath,
        "Frameworks",
        path.basename(serverPath),
        "umod-installation.json"
    );

}


// -------------------------------------------------------
// COLLECT UMOD MANAGED FILES
// -------------------------------------------------------

function collectUmodManagedFiles(
    extractionPath: string
): string[] {

    const managedPath = path.join(
        extractionPath,
        "RustDedicated_Data",
        "Managed"
    );

    const files: string[] = [];

    function walk(directory: string): void {

        for (const entry of fs.readdirSync(
            directory,
            { withFileTypes: true }
        )) {

            const fullPath = path.join(
                directory,
                entry.name
            );

            if (entry.isDirectory()) {

                walk(fullPath);

            } else if (entry.isFile()) {

                files.push(
                    path.relative(managedPath, fullPath)
                );

            } else {

                throw new Error(
                    `Unsupported uMod archive entry: ${fullPath}`
                );

            }

        }

    }

    walk(managedPath);

    return files.sort();

}


// -------------------------------------------------------
// SAVE UMOD INSTALLATION MANIFEST
// -------------------------------------------------------

function saveUmodInstallationManifest(
    serverPath: string,
    version: string | null,
    managedFiles: string[]
): void {

    const manifestPath = getUmodManifestPath(serverPath);

    const manifest: UmodInstallationManifest = {
        serverPath: path.resolve(serverPath),
        version,
        managedFiles,
        installedAt: new Date().toISOString()
    };

    fs.mkdirSync(
        path.dirname(manifestPath),
        { recursive: true }
    );

    const temporaryPath = manifestPath + ".tmp";

    fs.writeFileSync(
        temporaryPath,
        JSON.stringify(manifest, null, 2),
        "utf8"
    );

    fs.renameSync(
        temporaryPath,
        manifestPath
    );

}


// -------------------------------------------------------
// LOAD UMOD INSTALLATION MANIFEST
// -------------------------------------------------------

function loadUmodInstallationManifest(
    serverPath: string
): UmodInstallationManifest | null {

    const manifestPath = getUmodManifestPath(serverPath);

    if (!isFile(manifestPath)) {
        return null;
    }

    const manifest = JSON.parse(
        fs.readFileSync(manifestPath, "utf8")
    ) as UmodInstallationManifest;

    if (
        path.resolve(manifest.serverPath) !== path.resolve(serverPath) ||
        !Array.isArray(manifest.managedFiles) ||
        !manifest.managedFiles.every(
            file =>
                typeof file === "string" &&
                file.length > 0 &&
                !path.isAbsolute(file) &&
                !file.split(/[\\/]/).includes("..")
        )
    ) {

        throw new Error(
            "The saved uMod installation manifest is invalid."
        );

    }

    return manifest;

}

// -------------------------------------------------------
// OXIDE MANAGED ASSEMBLIES
// -------------------------------------------------------

const OXIDE_MANAGED_FILES = [
    "Oxide.Unity.dll",
    "Oxide.SQLite.dll",
    "Oxide.Rust.dll",
    "Oxide.References.dll",
    "Oxide.MySql.dll",
    "Oxide.CSharp.dll",
    "Oxide.Core.dll",
    "Oxide.Common.dll"
] as const;


// -------------------------------------------------------
// REMOVE OXIDE MANAGED ASSEMBLIES
// -------------------------------------------------------

function removeOxideManagedFiles(
    serverPath: string
): void {

    const managedPath = path.join(
        serverPath,
        "RustDedicated_Data",
        "Managed"
    );

    for (const filename of OXIDE_MANAGED_FILES) {

        const filePath = path.join(
            managedPath,
            filename
        );

        if (!fs.existsSync(filePath)) {
            continue;
        }

        if (!isFile(filePath)) {

            throw new Error(
                `Expected an Oxide DLL but found another file type: ${filename}`
            );

        }

        fs.rmSync(filePath);

        console.log(
            "[RSM Framework] Removed Oxide assembly:",
            filename
        );

    }

}

// -------------------------------------------------------
// RESTORE VANILLA RUST FROM UMOD
// -------------------------------------------------------

async function restoreVanillaFromUmod(
    serverPath: string,
    steamCMDPath: string
): Promise<void> {

    // ---------------------------------------------------
    // REMOVE OXIDE ASSEMBLIES
    // ---------------------------------------------------

    removeOxideManagedFiles(serverPath);

    // ---------------------------------------------------
    // REMOVE OXIDE COMPILER
    // ---------------------------------------------------

    const compilerPath = path.join(
        serverPath,
        "OxideCompiler.exe"
    );

    if (isFile(compilerPath)) {
        fs.rmSync(compilerPath);
    }

    // ---------------------------------------------------
    // REMOVE ACTIVE OXIDE DIRECTORY
    // ---------------------------------------------------

    const oxidePath = path.join(
        serverPath,
        "oxide"
    );

    if (isDirectory(oxidePath)) {

        fs.rmSync(
            oxidePath,
            {
                recursive: true,
                force: true
            }
        );

    }

    // ---------------------------------------------------
    // VALIDATE RUST
    // ---------------------------------------------------

    await validateExistingRustServer(
        steamCMDPath,
        serverPath
    );

    // ---------------------------------------------------
    // COMPLETE RESTORATION STARTUP
    // ---------------------------------------------------

    await runFrameworkRestorationStartup();

    // ---------------------------------------------------
    // VERIFY VANILLA
    // ---------------------------------------------------

    const status = getFrameworkStatus();

    if (status.framework !== "vanilla") {

        throw new Error(
            "Rust restoration completed, but Vanilla framework detection failed."
        );

    }

}

// -------------------------------------------------------
// FILE HELPERS
// -------------------------------------------------------

function isFile(filePath: string): boolean {
    try {
        return fs.statSync(filePath).isFile();
    } catch {
        return false;
    }
}


function isDirectory(directory: string): boolean {
    try {
        return fs.statSync(directory).isDirectory();
    } catch {
        return false;
    }
}


// -------------------------------------------------------
// FRAMEWORK DETECTION
// -------------------------------------------------------

export function getFrameworkStatus(): FrameworkStatus {

    const installation = getInstallationStatus();

    const serverPath = installation.serverPath;

    const rustPresent = isFile(
        path.join(serverPath, "RustDedicated.exe")
    );


    // ---------------------------------------------------
    // CARBON
    // ---------------------------------------------------

    const carbonDirectory = isDirectory(
        path.join(serverPath, "carbon")
    );

    const carbonLoader = isFile(
        path.join(serverPath, "winhttp.dll")
    );

    const carbonConfiguration = isFile(
        path.join(serverPath, "doorstop_config.ini")
    );

    const carbonTargets = isFile(
        path.join(serverPath, "Carbon.targets")
    );

    const carbonDetected =
        carbonDirectory &&
        carbonLoader &&
        carbonConfiguration &&
        carbonTargets;

    const carbonEvidence =
        carbonDirectory ||
        carbonLoader ||
        carbonConfiguration ||
        carbonTargets;


    // ---------------------------------------------------
    // UMOD / OXIDE
    // ---------------------------------------------------

    const managedPath = path.join(
        serverPath,
        "RustDedicated_Data",
        "Managed"
    );

    const oxideCore = isFile(
        path.join(managedPath, "Oxide.Core.dll")
    );

    const oxideRust = isFile(
        path.join(managedPath, "Oxide.Rust.dll")
    );

    const umodDetected =
        oxideCore &&
        oxideRust;

    const umodEvidence =
        oxideCore ||
        oxideRust;


    // ---------------------------------------------------
    // DETERMINE FRAMEWORK
    // ---------------------------------------------------

    let framework: FrameworkType = "vanilla";

    let message = "Vanilla Rust server detected.";


    if (!rustPresent) {

        framework = "missing";

        message =
            "Rust Dedicated Server was not found.";

    } else if (carbonEvidence && umodEvidence) {

        framework = "conflict";

        message =
            "Carbon and uMod installation files were both detected.";

    } else if (
        (carbonEvidence && !carbonDetected) ||
        (umodEvidence && !umodDetected)
    ) {

        framework = "incomplete";

        message =
            "Incomplete framework installation detected.";

    } else if (carbonDetected) {

        framework = "carbon";

        message =
            "Carbon framework installation detected.";

    } else if (umodDetected) {

        framework = "umod";

        message =
            "uMod/Oxide framework installation detected.";

    }


    return {
        framework,
        serverPath,
        rustPresent,
        carbonDetected,
        umodDetected,
        message
    };

}

// -------------------------------------------------------
// CARBON INSTALLATION VERSION RECORD
// -------------------------------------------------------

function saveCarbonVersionRecord(
    serverPath: string,
    version: string
): void {

    const recordPath = path.join(
        serverPath,
        "carbon",
        ".rsm-version.json"
    );

    fs.writeFileSync(
        recordPath,
        JSON.stringify(
            { version },
            null,
            2
        ),
        "utf8"
    );

}

// -------------------------------------------------------
// CARBON INSTALLED VERSION
// -------------------------------------------------------


interface CarbonVersionResult {
    success: boolean;
    version: string | null;
    source: string | null;
    error?: string;
}


function getCarbonInstalledVersion(): CarbonVersionResult {


    const status = getFrameworkStatus();


    if (status.framework !== "carbon") {

        return {
            success: false,
            version: null,
            source: null,
            error: "Carbon is not currently installed."
        };

    }


    const logsPath = path.join(
        status.serverPath,
        "carbon",
        "logs"
    );


    // ---------------------------------------------------
    // READ CARBON CORE LOG
    // ---------------------------------------------------


    const coreLog = path.join(
        logsPath,
        "Carbon.Core.log"
    );


    if (isFile(coreLog)) {


        try {


            const content = fs.readFileSync(
                coreLog,
                "utf8"
            );


            const matches = [
                ...content.matchAll(
                    /\bCarbon\s+(\d+\.\d+\.\d+(?:\.\d+)?)\s+\[/g
                )
            ];


            const latestMatch = matches.at(-1);


            if (latestMatch) {

                return {
                    success: true,
                    version: latestMatch[1],
                    source: "Carbon.Core.log"
                };

            }


        } catch (error) {


            console.warn(
                "[RSM Framework] Unable to read Carbon core log:",
                error
            );


        }


    }



    // ---------------------------------------------------
    // FALLBACK: CARBON PRELOADER LOG
    // ---------------------------------------------------


    const preloaderLog = path.join(
        logsPath,
        "Carbon.Preloader.log"
    );


    if (isFile(preloaderLog)) {


        try {


            const content = fs.readFileSync(
                preloaderLog,
                "utf8"
            );


            const matches = [
                ...content.matchAll(
                    /Running Production build \[(\d+\.\d+\.\d+)\]/g
                )
            ];


            const latestMatch = matches.at(-1);


            if (latestMatch) {

                return {
                    success: true,
                    version: latestMatch[1],
                    source: "Carbon.Preloader.log"
                };

            }


        } catch (error) {


            console.warn(
                "[RSM Framework] Unable to read Carbon preloader log:",
                error
            );


        }


    }

    // ---------------------------------------------------
    // FALLBACK: RSM INSTALLATION RECORD
    // ---------------------------------------------------

    const recordPath = path.join(
        status.serverPath,
        "carbon",
        ".rsm-version.json"
    );

    if (isFile(recordPath)) {

        try {

            const record = JSON.parse(
                fs.readFileSync(recordPath, "utf8")
            ) as { version?: string };

            if (
                typeof record.version === "string" &&
                /^\d+\.\d+\.\d+(?:\.\d+)?$/.test(record.version)
            ) {

                return {
                    success: true,
                    version: record.version,
                    source: "RSM Installation Record"
                };

            }

        } catch (error) {

            console.warn(
                "[RSM Framework] Unable to read Carbon installation record:",
                error
            );

        }

    }

    // ---------------------------------------------------
    // VERSION UNAVAILABLE
    // ---------------------------------------------------


    return {
        success: false,
        version: null,
        source: null,
        error: "Carbon version information could not be found."
    };


}

// -------------------------------------------------------
// CARBON DOWNLOAD
// -------------------------------------------------------

const CARBON_RELEASE_API =
    "https://api.github.com/repos/CarbonCommunity/Carbon/releases/tags/production_build";

// -------------------------------------------------------
// UMOD RELEASE
// -------------------------------------------------------

const UMOD_RELEASE_API =
    "https://api.github.com/repos/OxideMod/Oxide.Rust/releases/latest";

interface FrameworkRelease {
    name: string;
    tag_name: string;
    assets: {
        name: string;
        browser_download_url: string;
    }[];
}

function getJson(url: string): Promise<FrameworkRelease> {

    return new Promise((resolve, reject) => {

        https.get(
            url,
            {
                headers: {
                    "User-Agent": "RustServerManager",
                    "Accept": "application/vnd.github+json"
                },
                timeout: 30000
            },
            response => {

                if (response.statusCode !== 200) {
                    response.resume();
                    reject(new Error(
                        `Carbon release request failed: HTTP ${response.statusCode}`
                    ));
                    return;
                }

                let data = "";

                response.setEncoding("utf8");

                response.on("data", chunk => {
                    data += chunk;
                });

                response.on("end", () => {

                    try {
                        resolve(JSON.parse(data) as FrameworkRelease);
                    } catch {
                        reject(new Error(
                            "Unable to read Carbon release information."
                        ));
                    }

                });

                response.on("error", reject);

            }
        ).on("error", reject);

    });

}

// -------------------------------------------------------
// COMPARE FRAMEWORK VERSIONS
// -------------------------------------------------------

function compareFrameworkVersions(
    installed: string,
    latest: string
): number {

    const installedParts = installed.split(".").map(Number);
    const latestParts = latest.split(".").map(Number);

    const length = Math.max(
        installedParts.length,
        latestParts.length
    );

    for (let i = 0; i < length; i++) {

        const installedPart = installedParts[i] ?? 0;
        const latestPart = latestParts[i] ?? 0;

        if (installedPart < latestPart) return -1;
        if (installedPart > latestPart) return 1;

    }

    return 0;

}


// -------------------------------------------------------
// CARBON LATEST STABLE VERSION
// -------------------------------------------------------

interface CarbonLatestVersionResult {
    success: boolean;
    version: string | null;
    error?: string;
}


async function getCarbonLatestVersion(): Promise<CarbonLatestVersionResult> {

    try {

        const release = await getJson(CARBON_RELEASE_API);

        // Production release names contain the actual
        // Carbon version, unlike the production_build tag.

        const match = release.name.match(
            /\bv?(\d+\.\d+\.\d+(?:\.\d+)?)\b/i
        );

        if (!match) {

            return {
                success: false,
                version: null,
                error: "The latest Carbon release version could not be identified."
            };

        }

        return {
            success: true,
            version: match[1]
        };

    } catch (error) {

        return {
            success: false,
            version: null,
            error:
                error instanceof Error
                    ? error.message
                    : String(error)
        };

    }

}

// -------------------------------------------------------
// UMOD LATEST RELEASE VERSION
// -------------------------------------------------------

async function getUmodLatestVersion(): Promise<string | null> {

    const release = await getJson(UMOD_RELEASE_API);

    const match = release.name.match(
        /\bv?(\d+\.\d+\.\d+(?:\.\d+)?)\b/i
    );

    return match ? match[1] : null;

}

// -------------------------------------------------------
// UMOD VERSION INFORMATION
// -------------------------------------------------------

interface UmodVersionResult {
    success: boolean;
    version: string | null;
    error?: string;
}


function getUmodInstalledVersion(): UmodVersionResult {

    try {

        const status = getFrameworkStatus();

        if (status.framework !== "umod") {
            throw new Error("uMod/Oxide is not installed.");
        }

        const manifest =
            loadUmodInstallationManifest(status.serverPath);

        if (!manifest?.version) {
            throw new Error(
                "The installed uMod version could not be determined."
            );
        }

        return {
            success: true,
            version: manifest.version
        };

    } catch (error) {

        return {
            success: false,
            version: null,
            error: error instanceof Error
                ? error.message
                : String(error)
        };

    }

}


async function getUmodLatestVersionInfo():
    Promise<UmodVersionResult> {

    try {

        const version = await getUmodLatestVersion();

        if (!version) {
            throw new Error(
                "The latest uMod release version could not be determined."
            );
        }

        return {
            success: true,
            version
        };

    } catch (error) {

        return {
            success: false,
            version: null,
            error: error instanceof Error
                ? error.message
                : String(error)
        };

    }

}

// -------------------------------------------------------
// DOWNLOAD CARBON ARCHIVE
// -------------------------------------------------------

const MAX_CARBON_DOWNLOAD = 200 * 1024 * 1024;


async function downloadFrameworkArchive(
    destination: string,
    releaseApi: string,
    archiveName: string
): Promise<void> {

    const release = await getJson(releaseApi);

    const asset = release.assets.find(
        item => item.name === archiveName
    );

    if (!asset) {
        throw new Error(
            `The framework archive ${archiveName} could not be found.`
        );
    }


    // ---------------------------------------------------
    // DOWNLOAD WITH REDIRECT SUPPORT
    // ---------------------------------------------------

    async function downloadFile(
        url: string,
        redirects = 0
    ): Promise<void> {

        if (redirects > 5) {
            throw new Error(
                "Too many redirects while downloading Carbon."
            );
        }

        const address = new URL(url);

        if (
            address.protocol !== "https:" ||
            ![
                "github.com",
                "release-assets.githubusercontent.com"
            ].includes(address.hostname)
        ) {
            throw new Error(
                "Carbon download redirected to an unexpected destination."
            );
        }

        const response = await new Promise<
            import("node:http").IncomingMessage
        >((resolve, reject) => {

            const request = https.get(
                address,
                {
                    headers: {
                        "User-Agent": "RustServerManager"
                    },
                    timeout: 30000
                },
                resolve
            );

            request.once("error", reject);

            request.once("timeout", () => {
                request.destroy(
                    new Error("Carbon download timed out.")
                );
            });

        });


        // -----------------------------------------------
        // FOLLOW GITHUB REDIRECTS
        // -----------------------------------------------

        if (
            response.statusCode === 301 ||
            response.statusCode === 302 ||
            response.statusCode === 303 ||
            response.statusCode === 307 ||
            response.statusCode === 308
        ) {

            const location = response.headers.location;

            response.resume();

            if (!location) {
                throw new Error(
                    "Carbon download redirect was missing its destination."
                );
            }

            return downloadFile(
                new URL(location, address).href,
                redirects + 1
            );

        }


        // -----------------------------------------------
        // VALIDATE RESPONSE
        // -----------------------------------------------

        if (response.statusCode !== 200) {

            response.resume();

            throw new Error(
                `Carbon download failed: HTTP ${response.statusCode}`
            );

        }

        const declaredSize = Number(
            response.headers["content-length"] ?? 0
        );

        if (
            !Number.isFinite(declaredSize) ||
            declaredSize > MAX_CARBON_DOWNLOAD
        ) {

            response.destroy();

            throw new Error(
                "Carbon archive exceeds the download size limit."
            );

        }


        // -----------------------------------------------
        // SAVE ARCHIVE
        // -----------------------------------------------

        let downloaded = 0;

        const sizeLimiter = new Transform({

            transform(chunk: Buffer, _encoding, callback) {

                downloaded += chunk.length;

                if (downloaded > MAX_CARBON_DOWNLOAD) {

                    callback(
                        new Error(
                            "Carbon archive exceeded the download size limit."
                        )
                    );

                    return;
                }

                callback(null, chunk);

            }

        });

        await pipeline(
            response,
            sizeLimiter,
            fs.createWriteStream(destination, {
                flags: "wx"
            })
        );

        if (downloaded === 0) {
            throw new Error(
                "The downloaded Carbon archive was empty."
            );
        }

        console.log(
            "[RSM Framework] Framework archive downloaded:",
            downloaded,
            "bytes"
        );


    }


    // ---------------------------------------------------
    // START DOWNLOAD
    // ---------------------------------------------------

    console.log(
        "[RSM Framework] Downloading:",
        asset.name
    );

    await downloadFile(asset.browser_download_url);

}

// -------------------------------------------------------
// EXTRACT AND INSPECT CARBON ARCHIVE
// -------------------------------------------------------

async function inspectCarbonArchive(
    archivePath: string,
    extractionPath: string
): Promise<void> {

    // ---------------------------------------------------
    // EXTRACT ARCHIVE
    // ---------------------------------------------------

    const psQuote = (value: string) =>
        "'" + value.replace(/'/g, "''") + "'";

    const command =
        `Expand-Archive -LiteralPath ${psQuote(archivePath)} ` +
        `-DestinationPath ${psQuote(extractionPath)} ` +
        "-ErrorAction Stop";

    await execFileAsync(
        "powershell.exe",
        [
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            command
        ],
        {
            windowsHide: true
        }
    );


    // ---------------------------------------------------
    // VERIFY EXPECTED FILES
    // ---------------------------------------------------

    const requiredFiles = [
        "winhttp.dll",
        "doorstop_config.ini",
        "Carbon.targets"
    ];

    const requiredDirectories = [
        "carbon"
    ];


    for (const file of requiredFiles) {

        if (!isFile(path.join(extractionPath, file))) {

            throw new Error(
                `Carbon archive is missing required file: ${file}`
            );

        }

    }


    for (const directory of requiredDirectories) {

        if (!isDirectory(path.join(extractionPath, directory))) {

            throw new Error(
                `Carbon archive is missing required directory: ${directory}`
            );

        }

    }


    // ---------------------------------------------------
    // REPORT ARCHIVE CONTENTS
    // ---------------------------------------------------

    const entries = fs.readdirSync(
        extractionPath,
        {
            withFileTypes: true
        }
    );

    console.log(
        "[RSM Framework] Carbon archive contents:"
    );

    for (const entry of entries) {

        console.log(
            `[RSM Framework] ${entry.isDirectory() ? "[DIR]" : "[FILE]"} ${entry.name}`
        );

    }


    console.log(
        "[RSM Framework] Carbon archive structure verified."
    );

}

// -------------------------------------------------------
// EXTRACT AND INSPECT UMOD ARCHIVE
// -------------------------------------------------------

async function inspectUmodArchive(
    archivePath: string,
    extractionPath: string
): Promise<void> {

    // ---------------------------------------------------
    // EXTRACT ARCHIVE
    // ---------------------------------------------------

    const psQuote = (value: string) =>
        "'" + value.replace(/'/g, "''") + "'";

    const command =
        `Expand-Archive -LiteralPath ${psQuote(archivePath)} ` +
        `-DestinationPath ${psQuote(extractionPath)} ` +
        "-ErrorAction Stop";

    await execFileAsync(
        "powershell.exe",
        [
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            command
        ],
        {
            windowsHide: true
        }
    );


    // ---------------------------------------------------
    // VERIFY EXPECTED STRUCTURE
    // ---------------------------------------------------

    const managedPath = path.join(
        extractionPath,
        "RustDedicated_Data",
        "Managed"
    );


    if (!isDirectory(managedPath)) {
        throw new Error(
            "uMod archive does not contain RustDedicated_Data/Managed."
        );
    }


    const requiredFiles = [
        "Oxide.Core.dll",
        "Oxide.Rust.dll"
    ];


    for (const file of requiredFiles) {

        if (!isFile(path.join(managedPath, file))) {
            throw new Error(
                `uMod archive is missing required file: ${file}`
            );
        }

    }


    // ---------------------------------------------------
    // REPORT ARCHIVE CONTENTS
    // ---------------------------------------------------

    console.log(
        "[RSM Framework] uMod archive structure verified."
    );


    const entries = fs.readdirSync(
        managedPath,
        {
            withFileTypes: true
        }
    );


    console.log(
        "[RSM Framework] uMod Managed directory contents:"
    );


    for (const entry of entries) {

        console.log(
            `[RSM Framework] ${entry.isDirectory() ? "[DIR]" : "[FILE]"} ${entry.name}`
        );

    }

}

// -------------------------------------------------------
// INSTALL UMOD FILES
// -------------------------------------------------------

function installUmodFiles(
    extractionPath: string,
    serverPath: string
): void {

    // ---------------------------------------------------
    // SOURCE DIRECTORY
    // ---------------------------------------------------

    const sourcePath = path.join(
        extractionPath,
        "RustDedicated_Data",
        "Managed"
    );


    // ---------------------------------------------------
    // DESTINATION DIRECTORY
    // ---------------------------------------------------

    const destinationPath = path.join(
        serverPath,
        "RustDedicated_Data",
        "Managed"
    );


    // ---------------------------------------------------
    // COPY UMOD FILES
    // ---------------------------------------------------

    fs.cpSync(
        sourcePath,
        destinationPath,
        {
            recursive: true,
            force: true
        }
    );


    console.log(
        "[RSM Framework] uMod files copied successfully."
    );

}

// -------------------------------------------------------
// INSTALL CARBON FILES
// -------------------------------------------------------

function installCarbonFiles(
    extractionPath: string,
    serverPath: string
): void {

    // ---------------------------------------------------
    // COPY CARBON DIRECTORY
    // ---------------------------------------------------

    fs.cpSync(
        path.join(extractionPath, "carbon"),
        path.join(serverPath, "carbon"),
        {
            recursive: true
        }
    );


    // ---------------------------------------------------
    // COPY CARBON LOADER FILES
    // ---------------------------------------------------

    const files = [
        "Carbon.targets",
        "doorstop_config.ini",
        "winhttp.dll"
    ];


    for (const file of files) {

        fs.copyFileSync(
            path.join(extractionPath, file),
            path.join(serverPath, file)
        );

    }


    console.log(
        "[RSM Framework] Carbon files copied successfully."
    );

}

// -------------------------------------------------------
// CARBON UPDATE PREVIEW
// -------------------------------------------------------

interface CarbonUpdatePreviewResult {
    success: boolean;
    releaseVersion?: string;
    newFiles?: string[];
    changedFiles?: string[];
    unchangedFiles?: string[];
    error?: string;
}


async function previewCarbonUpdate(): Promise<CarbonUpdatePreviewResult> {

    let temporaryDirectory: string | null = null;

    try {

        // ---------------------------------------------------
        // VERIFY CARBON INSTALLATION
        // ---------------------------------------------------

        const frameworkStatus = getFrameworkStatus();

        if (frameworkStatus.framework !== "carbon") {

            throw new Error(
                "Carbon must be installed before checking for updates."
            );

        }

        // ---------------------------------------------------
        // VERIFY SERVER IS STOPPED
        // ---------------------------------------------------

        assertServerStoppedForFileEditing();

        // ---------------------------------------------------
        // RETRIEVE RELEASE INFORMATION
        // ---------------------------------------------------

        const release = await getCarbonLatestVersion();

        if (!release.success || !release.version) {

            throw new Error(
                release.error ??
                "Unable to retrieve the latest Carbon version."
            );

        }

        // ---------------------------------------------------
        // CREATE TEMPORARY WORKSPACE
        // ---------------------------------------------------

        temporaryDirectory = fs.mkdtempSync(
            path.join(os.tmpdir(), "rsm-carbon-preview-")
        );

        const archivePath = path.join(
            temporaryDirectory,
            "Carbon.Windows.Release.zip"
        );

        const extractionPath = path.join(
            temporaryDirectory,
            "extracted"
        );

        // ---------------------------------------------------
        // DOWNLOAD RELEASE
        // ---------------------------------------------------

        await downloadFrameworkArchive(
            archivePath,
            CARBON_RELEASE_API,
            "Carbon.Windows.Release.zip"
        );

        // ---------------------------------------------------
        // EXTRACT AND VERIFY
        // ---------------------------------------------------

        await inspectCarbonArchive(
            archivePath,
            extractionPath
        );

        // ---------------------------------------------------
        // COMPARE RELEASE FILES
        // ---------------------------------------------------

        const newFiles: string[] = [];
        const changedFiles: string[] = [];
        const unchangedFiles: string[] = [];


        // ---------------------------------------------------
        // CALCULATE FILE HASH
        // ---------------------------------------------------

        function getFileHash(filePath: string): string {

            const content = fs.readFileSync(filePath);

            return createHash("sha256")
                .update(content)
                .digest("hex");

        }


        // ---------------------------------------------------
        // INSPECT RELEASE FILES
        // ---------------------------------------------------

        function inspectDirectory(directory: string): void {

            const entries = fs.readdirSync(
                directory,
                { withFileTypes: true }
            );

            for (const entry of entries) {

                const sourcePath = path.join(
                    directory,
                    entry.name
                );

                if (entry.isDirectory()) {

                    inspectDirectory(sourcePath);
                    continue;

                }

                if (!entry.isFile()) {
                    continue;
                }

                const relativePath = path.relative(
                    extractionPath,
                    sourcePath
                );

                const destinationPath = path.join(
                    frameworkStatus.serverPath,
                    relativePath
                );

                if (!isFile(destinationPath)) {

                    newFiles.push(relativePath);
                    continue;

                }

                const sourceHash = getFileHash(sourcePath);
                const destinationHash = getFileHash(destinationPath);

                if (sourceHash === destinationHash) {

                    unchangedFiles.push(relativePath);

                } else {

                    changedFiles.push(relativePath);

                }

            }

        }


        // ---------------------------------------------------
        // RUN COMPARISON
        // ---------------------------------------------------

        inspectDirectory(extractionPath);


        // ---------------------------------------------------
        // SORT RESULTS
        // ---------------------------------------------------

        newFiles.sort();
        changedFiles.sort();
        unchangedFiles.sort();


        // ---------------------------------------------------
        // REPORT RESULTS
        // ---------------------------------------------------

        console.log(
            "[RSM Framework] Carbon update preview complete."
        );

        console.log(
            "[RSM Framework] Release version:",
            release.version
        );

        console.log(
            "[RSM Framework] New files:",
            newFiles.length
        );

        console.log(
            "[RSM Framework] Changed files:",
            changedFiles.length
        );

        console.log(
            "[RSM Framework] Unchanged files:",
            unchangedFiles.length
        );

        return {
            success: true,
            releaseVersion: release.version,
            newFiles,
            changedFiles,
            unchangedFiles
        };

    } catch (error) {

        return {
            success: false,
            error:
                error instanceof Error
                    ? error.message
                    : String(error)
        };

    } finally {

        // ---------------------------------------------------
        // REMOVE TEMPORARY WORKSPACE
        // ---------------------------------------------------

        if (temporaryDirectory) {

            fs.rmSync(
                temporaryDirectory,
                {
                    recursive: true,
                    force: true
                }
            );

        }

    }

}

// -------------------------------------------------------
// CARBON UPDATE
// -------------------------------------------------------

async function updateCarbon(): Promise<FrameworkInstallResult> {

    // ---------------------------------------------------
    // PREVENT DUPLICATE UPDATES
    // ---------------------------------------------------

    if (carbonUpdateInProgress) {

        return {
            success: false,
            error: "A Carbon update is already in progress."
        };

    }

    carbonUpdateInProgress = true;

    let temporaryDirectory: string | null = null;
    let frameworkLockAcquired = false;

    try {

        beginFrameworkFileOperation();
        frameworkLockAcquired = true;

        // ---------------------------------------------------
        // VERIFY FRAMEWORK
        // ---------------------------------------------------

        const frameworkStatus = getFrameworkStatus();

        if (frameworkStatus.framework !== "carbon") {

            throw new Error(
                "Carbon must be installed before it can be updated."
            );

        }

        // ---------------------------------------------------
        // VERIFY SERVER IS STOPPED
        // ---------------------------------------------------

        assertServerStoppedForFileEditing();

        // ---------------------------------------------------
        // CHECK INSTALLED VERSION
        // ---------------------------------------------------

        const installed = getCarbonInstalledVersion();

        if (!installed.success || !installed.version) {

            throw new Error(
                installed.error ??
                "Unable to determine installed Carbon version."
            );

        }

        // ---------------------------------------------------
        // CHECK LATEST VERSION
        // ---------------------------------------------------

        const latest = await getCarbonLatestVersion();

        if (!latest.success || !latest.version) {

            throw new Error(
                latest.error ??
                "Unable to determine latest Carbon version."
            );

        }

        const comparison = compareFrameworkVersions(
            installed.version,
            latest.version
        );

        if (comparison >= 0) {

            throw new Error(
                comparison === 0
                    ? "Carbon is already up to date."
                    : "The installed Carbon version is newer than the available release."
            );

        }

        // ---------------------------------------------------
        // CREATE TEMPORARY WORKSPACE
        // ---------------------------------------------------

        temporaryDirectory = fs.mkdtempSync(
            path.join(os.tmpdir(), "rsm-carbon-update-")
        );

        const archivePath = path.join(
            temporaryDirectory,
            "Carbon.Windows.Release.zip"
        );

        const extractionPath = path.join(
            temporaryDirectory,
            "extracted"
        );

        const backupPath = path.join(
            temporaryDirectory,
            "backup"
        );

        // ---------------------------------------------------
        // DOWNLOAD RELEASE
        // ---------------------------------------------------

        await downloadFrameworkArchive(
            archivePath,
            CARBON_RELEASE_API,
            "Carbon.Windows.Release.zip"
        );

        // ---------------------------------------------------
        // EXTRACT AND VERIFY
        // ---------------------------------------------------

        await inspectCarbonArchive(
            archivePath,
            extractionPath
        );

        // ---------------------------------------------------
        // COLLECT RELEASE FILES
        // ---------------------------------------------------

        const releaseFiles: string[] = [];

        function collectFiles(directory: string): void {

            const entries = fs.readdirSync(
                directory,
                { withFileTypes: true }
            );

            for (const entry of entries) {

                const fullPath = path.join(
                    directory,
                    entry.name
                );

                if (entry.isDirectory()) {

                    collectFiles(fullPath);
                    continue;

                }

                if (entry.isFile()) {

                    releaseFiles.push(
                        path.relative(
                            extractionPath,
                            fullPath
                        )
                    );

                }

            }

        }

        collectFiles(extractionPath);

        // ---------------------------------------------------
        // VALIDATE RELEASE CONTENTS
        // ---------------------------------------------------

        const allowedRoots = new Set([
            "Carbon.targets",
            "doorstop_config.ini",
            "winhttp.dll"
        ]);

        for (const relativePath of releaseFiles) {

            const parts = relativePath.split(path.sep);

            const allowed =
                allowedRoots.has(relativePath) ||
                (
                    parts[0] === "carbon" &&
                    (
                        parts[1] === "managed" ||
                        parts[1] === "native"
                    ) &&
                    parts.length > 2
                );

            if (!allowed) {

                throw new Error(
                    `Unexpected Carbon release file: ${relativePath}`
                );

            }

        }

        if (releaseFiles.length === 0) {

            throw new Error(
                "The Carbon release contains no framework files."
            );

        }

        // ---------------------------------------------------
        // BACK UP EXISTING FRAMEWORK FILES
        // ---------------------------------------------------

        const existingFiles: string[] = [];
        const newFiles: string[] = [];

        for (const relativePath of releaseFiles) {

            const destination = path.join(
                frameworkStatus.serverPath,
                relativePath
            );

            if (isFile(destination)) {

                const backupDestination = path.join(
                    backupPath,
                    relativePath
                );

                fs.mkdirSync(
                    path.dirname(backupDestination),
                    { recursive: true }
                );

                fs.copyFileSync(
                    destination,
                    backupDestination
                );

                existingFiles.push(relativePath);

            } else {

                if (fs.existsSync(destination)) {

                    throw new Error(
                        `A non-file entry blocks the update: ${relativePath}`
                    );

                }

                newFiles.push(relativePath);

            }

        }

        console.log(
            "[RSM Framework] Carbon backup complete:",
            existingFiles.length,
            "existing files."
        );

        // ---------------------------------------------------
        // RECHECK SERVER BEFORE MODIFYING FILES
        // ---------------------------------------------------

        assertServerStoppedForFileEditing();

        // ---------------------------------------------------
        // INSTALL UPDATED FRAMEWORK FILES
        // ---------------------------------------------------

        const modifiedFiles: string[] = [];

        try {

            for (const relativePath of releaseFiles) {

                const source = path.join(
                    extractionPath,
                    relativePath
                );

                const destination = path.join(
                    frameworkStatus.serverPath,
                    relativePath
                );

                fs.mkdirSync(
                    path.dirname(destination),
                    { recursive: true }
                );

                // Track before copying so a partially written
                // destination can also be restored.

                modifiedFiles.push(relativePath);

                fs.copyFileSync(
                    source,
                    destination
                );

            }

            // ---------------------------------------------------
            // VERIFY COPIED FILES
            // ---------------------------------------------------

            for (const relativePath of releaseFiles) {

                const source = path.join(
                    extractionPath,
                    relativePath
                );

                const destination = path.join(
                    frameworkStatus.serverPath,
                    relativePath
                );

                const sourceHash = createHash("sha256")
                    .update(fs.readFileSync(source))
                    .digest("hex");

                const destinationHash = createHash("sha256")
                    .update(fs.readFileSync(destination))
                    .digest("hex");

                if (sourceHash !== destinationHash) {

                    throw new Error(
                        `Carbon update verification failed: ${relativePath}`
                    );

                }

            }

        } catch (updateError) {

            // ---------------------------------------------------
            // RESTORE PREVIOUS FRAMEWORK FILES
            // ---------------------------------------------------

            console.error(
                "[RSM Framework] Carbon update failed. Restoring backup.",
                updateError
            );

            const rollbackErrors: string[] = [];

            for (const relativePath of modifiedFiles.reverse()) {

                const destination = path.join(
                    frameworkStatus.serverPath,
                    relativePath
                );

                const backupSource = path.join(
                    backupPath,
                    relativePath
                );

                try {

                    if (isFile(backupSource)) {

                        fs.copyFileSync(
                            backupSource,
                            destination
                        );

                    } else if (newFiles.includes(relativePath)) {

                        fs.rmSync(
                            destination,
                            { force: true }
                        );

                    }

                } catch (rollbackError) {

                    rollbackErrors.push(
                        `${relativePath}: ${String(rollbackError)}`
                    );

                }

            }

            if (rollbackErrors.length > 0) {

                // Preserve the backup for manual recovery.

                const recoveryPath = path.join(
                    frameworkStatus.serverPath,
                    "..",
                    `rsm-carbon-recovery-${Date.now()}`
                );

                fs.cpSync(
                    backupPath,
                    recoveryPath,
                    { recursive: true }
                );

                throw new Error(
                    "Carbon update failed and automatic restoration was incomplete. " +
                    `A recovery backup was saved to: ${recoveryPath}. ` +
                    rollbackErrors.join("; ")
                );

            }

            throw new Error(
                "Carbon update failed. Previous framework files were restored. " +
                (
                    updateError instanceof Error
                        ? updateError.message
                        : String(updateError)
                )
            );

        }

        // ---------------------------------------------------
        // UPDATE COMPLETE
        // ---------------------------------------------------

        try {

            saveCarbonVersionRecord(
                frameworkStatus.serverPath,
                latest.version
            );

        } catch (error) {

            console.warn(
                "[RSM Framework] Carbon updated, but the version record could not be saved:",
                error
            );

        }

        console.log(
            "[RSM Framework] Carbon framework updated successfully."
        );

        console.log(
            "[RSM Framework] Updated release:",
            latest.version
        );

        return {
            success: true
        };

    } catch (error) {

        return {
            success: false,
            error:
                error instanceof Error
                    ? error.message
                    : String(error)
        };

    } finally {

        // ---------------------------------------------------
        // CLEAN UP TEMPORARY FILES
        // ---------------------------------------------------

        if (temporaryDirectory) {

            try {

                fs.rmSync(
                    temporaryDirectory,
                    {
                        recursive: true,
                        force: true
                    }
                );

            } catch (cleanupError) {

                console.warn(
                    "[RSM Framework] Unable to remove update workspace:",
                    cleanupError
                );

            }

        }

        if (frameworkLockAcquired) {
            endFrameworkFileOperation();
        }

        carbonUpdateInProgress = false;

    }

}

// -------------------------------------------------------
// UNINSTALL CARBON
// -------------------------------------------------------

async function uninstallCarbon(): Promise<FrameworkUninstallResult> {

    let frameworkLockAcquired = false;

    try {

        // ---------------------------------------------------
        // VERIFY INSTALLED FRAMEWORK
        // ---------------------------------------------------

        const status = getFrameworkStatus();

        if (status.framework !== "carbon") {

            throw new Error(
                "Carbon is not currently installed."
            );

        }

        // ---------------------------------------------------
        // ACQUIRE FRAMEWORK OPERATION LOCK
        // ---------------------------------------------------

        beginFrameworkFileOperation();
        frameworkLockAcquired = true;

        // ---------------------------------------------------
        // PREPARE BACKUP LOCATION
        // ---------------------------------------------------

        const serverPath = status.serverPath;

        const backupRoot = path.join(
            path.dirname(serverPath),
            "RSM-FrameworkBackups"
        );

        fs.mkdirSync(
            backupRoot,
            { recursive: true }
        );

        const backupPath = fs.mkdtempSync(
            path.join(
                backupRoot,
                "carbon-"
            )
        );

        // ---------------------------------------------------
        // CARBON INSTALLATION COMPONENTS
        // ---------------------------------------------------

        const components = [
            "carbon",
            "Carbon.targets",
            "doorstop_config.ini",
            "winhttp.dll"
        ];

        const movedComponents: string[] = [];

        try {

            // ---------------------------------------------------
            // MOVE FRAMEWORK FILES INTO BACKUP
            // ---------------------------------------------------

            for (const component of components) {

                const source = path.join(
                    serverPath,
                    component
                );

                const destination = path.join(
                    backupPath,
                    component
                );

                if (!fs.existsSync(source)) {

                    throw new Error(
                        `Carbon component is missing: ${component}`
                    );

                }

                fs.renameSync(
                    source,
                    destination
                );

                movedComponents.push(component);

            }

            // ---------------------------------------------------
            // VERIFY VANILLA DETECTION
            // ---------------------------------------------------

            const updatedStatus = getFrameworkStatus();

            if (updatedStatus.framework !== "vanilla") {

                throw new Error(
                    "Carbon files were removed, but Vanilla Rust " +
                    "could not be verified."
                );

            }

        } catch (uninstallError) {

            // ---------------------------------------------------
            // RESTORE PREVIOUS INSTALLATION
            // ---------------------------------------------------

            const restoreErrors: string[] = [];

            for (const component of movedComponents.reverse()) {

                try {

                    fs.renameSync(
                        path.join(backupPath, component),
                        path.join(serverPath, component)
                    );

                } catch (restoreError) {

                    restoreErrors.push(
                        `${component}: ${String(restoreError)}`
                    );

                }

            }

            if (restoreErrors.length > 0) {

                throw new Error(
                    "Carbon uninstall failed and automatic restoration " +
                    "was incomplete. Recovery files remain at: " +
                    backupPath +
                    ". " +
                    restoreErrors.join("; ")
                );

            }

            fs.rmSync(
                backupPath,
                {
                    recursive: true,
                    force: true
                }
            );

            throw uninstallError;

        }

        // ---------------------------------------------------
        // UNINSTALL COMPLETE
        // ---------------------------------------------------

        console.log(
            "[RSM Framework] Carbon uninstalled successfully."
        );

        console.log(
            "[RSM Framework] Backup preserved at:",
            backupPath
        );

        return {
            success: true,
            backupPath
        };

    } catch (error) {

        return {
            success: false,
            error:
                error instanceof Error
                    ? error.message
                    : String(error)
        };

    } finally {

        if (frameworkLockAcquired) {

            endFrameworkFileOperation();

        }

    }

}


// -------------------------------------------------------
// SWITCH CARBON TO UMOD
// -------------------------------------------------------

async function switchCarbonToUmod(
    preserveData: boolean
): Promise<FrameworkSwitchResult> {

    let frameworkLockAcquired = false;
    let temporaryDirectory: string | null = null;
    let backupPath: string | null = null;

    let installationStarted = false;
    let switchSucceeded = false;


    const modifiedRustFiles: string[] = [];
    const newRustFiles: string[] = [];

    try {

        // ---------------------------------------------------
        // VERIFY CURRENT FRAMEWORK
        // ---------------------------------------------------

        const status = getFrameworkStatus();

        if (status.framework !== "carbon") {
            throw new Error(
                "Carbon must be installed before switching to uMod."
            );
        }

        // ---------------------------------------------------
        // ACQUIRE FRAMEWORK LOCK
        // ---------------------------------------------------

        beginFrameworkFileOperation();
        frameworkLockAcquired = true;

        const serverPath = status.serverPath;

        // ---------------------------------------------------
        // DOWNLOAD UMOD
        // ---------------------------------------------------

        temporaryDirectory = fs.mkdtempSync(
            path.join(os.tmpdir(), "rsm-framework-switch-")
        );

        const archivePath = path.join(
            temporaryDirectory,
            "Oxide.Rust.zip"
        );

        const extractionPath = path.join(
            temporaryDirectory,
            "extracted"
        );

        await downloadFrameworkArchive(
            archivePath,
            UMOD_RELEASE_API,
            "Oxide.Rust.zip"
        );

        await inspectUmodArchive(
            archivePath,
            extractionPath
        );

        // ---------------------------------------------------
        // IDENTIFY UMOD ASSEMBLIES
        // ---------------------------------------------------

        const sourceManaged = path.join(
            extractionPath,
            "RustDedicated_Data",
            "Managed"
        );

        const destinationManaged = path.join(
            serverPath,
            "RustDedicated_Data",
            "Managed"
        );

        const releaseFiles: string[] = [];

        function collectFiles(directory: string): void {

            for (const entry of fs.readdirSync(
                directory,
                { withFileTypes: true }
            )) {

                const fullPath = path.join(
                    directory,
                    entry.name
                );

                if (entry.isDirectory()) {
                    collectFiles(fullPath);
                } else if (entry.isFile()) {
                    releaseFiles.push(
                        path.relative(sourceManaged, fullPath)
                    );
                } else {
                    throw new Error(
                        `Unsupported archive entry: ${fullPath}`
                    );
                }

            }

        }

        collectFiles(sourceManaged);

        if (releaseFiles.length === 0) {
            throw new Error(
                "The uMod release contains no managed assemblies."
            );
        }

        // ---------------------------------------------------
        // VERIFY MIGRATION DESTINATIONS
        // ---------------------------------------------------

        const migrations = [
            ["plugins", "plugins"],
            ["configs", "config"],
            ["data", "data"],
            ["lang", "lang"]
        ];

        if (preserveData) {

            for (const [, destination] of migrations) {

                const target = path.join(
                    serverPath,
                    "oxide",
                    destination
                );

                if (
                    fs.existsSync(target) &&
                    fs.readdirSync(target).length > 0
                ) {
                    throw new Error(
                        `Existing Oxide data was found in ${target}. ` +
                        "Resolve it before migrating Carbon data."
                    );
                }

            }

        }

        // ---------------------------------------------------
        // CREATE RECOVERY BACKUP
        // ---------------------------------------------------

        const backupRoot = path.join(
            path.dirname(serverPath),
            "RSM-FrameworkBackups"
        );

        fs.mkdirSync(
            backupRoot,
            { recursive: true }
        );

        backupPath = fs.mkdtempSync(
            path.join(backupRoot, "carbon-to-umod-")
        );

        const rustBackup = path.join(
            backupPath,
            "RustDedicated_Data",
            "Managed"
        );

        // ---------------------------------------------------
        // BACK UP RUST ASSEMBLIES
        // ---------------------------------------------------

        for (const relativePath of releaseFiles) {

            const existingFile = path.join(
                destinationManaged,
                relativePath
            );

            if (!fs.existsSync(existingFile)) {

                newRustFiles.push(relativePath);
                continue;

            }

            if (!isFile(existingFile)) {
                throw new Error(
                    `A non-file entry blocks the switch: ${relativePath}`
                );
            }

            const backupFile = path.join(
                rustBackup,
                relativePath
            );

            fs.mkdirSync(
                path.dirname(backupFile),
                { recursive: true }
            );

            fs.copyFileSync(existingFile, backupFile);

            const originalHash = createHash("sha256")
                .update(fs.readFileSync(existingFile))
                .digest("hex");

            const backupHash = createHash("sha256")
                .update(fs.readFileSync(backupFile))
                .digest("hex");

            if (originalHash !== backupHash) {
                throw new Error(
                    `Backup verification failed: ${relativePath}`
                );
            }

        }

        // ---------------------------------------------------
        // VERIFY SERVER STILL STOPPED
        // ---------------------------------------------------

        assertServerStoppedForFileEditing();

        // ---------------------------------------------------
        // MOVE CARBON INTO BACKUP
        // ---------------------------------------------------

        const carbonComponents = [
            "carbon",
            "Carbon.targets",
            "doorstop_config.ini",
            "winhttp.dll"
        ];

        const movedComponents: string[] = [];

        try {

            for (const component of carbonComponents) {

                const source = path.join(
                    serverPath,
                    component
                );

                const destination = path.join(
                    backupPath,
                    component
                );

                if (!fs.existsSync(source)) {
                    throw new Error(
                        `Carbon component missing: ${component}`
                    );
                }

                fs.renameSync(source, destination);
                movedComponents.push(component);

            }

            // ---------------------------------------------------
            // INSTALL UMOD ASSEMBLIES
            // ---------------------------------------------------

            installationStarted = true;

            for (const relativePath of releaseFiles) {

                const source = path.join(
                    sourceManaged,
                    relativePath
                );

                const destination = path.join(
                    destinationManaged,
                    relativePath
                );

                fs.mkdirSync(
                    path.dirname(destination),
                    { recursive: true }
                );

                modifiedRustFiles.push(relativePath);

                fs.copyFileSync(source, destination);

            }

            // ---------------------------------------------------
            // VERIFY INSTALLED ASSEMBLIES
            // ---------------------------------------------------

            for (const relativePath of releaseFiles) {

                const source = path.join(
                    sourceManaged,
                    relativePath
                );

                const destination = path.join(
                    destinationManaged,
                    relativePath
                );

                const sourceHash = createHash("sha256")
                    .update(fs.readFileSync(source))
                    .digest("hex");

                const destinationHash = createHash("sha256")
                    .update(fs.readFileSync(destination))
                    .digest("hex");

                if (sourceHash !== destinationHash) {
                    throw new Error(
                        `uMod assembly verification failed: ${relativePath}`
                    );
                }

            }

            // ---------------------------------------------------
            // MIGRATE CARBON DATA
            // ---------------------------------------------------

            if (preserveData) {

                for (const [sourceName, destinationName] of migrations) {

                    const source = path.join(
                        backupPath,
                        "carbon",
                        sourceName
                    );

                    const destination = path.join(
                        serverPath,
                        "oxide",
                        destinationName
                    );

                    if (!isDirectory(source)) {
                        continue;
                    }

                    fs.mkdirSync(
                        destination,
                        { recursive: true }
                    );

                    fs.cpSync(
                        source,
                        destination,
                        {
                            recursive: true,
                            force: false,
                            errorOnExist: true
                        }
                    );

                }

            }

            // ---------------------------------------------------
            // VERIFY FRAMEWORK DETECTION
            // ---------------------------------------------------

            const updatedStatus = getFrameworkStatus();

            if (updatedStatus.framework !== "umod") {
                throw new Error(
                    "uMod files were installed, but framework " +
                    "detection could not verify the switch."
                );
            }

            // ---------------------------------------------------
            // RECORD UMOD INSTALLATION
            // ---------------------------------------------------

            const managedFiles =
                collectUmodManagedFiles(extractionPath);

            const version =
                await getUmodLatestVersion();

            saveUmodInstallationManifest(
                serverPath,
                version,
                managedFiles
            );

            switchSucceeded = true;

        } catch (switchError) {

            // ---------------------------------------------------
            // ROLLBACK
            // ---------------------------------------------------

            const rollbackErrors: string[] = [];

            // ---------------------------------------------------
            // REMOVE FAILED UMOD INSTALLATION RECORD
            // ---------------------------------------------------

            try {

                const manifestPath = getUmodManifestPath(serverPath);

                if (isFile(manifestPath)) {
                    fs.rmSync(manifestPath, { force: true });
                }

            } catch (error) {

                rollbackErrors.push(
                    `uMod manifest cleanup: ${String(error)}`
                );

            }

            // Restore original Rust assemblies.

            if (installationStarted) {

                for (const relativePath of modifiedRustFiles.reverse()) {

                    const destination = path.join(
                        destinationManaged,
                        relativePath
                    );

                    const backupFile = path.join(
                        rustBackup,
                        relativePath
                    );

                    try {

                        if (isFile(backupFile)) {

                            fs.copyFileSync(
                                backupFile,
                                destination
                            );

                        } else if (newRustFiles.includes(relativePath)) {

                            fs.rmSync(
                                destination,
                                { force: true }
                            );

                        }

                    } catch (error) {

                        rollbackErrors.push(
                            `${relativePath}: ${String(error)}`
                        );

                    }

                }

            }

            // Remove migrated data created by this attempt.
            // The preflight check ensures destinations were empty.

            if (preserveData && installationStarted) {

                for (const [, destinationName] of migrations) {

                    const destination = path.join(
                        serverPath,
                        "oxide",
                        destinationName
                    );

                    try {

                        if (isDirectory(destination)) {
                            fs.rmSync(destination, {
                                recursive: true,
                                force: true
                            });
                        }

                    } catch (error) {

                        rollbackErrors.push(
                            `${destination}: ${String(error)}`
                        );

                    }

                }

            }

            // Restore Carbon.

            for (const component of movedComponents.reverse()) {

                try {

                    fs.renameSync(
                        path.join(backupPath, component),
                        path.join(serverPath, component)
                    );

                } catch (error) {

                    rollbackErrors.push(
                        `${component}: ${String(error)}`
                    );

                }

            }

            if (rollbackErrors.length > 0) {

                throw new Error(
                    "Framework switching failed and automatic restoration " +
                    "was incomplete. Recovery files remain at:\n" +
                    backupPath +
                    "\n" +
                    rollbackErrors.join("\n")
                );

            }

            throw new Error(
                "Framework switching failed. The previous Carbon " +
                "installation was restored.\n" +
                (
                    switchError instanceof Error
                        ? switchError.message
                        : String(switchError)
                )
            );

        }

        // ---------------------------------------------------
        // SUCCESSFUL SWITCH
        // ---------------------------------------------------

        if (!switchSucceeded) {
            throw new Error(
                "Framework switching did not complete."
            );
        }

        // Remove Carbon-specific data only when requested.
        // Keep the Rust assembly backup for future restoration.

        if (!preserveData) {

            try {

                fs.rmSync(
                    path.join(backupPath, "carbon"),
                    {
                        recursive: true,
                        force: true
                    }
                );

                for (const file of [
                    "Carbon.targets",
                    "doorstop_config.ini",
                    "winhttp.dll"
                ]) {

                    fs.rmSync(
                        path.join(backupPath, file),
                        { force: true }
                    );

                }

            } catch (error) {

                console.warn(
                    "[RSM Framework] Switch succeeded, but Carbon backup cleanup failed:",
                    error
                );

            }

        }

        console.log(
            "[RSM Framework] Switched from Carbon to uMod successfully."
        );

        return {
            success: true,
            backupPath
        };

    } catch (error) {

        return {
            success: false,
            error:
                error instanceof Error
                    ? error.message
                    : String(error)
        };

    } finally {

        // ---------------------------------------------------
        // CLEAN UP TEMPORARY DOWNLOAD
        // ---------------------------------------------------

        if (temporaryDirectory) {

            try {

                fs.rmSync(
                    temporaryDirectory,
                    {
                        recursive: true,
                        force: true
                    }
                );

            } catch (error) {

                console.warn(
                    "[RSM Framework] Unable to clean switch workspace:",
                    error
                );

            }

        }

        if (frameworkLockAcquired) {
            endFrameworkFileOperation();
        }

    }

}

// -------------------------------------------------------
// CARBON INSTALLATION
// -------------------------------------------------------

async function installCarbon(): Promise<FrameworkInstallResult> {

    try {

        // -----------------------------------------------
        // CHECK RUST INSTALLATION
        // -----------------------------------------------

        const installation = getInstallationStatus();

        if (!installation.configured) {
            throw new Error(
                "Please configure your Rust server workspace first."
            );
        }

        if (!installation.rustInstalled) {
            throw new Error(
                "Rust Dedicated Server must be installed before installing Carbon."
            );
        }


        // -----------------------------------------------
        // CHECK SERVER PROCESS
        // -----------------------------------------------

        const processStatus = getServerProcessStatus();

        if (
            processStatus.state !== "stopped" &&
            processStatus.state !== "failed"
        ) {
            throw new Error(
                "Please stop the Rust server before installing Carbon."
            );
        }


        // -----------------------------------------------
        // CHECK EXISTING FRAMEWORK
        // -----------------------------------------------

        const frameworkStatus = getFrameworkStatus();

        switch (frameworkStatus.framework) {

            case "carbon":
                throw new Error(
                    "Carbon is already installed."
                );

            case "umod":
                throw new Error(
                    "uMod/Oxide is currently installed. " +
                    "Use the framework switching process instead."
                );

            case "conflict":
                throw new Error(
                    "Conflicting framework files were detected. " +
                    "Resolve the conflict before installing Carbon."
                );

            case "incomplete":
                throw new Error(
                    "An incomplete framework installation was detected. " +
                    "Resolve this before installing Carbon."
                );

            case "missing":
                throw new Error(
                    "Rust Dedicated Server could not be found."
                );

            case "vanilla":
                break;

        }


        // -----------------------------------------------
        // LOCATE CARBON RELEASE
        // -----------------------------------------------

        const release = await getCarbonLatestVersion();

        if (!release.success || !release.version) {

            throw new Error(
                release.error ??
                "Unable to determine the Carbon release version."
            );

        }

        // -----------------------------------------------
        // DOWNLOAD AND INSPECT CARBON
        // -----------------------------------------------

        const temporaryDirectory = fs.mkdtempSync(
            path.join(os.tmpdir(), "rsm-carbon-")
        );

        const archivePath = path.join(
            temporaryDirectory,
            "Carbon.Windows.Release.zip"
        );

        const extractionPath = path.join(
            temporaryDirectory,
            "extracted"
        );


        try {

            // -----------------------------------------------
            // DOWNLOAD
            // -----------------------------------------------

            await downloadFrameworkArchive(
                archivePath,
                CARBON_RELEASE_API,
                "Carbon.Windows.Release.zip"
            );

            const archiveStat = fs.statSync(archivePath);

            if (
                !archiveStat.isFile() ||
                archiveStat.size === 0
            ) {

                throw new Error(
                    "Carbon archive download could not be verified."
                );

            }


            console.log(
                "[RSM Framework] Carbon download verified:",
                archiveStat.size,
                "bytes"
            );


            // -----------------------------------------------
            // EXTRACT AND INSPECT
            // -----------------------------------------------

            await inspectCarbonArchive(
                archivePath,
                extractionPath
            );


            // -----------------------------------------------
            // INSTALL CARBON
            // -----------------------------------------------

            console.log(
                "[RSM Framework] Installing Carbon into:",
                installation.serverPath
            );


            installCarbonFiles(
                extractionPath,
                installation.serverPath
            );


            // -----------------------------------------------
            // VERIFY INSTALLATION
            // -----------------------------------------------

            const installedFramework = getFrameworkStatus();


            if (installedFramework.framework !== "carbon") {

                throw new Error(
                    "Carbon files were copied, but framework detection " +
                    "could not verify the installation."
                );

            }


            console.log(
                "[RSM Framework] Carbon installation verified."
            );

            // ---------------------------------------------------
            // RECORD INSTALLED VERSION
            // ---------------------------------------------------

            saveCarbonVersionRecord(
                installation.serverPath,
                release.version
            );


            // -----------------------------------------------
            // INSTALLATION COMPLETE
            // -----------------------------------------------

            return {
                success: true
            };


        } finally {

            // -----------------------------------------------
            // REMOVE TEMPORARY FILES
            // -----------------------------------------------

            fs.rmSync(
                temporaryDirectory,
                {
                    recursive: true,
                    force: true
                }
            );

        }

    } catch (error) {

        return {
            success: false,
            error:
                error instanceof Error
                    ? error.message
                    : String(error)
        };

    }

}

// -------------------------------------------------------
// UMOD RECOVERY BACKUP
// -------------------------------------------------------

function backupUmodInstallation(serverPath: string): string {

    const backupRoot = path.join(
        path.dirname(serverPath),
        "RSM-FrameworkBackups"
    );

    fs.mkdirSync(backupRoot, { recursive: true });

    const backupPath = fs.mkdtempSync(
        path.join(backupRoot, "umod-")
    );

    const managedPath = path.join(
        serverPath,
        "RustDedicated_Data",
        "Managed"
    );

    fs.cpSync(
        managedPath,
        path.join(backupPath, "Managed"),
        { recursive: true }
    );

    const oxidePath = path.join(serverPath, "oxide");

    if (isDirectory(oxidePath)) {
        fs.cpSync(
            oxidePath,
            path.join(backupPath, "oxide"),
            { recursive: true }
        );
    }

    const compilerPath = path.join(
        serverPath,
        "OxideCompiler.exe"
    );

    if (isFile(compilerPath)) {
        fs.copyFileSync(
            compilerPath,
            path.join(backupPath, "OxideCompiler.exe")
        );
    }

    return backupPath;
}


// -------------------------------------------------------
// RESTORE UMOD FROM BACKUP
// -------------------------------------------------------

function restoreUmodInstallation(
    serverPath: string,
    backupPath: string
): void {

    // Never restore assemblies while Rust is running.

    assertServerStoppedForFileEditing();

    const managedPath = path.join(
        serverPath,
        "RustDedicated_Data",
        "Managed"
    );

    const managedBackup = path.join(
        backupPath,
        "Managed"
    );

    if (!isDirectory(managedBackup)) {
        throw new Error(
            "The uMod recovery backup is missing its Managed directory."
        );
    }

    fs.rmSync(managedPath, {
        recursive: true,
        force: true
    });

    fs.cpSync(
        managedBackup,
        managedPath,
        { recursive: true }
    );

    const oxidePath = path.join(serverPath, "oxide");
    const oxideBackup = path.join(backupPath, "oxide");

    if (isDirectory(oxideBackup)) {
        fs.cpSync(
            oxideBackup,
            oxidePath,
            {
                recursive: true,
                force: true
            }
        );
    }

    const compilerBackup = path.join(
        backupPath,
        "OxideCompiler.exe"
    );

    if (isFile(compilerBackup)) {
        fs.copyFileSync(
            compilerBackup,
            path.join(serverPath, "OxideCompiler.exe")
        );
    }

}

// -------------------------------------------------------
// UNINSTALL UMOD
// -------------------------------------------------------

async function uninstallUmod(): Promise<FrameworkUninstallResult> {

    let locked = false;
    let backupPath: string | null = null;
    let restorationStarted = false;

    try {

        const status = getFrameworkStatus();

        if (status.framework !== "umod") {
            throw new Error("uMod/Oxide is not installed.");
        }

        beginFrameworkFileOperation();
        locked = true;

        const installation = getInstallationStatus();
        const serverPath = installation.serverPath;

        // Back up the current installation.

        backupPath = backupUmodInstallation(serverPath);

        // Restore Vanilla Rust.

        restorationStarted = true;

        await restoreVanillaFromUmod(
            serverPath,
            installation.steamCMDPath
        );

        // Remove the installation record.

        fs.rmSync(
            getUmodManifestPath(serverPath),
            { force: true }
        );

        return {
            success: true,
            backupPath
        };

    } catch (error) {

        const message =
            error instanceof Error
                ? error.message
                : String(error);

        if (restorationStarted && backupPath) {

            try {

                restoreUmodInstallation(
                    getInstallationStatus().serverPath,
                    backupPath
                );

                return {
                    success: false,
                    error:
                        "uMod uninstall failed. The previous installation " +
                        "was restored.\n\n" + message
                };

            } catch (restoreError) {

                return {
                    success: false,
                    error:
                        "uMod uninstall failed and automatic restoration " +
                        "could not be completed.\n\n" +
                        `Recovery backup: ${backupPath}\n\n` +
                        String(restoreError)
                };

            }

        }

        return {
            success: false,
            error: message
        };

    } finally {

        if (locked) {
            endFrameworkFileOperation();
        }

    }

}

// -------------------------------------------------------
// SWITCH UMOD TO CARBON
// -------------------------------------------------------

async function switchUmodToCarbon(
    preserveData: boolean
): Promise<FrameworkSwitchResult> {

    let locked = false;
    let backupPath: string | null = null;
    let temporaryDirectory: string | null = null;
    let restorationStarted = false;

    try {

        const status = getFrameworkStatus();

        if (status.framework !== "umod") {
            throw new Error(
                "uMod/Oxide must be installed before switching to Carbon."
            );
        }

        beginFrameworkFileOperation();
        locked = true;

        const installation = getInstallationStatus();
        const serverPath = installation.serverPath;

        // ---------------------------------------------------
        // DOWNLOAD CARBON FIRST
        // ---------------------------------------------------

        temporaryDirectory = fs.mkdtempSync(
            path.join(os.tmpdir(), "rsm-umod-to-carbon-")
        );

        const archivePath = path.join(
            temporaryDirectory,
            "Carbon.Windows.Release.zip"
        );

        const extractionPath = path.join(
            temporaryDirectory,
            "extracted"
        );

        await downloadFrameworkArchive(
            archivePath,
            CARBON_RELEASE_API,
            "Carbon.Windows.Release.zip"
        );

        await inspectCarbonArchive(
            archivePath,
            extractionPath
        );

        // ---------------------------------------------------
        // BACK UP UMOD
        // ---------------------------------------------------

        backupPath = backupUmodInstallation(serverPath);

        // ---------------------------------------------------
        // RESTORE VANILLA
        // ---------------------------------------------------

        restorationStarted = true;

        await restoreVanillaFromUmod(
            serverPath,
            installation.steamCMDPath
        );

        // ---------------------------------------------------
        // INSTALL CARBON
        // ---------------------------------------------------

        installCarbonFiles(
            extractionPath,
            serverPath
        );

        // ---------------------------------------------------
        // MIGRATE SELECTED DATA
        // ---------------------------------------------------

        if (preserveData) {

            const migrations = [
                ["plugins", "plugins"],
                ["config", "configs"],
                ["data", "data"],
                ["lang", "lang"]
            ];

            for (const [sourceName, destinationName] of migrations) {

                const source = path.join(
                    backupPath,
                    "oxide",
                    sourceName
                );

                if (!isDirectory(source)) {
                    continue;
                }

                const destination = path.join(
                    serverPath,
                    "carbon",
                    destinationName
                );

                fs.mkdirSync(destination, {
                    recursive: true
                });

                fs.cpSync(source, destination, {
                    recursive: true,
                    force: true
                });

            }

        }

        // ---------------------------------------------------
        // VERIFY CARBON
        // ---------------------------------------------------

        if (getFrameworkStatus().framework !== "carbon") {
            throw new Error(
                "Carbon installation could not be verified."
            );
        }

        const release = await getCarbonLatestVersion();

        if (release.success && release.version) {
            saveCarbonVersionRecord(
                serverPath,
                release.version
            );
        }

        fs.rmSync(
            getUmodManifestPath(serverPath),
            { force: true }
        );

        // ---------------------------------------------------
        // HONOUR REMOVE DATA CHOICE
        // ---------------------------------------------------

        if (!preserveData) {
            fs.rmSync(
                path.join(backupPath, "oxide"),
                {
                    recursive: true,
                    force: true
                }
            );
        }

        return {
            success: true,
            backupPath
        };

    } catch (error) {

        const message =
            error instanceof Error
                ? error.message
                : String(error);

        if (restorationStarted && backupPath) {

            try {

                const serverPath =
                    getInstallationStatus().serverPath;

                // Remove the attempted Carbon installation.

                for (const component of [
                    "carbon",
                    "Carbon.targets",
                    "doorstop_config.ini",
                    "winhttp.dll"
                ]) {

                    fs.rmSync(
                        path.join(serverPath, component),
                        {
                            recursive: true,
                            force: true
                        }
                    );

                }

                restoreUmodInstallation(
                    serverPath,
                    backupPath
                );

                return {
                    success: false,
                    error:
                        "Framework switching failed. The previous " +
                        "uMod installation was restored.\n\n" +
                        message
                };

            } catch (restoreError) {

                return {
                    success: false,
                    error:
                        "Framework switching failed and restoration " +
                        "was incomplete.\n\n" +
                        `Recovery backup: ${backupPath}\n\n` +
                        String(restoreError)
                };

            }

        }

        return {
            success: false,
            error: message
        };

    } finally {

        if (temporaryDirectory) {
            fs.rmSync(temporaryDirectory, {
                recursive: true,
                force: true
            });
        }

        if (locked) {
            endFrameworkFileOperation();
        }

    }

}

// -------------------------------------------------------
// UPDATE UMOD
// -------------------------------------------------------

async function updateUmod(): Promise<FrameworkInstallResult> {

    let locked = false;
    let temporaryDirectory: string | null = null;
    let backupPath: string | null = null;
    let installationStarted = false;

    try {

        const status = getFrameworkStatus();

        if (status.framework !== "umod") {
            throw new Error("uMod/Oxide is not installed.");
        }

        beginFrameworkFileOperation();
        locked = true;

        const installation = getInstallationStatus();
        const serverPath = installation.serverPath;

        // ---------------------------------------------------
        // CHECK VERSIONS
        // ---------------------------------------------------

        const installed = getUmodInstalledVersion();
        const latest = await getUmodLatestVersionInfo();

        if (
            !installed.success ||
            !installed.version ||
            !latest.success ||
            !latest.version
        ) {
            throw new Error(
                installed.error ??
                latest.error ??
                "Unable to compare uMod versions."
            );
        }

        const comparison = compareFrameworkVersions(
            installed.version,
            latest.version
        );

        if (comparison >= 0) {
            throw new Error(
                comparison === 0
                    ? "uMod/Oxide is already up to date."
                    : "The installed uMod version is newer than the available release."
            );
        }

        // ---------------------------------------------------
        // DOWNLOAD AND INSPECT
        // ---------------------------------------------------

        temporaryDirectory = fs.mkdtempSync(
            path.join(os.tmpdir(), "rsm-umod-update-")
        );

        const archivePath = path.join(
            temporaryDirectory,
            "Oxide.Rust.zip"
        );

        const extractionPath = path.join(
            temporaryDirectory,
            "extracted"
        );

        await downloadFrameworkArchive(
            archivePath,
            UMOD_RELEASE_API,
            "Oxide.Rust.zip"
        );

        await inspectUmodArchive(
            archivePath,
            extractionPath
        );

        const managedFiles =
            collectUmodManagedFiles(extractionPath);

        if (managedFiles.length === 0) {
            throw new Error(
                "The uMod release contains no managed files."
            );
        }

        // ---------------------------------------------------
        // BACK UP CURRENT INSTALLATION
        // ---------------------------------------------------

        backupPath = backupUmodInstallation(serverPath);

        // ---------------------------------------------------
        // INSTALL UPDATE
        // ---------------------------------------------------

        assertServerStoppedForFileEditing();

        installationStarted = true;

        installUmodFiles(
            extractionPath,
            serverPath
        );

        // ---------------------------------------------------
        // VERIFY INSTALLED FILES
        // ---------------------------------------------------

        const sourceManaged = path.join(
            extractionPath,
            "RustDedicated_Data",
            "Managed"
        );

        const destinationManaged = path.join(
            serverPath,
            "RustDedicated_Data",
            "Managed"
        );

        for (const relativePath of managedFiles) {

            const source = path.join(
                sourceManaged,
                relativePath
            );

            const destination = path.join(
                destinationManaged,
                relativePath
            );

            const sourceHash = createHash("sha256")
                .update(fs.readFileSync(source))
                .digest("hex");

            const destinationHash = createHash("sha256")
                .update(fs.readFileSync(destination))
                .digest("hex");

            if (sourceHash !== destinationHash) {
                throw new Error(
                    `uMod update verification failed: ${relativePath}`
                );
            }

        }

        if (getFrameworkStatus().framework !== "umod") {
            throw new Error(
                "uMod framework detection failed after updating."
            );
        }

        // ---------------------------------------------------
        // SAVE INSTALLED VERSION
        // ---------------------------------------------------

        saveUmodInstallationManifest(
            serverPath,
            latest.version,
            managedFiles
        );

        console.log(
            "[RSM Framework] uMod updated successfully:",
            latest.version
        );

        return { success: true };

    } catch (error) {

        const message =
            error instanceof Error
                ? error.message
                : String(error);

        if (installationStarted && backupPath) {

            try {

                restoreUmodInstallation(
                    getInstallationStatus().serverPath,
                    backupPath
                );

                return {
                    success: false,
                    error:
                        "uMod update failed. The previous installation " +
                        "was restored.\n\n" + message
                };

            } catch (restoreError) {

                return {
                    success: false,
                    error:
                        "uMod update failed and restoration was incomplete.\n\n" +
                        `Recovery backup: ${backupPath}\n\n` +
                        String(restoreError)
                };

            }

        }

        return {
            success: false,
            error: message
        };

    } finally {

        if (temporaryDirectory) {

            fs.rmSync(
                temporaryDirectory,
                {
                    recursive: true,
                    force: true
                }
            );

        }

        if (locked) {
            endFrameworkFileOperation();
        }

    }

}

// -------------------------------------------------------
// UMOD INSTALLATION
// -------------------------------------------------------

async function installUmod(): Promise<FrameworkInstallResult> {

    try {

        // -----------------------------------------------
        // CHECK RUST INSTALLATION
        // -----------------------------------------------

        const installation = getInstallationStatus();

        if (!installation.configured) {
            throw new Error(
                "Please configure your Rust server workspace first."
            );
        }

        if (!installation.rustInstalled) {
            throw new Error(
                "Rust Dedicated Server must be installed before installing uMod."
            );
        }


        // -----------------------------------------------
        // CHECK SERVER PROCESS
        // -----------------------------------------------

        const processStatus = getServerProcessStatus();

        if (
            processStatus.state !== "stopped" &&
            processStatus.state !== "failed"
        ) {
            throw new Error(
                "Please stop the Rust server before installing uMod."
            );
        }


        // -----------------------------------------------
        // CHECK EXISTING FRAMEWORK
        // -----------------------------------------------

        const frameworkStatus = getFrameworkStatus();

        if (frameworkStatus.framework !== "vanilla") {

            throw new Error(
                "A framework is already installed or the installation " +
                "requires attention. uMod can only be installed on a " +
                "Vanilla Rust server."
            );

        }


        // -----------------------------------------------
        // DOWNLOAD UMOD ARCHIVE
        // -----------------------------------------------

        const temporaryDirectory = fs.mkdtempSync(
            path.join(os.tmpdir(), "rsm-umod-")
        );

        const archivePath = path.join(
            temporaryDirectory,
            "Oxide.Rust.zip"
        );


        try {

            await downloadFrameworkArchive(
                archivePath,
                UMOD_RELEASE_API,
                "Oxide.Rust.zip"
            );

            // -----------------------------------------------
            // EXTRACT AND INSPECT UMOD
            // -----------------------------------------------

            const extractionPath = path.join(
                temporaryDirectory,
                "extracted"
            );


            await inspectUmodArchive(
                archivePath,
                extractionPath
            );


            // -----------------------------------------------
            // VERIFY DOWNLOAD
            // -----------------------------------------------

            const archiveStat = fs.statSync(archivePath);

            if (
                !archiveStat.isFile() ||
                archiveStat.size === 0
            ) {
                throw new Error(
                    "uMod archive download could not be verified."
                );
            }


            console.log(
                "[RSM Framework] uMod download verified:",
                archiveStat.size,
                "bytes"
            );



            // -----------------------------------------------
            // INSTALL UMOD
            // -----------------------------------------------

            console.log(
                "[RSM Framework] Installing uMod into:",
                installation.serverPath
            );


            installUmodFiles(
                extractionPath,
                installation.serverPath
            );


            // -----------------------------------------------
            // VERIFY INSTALLATION
            // -----------------------------------------------

            const installedFramework = getFrameworkStatus();


            if (installedFramework.framework !== "umod") {

                throw new Error(
                    "uMod files were copied, but framework detection " +
                    "could not verify the installation."
                );

            }


            console.log(
                "[RSM Framework] uMod installation verified."
            );

            // ---------------------------------------------------
            // RECORD UMOD INSTALLATION
            // ---------------------------------------------------

            try {

                const managedFiles =
                    collectUmodManagedFiles(extractionPath);

                const version =
                    await getUmodLatestVersion();

                saveUmodInstallationManifest(
                    installation.serverPath,
                    version,
                    managedFiles
                );

                console.log(
                    "[RSM Framework] uMod installation manifest saved:",
                    managedFiles.length,
                    "managed files."
                );

            } catch (error) {

                console.warn(
                    "[RSM Framework] uMod installed, but its installation manifest could not be saved:",
                    error
                );

            }


            // -----------------------------------------------
            // INSTALLATION COMPLETE
            // -----------------------------------------------

            return {
                success: true
            };


        } finally {

            fs.rmSync(
                temporaryDirectory,
                {
                    recursive: true,
                    force: true
                }
            );

        }


    } catch (error) {

        return {
            success: false,
            error:
                error instanceof Error
                    ? error.message
                    : String(error)
        };

    }

}

// -------------------------------------------------------
// INSTALLED PLUGIN COUNT
// -------------------------------------------------------

type PluginCountResult =
    | {
        success: true;
        count: number;
    }
    | {
        success: false;
        error: string;
    };


function getInstalledPluginCount(): PluginCountResult {

    try {

        const status = getFrameworkStatus();

        // Vanilla servers do not use framework plugins.

        if (status.framework === "vanilla") {
            return {
                success: true,
                count: 0
            };
        }

        if (
            status.framework !== "carbon" &&
            status.framework !== "umod"
        ) {
            throw new Error(
                "A valid framework installation could not be detected."
            );
        }

        const pluginPath = path.join(
            status.serverPath,
            status.framework === "carbon"
                ? "carbon"
                : "oxide",
            "plugins"
        );

        if (!fs.existsSync(pluginPath)) {
            return {
                success: true,
                count: 0
            };
        }

        if (!isDirectory(pluginPath)) {
            throw new Error(
                "The framework plugin location is not a directory."
            );
        }

        const count = fs.readdirSync(
            pluginPath,
            { withFileTypes: true }
        ).filter(entry =>
            entry.isFile() &&
            entry.name.toLowerCase().endsWith(".cs")
        ).length;

        return {
            success: true,
            count
        };

    } catch (error) {

        return {
            success: false,
            error:
                error instanceof Error
                    ? error.message
                    : String(error)
        };

    }

}

// -------------------------------------------------------
// CARBON CONFIGURATION TYPES
// -------------------------------------------------------

type CarbonConfigValue =
    | string
    | number
    | boolean
    | null
    | CarbonConfigValue[]
    | { [key: string]: CarbonConfigValue };

type CarbonConfigObject = {
    [key: string]: CarbonConfigValue;
};

type CarbonConfigLoadResult =
    | {
        success: true;
        available: true;
        config: CarbonConfigObject;
        revision: string;
    }
    | {
        success: true;
        available: false;
        message: string;
    }
    | {
        success: false;
        error: string;
    };

type CarbonConfigSaveResult =
    | {
        success: true;
        revision: string;
    }
    | {
        success: false;
        error: string;
    };


// -------------------------------------------------------
// CARBON CONFIGURATION PATH
// -------------------------------------------------------

function getCarbonConfigPath(): string {

    const status = getFrameworkStatus();

    if (status.framework !== "carbon") {
        throw new Error(
            "Carbon must be installed to access its configuration."
        );
    }

    return path.join(
        status.serverPath,
        "carbon",
        "config.json"
    );

}


// -------------------------------------------------------
// CONFIGURATION REVISION
// -------------------------------------------------------

function getCarbonConfigRevision(content: string): string {

    return createHash("sha256")
        .update(content)
        .digest("hex");

}


// -------------------------------------------------------
// VALIDATE CONFIGURATION VALUE
// -------------------------------------------------------

function validateCarbonConfigValue(
    value: CarbonConfigValue,
    original: CarbonConfigValue,
    fieldPath: string
): void {

    if (original === null) {

        if (
            value !== null &&
            typeof value !== "string"
        ) {
            throw new Error(
                `${fieldPath} must be text or empty.`
            );
        }

        return;
    }

    if (typeof original === "boolean") {

        if (typeof value !== "boolean") {
            throw new Error(
                `${fieldPath} must be enabled or disabled.`
            );
        }

        return;
    }

    if (typeof original === "number") {

        if (
            typeof value !== "number" ||
            !Number.isFinite(value)
        ) {
            throw new Error(
                `${fieldPath} must contain a valid number.`
            );
        }

        return;
    }

    if (typeof original === "string") {

        if (typeof value !== "string") {
            throw new Error(
                `${fieldPath} must contain text.`
            );
        }

        // Carbon permits some deliberately empty strings.

        const optionalFields = new Set([
            "Debugging.ScriptDebuggingOrigin"
        ]);

        if (
            !optionalFields.has(fieldPath) &&
            value.trim().length === 0
        ) {
            throw new Error(
                `${fieldPath} cannot be empty.`
            );
        }

        return;
    }

    if (Array.isArray(original)) {

        if (!Array.isArray(value)) {
            throw new Error(
                `${fieldPath} must be a list.`
            );
        }

        for (let index = 0; index < value.length; index++) {

            const template =
                original[index] ?? original[0];

            if (template !== undefined) {

                validateCarbonConfigValue(
                    value[index],
                    template,
                    `${fieldPath}[${index}]`
                );

            }

        }

        return;
    }

    if (
        typeof original === "object" &&
        original !== null
    ) {

        if (
            typeof value !== "object" ||
            value === null ||
            Array.isArray(value)
        ) {
            throw new Error(
                `${fieldPath} must be an object.`
            );
        }

        for (const [key, originalValue] of Object.entries(original)) {

            if (!(key in value)) {
                throw new Error(
                    `${fieldPath}.${key} is missing.`
                );
            }

            validateCarbonConfigValue(
                value[key],
                originalValue,
                fieldPath ? `${fieldPath}.${key}` : key
            );

        }

    }

}


// -------------------------------------------------------
// LOAD CARBON CONFIGURATION
// -------------------------------------------------------

function loadCarbonConfiguration(): CarbonConfigLoadResult {

    try {

        const configPath = getCarbonConfigPath();

        if (!isFile(configPath)) {

            return {
                success: true,
                available: false,
                message:
                    "Carbon has not generated its configuration file yet. " +
                    "Start your Rust server and allow Carbon to complete " +
                    "its first startup, then stop the server and return here."
            };

        }

        const content = fs.readFileSync(
            configPath,
            "utf8"
        );

        const config = JSON.parse(content) as CarbonConfigObject;

        if (
            typeof config !== "object" ||
            config === null ||
            Array.isArray(config)
        ) {
            throw new Error(
                "Carbon configuration must contain a JSON object."
            );
        }

        return {
            success: true,
            available: true,
            config,
            revision: getCarbonConfigRevision(content)
        };

    } catch (error) {

        return {
            success: false,
            error:
                error instanceof Error
                    ? error.message
                    : String(error)
        };

    }

}


// -------------------------------------------------------
// SAVE CARBON CONFIGURATION
// -------------------------------------------------------

function saveCarbonConfiguration(
    config: CarbonConfigObject,
    revision: string
): CarbonConfigSaveResult {

    try {

        assertServerStoppedForFileEditing();

        const configPath = getCarbonConfigPath();

        if (!isFile(configPath)) {
            throw new Error(
                "Carbon configuration does not exist yet."
            );
        }

        if (
            typeof revision !== "string" ||
            !/^[a-f0-9]{64}$/.test(revision)
        ) {
            throw new Error(
                "Invalid configuration revision."
            );
        }

        if (
            typeof config !== "object" ||
            config === null ||
            Array.isArray(config)
        ) {
            throw new Error(
                "Invalid Carbon configuration."
            );
        }

        const currentContent = fs.readFileSync(
            configPath,
            "utf8"
        );

        const currentRevision =
            getCarbonConfigRevision(currentContent);

        if (currentRevision !== revision) {
            throw new Error(
                "Carbon configuration has changed since this page " +
                "was loaded. Reload the page before saving."
            );
        }

        const currentConfig =
            JSON.parse(currentContent) as CarbonConfigObject;

        validateCarbonConfigValue(
            config,
            currentConfig,
            ""
        );

        // Preserve properties not present in the submitted form.

        function mergeConfig(
            original: CarbonConfigObject,
            updated: CarbonConfigObject
        ): CarbonConfigObject {

            const result: CarbonConfigObject = {
                ...original
            };

            for (const [key, value] of Object.entries(updated)) {

                if (!(key in original)) {
                    continue;
                }

                const originalValue = original[key];

                if (
                    originalValue !== null &&
                    !Array.isArray(originalValue) &&
                    typeof originalValue === "object" &&
                    value !== null &&
                    !Array.isArray(value) &&
                    typeof value === "object"
                ) {

                    result[key] = mergeConfig(
                        originalValue,
                        value
                    );

                } else {

                    result[key] = value;

                }

            }

            return result;

        }

        const mergedConfig = mergeConfig(
            currentConfig,
            config
        );

        const updatedContent =
            JSON.stringify(mergedConfig, null, 2) + "\n";

        const temporaryPath =
            configPath + ".rsm-tmp";

        try {

            fs.writeFileSync(
                temporaryPath,
                updatedContent,
                {
                    encoding: "utf8",
                    flag: "wx"
                }
            );

            // Recheck before replacing the live file.

            assertServerStoppedForFileEditing();

            if (
                getCarbonConfigRevision(
                    fs.readFileSync(configPath, "utf8")
                ) !== revision
            ) {
                throw new Error(
                    "Carbon configuration changed during saving."
                );
            }

            fs.renameSync(
                temporaryPath,
                configPath
            );

        } finally {

            if (isFile(temporaryPath)) {
                fs.rmSync(temporaryPath, { force: true });
            }

        }

        return {
            success: true,
            revision: getCarbonConfigRevision(updatedContent)
        };

    } catch (error) {

        return {
            success: false,
            error:
                error instanceof Error
                    ? error.message
                    : String(error)
        };

    }

}

// -------------------------------------------------------
// UMOD / OXIDE CONFIGURATION
// -------------------------------------------------------

type UmodConfigValue =
    | string
    | number
    | boolean
    | null
    | UmodConfigValue[]
    | { [key: string]: UmodConfigValue };

type UmodConfigObject = {
    [key: string]: UmodConfigValue;
};

type UmodConfigLoadResult =
    | {
        success: true;
        available: true;
        config: UmodConfigObject;
        revision: string;
    }
    | {
        success: true;
        available: false;
        message: string;
    }
    | {
        success: false;
        error: string;
    };

type UmodConfigSaveResult =
    | {
        success: true;
        revision: string;
    }
    | {
        success: false;
        error: string;
    };


// -------------------------------------------------------
// CONFIGURATION PATH
// -------------------------------------------------------

function getUmodConfigPath(): string {

    const status = getFrameworkStatus();

    if (status.framework !== "umod") {
        throw new Error(
            "uMod/Oxide must be installed to access its configuration."
        );
    }

    return path.join(
        status.serverPath,
        "oxide",
        "oxide.config.json"
    );

}


// -------------------------------------------------------
// CONFIGURATION REVISION
// -------------------------------------------------------

function getUmodConfigRevision(content: string): string {

    return createHash("sha256")
        .update(content)
        .digest("hex");

}


// -------------------------------------------------------
// VALIDATE CONFIGURATION STRUCTURE
// -------------------------------------------------------

function validateUmodConfigValue(
    updated: UmodConfigValue,
    original: UmodConfigValue,
    fieldPath: string
): void {

    if (original === null) {

        if (updated !== null && typeof updated !== "string") {
            throw new Error(
                `${fieldPath} must contain text or null.`
            );
        }

        return;
    }

    if (typeof original === "boolean") {

        if (typeof updated !== "boolean") {
            throw new Error(
                `${fieldPath} must be enabled or disabled.`
            );
        }

        return;
    }

    if (typeof original === "number") {

        if (
            typeof updated !== "number" ||
            !Number.isFinite(updated)
        ) {
            throw new Error(
                `${fieldPath} must contain a valid number.`
            );
        }

        return;
    }

    if (typeof original === "string") {

        if (typeof updated !== "string") {
            throw new Error(
                `${fieldPath} must contain text.`
            );
        }

        return;
    }

    if (Array.isArray(original)) {

        if (!Array.isArray(updated)) {
            throw new Error(
                `${fieldPath} must remain a list.`
            );
        }

        for (let index = 0; index < updated.length; index++) {

            const template =
                original[index] ?? original[0];

            if (template !== undefined) {

                validateUmodConfigValue(
                    updated[index],
                    template,
                    `${fieldPath}[${index}]`
                );

            } else if (typeof updated[index] !== "string") {

                throw new Error(
                    `${fieldPath}[${index}] must contain text.`
                );

            }

        }

        return;
    }

    if (
        typeof original === "object" &&
        original !== null
    ) {

        if (
            typeof updated !== "object" ||
            updated === null ||
            Array.isArray(updated)
        ) {
            throw new Error(
                `${fieldPath} must remain an object.`
            );
        }

        for (const [key, value] of Object.entries(original)) {

            if (!Object.prototype.hasOwnProperty.call(updated, key)) {
                throw new Error(
                    `${fieldPath}.${key} is missing.`
                );
            }

            validateUmodConfigValue(
                updated[key],
                value,
                fieldPath ? `${fieldPath}.${key}` : key
            );

        }

    }

}


// -------------------------------------------------------
// VALIDATE UMOD SETTINGS
// -------------------------------------------------------

function validateUmodSettings(
    config: UmodConfigObject
): void {

    const options = config.Options as UmodConfigObject;
    const commands = config.Commands as UmodConfigObject;
    const compiler = config["Plugin Compiler"] as UmodConfigObject;
    const rcon = config.OxideRcon as UmodConfigObject;

    function requiredText(
        value: unknown,
        label: string
    ): void {

        if (
            typeof value !== "string" ||
            value.trim().length === 0
        ) {
            throw new Error(
                `${label} cannot be empty.`
            );
        }

    }

    const groups = options.DefaultGroups as UmodConfigObject;

    requiredText(
        groups.Players,
        "Default Players Group"
    );

    requiredText(
        groups.Administrators,
        "Default Administrators Group"
    );

    requiredText(
        options.WebRequestIP,
        "Web Request IP"
    );

    const prefixes =
        commands["Chat command prefixes"];

    if (
        !Array.isArray(prefixes) ||
        prefixes.length === 0 ||
        !prefixes.every(
            prefix =>
                typeof prefix === "string" &&
                prefix.trim().length > 0
        )
    ) {
        throw new Error(
            "At least one valid chat command prefix is required."
        );
    }

    const idleSeconds =
        compiler["Seconds before idle"];

    if (
        !Number.isInteger(idleSeconds) ||
        (idleSeconds as number) <= 0
    ) {
        throw new Error(
            "Compiler idle timeout must be a positive whole number."
        );
    }

    for (const key of [
        "Preprocessor directives",
        "Ignored Publicizer References"
    ]) {

        const values = compiler[key];

        if (
            !Array.isArray(values) ||
            !values.every(
                value => typeof value === "string"
            )
        ) {
            throw new Error(
                `${key} must contain a list of text values.`
            );
        }

    }

    const port = rcon.Port;

    if (
        !Number.isInteger(port) ||
        (port as number) < 1 ||
        (port as number) > 65535
    ) {
        throw new Error(
            "Oxide RCON port must be between 1 and 65535."
        );
    }

    if (rcon.Enabled === true) {

        requiredText(
            rcon.Password,
            "Oxide RCON Password"
        );

    }

}


// -------------------------------------------------------
// LOAD UMOD CONFIGURATION
// -------------------------------------------------------

function loadUmodConfiguration(): UmodConfigLoadResult {

    try {

        const configPath = getUmodConfigPath();

        if (!isFile(configPath)) {

            return {
                success: true,
                available: false,
                message:
                    "Oxide has not generated its configuration file yet. " +
                    "Start your Rust server with uMod/Oxide installed, " +
                    "allow the framework to initialise, then stop the " +
                    "server before returning to this page."
            };

        }

        const content = fs.readFileSync(
            configPath,
            "utf8"
        );

        const config =
            JSON.parse(content) as UmodConfigObject;

        if (
            !config ||
            typeof config !== "object" ||
            Array.isArray(config)
        ) {
            throw new Error(
                "Oxide configuration must contain a JSON object."
            );
        }

        return {
            success: true,
            available: true,
            config,
            revision: getUmodConfigRevision(content)
        };

    } catch (error) {

        return {
            success: false,
            error:
                error instanceof Error
                    ? error.message
                    : String(error)
        };

    }

}


// -------------------------------------------------------
// SAVE UMOD CONFIGURATION
// -------------------------------------------------------

function saveUmodConfiguration(
    config: UmodConfigObject,
    revision: string
): UmodConfigSaveResult {

    try {

        assertServerStoppedForFileEditing();

        const configPath = getUmodConfigPath();

        if (!isFile(configPath)) {
            throw new Error(
                "Oxide configuration does not exist yet."
            );
        }

        if (
            typeof revision !== "string" ||
            !/^[a-f0-9]{64}$/.test(revision)
        ) {
            throw new Error(
                "Invalid configuration revision."
            );
        }

        if (
            !config ||
            typeof config !== "object" ||
            Array.isArray(config)
        ) {
            throw new Error(
                "Invalid Oxide configuration."
            );
        }

        const currentContent = fs.readFileSync(
            configPath,
            "utf8"
        );

        if (
            getUmodConfigRevision(currentContent) !== revision
        ) {
            throw new Error(
                "Oxide configuration has changed since this page " +
                "was loaded. Reload the page before saving."
            );
        }

        const original =
            JSON.parse(currentContent) as UmodConfigObject;

        validateUmodConfigValue(
            config,
            original,
            ""
        );

        validateUmodSettings(config);

        // Preserve original properties and nested values.

        function mergeConfig(
            existing: UmodConfigObject,
            updated: UmodConfigObject
        ): UmodConfigObject {

            const result: UmodConfigObject = {
                ...existing
            };

            for (const [key, value] of Object.entries(updated)) {

                if (!(key in existing)) {
                    continue;
                }

                const oldValue = existing[key];

                if (
                    oldValue !== null &&
                    typeof oldValue === "object" &&
                    !Array.isArray(oldValue) &&
                    value !== null &&
                    typeof value === "object" &&
                    !Array.isArray(value)
                ) {

                    result[key] = mergeConfig(
                        oldValue,
                        value
                    );

                } else {

                    result[key] = value;

                }

            }

            return result;

        }

        const merged = mergeConfig(
            original,
            config
        );

        const updatedContent =
            JSON.stringify(merged, null, 2) + "\n";

        const temporaryPath =
            configPath + ".rsm-tmp";

        try {

            fs.writeFileSync(
                temporaryPath,
                updatedContent,
                {
                    encoding: "utf8",
                    flag: "wx"
                }
            );

            assertServerStoppedForFileEditing();

            if (
                getUmodConfigRevision(
                    fs.readFileSync(configPath, "utf8")
                ) !== revision
            ) {
                throw new Error(
                    "Oxide configuration changed during saving."
                );
            }

            fs.renameSync(
                temporaryPath,
                configPath
            );

        } finally {

            if (isFile(temporaryPath)) {
                fs.rmSync(
                    temporaryPath,
                    { force: true }
                );
            }

        }

        return {
            success: true,
            revision: getUmodConfigRevision(updatedContent)
        };

    } catch (error) {

        return {
            success: false,
            error:
                error instanceof Error
                    ? error.message
                    : String(error)
        };

    }

}

// -------------------------------------------------------
// CARBON MODULES
// -------------------------------------------------------

const CARBON_MODULE_NAMES = [
    "Admin",
    "AdminExtensions",
    "AutoWipe",
    "ColorPicker",
    "DatePicker",
    "File",
    "GatherManager",
    "Hammer",
    "ImageDatabase",
    "Modal",
    "SelectiveEAC",
    "StackManager",
    "Vanish",
    "Whitelist"
] as const;

type CarbonModuleName =
    typeof CARBON_MODULE_NAMES[number];

interface CarbonModuleConfig {
    Enabled: boolean;
    Config: Record<string, unknown>;
    Version: string | null;
    [key: string]: unknown;
}

type CarbonModuleLoadResult =
    | {
        success: true;
        modules: {
            name: CarbonModuleName;
            enabled: boolean;
        }[];
    }
    | {
        success: false;
        error: string;
    };

type CarbonModuleConfigResult =
    | {
        success: true;
        config: CarbonModuleConfig;
        revision: string;
    }
    | {
        success: false;
        error: string;
    };

type CarbonModuleSaveResult =
    | {
        success: true;
        revision: string;
    }
    | {
        success: false;
        error: string;
    };


// -------------------------------------------------------
// MODULE CONFIGURATION PATH
// -------------------------------------------------------

function getCarbonModuleConfigPath(
    moduleName: string
): string {

    if (
        !CARBON_MODULE_NAMES.includes(
            moduleName as CarbonModuleName
        )
    ) {
        throw new Error(
            "Unknown Carbon module."
        );
    }

    const status = getFrameworkStatus();

    if (status.framework !== "carbon") {
        throw new Error(
            "Carbon is not installed."
        );
    }

    return path.join(
        status.serverPath,
        "carbon",
        "modules",
        moduleName,
        "config.json"
    );

}


// -------------------------------------------------------
// READ MODULE CONFIGURATION
// -------------------------------------------------------

function readCarbonModuleConfig(
    moduleName: string
): {
    config: CarbonModuleConfig;
    revision: string;
} {

    const filePath =
        getCarbonModuleConfigPath(moduleName);

    if (!isFile(filePath)) {
        throw new Error(
            `${moduleName} configuration is not available. ` +
            "Start the Rust server to allow Carbon to " +
            "generate its module files."
        );
    }

    const content = fs.readFileSync(
        filePath,
        "utf8"
    );

    const config = JSON.parse(content) as CarbonModuleConfig;

    if (
        !config ||
        typeof config !== "object" ||
        Array.isArray(config) ||
        typeof config.Enabled !== "boolean" ||
        !config.Config ||
        typeof config.Config !== "object" ||
        Array.isArray(config.Config)
    ) {
        throw new Error(
            `Invalid configuration for ${moduleName}.`
        );
    }

    return {
        config,
        revision: createHash("sha256")
            .update(content)
            .digest("hex")
    };

}


// -------------------------------------------------------
// LIST CARBON MODULES
// -------------------------------------------------------

function listCarbonModules(): CarbonModuleLoadResult {

    try {

        const modules = CARBON_MODULE_NAMES.map(name => {

            const result = readCarbonModuleConfig(name);

            return {
                name,
                enabled: result.config.Enabled
            };

        });

        return {
            success: true,
            modules
        };

    } catch (error) {

        return {
            success: false,
            error:
                error instanceof Error
                    ? error.message
                    : String(error)
        };

    }

}


// -------------------------------------------------------
// LOAD INDIVIDUAL MODULE
// -------------------------------------------------------

function loadCarbonModule(
    moduleName: string
): CarbonModuleConfigResult {

    try {

        return {
            success: true,
            ...readCarbonModuleConfig(moduleName)
        };

    } catch (error) {

        return {
            success: false,
            error:
                error instanceof Error
                    ? error.message
                    : String(error)
        };

    }

}

// -------------------------------------------------------
// VALIDATE CARBON MODULE CONFIGURATION
// -------------------------------------------------------

function validateCarbonModuleValue(
    original: unknown,
    updated: unknown,
    fieldPath: string
): void {

    // ---------------------------------------------------
    // NULL VALUES
    // ---------------------------------------------------

    if (original === null) {

        if (updated !== null) {
            throw new Error(
                `${fieldPath} must remain null until its ` +
                "configuration format is established."
            );
        }

        return;
    }

    // ---------------------------------------------------
    // BOOLEANS
    // ---------------------------------------------------

    if (typeof original === "boolean") {

        if (typeof updated !== "boolean") {
            throw new Error(
                `${fieldPath} must be enabled or disabled.`
            );
        }

        return;
    }

    // ---------------------------------------------------
    // NUMBERS
    // ---------------------------------------------------

    if (typeof original === "number") {

        if (
            typeof updated !== "number" ||
            !Number.isFinite(updated)
        ) {
            throw new Error(
                `${fieldPath} must contain a valid number.`
            );
        }

        return;
    }

    // ---------------------------------------------------
    // STRINGS
    // ---------------------------------------------------

    if (typeof original === "string") {

        if (typeof updated !== "string") {
            throw new Error(
                `${fieldPath} must contain text.`
            );
        }

        return;
    }

    // ---------------------------------------------------
    // ARRAYS
    // ---------------------------------------------------

    if (Array.isArray(original)) {

        if (!Array.isArray(updated)) {
            throw new Error(
                `${fieldPath} must remain a list.`
            );
        }

        for (let index = 0; index < updated.length; index++) {

            const template =
                original[index] ?? original[0];

            if (template !== undefined) {

                validateCarbonModuleValue(
                    template,
                    updated[index],
                    `${fieldPath}[${index}]`
                );

            }

        }

        return;
    }

    // ---------------------------------------------------
    // OBJECTS
    // ---------------------------------------------------

    if (
        typeof original === "object" &&
        original !== null
    ) {

        if (
            typeof updated !== "object" ||
            updated === null ||
            Array.isArray(updated)
        ) {
            throw new Error(
                `${fieldPath} must remain an object.`
            );
        }

        const originalObject =
            original as Record<string, unknown>;

        const updatedObject =
            updated as Record<string, unknown>;

        for (const [key, originalValue] of Object.entries(
            originalObject
        )) {

            if (!Object.prototype.hasOwnProperty.call(
                updatedObject,
                key
            )) {
                throw new Error(
                    `${fieldPath}.${key} is missing.`
                );
            }

            validateCarbonModuleValue(
                originalValue,
                updatedObject[key],
                `${fieldPath}.${key}`
            );

        }

    }

}

// -------------------------------------------------------
// MODULE-SPECIFIC VALIDATION
// -------------------------------------------------------

function validateCarbonModuleSettings(
    moduleName: string,
    config: CarbonModuleConfig
): void {

    const settings = config.Config;

    // ---------------------------------------------------
    // REQUIRED TEXT
    // ---------------------------------------------------

    function requireText(
        value: unknown,
        fieldName: string
    ): void {

        if (
            typeof value !== "string" ||
            value.trim().length === 0
        ) {
            throw new Error(
                `${fieldName} cannot be empty.`
            );
        }

    }

    // ---------------------------------------------------
    // NON-NEGATIVE NUMBERS
    // ---------------------------------------------------

    function requireNonNegative(
        value: unknown,
        fieldName: string
    ): void {

        if (
            typeof value !== "number" ||
            !Number.isFinite(value) ||
            value < 0
        ) {
            throw new Error(
                `${fieldName} must be zero or greater.`
            );
        }

    }

    // ---------------------------------------------------
    // AUTH LEVELS
    // ---------------------------------------------------

    if (moduleName === "Admin") {

        const minimum = settings.MinimumAuthLevel;
        const maximum = settings.MaximumAuthLevel;

        if (
            !Number.isInteger(minimum) ||
            !Number.isInteger(maximum) ||
            (minimum as number) > (maximum as number)
        ) {
            throw new Error(
                "Admin authorisation levels must be whole " +
                "numbers, and Minimum Auth Level cannot " +
                "exceed Maximum Auth Level."
            );
        }

    }

    if (moduleName === "Hammer") {

        const level = settings.MinimumAuthLevel;

        if (
            !Number.isInteger(level) ||
            (level as number) < 0
        ) {
            throw new Error(
                "Hammer Minimum Auth Level must be a " +
                "non-negative whole number."
            );
        }

    }

    // ---------------------------------------------------
    // ADMIN EXTENSIONS
    // ---------------------------------------------------

    if (moduleName === "AdminExtensions") {

        const filter = settings.NameFilter as
            Record<string, unknown>;

        const mode =
            filter["Mode (0=None 1=Kick 2=Rename)"];

        if (
            mode !== 0 &&
            mode !== 1 &&
            mode !== 2
        ) {
            throw new Error(
                "Name Filter Mode must be Disabled, Kick or Rename."
            );
        }

        for (const [name, value] of Object.entries(settings)) {

            if (
                name === "NameFilter" ||
                typeof value !== "object" ||
                value === null ||
                Array.isArray(value)
            ) {
                continue;
            }

            const command =
                value as Record<string, unknown>;

            requireText(
                command.Command,
                `${name} Command`
            );

            requireText(
                command.Permission,
                `${name} Permission`
            );

        }

        requireText(
            filter.BypassPermission,
            "Name Filter Bypass Permission"
        );

    }

    // ---------------------------------------------------
    // GATHER MANAGER
    // ---------------------------------------------------

    if (moduleName === "GatherManager") {

        for (const groupName of [
            "Quarry",
            "Excavator",
            "Pickup",
            "Gather"
        ]) {

            const group = settings[groupName] as
                Record<string, unknown>;

            for (const [item, multiplier] of Object.entries(group)) {

                requireNonNegative(
                    multiplier,
                    `${groupName}.${item}`
                );

            }

        }

    }

    // ---------------------------------------------------
    // STACK MANAGER
    // ---------------------------------------------------

    if (moduleName === "StackManager") {

        requireNonNegative(
            settings.GlobalMultiplier,
            "Global Multiplier"
        );

        requireNonNegative(
            settings.GlobalItemsMultiplier,
            "Global Items Multiplier"
        );

        for (const groupName of [
            "Categories",
            "Items"
        ]) {

            const group = settings[groupName] as
                Record<string, unknown>;

            for (const [item, multiplier] of Object.entries(group)) {

                requireNonNegative(
                    multiplier,
                    `${groupName}.${item}`
                );

            }

        }

        const blacklist = settings.Blacklist as string[];

        for (const item of blacklist) {

            requireText(
                item,
                "Stacking Blacklist Entry"
            );

        }

    }

    // ---------------------------------------------------
    // IMAGE DATABASE
    // ---------------------------------------------------

    if (moduleName === "ImageDatabase") {

        const timeout = settings.TimeoutPerUrl;

        if (
            typeof timeout !== "number" ||
            !Number.isFinite(timeout) ||
            timeout <= 0
        ) {
            throw new Error(
                "Image Database Timeout Per URL must be greater than zero."
            );
        }

    }

    // ---------------------------------------------------
    // PERMISSION SETTINGS
    // ---------------------------------------------------

    if (moduleName === "Whitelist") {

        requireText(
            settings.BypassPermission,
            "Whitelist Bypass Permission"
        );

        requireText(
            settings.BypassGroup,
            "Whitelist Bypass Group"
        );

    }

    if (moduleName === "SelectiveEAC") {

        requireText(
            settings.UsePermission,
            "Selective EAC Permission"
        );

        requireText(
            settings.UseGroup,
            "Selective EAC Group"
        );

    }

    // ---------------------------------------------------
    // VANISH
    // ---------------------------------------------------

    if (moduleName === "Vanish") {

        requireText(
            settings.VanishPermission,
            "Vanish Permission"
        );

        requireText(
            settings.VanishCommand,
            "Vanish Command"
        );

        const anchor =
            settings["InvisibleTextAnchor [Anchor]"];

        if (
            !Number.isInteger(anchor) ||
            (anchor as number) < 0 ||
            (anchor as number) > 8
        ) {
            throw new Error(
                "Vanish Text Anchor must be a whole number from 0 to 8."
            );
        }

        for (const key of [
            "InvisibleTextAnchorX",
            "InvisibleTextAnchorY",
            "InvisibleIconMinAnchor",
            "InvisibleIconMaxAnchor",
            "InvisibleIconMinOffset",
            "InvisibleIconMaxOffset"
        ]) {

            const values = settings[key];

            if (
                !Array.isArray(values) ||
                values.length !== 2 ||
                !values.every(
                    value =>
                        typeof value === "number" &&
                        Number.isFinite(value)
                )
            ) {
                throw new Error(
                    `${key} must contain exactly two valid numbers.`
                );
            }

        }

    }

}

// -------------------------------------------------------
// SAVE MODULE CONFIGURATION
// -------------------------------------------------------

function saveCarbonModule(
    moduleName: string,
    config: CarbonModuleConfig,
    revision: string
): CarbonModuleSaveResult {

    try {

        assertServerStoppedForFileEditing();

        const filePath =
            getCarbonModuleConfigPath(moduleName);

        const current =
            readCarbonModuleConfig(moduleName);

        if (
            typeof revision !== "string" ||
            current.revision !== revision
        ) {
            throw new Error(
                "The module configuration has changed. " +
                "Reopen the module before saving."
            );
        }

        if (
            !config ||
            typeof config !== "object" ||
            Array.isArray(config) ||
            typeof config.Enabled !== "boolean" ||
            !config.Config ||
            typeof config.Config !== "object" ||
            Array.isArray(config.Config)
        ) {
            throw new Error(
                "Invalid module configuration."
            );
        }

        // Preserve the module version and any
        // additional properties in the existing file.

        // -------------------------------------------------------
        // VALIDATE SUBMITTED CONFIGURATION
        // -------------------------------------------------------

        validateCarbonModuleValue(
            current.config.Config,
            config.Config,
            `${moduleName}.Config`
        );


        // -------------------------------------------------------
        // PRESERVE EXISTING MODULE METADATA
        // -------------------------------------------------------

        const updated: CarbonModuleConfig = {
            ...current.config,
            Enabled: config.Enabled,
            Config: {
                ...current.config.Config,
                ...config.Config
            }
        };


        // -------------------------------------------------------
        // VALIDATE MODULE-SPECIFIC SETTINGS
        // -------------------------------------------------------

        validateCarbonModuleSettings(
            moduleName,
            updated
        );

        const content =
            JSON.stringify(updated, null, 2) + "\n";

        const temporaryPath =
            filePath + ".rsm-tmp";

        try {

            fs.writeFileSync(
                temporaryPath,
                content,
                {
                    encoding: "utf8",
                    flag: "wx"
                }
            );

            assertServerStoppedForFileEditing();

            if (
                readCarbonModuleConfig(moduleName).revision !==
                revision
            ) {
                throw new Error(
                    "Module configuration changed during saving."
                );
            }

            fs.renameSync(
                temporaryPath,
                filePath
            );

        } finally {

            if (isFile(temporaryPath)) {
                fs.rmSync(
                    temporaryPath,
                    { force: true }
                );
            }

        }

        return {
            success: true,
            revision: createHash("sha256")
                .update(content)
                .digest("hex")
        };

    } catch (error) {

        return {
            success: false,
            error:
                error instanceof Error
                    ? error.message
                    : String(error)
        };

    }

}

// -------------------------------------------------------
// IPC HANDLERS
// -------------------------------------------------------

export function registerFrameworkHandlers(): void {

    // -------------------------------------------------------
    // INSTALLED PLUGIN COUNT
    // -------------------------------------------------------

    ipcMain.handle(
        "framework:getInstalledPluginCount",
        (): PluginCountResult =>
            getInstalledPluginCount()
    );

    // -------------------------------------------------------
    // LOAD UMOD CONFIGURATION
    // -------------------------------------------------------

    ipcMain.handle(
        "framework:loadUmodConfiguration",
        (): UmodConfigLoadResult =>
            loadUmodConfiguration()
    );


    // -------------------------------------------------------
    // SAVE UMOD CONFIGURATION
    // -------------------------------------------------------

    ipcMain.handle(
        "framework:saveUmodConfiguration",
        (
            _event,
            config: UmodConfigObject,
            revision: string
        ): UmodConfigSaveResult =>
            saveUmodConfiguration(
                config,
                revision
            )
    );

    // -------------------------------------------------------
    // LOAD CARBON CONFIGURATION
    // -------------------------------------------------------

    ipcMain.handle(
        "framework:loadCarbonConfiguration",
        (): CarbonConfigLoadResult => {

            return loadCarbonConfiguration();

        }
    );


    // -------------------------------------------------------
    // SAVE CARBON CONFIGURATION
    // -------------------------------------------------------

    ipcMain.handle(
        "framework:saveCarbonConfiguration",
        (
            _event,
            config: CarbonConfigObject,
            revision: string
        ): CarbonConfigSaveResult => {

            return saveCarbonConfiguration(
                config,
                revision
            );

        }
    );

    // -------------------------------------------------------
    // UMOD INSTALLATION MANIFEST
    // -------------------------------------------------------

    ipcMain.handle(
        "framework:getUmodInstallationManifest",
        (): UmodInstallationManifest | null => {

            const installation = getInstallationStatus();

            return loadUmodInstallationManifest(
                installation.serverPath
            );

        }
    );

    // ---------------------------------------------------
    // FRAMEWORK DETECTION
    // ---------------------------------------------------

    ipcMain.handle(
        "framework:getStatus",
        () => getFrameworkStatus()
    );

    // -------------------------------------------------------
    // CARBON INSTALLED VERSION
    // -------------------------------------------------------


    ipcMain.handle(
        "framework:getCarbonInstalledVersion",
        (): CarbonVersionResult => {

            return getCarbonInstalledVersion();

        }
    );

    // -------------------------------------------------------
    // CARBON LATEST STABLE VERSION
    // -------------------------------------------------------

    ipcMain.handle(
        "framework:getCarbonLatestVersion",
        async (): Promise<CarbonLatestVersionResult> => {

            return await getCarbonLatestVersion();

        }
    );

    // -------------------------------------------------------
    // CARBON UPDATE PREVIEW
    // -------------------------------------------------------

    ipcMain.handle(
        "framework:previewCarbonUpdate",
        async (): Promise<CarbonUpdatePreviewResult> => {

            return await previewCarbonUpdate();

        }
    );

    // -------------------------------------------------------
    // UPDATE CARBON
    // -------------------------------------------------------

    ipcMain.handle(
        "framework:updateCarbon",
        async (): Promise<FrameworkInstallResult> => {

            return await updateCarbon();

        }
    );

    // -------------------------------------------------------
    // UNINSTALL CARBON
    // -------------------------------------------------------

    ipcMain.handle(
        "framework:uninstallCarbon",
        async (): Promise<FrameworkUninstallResult> => {

            return await uninstallCarbon();

        }
    );

    // ---------------------------------------------------
    // INSTALL CARBON
    // ---------------------------------------------------

    ipcMain.handle(
        "framework:installCarbon",
        async (): Promise<FrameworkInstallResult> => {

            return await installCarbon();

        }
    );


    // -------------------------------------------------------
    // SWITCH CARBON TO UMOD
    // -------------------------------------------------------

    ipcMain.handle(
        "framework:switchCarbonToUmod",
        async (
            _event,
            preserveData: boolean
        ): Promise<FrameworkSwitchResult> => {

            if (typeof preserveData !== "boolean") {
                return {
                    success: false,
                    error: "Invalid framework data option."
                };
            }

            return await switchCarbonToUmod(preserveData);

        }
    );

    // -------------------------------------------------------
    // UMOD INSTALLED VERSION
    // -------------------------------------------------------

    ipcMain.handle(
        "framework:getUmodInstalledVersion",
        (): UmodVersionResult => getUmodInstalledVersion()
    );


    // -------------------------------------------------------
    // UMOD LATEST VERSION
    // -------------------------------------------------------

    ipcMain.handle(
        "framework:getUmodLatestVersion",
        async (): Promise<UmodVersionResult> =>
            await getUmodLatestVersionInfo()
    );


    // -------------------------------------------------------
    // UPDATE UMOD
    // -------------------------------------------------------

    ipcMain.handle(
        "framework:updateUmod",
        async (): Promise<FrameworkInstallResult> =>
            await updateUmod()
    );

    // ---------------------------------------------------
    // INSTALL UMOD
    // ---------------------------------------------------

    ipcMain.handle(
        "framework:installUmod",
        async (): Promise<FrameworkInstallResult> => {

            return await installUmod();

        }
    );

    // -------------------------------------------------------
    // UNINSTALL UMOD
    // -------------------------------------------------------

    ipcMain.handle(
        "framework:uninstallUmod",
        async (): Promise<FrameworkUninstallResult> => {

            return await uninstallUmod();

        }
    );


    // -------------------------------------------------------
    // SWITCH UMOD TO CARBON
    // -------------------------------------------------------

    ipcMain.handle(
        "framework:switchUmodToCarbon",
        async (
            _event,
            preserveData: boolean
        ): Promise<FrameworkSwitchResult> => {

            if (typeof preserveData !== "boolean") {

                return {
                    success: false,
                    error: "Invalid framework data option."
                };

            }

            return await switchUmodToCarbon(preserveData);

        }
    );

    // -------------------------------------------------------
    // CARBON MODULES
    // -------------------------------------------------------

    ipcMain.handle(
        "framework:listCarbonModules",
        (): CarbonModuleLoadResult =>
            listCarbonModules()
    );

    ipcMain.handle(
        "framework:loadCarbonModule",
        (
            _event,
            moduleName: string
        ): CarbonModuleConfigResult =>
            loadCarbonModule(moduleName)
    );

    ipcMain.handle(
        "framework:saveCarbonModule",
        (
            _event,
            moduleName: string,
            config: CarbonModuleConfig,
            revision: string
        ): CarbonModuleSaveResult =>
            saveCarbonModule(
                moduleName,
                config,
                revision
            )
    );


}