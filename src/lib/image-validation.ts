// Structural validation for uploaded images: verify the actual container
// layout and read dimensions before storing. This rejects truncated, forged or
// decompression-bomb images without needing a native image decoder.

export const MAX_IMAGE_DIMENSION = 8192;
export const MAX_IMAGE_PIXELS = 25_000_000; // ~25 MP

export interface ValidatedImage {
  mime: 'image/jpeg' | 'image/png' | 'image/webp';
  width: number;
  height: number;
}

export class ImageValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImageValidationError';
  }
}

function checkDimensions(width: number, height: number): { width: number; height: number } {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
    throw new ImageValidationError('That image has invalid dimensions.');
  }
  if (width > MAX_IMAGE_DIMENSION || height > MAX_IMAGE_DIMENSION) {
    throw new ImageValidationError(`Images can be at most ${MAX_IMAGE_DIMENSION} pixels on a side.`);
  }
  if (width * height > MAX_IMAGE_PIXELS) {
    throw new ImageValidationError('That image is too large to process. Try a smaller photo.');
  }
  return { width, height };
}

function validatePng(bytes: Buffer): ValidatedImage {
  if (bytes.length < 33) throw new ImageValidationError('That PNG looks incomplete.');
  let offset = 8;
  let width = 0;
  let height = 0;
  let sawIhdr = false;
  let sawIdat = false;
  let sawIend = false;

  while (offset + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(offset);
    const typeStart = offset + 4;
    const type = bytes.toString('ascii', typeStart, typeStart + 4);
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    // Guard against absurd lengths / overflow.
    if (length > bytes.length || dataEnd + 4 > bytes.length) {
      throw new ImageValidationError('That PNG is corrupted or incomplete.');
    }
    if (!/^[A-Za-z]{4}$/.test(type)) {
      throw new ImageValidationError('That PNG contains an invalid chunk.');
    }
    if (!sawIhdr && type !== 'IHDR') {
      throw new ImageValidationError('That PNG is missing its header.');
    }

    if (type === 'IHDR') {
      if (sawIhdr || length !== 13) throw new ImageValidationError('That PNG has an invalid header.');
      width = bytes.readUInt32BE(dataStart);
      height = bytes.readUInt32BE(dataStart + 4);
      const bitDepth = bytes[dataStart + 8];
      const colorType = bytes[dataStart + 9];
      const compression = bytes[dataStart + 10];
      const filter = bytes[dataStart + 11];
      const interlace = bytes[dataStart + 12];
      const allowedDepths: Record<number, number[]> = {
        0: [1, 2, 4, 8, 16],
        2: [8, 16],
        3: [1, 2, 4, 8],
        4: [8, 16],
        6: [8, 16],
      };
      if (!allowedDepths[colorType]?.includes(bitDepth)) {
        throw new ImageValidationError('That PNG uses an invalid color format.');
      }
      if (compression !== 0 || filter !== 0 || interlace > 1) {
        throw new ImageValidationError('That PNG uses an unsupported encoding.');
      }
      sawIhdr = true;
    } else if (type === 'IDAT') {
      sawIdat = true;
    } else if (type === 'IEND') {
      if (length !== 0) throw new ImageValidationError('That PNG has an invalid end marker.');
      sawIend = true;
      offset = dataEnd + 4;
      break;
    }
    offset = dataEnd + 4; // skip CRC
  }

  if (!sawIhdr || !sawIdat || !sawIend) {
    throw new ImageValidationError('That PNG is incomplete.');
  }
  if (offset !== bytes.length) {
    throw new ImageValidationError('That PNG has unexpected trailing data.');
  }
  return { mime: 'image/png', ...checkDimensions(width, height) };
}

const JPEG_SOF_MARKERS = new Set([
  0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
]);

