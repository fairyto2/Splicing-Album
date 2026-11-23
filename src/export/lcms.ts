import type { ColorConverter } from './color';

export interface CmykProfile {
  readonly name: string;
  readonly fileName: string;
  readonly bytes: Uint8Array;
}

type ProfileProblem = 'invalid' | 'colorSpace' | 'transform';

export class CmykProfileError extends Error {
  constructor(readonly problem: ProfileProblem, readonly fileName: string) {
    const messages = {
      invalid: 'Invalid ICC profile',
      colorSpace: 'Expected an ICC profile with CMYK color space',
      transform: 'ICC profile cannot convert sRGB to CMYK',
    };
    super(`${messages[problem]} (${fileName})`);
    this.name = 'CmykProfileError';
  }
}

async function initializeLcms() {
  const [api, { default: wasmUrl }] = await Promise.all([
    import('lcms-wasm'),
    import('lcms-wasm/dist/lcms.wasm?url&inline'),
  ]);
  const response = await fetch(wasmUrl);
  if (!response.ok) throw new Error('Could not load LittleCMS WebAssembly');
  const runtime = await api.instantiate({ wasmBinary: new Uint8Array(await response.arrayBuffer()) });
  return { api, runtime };
}

type Engine = Awaited<ReturnType<typeof initializeLcms>>;
let engine: Promise<Engine> | undefined;

function getEngine(): Promise<Engine> {
  return (engine ??= initializeLcms());
}

function openProfile(runtime: Engine['runtime'], bytes: Uint8Array): number {
  if (bytes.byteLength === 0 || bytes.byteLength > 0xffffffff) return 0;
  const pointer = runtime._malloc(bytes.byteLength);
  if (!pointer) throw new Error('Could not allocate memory for the ICC profile');
  try {
    runtime.HEAPU8.set(bytes, pointer);
    return runtime._cmsOpenProfileFromMem(pointer, bytes.byteLength);
  } finally {
    runtime._free(pointer);
  }
}

function withTransform<T>(
  { api, runtime }: Engine,
  bytes: Uint8Array,
  fileName: string,
  use: (transform: number, outputProfile: number) => T,
): T {
  const output = openProfile(runtime, bytes);
  if (!output) throw new CmykProfileError('invalid', fileName);
  let source = 0;
  let transform = 0;
  try {
    if (runtime.cmsGetColorSpaceASCII(output) !== 'CMYK') {
      throw new CmykProfileError('colorSpace', fileName);
    }
    source = runtime.cmsCreate_sRGBProfile();
    if (!source) throw new Error('Could not create the sRGB input profile');
    transform = runtime.cmsCreateTransform(
      source,
      api.TYPE_RGB_8,
      output,
      api.TYPE_CMYK_8,
      api.INTENT_RELATIVE_COLORIMETRIC,
      api.cmsFLAGS_BLACKPOINTCOMPENSATION,
    );
    if (!transform) throw new CmykProfileError('transform', fileName);
    return use(transform, output);
  } finally {
    if (transform) runtime.cmsDeleteTransform(transform);
    if (source) runtime.cmsCloseProfile(source);
    runtime.cmsCloseProfile(output);
  }
}

export async function readCmykProfile(bytes: Uint8Array, fileName: string): Promise<CmykProfile> {
  const original = bytes.slice();
  const lcms = await getEngine();
  const description = withTransform(lcms, original, fileName, (_, output) =>
    lcms.runtime.cmsGetProfileInfoASCII(output, lcms.api.cmsInfoDescription, 'en', 'US').trim(),
  );
  return { bytes: original, name: description || fileName, fileName };
}

const PIXELS_PER_CHUNK = 65536;

export class LcmsWasmConverter implements ColorConverter {
  readonly id = 'lcms-wasm';
  readonly icc: Uint8Array;

  private constructor(private readonly lcms: Engine, private readonly profile: CmykProfile) {
    this.icc = profile.bytes.slice();
  }

  static async create(profile: CmykProfile): Promise<LcmsWasmConverter> {
    return new LcmsWasmConverter(await getEngine(), profile);
  }

  rgbaToCmyk(rgba: Uint8ClampedArray, width: number, height: number): Uint8Array {
    const pixels = width * height;
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || pixels * 4 > rgba.length) {
      throw new Error('Invalid RGBA dimensions for ICC conversion');
    }

    const cmyk = new Uint8Array(pixels * 4);
    const rgb = new Uint8Array(Math.min(pixels, PIXELS_PER_CHUNK) * 3);
    return withTransform(this.lcms, this.icc, this.profile.fileName, (transform) => {
      for (let offset = 0; offset < pixels; offset += PIXELS_PER_CHUNK) {
        const count = Math.min(pixels - offset, PIXELS_PER_CHUNK);
        for (let pixel = 0; pixel < count; pixel++) {
          const input = (offset + pixel) * 4;
          const output = pixel * 3;
          rgb[output] = rgba[input];
          rgb[output + 1] = rgba[input + 1];
          rgb[output + 2] = rgba[input + 2];
        }
        const chunk = this.lcms.runtime.cmsDoTransform(transform, rgb.subarray(0, count * 3), count);
        cmyk.set(chunk, offset * 4);
      }
      return cmyk;
    });
  }
}
