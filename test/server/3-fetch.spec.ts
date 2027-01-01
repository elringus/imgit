import { it, expect, vi, beforeEach, afterEach } from "vitest";
import { setup, tear, boot, std, asset } from "./common.js";
import { cache, ctx } from "../../src/server/index.js";
import { fetchAll } from "../../src/server/transform/3-fetch.js";

beforeEach(setup);
afterEach(tear);

beforeEach(() => {
    std.fetch.mockResolvedValue(new Response());
});

it("resolves local path from configured root for assets with relative src", async () => {
    await boot({ root: "./root" });
    std.path.resolve.mockImplementation(p => p === "./root" ? "root" : "");
    asset.content.src = "/baz.png";
    await fetchAll([asset]);
    expect(asset.content.local).toStrictEqual("root/baz.png");
});

it("resolves local path from configured fetch root for assets with absolute src", async () => {
    await boot({ fetch: { root: "./fetched" } });
    std.path.resolve.mockImplementation(p => p === "./fetched" ? "fetched" : "");
    asset.content.src = "http://host.name/dir/file.ext";
    await fetchAll([asset]);
    expect(asset.content.local).toStrictEqual("fetched/host.name-dir-file.ext");
});

it("assumes asset dirty when local file doesn't exist", async () => {
    await boot();
    asset.content.src = "http://host.name/file.png";
    std.fs.exists.mockReturnValue(Promise.resolve(false));
    await fetchAll([asset]);
    expect(asset.dirty).toBeTruthy();
});

it("assumes asset dirty when local file exist, but sizes cache record is missing", async () => {
    await boot();
    asset.content.src = "http://host.name/file.png";
    std.fs.exists.mockReturnValue(Promise.resolve(true));
    delete cache.sizes[asset.content.src];
    await fetchAll([asset]);
    expect(asset.dirty).toBeTruthy();
});

it("assumes asset dirty when local file exist and size cached, but actual size differs", async () => {
    await boot();
    asset.content.src = "http://host.name/file.png";
    std.fs.exists.mockReturnValue(Promise.resolve(true));
    cache.sizes[asset.content.src] = 1;
    std.fs.size.mockReturnValue(Promise.resolve(2));
    await fetchAll([asset]);
    expect(asset.dirty).toBeTruthy();
});

it("assumes asset not dirty when local file exist and cached size is actual", async () => {
    await boot();
    asset.content.src = "http://host.name/file.png";
    std.fs.exists.mockReturnValue(Promise.resolve(true));
    cache.sizes[asset.content.src] = 1;
    std.fs.size.mockReturnValue(Promise.resolve(1));
    await fetchAll([asset]);
    expect(asset.dirty).toBeFalsy();
});

it("doesn't fetch assets that are not dirty", async () => {
    await boot();
    asset.content.src = "http://host.name/file.png";
    std.fs.exists.mockReturnValue(Promise.resolve(true));
    cache.sizes[asset.content.src] = 1;
    std.fs.size.mockReturnValue(Promise.resolve(1));
    await fetchAll([asset]);
    expect(std.fetch).not.toHaveBeenCalled();
});

it("fetches assets marked dirty even when cached size matches", async () => {
    await boot();
    asset.content.src = "http://host.name/file.png";
    asset.dirty = true;
    std.fs.exists.mockReturnValue(Promise.resolve(true));
    cache.sizes[asset.content.src] = 1;
    std.fs.size.mockReturnValue(Promise.resolve(1));
    await fetchAll([asset]);
    expect(std.fetch).toHaveBeenCalledWith(asset.content.src, expect.anything());
});

it("doesn't fetch assets with local src", async () => {
    await boot();
    asset.content.src = "/foo.png";
    await fetchAll([asset]);
    expect(std.fetch).not.toHaveBeenCalled();
});

it("reuses fetches with same src", async () => {
    await boot();
    ctx.fetches.set("http://host.name/file.png", Promise.resolve());
    asset.content.src = "http://host.name/file.png";
    asset.dirty = true;
    await fetchAll([asset]);
    expect(std.fetch).not.toHaveBeenCalled();
});

it("stores fetch promise in context", async () => {
    await boot();
    asset.content.src = "http://host.name/file.png";
    await fetchAll([asset]);
    expect(ctx.fetches.has(asset.content.src)).toBeTruthy();
});

it("creates dir for downloaded file when necessary", async () => {
    await boot();
    asset.content.src = "http://host.name/file.png";
    std.path.dirname.mockReturnValue("foo");
    await fetchAll([asset]);
    expect(std.fs.mkdir).toHaveBeenCalledWith("foo");
});

