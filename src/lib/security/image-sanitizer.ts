import sharp from "sharp";

export type DetectedImageFormat = "jpeg" | "png" | "webp";

export interface SanitizedImageResult {
  buffer: Buffer;
  contentType: "image/webp";
  extension: "webp";
  detectedFormat: DetectedImageFormat;
}

/**
 * Inspects real binary file signatures (magic bytes), never trusting file.name or file.type.
 */
export function detectImageMagicBytes(
  buffer: Buffer
): DetectedImageFormat | null {
  if (buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "png";
  }

  // WebP: "RIFF" .... "WEBP"
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }

  return null;
}

export async function sanitizeImageBuffer(
  input: Buffer,
  options: { maxBytes: number; maxDimension: number }
): Promise<SanitizedImageResult> {
  if (input.length === 0) {
    throw new Error("EMPTY_FILE");
  }
  if (input.length > options.maxBytes) {
    throw new Error("FILE_TOO_LARGE");
  }

  const detectedFormat = detectImageMagicBytes(input);
  if (!detectedFormat) {
    throw new Error("INVALID_IMAGE_FORMAT");
  }

  // .rotate() honors EXIF orientation before stripping all EXIF/GPS/XMP/IPTC metadata
  // Re-encoding to WebP without .withMetadata() strips 100% of camera/GPS tags and neutralizes polyglots.
  const outputBuffer = await sharp(input, { failOn: "error" })
    .rotate()
    .resize({
      width: options.maxDimension,
      height: options.maxDimension,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: 82 })
    .toBuffer();

  return {
    buffer: outputBuffer,
    contentType: "image/webp",
    extension: "webp",
    detectedFormat,
  };
}
