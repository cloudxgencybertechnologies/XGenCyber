export function buildSyntheticJpeg(opt: {
  width: number;
  height: number;
  app1Exif?: Buffer;
  app1Xmp?: string;
  app13Iptc?: string;
  comment?: string;
}): Buffer {
  const parts: Buffer[] = [Buffer.from([0xff, 0xd8])];
  const jfifData = Buffer.from('JFIF\0\x01\x01\0\0\x01\0\x01\0\0');
  const jfifLen = Buffer.alloc(2);
  jfifLen.writeUInt16BE(jfifData.length + 2, 0);
  parts.push(Buffer.from([0xff, 0xe0]), jfifLen, jfifData);

  if (opt.app1Exif) {
    const l = Buffer.alloc(2);
    l.writeUInt16BE(opt.app1Exif.length + 2, 0);
    parts.push(Buffer.from([0xff, 0xe1]), l, opt.app1Exif);
  }
  if (opt.app1Xmp) {
    const data = Buffer.from(`http://ns.adobe.com/xap/1.0/\0${opt.app1Xmp}`);
    const l = Buffer.alloc(2);
    l.writeUInt16BE(data.length + 2, 0);
    parts.push(Buffer.from([0xff, 0xe1]), l, data);
  }
  if (opt.app13Iptc) {
    const data = Buffer.from(`Photoshop 3.0\0${opt.app13Iptc}`);
    const l = Buffer.alloc(2);
    l.writeUInt16BE(data.length + 2, 0);
    parts.push(Buffer.from([0xff, 0xed]), l, data);
  }
  if (opt.comment) {
    const data = Buffer.from(opt.comment);
    const l = Buffer.alloc(2);
    l.writeUInt16BE(data.length + 2, 0);
    parts.push(Buffer.from([0xff, 0xfe]), l, data);
  }

  const sof = Buffer.alloc(15);
  sof[0] = 8;
  sof.writeUInt16BE(opt.height, 1);
  sof.writeUInt16BE(opt.width, 3);
  sof[5] = 3;
  const sofLen = Buffer.alloc(2);
  sofLen.writeUInt16BE(17, 0);
  parts.push(Buffer.from([0xff, 0xc0]), sofLen, sof);
  parts.push(Buffer.from([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00]));
  parts.push(Buffer.from([0xaa, 0xbb, 0xcc]), Buffer.from([0xff, 0xd9]));
  return Buffer.concat(parts);
}

export function buildMinimalExifPayload(orientation?: number, includeGps = false): Buffer {
  const parts: Buffer[] = [Buffer.from('Exif\0\0')];
  const tiff = Buffer.alloc(8);
  tiff[0] = 0x49;
  tiff[1] = 0x49;
  tiff[2] = 0x2a;
  tiff.writeUInt32LE(8, 4);
  parts.push(tiff);

  const numEntries = (orientation ? 1 : 0) + (includeGps ? 1 : 0);
  const ifd0 = Buffer.alloc(2 + numEntries * 12 + 4);
  ifd0.writeUInt16LE(numEntries, 0);
  let o = 2;
  if (orientation) {
    ifd0.writeUInt16LE(0x0112, o);
    ifd0.writeUInt16LE(3, o + 2);
    ifd0.writeUInt32LE(1, o + 4);
    ifd0.writeUInt16LE(orientation, o + 8);
    o += 12;
  }
  if (includeGps) {
    ifd0.writeUInt16LE(0x8825, o);
    ifd0.writeUInt16LE(4, o + 2);
    ifd0.writeUInt32LE(1, o + 4);
    ifd0.writeUInt32LE(999, o + 8);
  }
  parts.push(ifd0);
  return Buffer.concat(parts);
}

export function buildSyntheticPng(w: number, h: number, extra?: Array<{ type: string; data: Buffer }>): Buffer {
  const parts: Buffer[] = [Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])];
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const ihdrLen = Buffer.alloc(4);
  ihdrLen.writeUInt32BE(13, 0);
  parts.push(ihdrLen, Buffer.from('IHDR'), ihdr, Buffer.from([0, 0, 0, 0]));

  if (extra) {
    for (const c of extra) {
      const len = Buffer.alloc(4);
      len.writeUInt32BE(c.data.length, 0);
      parts.push(len, Buffer.from(c.type), c.data, Buffer.from([0, 0, 0, 0]));
    }
  }
  const idatLen = Buffer.alloc(4);
  idatLen.writeUInt32BE(4, 0);
  parts.push(idatLen, Buffer.from('IDAT'), Buffer.from([0x78, 0x9c, 0x03, 0x00]), Buffer.from([0, 0, 0, 0]));
  parts.push(Buffer.from([0, 0, 0, 0]), Buffer.from('IEND'), Buffer.from([0xae, 0x42, 0x60, 0x82]));
  return Buffer.concat(parts);
}

export function buildSyntheticWebp(opt: { w: number; h: number; exif?: boolean; xmp?: boolean }): Buffer {
  const chunks: Buffer[] = [];
  const flags = (opt.xmp ? 0x04 : 0) | (opt.exif ? 0x08 : 0);
  const vp8x = Buffer.alloc(10);
  vp8x[0] = flags;
  const w = opt.w - 1;
  const h = opt.h - 1;
  vp8x[4] = w & 0xff;
  vp8x[5] = (w >> 8) & 0xff;
  vp8x[7] = h & 0xff;
  vp8x[8] = (h >> 8) & 0xff;
  const len10 = Buffer.alloc(4);
  len10.writeUInt32LE(10, 0);
  chunks.push(Buffer.from('VP8X'), len10, vp8x);

  if (opt.exif) {
    const d = Buffer.from('ExifMetadataGPSLocation');
    const l = Buffer.alloc(4);
    l.writeUInt32LE(d.length, 0);
    chunks.push(Buffer.from('EXIF'), l, d);
    if (d.length % 2 === 1) chunks.push(Buffer.from([0]));
  }
  if (opt.xmp) {
    const d = Buffer.from('<xmp>sensitive user data</xmp>');
    const l = Buffer.alloc(4);
    l.writeUInt32LE(d.length, 0);
    chunks.push(Buffer.from('XMP '), l, d);
  }
  const vp8 = Buffer.from([0x30, 0x01, 0x00, 0x9d, 0x01, 0x2a, 0x10, 0x00, 0x10, 0x00]);
  const lVp8 = Buffer.alloc(4);
  lVp8.writeUInt32LE(vp8.length, 0);
  chunks.push(Buffer.from('VP8 '), lVp8, vp8);

  const payload = Buffer.concat(chunks);
  const header = Buffer.alloc(12);
  header.write('RIFF', 0);
  header.writeUInt32LE(payload.length + 4, 4);
  header.write('WEBP', 8);
  return Buffer.concat([header, payload]);
}
