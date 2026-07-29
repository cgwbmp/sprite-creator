/**
 * dataUrl → decoded HTMLImageElement. Module-level so rendering is synchronous
 * and re-renders never re-decode. No eviction: entries are bounded by what the
 * user inserted this session and die with the tab.
 */
const cache = new Map<string, HTMLImageElement>();
const pending = new Map<string, Promise<HTMLImageElement>>();

export function getImage(dataUrl: string): HTMLImageElement | null {
  return cache.get(dataUrl) ?? null;
}

export function hasImage(dataUrl: string): boolean {
  return cache.has(dataUrl);
}

export function putImage(dataUrl: string, img: HTMLImageElement): void {
  cache.set(dataUrl, img);
}

export function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  const hit = cache.get(dataUrl);
  if (hit) return Promise.resolve(hit);

  const inFlight = pending.get(dataUrl);
  if (inFlight) return inFlight;

  const p = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.decoding = 'sync';
    img.onload = () => {
      cache.set(dataUrl, img);
      pending.delete(dataUrl);
      resolve(img);
    };
    img.onerror = () => {
      pending.delete(dataUrl);
      reject(new Error('decode failed'));
    };
    img.src = dataUrl;
  });

  pending.set(dataUrl, p);
  return p;
}
