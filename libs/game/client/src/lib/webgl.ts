/** The names software renderers go by: Chrome's, Linux's and Windows' own. */
const SOFTWARE = /swiftshader|llvmpipe|softpipe|basic render|software/i;

/**
 * Whether this browser has a graphics card to draw the 3D arena with. A
 * software renderer says no: the 2D arena runs far better there. Chrome hands
 * SwiftShader over even when asked to fail instead, so its name is checked too.
 */
export function canDraw3d(doc: Document = document): boolean {
  try {
    const gl = doc.createElement('canvas').getContext('webgl2', {
      failIfMajorPerformanceCaveat: true,
    });
    if (!gl) return false;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(
      gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
    );
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return !SOFTWARE.test(name);
  } catch {
    return false;
  }
}