it("writes downloaded file to fetch root dir", async () => {
    await boot();
    std.path.resolve.mockReturnValue("root");
    asset.content.src = "http://host.name/file.png";
    await fetchAll([asset]);
    expect(std.fs.write).toHaveBeenCalledWith("root/host.name-file.png", expect.anything());
});

it("caches fetched file size", async () => {
    await boot();
    asset.content.src = "http://host.name/file.png";
    std.fs.size.mockReturnValue(Promise.resolve(7));
    await fetchAll([asset]);
    expect(cache.sizes[asset.content.src]).toStrictEqual(7);
});

it("doesn't save or cache HTTP error responses", async () => {
    await boot({ fetch: { retries: 0 } });
    asset.content.src = "http://host.name/file.png";
    std.fetch.mockResolvedValueOnce(new Response("Not Found", { status: 404 }));
    await expect(fetchAll([asset])).rejects.toThrow(/404/);
    expect(std.fs.write).not.toHaveBeenCalled();
    expect(asset.content.src in cache.sizes).toBeFalsy();
});

it("retries failed fetches up to the limit specified in config, then throws", async () => {
    await boot({ fetch: { retries: 2 } });
    asset.content.src = "http://host.name/file.png";
    std.fetch.mockReturnValue(Promise.reject("foo"));
    await expect(fetchAll([asset])).rejects.toThrow("foo");
    expect(std.fetch).toHaveBeenCalledTimes(3);
});

it("aborts timed out fetches", async () => {
    await boot({ fetch: { timeout: 0, retries: 0 } });
    asset.content.src = "http://host.name/file.png";
    std.fetch.mockImplementation((_, signal) => new Promise((_, reject) => {
        signal.onabort = () => reject(signal.reason);
    }));
    await expect(fetchAll([asset])).rejects.toMatchObject({ name: "AbortError" });
    expect(std.fs.remove).not.toHaveBeenCalled();
});

it("removes incomplete files when a download fails", async () => {
    await boot({ fetch: { retries: 0 } });
    asset.content.src = "http://host.name/file.png";
    std.fs.exists.mockReturnValue(Promise.resolve(true));
    std.fs.write.mockRejectedValueOnce(Error("failed to write"));
    await expect(fetchAll([asset])).rejects.toThrow("failed to write");
    expect(std.fs.remove).toHaveBeenCalledWith(asset.content.local);
});

it("handles retry response", async () => {
    await boot();
    asset.content.src = "http://host.name/file.png";
    std.fetch.mockReturnValueOnce(<never>Promise.resolve({
        status: 429,
        headers: new Headers({ "retry-after": "10" })
    } satisfies Partial<Response>));
    await fetchAll([asset]);
    expect(std.wait).toHaveBeenCalledWith(10);
    expect(std.fetch).toHaveBeenCalledTimes(2);
});

it("stops retrying 429 responses at the configured limit", async () => {
    await boot({ fetch: { retries: 1 } });
    asset.content.src = "http://host.name/file.png";
    const response = new Response(null, { status: 429, headers: { "Retry-After": "0" } });
    std.fetch.mockResolvedValueOnce(response).mockResolvedValueOnce(response);
    await expect(fetchAll([asset])).rejects.toThrow(/429 Too Many Requests/);
    expect(std.fetch).toHaveBeenCalledTimes(2);
    expect(std.wait).toHaveBeenCalledTimes(1);
});

it("throws when retry response misses retry-after header", async () => {
    await boot({ fetch: { retries: 0 } });
    asset.content.src = "http://host.name/file.png";
    std.fetch.mockReturnValueOnce(<never>Promise.resolve({
        status: 429,
        headers: new Headers()
    } satisfies Partial<Response>));
    await expect(fetchAll([asset])).rejects.toThrow(/429 without retry-after header/);
});

it("throws when retry response's retry-after header is not a number", async () => {
    await boot({ fetch: { retries: 0 } });
    asset.content.src = "http://host.name/file.png";
    std.fetch.mockReturnValueOnce(<never>Promise.resolve({
        status: 429,
        headers: new Headers({ "retry-after": "later" })
    } satisfies Partial<Response>));
    await expect(fetchAll([asset])).rejects.toThrow(/429 with invalid retry-after header/);
});

it("allows compatible plugin override behaviour", async () => {
    await boot({ plugins: [{ fetch: () => true }] });
    const spy = vi.spyOn(asset.content, "local", "set");
    await fetchAll([asset]);
    expect(spy).not.toHaveBeenCalled();
});

it("doesn't allow incompatible plugin override behaviour", async () => {
    await boot({ plugins: [{}, { fetch: () => false }] });
    asset.content.src = "/";
    const spy = vi.spyOn(asset.content, "local", "set");
    await fetchAll([asset]);
    expect(spy).toHaveBeenCalled();
});
