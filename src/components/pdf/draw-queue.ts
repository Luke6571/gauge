/** Draws one thing after another, in the order asked: the first sheet is ready soonest that way. A job given up before its turn is skipped. */
export function drawQueue() {
  let last: Promise<unknown> = Promise.resolve();
  return (job: (gone: () => boolean) => Promise<void>): (() => void) => {
    let gone = false;
    last = last.then(() => (gone ? undefined : job(() => gone))).catch(() => undefined);
    return () => {
      gone = true;
    };
  };
}
export type DrawQueue = ReturnType<typeof drawQueue>;

const MOST_DOTS = 16_000_000;
/** Dots per CSS pixel for a sheet this big: as sharp as the screen, within what a canvas can hold. */
export const sharpness = (width: number, height: number, screen: number) => Math.min(Math.max(1, screen), Math.sqrt(MOST_DOTS / Math.max(1, width * height)));

export const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];
/** The next zoom up or down from here. */
export const zoomStep = (now: number, way: 1 | -1) => (way > 0 ? ZOOMS.find((z) => z > now + 0.01) : ZOOMS.findLast((z) => z < now - 0.01)) ?? now;
