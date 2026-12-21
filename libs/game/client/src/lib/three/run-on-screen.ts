/**
 * Calls `draw` once per frame while `host` is on screen, and `resize` (then
 * one `draw`) whenever it changes size. With `calm` that single draw is all
 * there is. Answers how to stop.
 */
export function runOnScreen(
  host: HTMLElement,
  calm: boolean,
  resize: () => void,
  draw: (now: number, delta: number) => void,
): () => void {
  let raf = 0;
  let last = performance.now();
  let onScreen = false;
  const frame = (now: number) => {
    raf = onScreen ? requestAnimationFrame(frame) : 0;
    draw(now, Math.max(0, now - last));
    last = now;
  };
  const still = () => {
    resize();
    draw(performance.now(), 0);
  };
  const sized = new ResizeObserver(still);
  sized.observe(host);
  const seen = new IntersectionObserver(([entry]) => {
    onScreen = !calm && (entry?.isIntersecting ?? false);
    if (onScreen && !raf) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  });
  seen.observe(host);
  still();
  return () => {
    onScreen = false;
    cancelAnimationFrame(raf);
    sized.disconnect();
    seen.disconnect();
  };
}
