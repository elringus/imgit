import { it, expect, vi } from "vitest";
import astro from "../../src/plugin/astro.js";
import svg from "../../src/plugin/svg.js";
import youtube from "../../src/plugin/youtube/index.js";

it("injects vite plugin", async () => {
    const hook = astro().hooks["astro:config:setup"]!;
    const updateConfig = vi.fn();
    await hook({ updateConfig: <never>updateConfig, injectScript: vi.fn() });
    expect(updateConfig).toHaveBeenCalledWith({ vite: expect.anything() });
});

it("injects main client module and styles", async () => {
    const hook = astro().hooks["astro:config:setup"]!;
    const injectScript = vi.fn();
    await hook({ updateConfig: vi.fn(), injectScript });
    expect(injectScript).toHaveBeenCalledWith("page", expect.stringContaining("/src/client/index.js"));
    expect(injectScript).toHaveBeenCalledWith("page", expect.stringContaining("/src/client/styles.css"));
});

it("injects plugin client modules and styles", async () => {
    const hook = astro({ plugins: [svg(), youtube()] }).hooks["astro:config:setup"]!;
    const injectScript = vi.fn();
    await hook({ updateConfig: vi.fn(), injectScript });
    expect(injectScript).toHaveBeenCalledWith("page", expect.stringContaining("/src/plugin/youtube/client.js"));
    expect(injectScript).toHaveBeenCalledWith("page", expect.stringContaining("/src/plugin/youtube/styles.css"));
});
