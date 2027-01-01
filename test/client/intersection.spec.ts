import { it, expect, beforeEach, afterEach } from "vitest";
import { Global, VideoElement, SourceElement, setup, tear, ctx } from "./common.js";

declare let global: Global;
let module: typeof import("../../src/client/intersection.js");

beforeEach(() => setup(global));
afterEach(tear);

it("doesn't throw when attempting to observe while document is not defined", async () => {
    delete global.document;
    await importModule();
    expect(() => module.observeVideo(<never>{})).not.toThrow();
    expect(() => module.unobserveVideo(<never>{})).not.toThrow();
    expect(IntersectionObserver).not.toHaveBeenCalled();
});

it("doesn't throw when attempting to observe while IntersectionObserver is not in window", async () => {
    delete global.window.IntersectionObserver;
    await importModule();
    expect(() => module.observeVideo(<never>{})).not.toThrow();
    expect(() => module.unobserveVideo(<never>{})).not.toThrow();
    expect(IntersectionObserver).not.toHaveBeenCalled();
});

it("creates observer on import when window and IntersectionObserver are available", async () => {
    await importModule();
    expect(IntersectionObserver).toHaveBeenCalled();
});

it("invokes observe and unobserve when requested", async () => {
    await importModule();
    const video = new VideoElement();
    module.observeVideo(<never>video);
    module.unobserveVideo(<never>video);
    expect(ctx.intersection.observer!.observe).toHaveBeenCalledWith(video);
    expect(ctx.intersection.observer!.unobserve).toHaveBeenCalledWith(video);
});

it("assigns src from data-imgit-src attribute and loads video when intersected", async () => {
    await importModule();
    const source = new SourceElement();
    source.dataset.imgitSrc = "x";
    const video = new VideoElement();
    video.children.push(source);
    ctx.intersection.intersect!([{ target: video, isIntersecting: true }]);
    expect(source.src).toStrictEqual("x");
    expect(video.load).toHaveBeenCalled();
});

it("doesn't load or unobserve video when not intersecting", async () => {
    await importModule();
    const video = new VideoElement();
    ctx.intersection.intersect!([{ target: video, isIntersecting: false }]);
    expect(video.load).not.toHaveBeenCalled();
    expect(ctx.intersection.observer!.unobserve).not.toHaveBeenCalled();
});

it("ignores unrelated video sources", async () => {
    await importModule();
    const source = new SourceElement();
    source.src = "video.mp4";
    const video = new VideoElement();
    video.children.push(source);
    ctx.intersection.intersect!([{ target: video, isIntersecting: true }]);
    expect(source.src).toStrictEqual("video.mp4");
});

async function importModule(): Promise<void> {
    module = await import("../../src/client/intersection.js");
}
