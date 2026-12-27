import { describe, it, expect } from 'vitest';
import { processGalleryImage, GalleryImageError } from '../lib/galleryImage.js';
import {
  buildSyntheticJpeg,
  buildMinimalExifPayload,
  buildSyntheticPng,
  buildSyntheticWebp,
} from './galleryTestHelpers.js';

describe('Gallery Image Processing, Metadata Stripping & Constraints', () => {
  it('JPEG with GPS in EXIF: strips GPS tag from EXIF', () => {
    const raw = buildSyntheticJpeg({ width: 800, height: 600, app1Exif: buildMinimalExifPayload(1, true) });
    const res = processGalleryImage(raw, 'photo.jpg');
    expect(res.width).toBe(800);
    expect(res.height).toBe(600);
    expect(res.strippedBuffer.includes(Buffer.from([0x25, 0x88]))).toBe(false);
  });

  it('JPEG with GPS in XMP: strips XMP APP1 segment containing GPS metadata', () => {
    const raw = buildSyntheticJpeg({ width: 800, height: 600, app1Xmp: '<xmp:GPSLatitude>37.7749</xmp:GPSLatitude>' });
    const res = processGalleryImage(raw, 'photo.jpg');
    expect(res.strippedBuffer.toString('binary')).not.toContain('37.7749');
    expect(res.strippedBuffer.toString('binary')).not.toContain('xap/1.0');
  });

  it('JPEG with IPTC (APP13): strips APP13 Photoshop and IPTC metadata', () => {
    const raw = buildSyntheticJpeg({ width: 800, height: 600, app13Iptc: 'IPTC Sensitive Caption', comment: 'admin' });
    const res = processGalleryImage(raw, 'photo.jpg');
    const s = res.strippedBuffer.toString('binary');
    expect(s).not.toContain('IPTC Sensitive Caption');
    expect(s).not.toContain('Photoshop 3.0');
    expect(s).not.toContain('admin');
  });

  it('Orientation-6 JPEG (keeps only orientation, display dimensions swapped)', () => {
    const raw6 = buildSyntheticJpeg({ width: 1200, height: 800, app1Exif: buildMinimalExifPayload(6, true) });
    const res = processGalleryImage(raw6, 'portrait.jpeg');
    expect(res.width).toBe(800);
    expect(res.height).toBe(1200);
    expect(res.strippedBuffer.indexOf(Buffer.from('Exif\0\0'))).toBeGreaterThan(0);
    expect(res.strippedBuffer.includes(Buffer.from([0x25, 0x88]))).toBe(false);
  });

  it('PNG with tEXt/eXIf/tIME: strips ancillary metadata chunks', () => {
    const rawPng = buildSyntheticPng(640, 480, [
      { type: 'tEXt', data: Buffer.from('Author\0Confidential') },
      { type: 'eXIf', data: Buffer.from('ExifGPSData') },
      { type: 'tIME', data: Buffer.from([0x07, 0xea, 0x0a, 0x1f, 0x0c, 0x00, 0x00]) },
    ]);
    const res = processGalleryImage(rawPng, 'team.png');
    expect(res.width).toBe(640);
    expect(res.height).toBe(480);
    const s = res.strippedBuffer.toString('binary');
    expect(s).not.toContain('Confidential');
    expect(s).not.toContain('tEXt');
    expect(s).not.toContain('eXIf');
    expect(s).not.toContain('tIME');
  });

  it('WebP with EXIF/XMP (output still parses, VP8X flags cleared, RIFF size correct)', () => {
    const rawWebp = buildSyntheticWebp({ w: 1024, h: 768, exif: true, xmp: true });
    const res = processGalleryImage(rawWebp, 'office.webp');
    expect(res.width).toBe(1024);
    expect(res.height).toBe(768);
    const s = res.strippedBuffer.toString('binary');
    expect(s).not.toContain('ExifMetadataGPSLocation');
    expect(s).not.toContain('sensitive user data');
    expect(res.strippedBuffer[20] & 0x0c).toBe(0);
    expect(res.strippedBuffer.readUInt32LE(4)).toBe(res.strippedBuffer.length - 8);
  });

  it('truncated file (400, not 500): rejects corrupt file cleanly', () => {
    const corruptJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x10]);
    try {
      processGalleryImage(corruptJpeg, 'truncated.jpg');
      expect.fail('Should have thrown');
    } catch (err) {
      expect((err as GalleryImageError).status).toBe(400);
      expect((err as GalleryImageError).message).toMatch(/corrupt/i);
    }
  });

  it('over 40 MP: rejects image exceeding 40 megapixels with 400', () => {
    const mega = buildSyntheticJpeg({ width: 7000, height: 6000 });
    try {
      processGalleryImage(mega, 'mega.jpg');
      expect.fail('Should have thrown');
    } catch (err) {
      expect((err as GalleryImageError).status).toBe(400);
      expect((err as GalleryImageError).message).toContain('40 megapixels');
    }
  });

  it('side over 8000 px: rejects image exceeding 8000px on any side with 400', () => {
    const huge = buildSyntheticJpeg({ width: 8500, height: 600 });
    try {
      processGalleryImage(huge, 'huge.jpg');
      expect.fail('Should have thrown');
    } catch (err) {
      expect((err as GalleryImageError).status).toBe(400);
      expect((err as GalleryImageError).message).toContain('8000px');
    }
  });

  it('under 200 px: rejects image smaller than 200px on the longest side with 400', () => {
    const small = buildSyntheticJpeg({ width: 180, height: 120 });
    try {
      processGalleryImage(small, 'tiny.jpg');
      expect.fail('Should have thrown');
    } catch (err) {
      expect((err as GalleryImageError).status).toBe(400);
      expect((err as GalleryImageError).message).toContain('at least 200px');
    }
  });

  // --- BUG 1 Failing-first tests ---
  it('PNG whose iTXt/tEXt chunk contains the text "<svg" and "<html" is ACCEPTED and the stored output no longer contains that text', () => {
    const rawPng = buildSyntheticPng(400, 300, [
      { type: 'tEXt', data: Buffer.from('Comment\0<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40"/></svg>') },
      { type: 'iTXt', data: Buffer.from('Description\0\0\0\0\0<html><body>Embedded HTML metadata</body></html>') },
    ]);
    const res = processGalleryImage(rawPng, 'Expert Care You Can Trust.png');
    expect(res.width).toBe(400);
    expect(res.height).toBe(300);
    const strippedStr = res.strippedBuffer.toString('binary');
    expect(strippedStr).not.toContain('<svg');
    expect(strippedStr).not.toContain('<html');
  });

  it('JPEG with "<script" in a COM segment is accepted and the segment is removed', () => {
    const rawJpeg = buildSyntheticJpeg({
      width: 400,
      height: 300,
      comment: '<script>alert("xss")</script>',
    });
    const res = processGalleryImage(rawJpeg, 'script_comment.jpg');
    expect(res.width).toBe(400);
    expect(res.height).toBe(300);
    const strippedStr = res.strippedBuffer.toString('binary');
    expect(strippedStr).not.toContain('<script');
  });

  it('a real SVG renamed .png is rejected', () => {
    const fakePngSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><rect fill="blue"/></svg>');
    try {
      processGalleryImage(fakePngSvg, 'malicious.png');
      expect.fail('Should have thrown');
    } catch (err) {
      expect((err as GalleryImageError).status).toBe(400);
      expect((err as GalleryImageError).message).toMatch(/not a valid PNG|missing PNG signature/i);
    }
  });

  it('a real HTML file renamed .jpg is rejected', () => {
    const fakeJpgHtml = Buffer.from('<!doctype html><html><head><title>Test</title></head><body><h1>Hello</h1></body></html>');
    try {
      processGalleryImage(fakeJpgHtml, 'fake.jpg');
      expect.fail('Should have thrown');
    } catch (err) {
      expect((err as GalleryImageError).status).toBe(400);
      expect((err as GalleryImageError).message).toMatch(/not a valid (PNG|JPG|JPEG)|missing SOI/i);
    }
  });

  it('a PNG with a valid signature that is truncated is rejected with 400', () => {
    const truncatedPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52]);
    try {
      processGalleryImage(truncatedPng, 'truncated.png');
      expect.fail('Should have thrown');
    } catch (err) {
      expect((err as GalleryImageError).status).toBe(400);
      expect((err as GalleryImageError).message).toMatch(/corrupt|truncated|header/i);
    }
  });
});
