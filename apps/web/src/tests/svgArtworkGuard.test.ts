import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('ITEM C: SVG Artwork Security & Palette Guard', () => {
  const imagesDir = path.resolve(__dirname, '../../public/images');

  it('ensures public/images contains required art files', () => {
    expect(
      fs.existsSync(imagesDir),
      `Directory ${imagesDir} must exist`
    ).toBe(true);

    const requiredFiles = ['art-home.svg', 'art-ai.svg', 'art-service.svg'];
    for (const name of requiredFiles) {
      const filePath = path.join(imagesDir, name);
      expect(
        fs.existsSync(filePath),
        `Required artwork file ${name} is missing from ${imagesDir}`
      ).toBe(true);
    }
  });

  it('validates security rules, file size, and token palette on all public/images/*.svg files', () => {
    if (!fs.existsSync(imagesDir)) return;

    const files = fs
      .readdirSync(imagesDir)
      .filter((f) => f.endsWith('.svg'))
      .map((f) => path.join(imagesDir, f));

    expect(files.length).toBeGreaterThanOrEqual(3);

    // Allowed hex colors: canonical palette tokens
    const ALLOWED_HEX_TOKENS = new Set([
      '#f6f3ec', // surface
      '#ffffff', // white
      '#0f1a2e', // ink
      '#12284c', // carbon
      '#2b4fd9', // blue
      '#203fb8', // red-hover
      '#e3eaf8', // silver-soft
      '#5a6473', // slate
      '#c8f560', // lime
      '#e4e0d6', // border
      '#fee2e2', // danger-bg
      '#991b1b', // danger-text
      '#fef3c7', // warn-bg
      '#92400e', // warn-text
      '#dcfce7', // success-bg
      '#166534', // success-text
      '#1e3a8a', // info-text
    ]);

    for (const file of files) {
      const fileName = path.basename(file);
      const stat = fs.statSync(file);

      // 1. File size < 40 KB
      expect(
        stat.size,
        `${fileName} size ${stat.size} bytes exceeds 40 KB limit`
      ).toBeLessThan(40 * 1024);

      const content = fs.readFileSync(file, 'utf8');

      // 2. No <script> tags
      expect(content, `${fileName} contains forbidden <script> tag`).not.toMatch(/<script\b/i);

      // 3. No on* event handlers
      expect(content, `${fileName} contains forbidden inline event handler`).not.toMatch(/\bon[a-z]+\s*=/i);

      // 4. No <foreignObject>
      expect(content, `${fileName} contains forbidden <foreignObject> tag`).not.toMatch(/<foreignObject\b/i);

      // 5. No external href or url()
      expect(content, `${fileName} contains external href`).not.toMatch(/\bhref\s*=\s*["']https?:\/\//i);
      expect(content, `${fileName} contains external url()`).not.toMatch(/url\(\s*["']?https?:\/\//i);

      // 6. No <style> with @import
      expect(content, `${fileName} contains forbidden @import in style`).not.toMatch(/@import\b/i);

      // 7. Token palette enforcement: every hex code (#xxx or #xxxxxx) must be in ALLOWED_HEX_TOKENS
      const hexMatches = content.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
      for (const hex of hexMatches) {
        const normalized = hex.toLowerCase();
        // Expand 3-digit hex if present (#abc -> #aabbcc)
        const expanded =
          normalized.length === 4
            ? `#${normalized[1]}${normalized[1]}${normalized[2]}${normalized[2]}${normalized[3]}${normalized[3]}`
            : normalized;

        expect(
          ALLOWED_HEX_TOKENS.has(expanded),
          `${fileName} uses unauthorized hex color "${hex}" not in design token palette`
        ).toBe(true);
      }
    }
  });
});
