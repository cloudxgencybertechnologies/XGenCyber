import { test, expect } from '@playwright/test';
import { createRequire } from 'node:module';
import path from 'node:path';
import { URLS, SEEDED_ADMIN } from '../support/constants.js';
import { seedDatabase, getTotpCode, disconnectE2eDatabase } from '../support/seed.js';

const apiRequire = createRequire(path.resolve(process.cwd(), 'apps/api/src/server.ts'));
const { processGalleryImage } = apiRequire(path.resolve(process.cwd(), 'apps/api/dist/lib/galleryImage.js')) as {
  processGalleryImage: (buffer: Buffer, originalName?: string) => {
    strippedBuffer: Buffer;
    width: number;
    height: number;
    mime: string;
    ext: string;
  };
};

function injectPngMetadata(pngBuffer: Buffer): Buffer {
  // Insert tEXt and eXIf chunks right after IHDR chunk (index 33)
  const ihdrEnd = 8 + 4 + 4 + 13 + 4; // 33
  const textPayload = Buffer.from('Author\0Confidential Photographer');
  const textChunk = Buffer.alloc(4 + 4 + textPayload.length + 4);
  textChunk.writeUInt32BE(textPayload.length, 0);
  textChunk.write('tEXt', 4);
  textPayload.copy(textChunk, 8);

  const exifPayload = Buffer.from('Exif\0\0ExifGPSDataCoordinates');
  const exifChunk = Buffer.alloc(4 + 4 + exifPayload.length + 4);
  exifChunk.writeUInt32BE(exifPayload.length, 0);
  exifChunk.write('eXIf', 4);
  exifPayload.copy(exifChunk, 8);

  return Buffer.concat([
    pngBuffer.subarray(0, ihdrEnd),
    textChunk,
    exifChunk,
    pngBuffer.subarray(ihdrEnd),
  ]);
}

function injectJpegGpsAndMetadata(jpegBuffer: Buffer): Buffer {
  // Inject APP1 (GPS EXIF), APP1 (XMP GPS), and APP13 (Photoshop IPTC) right after SOI (index 2)
  const app1Exif = Buffer.concat([
    Buffer.from([0xff, 0xe1, 0x00, 0x22]),
    Buffer.from('Exif\0\0'),
    Buffer.from([0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00]),
    Buffer.from([0x01, 0x00, 0x25, 0x88, 0x04, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x04, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]),
  ]);

  const xmpPayload = Buffer.from('http://ns.adobe.com/xap/1.0/\0<xmp:GPSLatitude>37.7749N</xmp:GPSLatitude>');
  const app1Xmp = Buffer.alloc(4 + xmpPayload.length);
  app1Xmp.writeUInt8(0xff, 0);
  app1Xmp.writeUInt8(0xe1, 1);
  app1Xmp.writeUInt16BE(xmpPayload.length + 2, 2);
  xmpPayload.copy(app1Xmp, 4);

  const iptcPayload = Buffer.concat([
    Buffer.from('Photoshop 3.0\x00'),
    Buffer.from('8BIM\x04\x04\x00\x00\x00\x00\x00\x10Sensitive IPTC Info'),
  ]);
  const app13 = Buffer.alloc(4 + iptcPayload.length);
  app13.writeUInt8(0xff, 0);
  app13.writeUInt8(0xed, 1);
  app13.writeUInt16BE(iptcPayload.length + 2, 2);
  iptcPayload.copy(app13, 4);

  return Buffer.concat([
    jpegBuffer.subarray(0, 2),
    app1Exif,
    app1Xmp,
    app13,
    jpegBuffer.subarray(2),
  ]);
}

function injectWebpExifAndXmp(webpBuffer: Buffer): Buffer {
  function makeChunk(fourCC: string, payload: Buffer): Buffer {
    const pad = payload.length % 2 === 1 ? Buffer.alloc(1, 0) : Buffer.alloc(0);
    const header = Buffer.alloc(8);
    header.write(fourCC, 0, 4, 'ascii');
    header.writeUInt32LE(payload.length, 4);
    return Buffer.concat([header, payload, pad]);
  }

  const exifChunk = makeChunk('EXIF', Buffer.from('Exif\0\0GPSCoordinates37.7749'));
  const xmpChunk = makeChunk('XMP ', Buffer.from('<xmp:GPS>SensitiveData</xmp:GPS>'));

  const vp8xEnd = 12 + 8 + 10;
  const vp8xChunk = Buffer.from(webpBuffer.subarray(12, vp8xEnd));
  vp8xChunk[8] = (vp8xChunk[8] ?? 0) | 0x0c; // Set bit 3 (EXIF) and bit 2 (XMP)
  const remainder = webpBuffer.subarray(vp8xEnd);

  const totalPayload = Buffer.concat([vp8xChunk, exifChunk, xmpChunk, remainder]);
  const header = Buffer.alloc(12);
  header.write('RIFF', 0);
  header.writeUInt32LE(totalPayload.length + 4, 4);
  header.write('WEBP', 8);

  return Buffer.concat([header, totalPayload]);
}