function validateJpeg(bytes: Buffer): ValidatedImage {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    throw new ImageValidationError('That JPEG is missing its start marker.');
  }
  let offset = 2;
  let width = 0;
  let height = 0;
  let sawSof = false;
  let sawSos = false;
  let sawEoi = false;

  while (offset < bytes.length) {
    if (bytes[offset] !== 0xff) {
      throw new ImageValidationError('That JPEG contains malformed data.');
    }
    while (offset < bytes.length && bytes[offset] === 0xff) offset++;
    if (offset >= bytes.length) break;
    const marker = bytes[offset++];

    if (marker === 0x00) continue;
    if (marker === 0xd9) {
      sawEoi = true;
      break;
    }
    // Standalone markers without length (RSTn, TEM).
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) continue;

    if (offset + 2 > bytes.length) throw new ImageValidationError('That JPEG is truncated.');
    const segmentLength = bytes.readUInt16BE(offset);
    if (segmentLength < 2 || offset + segmentLength > bytes.length) {
      throw new ImageValidationError('That JPEG is truncated or corrupted.');
    }
    const dataStart = offset + 2;
    if (JPEG_SOF_MARKERS.has(marker)) {
      if (segmentLength < 8) throw new ImageValidationError('That JPEG has an invalid frame header.');
      height = bytes.readUInt16BE(dataStart + 1);
      width = bytes.readUInt16BE(dataStart + 3);
      sawSof = true;
    }
    const isSos = marker === 0xda;
    offset += segmentLength;
    if (isSos) {
      sawSos = true;
      // Skip entropy-coded scan data until the next real marker.
      while (offset < bytes.length) {
        if (bytes[offset] !== 0xff) {
          offset++;
          continue;
        }
        if (offset + 1 >= bytes.length) break;
        const next = bytes[offset + 1];
        if (next === 0x00 || (next >= 0xd0 && next <= 0xd7)) {
          offset += 2;
          continue;
        }
        break;
      }
    }
  }

  if (!sawSof || !sawSos || !sawEoi) {
    throw new ImageValidationError('That JPEG is incomplete.');
  }
  return { mime: 'image/jpeg', ...checkDimensions(width, height) };
}

function validateWebp(bytes: Buffer): ValidatedImage {
  if (bytes.length < 20) throw new ImageValidationError('That WebP looks incomplete.');
  const riffSize = bytes.readUInt32LE(4);
  if (riffSize + 8 !== bytes.length) {
    throw new ImageValidationError('That WebP is truncated or has unexpected trailing data.');
  }
  if (bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WEBP') {
    throw new ImageValidationError('That WebP is missing its container header.');
  }

  let offset = 12;
  let width = 0;
  let height = 0;
  let sawImageChunk = false;
  while (offset + 8 <= bytes.length) {
    const fourcc = bytes.toString('ascii', offset, offset + 4);
    const chunkSize = bytes.readUInt32LE(offset + 4);
    const dataStart = offset + 8;
    const dataEnd = dataStart + chunkSize;
    if (dataEnd > bytes.length) throw new ImageValidationError('That WebP is truncated.');
    const data = bytes.subarray(dataStart, dataEnd);

    if (fourcc === 'VP8X') {
      if (chunkSize < 10) throw new ImageValidationError('That WebP has an invalid extended header.');
      width = 1 + (data[4] | (data[5] << 8) | (data[6] << 16));
      height = 1 + (data[7] | (data[8] << 8) | (data[9] << 16));
      sawImageChunk = true;
    } else if (fourcc === 'VP8 ') {
      if (chunkSize < 10) throw new ImageValidationError('That WebP is truncated.');
      const keyframe = (data[0] & 1) === 0;
      if (!keyframe || data[3] !== 0x9d || data[4] !== 0x01 || data[5] !== 0x2a) {
        throw new ImageValidationError('That WebP has an invalid image header.');
      }
      width = data.readUInt16LE(6) & 0x3fff;
      height = data.readUInt16LE(8) & 0x3fff;
      sawImageChunk = true;
    } else if (fourcc === 'VP8L') {
      if (chunkSize < 5 || data[0] !== 0x2f) throw new ImageValidationError('That WebP has an invalid lossless header.');
      const bits = data.readUInt32LE(1);
      width = (bits & 0x3fff) + 1;
      height = ((bits >> 14) & 0x3fff) + 1;
      sawImageChunk = true;
    }
    offset = dataEnd + (chunkSize % 2); // chunks are padded to even sizes
  }

  if (!sawImageChunk) throw new ImageValidationError('That WebP contains no image data.');
  return { mime: 'image/webp', ...checkDimensions(width, height) };
}

/** Sniff the signature and validate the image container/dimensions. */
export function validateImage(bytes: Uint8Array | Buffer): ValidatedImage {
  const buffer = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
  if (buffer.length < 12) throw new ImageValidationError('That file is too small to be an image.');
  if (buffer[0] === 0xff && buffer[1] === 0xd8) return validateJpeg(buffer);
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return validatePng(buffer);
  }
  if (
    buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x46 &&
    buffer[8] === 0x57 && buffer[9] === 0x45 && buffer[10] === 0x42 && buffer[11] === 0x50
  ) {
    return validateWebp(buffer);
  }
  throw new ImageValidationError('Only JPG, PNG or WebP images are supported.');
}
