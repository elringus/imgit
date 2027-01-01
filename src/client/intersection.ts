const observer = canObserve() ? new IntersectionObserver(handleIntersections) : undefined;

export function observeVideo(video: HTMLVideoElement) {
    observer?.observe(video);
}

export function unobserveVideo(video: HTMLVideoElement) {
    observer?.unobserve(video);
}

function canObserve() {
    return typeof document === "object" && "IntersectionObserver" in window;
}

function handleIntersections(entries: IntersectionObserverEntry[], observer: IntersectionObserver) {
    for (const entry of entries)
        if (entry.isIntersecting)
            handleIntersection(entry, observer);
}

function handleIntersection(entry: IntersectionObserverEntry, observer: IntersectionObserver) {
    for (const child of entry.target.children)
        if (isSource(child) && child.dataset.imgitSrc)
            child.src = child.dataset.imgitSrc;
    (<HTMLVideoElement>entry.target).load();
    observer.unobserve(entry.target);
}

function isSource(element: Element): element is HTMLSourceElement {
    return element.tagName === "SOURCE";
}
