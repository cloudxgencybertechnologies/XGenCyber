import { describe, it, expect } from 'vitest';
import { validateCoverImageContent, MAX_COVER_SIZE_BYTES } from '../lib/coverValidation.js';
import { buildSyntheticPng, buildSyntheticJpeg, buildSyntheticWebp } from './galleryTestHelpers.js';

describe('Cover Image Validation (M12-4 ITEM 3)', () => {
  const validPngHeader = buildSyntheticPng(800, 600);
  const validJpgHeader = buildSyntheticJpeg({ width: 800, height: 600 });
  const validWebpHeader = buildSyntheticWebp({ w: 800, h: 600 });

  it('rejects empty (0 bytes) file', () => {
    const res = validateCoverImageContent(Buffer.alloc(0), 'cover.png');
    expect(res.valid).toBe(false);
    expect(res.error).toContain('empty');
  });

  it('rejects file exceeding 2 MB size limit', () => {
    const hugeBuffer = Buffer.alloc(MAX_COVER_SIZE_BYTES + 1);
    const res = validateCoverImageContent(hugeBuffer, 'cover.png');
    expect(res.valid).toBe(false);
    expect(res.error).toContain('2 MB');
  });

  it('rejects bad extensions like .exe, .txt, .pdf, .docx', () => {
    const badExtensions = ['cover.exe', 'cover.txt', 'cover.pdf', 'cover.docx'];
    for (const filename of badExtensions) {
      const res = validateCoverImageContent(validPngHeader, filename);
      expect(res.valid).toBe(false);
      expect(res.error).toContain('not allowed');
    }
  });

  it('rejects SVG and HTML payloads regardless of extension', () => {
    const svgBuffers = [
      Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><circle/></svg>'),
      Buffer.from('<html><body><script>alert(1)</script></body></html>'),
      Buffer.from('<!DOCTYPE html><html><script>'),
    ];
    for (const buf of svgBuffers) {
      const res = validateCoverImageContent(buf, 'cover.png');
      expect(res.valid).toBe(false);
      expect(res.error).toMatch(/SVG and HTML|not a valid PNG/i);
    }
  });

  it('rejects GIF images (both GIF87a and GIF89a signatures)', () => {
    const gif87 = Buffer.from('GIF87a\x01\x00\x01\x00');
    const gif89 = Buffer.from('GIF89a\x01\x00\x01\x00');

    const res87 = validateCoverImageContent(gif87, 'cover.png');
    expect(res87.valid).toBe(false);
    expect(res87.error).toContain('GIF format is not supported');

    const res89 = validateCoverImageContent(gif89, 'cover.png');
    expect(res89.valid).toBe(false);
    expect(res89.error).toContain('GIF format is not supported');
  });

  it('rejects extension and magic byte mismatches', () => {
    // Declared as PNG but contains JPEG magic bytes
    const pngWithJpg = validateCoverImageContent(validJpgHeader, 'cover.png');
    expect(pngWithJpg.valid).toBe(false);
    expect(pngWithJpg.error).toMatch(/not a valid PNG|missing PNG signature/i);

    // Declared as JPG but contains WebP magic bytes
    const jpgWithWebp = validateCoverImageContent(validWebpHeader, 'cover.jpg');
    expect(jpgWithWebp.valid).toBe(false);
    expect(jpgWithWebp.error).toMatch(/not a valid (JPG|JPEG)|missing SOI signature/i);

    // Declared as WebP but contains PNG magic bytes
    const webpWithPng = validateCoverImageContent(validPngHeader, 'cover.webp');
    expect(webpWithPng.valid).toBe(false);
    expect(webpWithPng.error).toMatch(/not a valid WebP|missing RIFF\/WEBP signature/i);
  });

  it('handles double extensions and path traversal in filename safely', () => {
    // Double extension with bad outer extension
    const resBadOuter = validateCoverImageContent(validPngHeader, 'image.png.exe');
    expect(resBadOuter.valid).toBe(false);
    expect(resBadOuter.error).toContain('not allowed');

    // Path traversal in filename still extracts extension properly
    const resTraversal = validateCoverImageContent(validPngHeader, '../../secret.png');
    expect(resTraversal.valid).toBe(true);
    expect(resTraversal.ext).toBe('.png');
  });

  it('validates authentic PNG, JPG, and WebP files successfully', () => {
    const resPng = validateCoverImageContent(validPngHeader, 'cover.png');
    expect(resPng.valid).toBe(true);
    expect(resPng.ext).toBe('.png');
    expect(resPng.mime).toBe('image/png');
    expect(resPng.sha256).toBeDefined();

    const resJpg = validateCoverImageContent(validJpgHeader, 'cover.jpg');
    expect(resJpg.valid).toBe(true);
    expect(resJpg.ext).toBe('.jpg');
    expect(resJpg.mime).toBe('image/jpeg');

    const resWebp = validateCoverImageContent(validWebpHeader, 'cover.webp');
    expect(resWebp.valid).toBe(true);
    expect(resWebp.ext).toBe('.webp');
    expect(resWebp.mime).toBe('image/webp');
  });

  it('accepts PNG whose iTXt/tEXt chunk contains the text "<svg" and "<html" and strips that text', () => {
    const pngWithSvgText = buildSyntheticPng(800, 600, [
      {
        type: 'iTXt',
        data: Buffer.from('XML:com.adobe.xmp\0\0\0\0\0<svg xmlns="http://www.w3.org/2000/svg"><text>sample</text></svg>'),
      },
      {
        type: 'tEXt',
        data: Buffer.from('Description\0<html><body>hello</body></html>'),
      },
    ]);
    const res = validateCoverImageContent(pngWithSvgText, 'cover.png');
    expect(res.valid).toBe(true);
    expect(res.sanitizedBuffer).toBeDefined();
    expect(res.sanitizedBuffer!.includes(Buffer.from('<svg'))).toBe(false);
    expect(res.sanitizedBuffer!.includes(Buffer.from('<html'))).toBe(false);
  });

  it('rejects a real SVG renamed .png with friendly error', () => {
    const fakePng = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"></svg>');
    const res = validateCoverImageContent(fakePng, 'renamed.png');
    expect(res.valid).toBe(false);
    expect(res.error).toMatch(/not a valid PNG/i);
  });

  it('rejects a real HTML file renamed .jpg with friendly error', () => {
    const fakeJpg = Buffer.from('<!doctype html><html><body><h1>test</h1></body></html>');
    const res = validateCoverImageContent(fakeJpg, 'renamed.jpg');
    expect(res.valid).toBe(false);
    expect(res.error).toMatch(/not a valid (JPG|JPEG)/i);
  });

  it('rejects a PNG with a valid signature that is truncated', () => {
    const truncated = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
    const res = validateCoverImageContent(truncated, 'truncated.png');
    expect(res.valid).toBe(false);
    expect(res.error).toMatch(/corrupt|truncated/i);
  });
});
