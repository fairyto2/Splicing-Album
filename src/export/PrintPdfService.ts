import {
  PDFDocument,
  PDFHexString,
  PDFName,
  clip,
  concatTransformationMatrix,
  drawObject,
  endPath,
  popGraphicsState,
  pushGraphicsState,
  rectangle,
  type PDFRef,
} from 'pdf-lib';
import { albumPages, type Album, type AlbumPage } from '@/data/album';
import { MM_PER_INCH } from '@/data/geometry';
import type { Document } from '@/data/types';
import type { ColorConverter } from './color';
import type { PrintPreflight } from './preflight';
import { renderDocumentToCanvas, type LoadedImages } from './render';

type PrintPdfColor = { colorMode: 'rgb' } | {
  colorMode: 'cmyk';
  converter: ColorConverter & { readonly icc: Uint8Array };
  profileName: string;
};

export type PrintPdfOptions = PrintPdfColor & {
  dpi: number;
  acceptWarnings: boolean;
};

export class PrintPdfPageError extends Error {
  constructor(readonly pageNumbers: number[], readonly detail: string) {
    super(`Could not export page ${pageNumbers.join(', ')} (${detail})`);
    this.name = 'PrintPdfPageError';
  }
}

const mmToPt = (mm: number) => mm * 72 / MM_PER_INCH;

function pdfColorSpace(pdf: PDFDocument, color: PrintPdfColor) {
  if (color.colorMode === 'rgb') return PDFName.of('DeviceRGB');
  const { context } = pdf;
  const profile = context.register(context.flateStream(color.converter.icc, { N: 4, Alternate: 'DeviceCMYK' }));
  const intent = context.register(context.obj({
    Type: 'OutputIntent',
    S: 'GTS_PDFX',
    OutputConditionIdentifier: PDFHexString.fromText(color.profileName),
    DestOutputProfile: profile,
  }));
  pdf.catalog.set(PDFName.of('OutputIntents'), context.obj([intent]));
  return context.obj(['ICCBased', profile]);
}

function rgbPixels(rgba: Uint8ClampedArray): Uint8Array {
  const rgb = new Uint8Array((rgba.length / 4) * 3);
  for (let input = 0, output = 0; input < rgba.length; input += 4, output += 3) {
    rgb[output] = rgba[input];
    rgb[output + 1] = rgba[input + 1];
    rgb[output + 2] = rgba[input + 2];
  }
  return rgb;
}

function embedSpread(
  pdf: PDFDocument,
  doc: Document,
  images: LoadedImages,
  opts: PrintPdfOptions,
  colorSpace: ReturnType<typeof pdfColorSpace>,
  backgroundImage?: HTMLImageElement,
): PDFRef {
  const canvas = renderDocumentToCanvas(doc, images, opts.dpi, { backgroundImage, paper: true });
  try {
    const { width, height } = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not read the printed page pixels');
    const { data } = context.getImageData(0, 0, width, height);
    const bytes = opts.colorMode === 'cmyk' ? opts.converter.rgbaToCmyk(data, width, height) : rgbPixels(data);
    return pdf.context.register(pdf.context.flateStream(bytes, {
      Type: 'XObject',
      Subtype: 'Image',
      Width: width,
      Height: height,
      BitsPerComponent: 8,
      ColorSpace: colorSpace,
    }));
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

function appendPage(pdf: PDFDocument, { spread, offsetMM, widthMM }: AlbumPage, image: PDFRef) {
  const { bleedMM, heightMM, widthMM: spreadWidthMM } = spread.document.canvas;
  const bleed = mmToPt(bleedMM);
  const width = mmToPt(widthMM + bleedMM * 2);
  const height = mmToPt(heightMM + bleedMM * 2);
  const page = pdf.addPage([width, height]);
  page.setTrimBox(bleed, bleed, mmToPt(widthMM), mmToPt(heightMM));
  page.setBleedBox(0, 0, width, height);

  // 双页共用一张跨页图像，按纸面尺寸裁切到各自的出血边界。
  const object = page.node.newXObject('AlbumSpread', image);
  page.pushOperators(
    pushGraphicsState(),
    rectangle(0, 0, width, height),
    clip(),
    endPath(),
    concatTransformationMatrix(mmToPt(spreadWidthMM + bleedMM * 2), 0, 0, height, -mmToPt(offsetMM), 0),
    drawObject(object),
    popGraphicsState(),
  );
}

export async function exportAlbumPdf(album: Album, preflight: PrintPreflight, opts: PrintPdfOptions): Promise<Uint8Array> {
  if (!Number.isFinite(opts.dpi) || opts.dpi <= 0) throw new RangeError('PDF resolution must be positive');
  const pages = albumPages(album);
  if (!pages.length) throw new Error('The album has no pages');
  const missing = preflight.findings.find((finding) => finding.kind === 'missing');
  if (missing) {
    const name = missing.layerId === undefined && !missing.layerName ? 'Page background' : missing.layerName;
    throw new PrintPdfPageError(missing.pageNumbers, name);
  }
  if (preflight.findings.length && !opts.acceptWarnings) throw new Error('Review all print findings before exporting');

  const pdf = await PDFDocument.create();
  pdf.setCreator('Splicing Album');
  const colorSpace = pdfColorSpace(pdf, opts);
  for (const spread of album.spreads) {
    const spreadPages = pages.filter((page) => page.spread === spread);
    try {
      const images = preflight.imagesBySpread.get(spread.id);
      if (!images) throw new Error('This spread has not passed the print check');
      const image = embedSpread(pdf, spread.document, images, opts, colorSpace,
        preflight.backgroundsBySpread.get(spread.id));
      for (const page of spreadPages) appendPage(pdf, page, image);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      throw new PrintPdfPageError(spreadPages.map((page) => page.number), detail);
    }
  }
  return pdf.save();
}
