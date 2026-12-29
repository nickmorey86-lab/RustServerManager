import { ipcMain } from "electron";
import fs from "node:fs";
import path from "node:path";

import { getInstallationStatus } from "./installationManager";
import { getServerProcessStatus } from "./serverProcessManager";

import https from "node:https";
import os from "node:os";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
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
// IPC HANDLERS
// -------------------------------------------------------

export function registerFrameworkHandlers(): void {

    // ---------------------------------------------------
    // FRAMEWORK DETECTION
    // ---------------------------------------------------

    ipcMain.handle(
        "framework:getStatus",
        () => getFrameworkStatus()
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

    // ---------------------------------------------------
    // INSTALL UMOD
    // ---------------------------------------------------

    ipcMain.handle(
        "framework:installUmod",
        async (): Promise<FrameworkInstallResult> => {

            return await installUmod();

        }
    );

}