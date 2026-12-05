/**
 * Deteksi kemampuan browser: WebGL2, nama GPU (WEBGL_debug_renderer_info),
 * browser, dan perangkat mobile.
 */
export interface Capabilities {
  webgl2: boolean;
  gpu: string;
  gpuVendor: string;
  browser: string;
  isMobile: boolean;
  floatRenderTargets: boolean;
  maxTextureSize: number;
  devicePixelRatio: number;
  hardwareConcurrency: number;
}

export function detectBrowser(ua = navigator.userAgent): string {
  const edge = /Edg\/(\d+)/.exec(ua);
  if (edge) return `Edge ${edge[1]}`;
  const opera = /OPR\/(\d+)/.exec(ua);
  if (opera) return `Opera ${opera[1]}`;
  const chrome = /Chrome\/(\d+)/.exec(ua);
  if (chrome) return `Chrome ${chrome[1]}`;
  const firefox = /Firefox\/(\d+)/.exec(ua);
  if (firefox) return `Firefox ${firefox[1]}`;
  const safari = /Version\/(\d+).*Safari/.exec(ua);
  if (safari) return `Safari ${safari[1]}`;
  return 'Browser tidak dikenal';
}

export function detectMobile(): boolean {
  const ua = navigator.userAgent;
  const uaMobile = /Android|iPhone|iPad|iPod|Mobile|Silk|Kindle/i.test(ua);
  const coarseOnly = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
  // iPadOS menyamar sebagai Mac: cek dukungan sentuh.
  const iPadOs = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
  return uaMobile || coarseOnly || iPadOs;
}

/** Rapikan string renderer ANGLE, mis. "ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Laptop GPU (0x2560) Direct3D11 ...)". */
export function prettifyGpuName(raw: string): string {
  const angle = /^ANGLE \((.*)\)$/.exec(raw.trim());
  let name = raw;
  if (angle) {
    const parts = angle[1].split(', ');
    name = parts[1] ?? parts[0];
  }
  name = name
    .replace(/\s*\(0x[0-9a-f]+\)/gi, '')
    .replace(/\s+(Direct3D|D3D1\d|OpenGL ES|OpenGL engine|vs_\d).*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  return name || raw;
}

export function detectCapabilities(): Capabilities {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false });
  let gpu = 'Tidak diketahui';
  let gpuVendor = '';
  let floatRenderTargets = false;
  let maxTextureSize = 0;
  if (gl) {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    gpuVendor = String(ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR));
    gpu = prettifyGpuName(String(renderer));
    floatRenderTargets = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
    maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
  return {
    webgl2: !!gl,
    gpu,
    gpuVendor,
    browser: detectBrowser(),
    isMobile: detectMobile(),
    floatRenderTargets,
    maxTextureSize,
    devicePixelRatio: window.devicePixelRatio || 1,
    hardwareConcurrency: navigator.hardwareConcurrency || 4,
  };
}
