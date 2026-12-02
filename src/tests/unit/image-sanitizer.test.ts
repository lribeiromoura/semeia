import { describe, expect, it } from "vitest";
import sharp from "sharp";
import {
  detectImageMagicBytes,
  sanitizeImageBuffer,
} from "@/lib/security/image-sanitizer";

describe("Image Sanitizer — Magic Bytes & EXIF/GPS Removal", () => {
  it("rejects text or HTML files disguised as images", async () => {
    const fakeJpg = Buffer.from("<html><script>alert(1)</script></html>");
    expect(detectImageMagicBytes(fakeJpg)).toBeNull();

    await expect(
      sanitizeImageBuffer(fakeJpg, { maxBytes: 1024 * 1024, maxDimension: 512 })
    ).rejects.toThrow("INVALID_IMAGE_FORMAT");
  });

  it("rejects oversized files before decoding", async () => {
    const tinyPng = await sharp({
      create: { width: 4, height: 4, channels: 3, background: { r: 10, g: 20, b: 30 } },
    })
      .png()
      .toBuffer();

    await expect(
      sanitizeImageBuffer(tinyPng, { maxBytes: 10, maxDimension: 512 })
    ).rejects.toThrow("FILE_TOO_LARGE");
  });

  it("strips EXIF/GPS metadata and outputs clean WebP", async () => {
    const jpegWithExif = await sharp({
      create: { width: 64, height: 64, channels: 3, background: { r: 120, g: 140, b: 100 } },
    })
      .withExif({
        IFD0: {
          Make: "TestCamera",
          ImageDescription: "GPS Secret Home Location",
        },
      })
      .jpeg()
      .toBuffer();

    expect(detectImageMagicBytes(jpegWithExif)).toBe("jpeg");
    const rawMeta = await sharp(jpegWithExif).metadata();
    expect(rawMeta.exif).toBeDefined();

    const sanitized = await sanitizeImageBuffer(jpegWithExif, {
      maxBytes: 2 * 1024 * 1024,
      maxDimension: 512,
    });

    expect(sanitized.contentType).toBe("image/webp");
    expect(sanitized.extension).toBe("webp");
    expect(detectImageMagicBytes(sanitized.buffer)).toBe("webp");

    const cleanMeta = await sharp(sanitized.buffer).metadata();
    expect(cleanMeta.exif).toBeUndefined();
    expect(cleanMeta.xmp).toBeUndefined();
    expect(cleanMeta.iptc).toBeUndefined();
  });
});
