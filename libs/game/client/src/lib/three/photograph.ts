import type * as THREE from 'three';
import { characterPixelRatio } from '../characters/paint-character';

/**
 * Renders a square picture of `size` CSS pixels and copies it to `canvas`, so
 * one renderer (its scissor test on) serves a whole page of 2D canvases.
 */
export function photograph(
  gl: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  canvas: HTMLCanvasElement,
  size: number,
): void {
  const pixels = Math.max(1, Math.round(size * characterPixelRatio()));
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  if (canvas.width !== pixels || canvas.height !== pixels)
    canvas.width = canvas.height = pixels;
  // The sheet only grows, and each shot takes its lower left corner.
  const sheet = gl.domElement;
  if (Math.min(sheet.width, sheet.height) < pixels)
    gl.setSize(pixels, pixels, false);
  gl.setViewport(0, 0, pixels, pixels);
  gl.setScissor(0, 0, pixels, pixels);
  gl.render(scene, camera);
  ctx.clearRect(0, 0, pixels, pixels);
  const top = sheet.height - pixels;
  ctx.drawImage(sheet, 0, top, pixels, pixels, 0, 0, pixels, pixels);
}
