import { Platform } from "./platform.js";
export { Platform } from "./platform.js";

/** Platform-specific APIs. */
export const std: Readonly<Platform> = <never>{};

/** Binds the supplied platform adapter or Node.js when not specified. */
export async function bind(api?: Platform) {
    api ??= (await import("./node.js")).node;
    for (const prop of Object.getOwnPropertyNames(api))
        (<Record<string, unknown>>std)[prop] = api[prop];
}
