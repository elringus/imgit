// @ts-expect-error (platform-specific)
import $fs from "node:fs";
// @ts-expect-error (platform-specific)
import $path from "node:path";
// @ts-expect-error (platform-specific)
import { promisify } from "node:util";
// @ts-expect-error (platform-specific)
import { fileURLToPath } from "node:url";
// @ts-expect-error (platform-specific)
import { exec } from "node:child_process";
import { Platform } from "./platform.js";

// https://nodejs.org/api/buffer.html
declare namespace Buffer {
    const from: (data: Uint8Array) => { toString: (fmt: string) => string };
}

// https://nodejs.org/api/process.html
declare namespace process {
    const stdout: {
        isTTY?: boolean;
        clearLine: (idx: number) => void;
        cursorTo: (idx: number) => void;
        write: (msg: string) => void;
    };
}

// https://nodejs.org/api/fs.html
const { existsSync, promises: fs } = $fs as {
    existsSync: (path: string) => boolean;
    promises: {
        stat: (path: string) => Promise<{ size: number }>;
        readFile(path: string): Promise<Uint8Array>;
        readFile(path: string, encoding: "utf8"): Promise<string>;
        writeFile: Platform["fs"]["write"];
        unlink: Platform["fs"]["remove"];
        mkdir: (path: string, options: { recursive: true }) => Promise<string | undefined>;
    };
};

// https://nodejs.org/api/path.html
const path = $path as Omit<Platform["path"], "fileUrlToPath">;
const execAsync = promisify(exec);

export const node: Readonly<Platform> = {
    fs: {
        exists: async path => existsSync(path),
        size: async path => (await fs.stat(path)).size,
        read: (async (path, encoding) => {
            if (encoding === "utf8") return fs.readFile(path, encoding);
            return new Uint8Array(await fs.readFile(path));
        }) as Platform["fs"]["read"],
        write: fs.writeFile,
        remove: fs.unlink,
        mkdir: async path => { await fs.mkdir(path, { recursive: true }); }
    },
    path: {
        join: (...p) => normalize(path.join(...p)),
        resolve: (...p) => normalize(path.resolve(...p)),
        relative: (from, to) => normalize(path.relative(from, to)),
        basename: path.basename,
        dirname: p => normalize(path.dirname(p)),
        fileUrlToPath: url => normalize(fileURLToPath(url))
    },
    log: {
        tty: msg => {
            if (!process.stdout.isTTY) return;
            process.stdout.clearLine(0);
            process.stdout.cursorTo(0);
            process.stdout.write(msg);
        },
        info: console.info,
        warn: console.warn,
        err: console.error
    },
    exec: async cmd => {
        const { stdout, stderr } = await execAsync(cmd);
        return { out: stdout, err: stderr ? Error(stderr) : undefined };
    },
    fetch: (url, abort) => fetch(url, { signal: abort }),
    wait: (seconds) => new Promise(resolve => setTimeout(resolve, seconds * 1000)),
    base64: async data => Buffer.from(data).toString("base64")
};

function normalize(path: string): string {
    return path.replaceAll("\\", "/");
}
