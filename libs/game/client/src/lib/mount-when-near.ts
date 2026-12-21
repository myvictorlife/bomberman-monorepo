/** How far below the window a scene starts being built. */
const AHEAD = '300px';

/**
 * Mounts something heavy (a 3D scene) once `host` is about to scroll into
 * view, and hands it to `ready`: `null` where it cannot run. Answers how to
 * take it down, mounted or still on its way.
 */
export function mountWhenNear<T extends { destroy(): void }>(
  host: HTMLElement,
  mount: () => Promise<T | null>,
  ready: (scene: T | null) => void,
): () => void {
  if (typeof IntersectionObserver !== 'function') return () => undefined;
  let scene: T | null = null;
  let gone = false;
  const near = new IntersectionObserver(
    ([entry]) => {
      if (!entry?.isIntersecting) return;
      near.disconnect();
      void mount().then((mounted) => {
        // Left while the 3D library was downloading.
        if (gone) return mounted?.destroy();
        scene = mounted;
        ready(mounted);
      });
    },
    { rootMargin: AHEAD },
  );
  near.observe(host);
  return () => {
    gone = true;
    near.disconnect();
    scene?.destroy();
  };
}
