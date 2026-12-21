import { demoScene } from './preview/demo-scenes';
import { canDraw3d } from './webgl';

export interface DemoScene3d {
  destroy(): void;
}

/**
 * Plays a scripted match (a key of `demoScene`) inside `host` as the 3D arena
 * draws it: the same script `DemoVideos` paints flat. Answers `null` where 3D
 * cannot run or the scene does not exist.
 */
export async function mountDemoScene(
  host: HTMLElement,
  key: string,
): Promise<DemoScene3d | null> {
  const scene = demoScene(key);
  if (!scene || !canDraw3d()) return null;
  try {
    const { createDemoScene } = await import('./three/create-demo-scene');
    return await createDemoScene(host, scene);
  } catch {
    return null;
  }
}