test.describe('Gallery Image Stripping & Chromium Decoding Verification (M12-9)', () => {
  test.afterAll(async () => {
    await disconnectE2eDatabase();
  });

  test.beforeEach(async () => {
    await seedDatabase();
  });

  test('confirms Chromium decodes stripped JPEG, PNG, and WebP with matching naturalWidth/Height', async ({
    page,
  }) => {
    await page.goto('/');

    // 1. Generate valid baseline images from Chromium canvas
    const baseImages = await page.evaluate(() => {
      function makeCanvas(w: number, h: number, fill: string) {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d')!;
        ctx.fillStyle = fill;
        ctx.fillRect(0, 0, w, h);
        return c;
      }
      return {
        jpeg: makeCanvas(300, 200, '#166534').toDataURL('image/jpeg', 0.9),
        png: makeCanvas(320, 240, '#2b4fd9').toDataURL('image/png'),
        webp: makeCanvas(400, 300, '#0f1a2e').toDataURL('image/webp', 0.9),
      };
    });

    const rawJpeg = Buffer.from(baseImages.jpeg.split(',')[1]!, 'base64');
    const rawPng = Buffer.from(baseImages.png.split(',')[1]!, 'base64');
    const rawWebp = Buffer.from(baseImages.webp.split(',')[1]!, 'base64');

    // 2. Inject sensitive metadata tags (GPS, XMP, IPTC)
    const injectedJpeg = injectJpegGpsAndMetadata(rawJpeg);
    expect(injectedJpeg.includes(Buffer.from('GPS'))).toBe(true);

    const injectedPng = injectPngMetadata(rawPng);
    expect(injectedPng.includes(Buffer.from('Confidential'))).toBe(true);

    const injectedWebp = injectWebpExifAndXmp(rawWebp);
    expect(injectedWebp.includes(Buffer.from('GPSCoordinates'))).toBe(true);

    // 3. Process each with gallery image stripper
    const strippedJpeg = processGalleryImage(injectedJpeg, 'photo.jpg');
    const strippedPng = processGalleryImage(injectedPng, 'team.png');
    const strippedWebp = processGalleryImage(injectedWebp, 'office.webp');

    // Verify metadata was completely stripped from buffers
    expect(strippedJpeg.strippedBuffer.includes(Buffer.from('GPS'))).toBe(false);
    expect(strippedPng.strippedBuffer.includes(Buffer.from('Confidential'))).toBe(false);
    expect(strippedWebp.strippedBuffer.includes(Buffer.from('GPSCoordinates'))).toBe(false);

    // 4. Decode each stripped buffer in Chromium and verify natural dimensions
    for (const item of [
      { name: 'JPEG', res: strippedJpeg, expW: 300, expH: 200, mime: 'image/jpeg' },
      { name: 'PNG', res: strippedPng, expW: 320, expH: 240, mime: 'image/png' },
      { name: 'WebP', res: strippedWebp, expW: 400, expH: 300, mime: 'image/webp' },
    ]) {
      const dataUri = `data:${item.mime};base64,${item.res.strippedBuffer.toString('base64')}`;
      await page.setContent(`<img id="decode-test" src="${dataUri}" alt="${item.name} Test" />`);

      const img = page.locator('#decode-test');
      await expect(img).toBeVisible();

      const dims = await img.evaluate((el: HTMLImageElement) => ({
        complete: el.complete,
        naturalWidth: el.naturalWidth,
        naturalHeight: el.naturalHeight,
      }));

      expect(dims.complete, `${item.name} should load completely`).toBe(true);
      expect(dims.naturalWidth, `${item.name} naturalWidth`).toBe(item.expW);
      expect(dims.naturalHeight, `${item.name} naturalHeight`).toBe(item.expH);
    }
  });

  test('admin upload of JPEG with GPS: public download proves zero GPS/Exif/xmp/Photoshop bytes', async ({
    page,
    request,
  }) => {
    // 1. Admin login with MFA
    await page.goto(URLS.ADMIN);
    await page.getByLabel('Email address').fill(SEEDED_ADMIN.email);
    await page.getByLabel('Password').fill(SEEDED_ADMIN.password);
    await page.getByRole('button', { name: 'Sign In' }).click();

    await expect(page.getByLabel('Authentication Code')).toBeVisible({ timeout: 10000 });
    const totpCode = getTotpCode();
    await page.getByLabel('Authentication Code').fill(totpCode);
    await page.getByRole('button', { name: 'Verify MFA Code' }).click();
    await expect(page).toHaveURL(/.*dashboard/, { timeout: 10000 });

    // 2. Create JPEG with GPS in EXIF, GPS in XMP, and IPTC (APP13)
    const baseJpegData = await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 400;
      c.height = 300;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, 0, 400, 300);
      return c.toDataURL('image/jpeg', 0.9);
    });
    const baseJpeg = Buffer.from(baseJpegData.split(',')[1]!, 'base64');
    const dirtyJpeg = injectJpegGpsAndMetadata(baseJpeg);

    // Verify dirty JPEG definitely has the sensitive strings
    expect(dirtyJpeg.includes(Buffer.from('GPS'))).toBe(true);
    expect(dirtyJpeg.includes(Buffer.from('Exif'))).toBe(true);
    expect(dirtyJpeg.includes(Buffer.from('xmp'))).toBe(true);
    expect(dirtyJpeg.includes(Buffer.from('Photoshop'))).toBe(true);

    // 3. Create Draft Gallery item via Admin UI
    await page.goto(`${URLS.ADMIN}/gallery`);
    await page.getByRole('button', { name: 'Add Photo' }).click();
    const modal = page.getByRole('dialog');

    await modal.locator('#gallery-title').fill('Adversary Emulation Lab');
    await modal.locator('#gallery-altText').fill('Security engineers reviewing threat emulations');
    await modal.locator('#gallery-category').selectOption('office');

    // Upload the dirty JPEG
    const fileInput = modal.locator('#gallery-file-input');
    await fileInput.setInputFiles({
      name: 'dirty-gps-sample.jpg',
      mimeType: 'image/jpeg',
      buffer: dirtyJpeg,
    });

    await modal.getByRole('button', { name: 'Create Photo' }).click();
    await expect(modal).not.toBeVisible();

    const row = page.getByRole('row', { name: /Adversary Emulation Lab/i });
    await expect(row).toBeVisible();

    // 4. Publish item
    await row.getByRole('button', { name: 'Publish' }).click();
    const pubDialog = page.getByRole('dialog');
    await expect(pubDialog).toBeVisible();
    await pubDialog.getByRole('button', { name: 'Publish' }).click();
    await expect(pubDialog).not.toBeVisible();
    await expect(row.getByText('Published')).toBeVisible();

    // 5. Get the published item ID from public gallery list API
    const pubListRes = await request.get(`${URLS.API}/api/v1/public/gallery`);
    expect(pubListRes.status()).toBe(200);
    const pubListData = await pubListRes.json();
    const publishedItem = pubListData.data.find((i: { title: string }) => i.title === 'Adversary Emulation Lab');
    expect(publishedItem).toBeDefined();

    // 6. Download the image from the public image route
    const downloadRes = await request.get(`http://localhost:3000${publishedItem.imageUrl}`);
    expect(downloadRes.status()).toBe(200);
    const downloadedBuffer = await downloadRes.body();

    // 7. Rigorous verification: PROVE zero GPS, Exif, xmp, Photoshop bytes remain
    const hasGps = downloadedBuffer.includes(Buffer.from('GPS'));
    const hasExif = downloadedBuffer.includes(Buffer.from('Exif'));
    const hasXmp = downloadedBuffer.includes(Buffer.from('xmp'));
    const hasPhotoshop = downloadedBuffer.includes(Buffer.from('Photoshop'));

    console.log('[PROVE_ZERO_METADATA]');
    console.log(`Downloaded bytes: ${downloadedBuffer.length}`);
    console.log(`Contains 'GPS': ${hasGps}`);
    console.log(`Contains 'Exif': ${hasExif}`);
    console.log(`Contains 'xmp': ${hasXmp}`);
    console.log(`Contains 'Photoshop': ${hasPhotoshop}`);

    expect(hasGps, "Public image must not contain 'GPS'").toBe(false);
    expect(hasExif, "Public image must not contain 'Exif'").toBe(false);
    expect(hasXmp, "Public image must not contain 'xmp'").toBe(false);
    expect(hasPhotoshop, "Public image must not contain 'Photoshop'").toBe(false);
  });
});
