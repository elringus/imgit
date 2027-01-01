import { it, expect, vi, beforeEach, afterEach } from "vitest";
import { setup, tear, boot, std, asset } from "./common.js";
import { cache, ctx } from "../../src/server/index.js";
import { probeAll } from "../../src/server/transform/4-probe.js";

beforeEach(setup);
afterEach(tear);

beforeEach(() => {
    std.exec.mockReturnValue(Promise.resolve({ out: "0,0,rgb" }));
});

it("parses probe output", async () => {
    await boot();
    std.exec.mockReturnValue(Promise.resolve({ out: "1,2,argb" }));
    asset.content.local = "foo.png";
    await probeAll([asset]);
    expect(asset.content.info).toStrictEqual({ width: 1, height: 2, alpha: {}, type: "image/png" });
});

it("parses probe output with stream groups", async () => {
    await boot();
    std.exec.mockReturnValue(Promise.resolve({
        out: "0,Tile Grid\n2,Alpha (Split color and alpha channels)\n1,2,gbrp\n1,2,gbrp"
    }));
    asset.content.local = "foo.avif";
    await probeAll([asset]);
    expect(asset.content.info).toStrictEqual({
        width: 1, height: 2, alpha: { group: 2 }, type: "image/avif"
    });
});

it("assumes type is unknown when local file has unknown extension", async () => {
    await boot();
    std.exec.mockReturnValue(Promise.resolve({ out: "1,2,rgb" }));
    asset.content.local = "foo.bar";
    await probeAll([asset]);
    expect(asset.content.info).toStrictEqual({ width: 1, height: 2, type: "unknown" });
});

it("logs ffprobe error", async () => {
    await boot();
    std.exec.mockReturnValue(Promise.resolve({ out: ",,", err: Error("foo") }));
    await probeAll([asset]);
    expect(std.log.err).toHaveBeenCalledWith("ffprobe error: foo");
});

it("uses cached probe result when asset is not dirty", async () => {
    await boot();
    const result = { width: 1, height: 2, alpha: {}, type: "bar" };
    asset.dirty = false;
    asset.content.src = "foo";
    cache.probes["foo"] = result;
    await probeAll([asset]);
    expect(asset.content.info).toStrictEqual(result);
    expect(std.exec).not.toHaveBeenCalled();
});

it("reuses existing probe result with the same src", async () => {
    await boot();
    const result = { width: 1, height: 2, alpha: {}, type: "bar" };
    asset.content.src = "foo";
    ctx.probes.set("foo", Promise.resolve(result));
    await probeAll([asset]);
    expect(asset.content.info).toStrictEqual(result);
    expect(std.exec).not.toHaveBeenCalled();
});

it("allows compatible plugin override behaviour", async () => {
    await boot({ plugins: [{ probe: () => true }] });
    const spy = vi.spyOn(asset.content, "info", "set");
    await probeAll([asset]);
    expect(spy).not.toHaveBeenCalled();
});

it("doesn't allow incompatible plugin override behaviour", async () => {
    await boot({ plugins: [{}, { probe: () => false }] });
    asset.content.src = "/";
    const spy = vi.spyOn(asset.content, "info", "set");
    await probeAll([asset]);
    expect(spy).toHaveBeenCalled();
});
