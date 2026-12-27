# Operator Guide: Managing Company Gallery (M12-9)

This guide documents the editorial standards, permission requirements, image processing behavior, and management procedures for photographs displayed in the public website Gallery (`/gallery`).

---

## 1. Core Principles & Content Honesty

In accordance with our strict Content Honesty rules:
1. **Authentic Photographs Only**: Only authentic company photographs (events, office spaces, team members, training workshops) taken by or authorized for the company may be published. Never use stock photos, AI-generated synthetic images, or misleading placeholder graphics.
2. **Written Permission for Identifiable People**:
   - If a photo depicts identifiable persons (`showsPeople: true`), explicit written consent/release must be verified before publishing (`peoplePermissionConfirmed: true`).
   - A non-empty internal reference note (`peoplePermissionNote`) documenting the consent archive (e.g., `Signed HR consent forms on file, Summit 2026 REF-881`) is required.
   - The permission note is strictly internal; it is **never** disclosed in public API responses or web page HTML.
3. **Descriptive, Honest Alt Text**: Alt text is required to publish (10 to 160 characters). It must objectively describe the visual scene for assistive technology users. No keyword stuffing or marketing fluff.
4. **Honest Empty State**: When no photographs are published, `/gallery` renders an honest empty state ("No gallery photographs have been published yet."), emits `<meta name="robots" content="noindex" />`, is omitted from `sitemap.xml`, and the Company navigation menu displays "Gallery" with a "Coming soon" pill.

---

## 2. Image Constraints & Metadata Stripping

To protect visitor privacy and preserve site performance, uploaded images are processed entirely in Node.js buffer memory before persistence:

### Format & Size Limits
- **Allowed Formats**: JPEG (`.jpg`, `.jpeg`), PNG (`.png`), WebP (`.webp`).
- **File Size**: Maximum 2 MB (2,097,152 bytes).
- **Pixel Boundaries**:
  - Minimum size: Longest side must be at least 200 px.
  - Maximum size: Any dimension above 8,000 px or total pixels exceeding 40 Megapixels is rejected with a 400 error.

### Metadata Sanitization
- **JPEG**:
  - Drops all APP1 segments (Exif and XMP metadata), APP13 (Photoshop/IPTC), and COM comment segments.
  - Retains structural JFIF (APP0), ICC color profile (APP2), and Huffman tables.
  - **EXIF Orientation Preservation**: Tag `0x0112` is extracted prior to stripping. If orientation is 2–8, a clean, minimal APP1 containing *only* tag `0x0112` is injected so mobile photos display correctly.
  - For orientations 5–8 (which swap display axes), stored image dimensions reflect the swapped display dimensions.
- **PNG**:
  - Strips metadata chunks: `eXIf`, `tEXt`, `zTXt`, `iTXt`, `tIME`.
  - Retains critical structural chunks: `IHDR`, `PLTE`, `IDAT`, `IEND`.
- **WebP**:
  - Strips `EXIF` and `XMP ` chunks.
  - Clears matching VP8X header flag bits and recomputes the RIFF container length.

---

## 3. Data Model & Categories

Each gallery item record contains:
- `title`: 3–80 characters (plain text).
- `caption`: Optional, up to 200 characters. Shown in the lightbox overlay.
- `altText`: 10–160 characters. Mandatory before publishing.
- `category`: One of:
  - `company-events`: Conferences, summits, and client presentations.
  - `team`: Team gatherings, group activities, and celebrations.
  - `office`: Workspaces, SOC facilities, and operations centers.
  - `training-workshops`: Educational events, capture-the-flag exercises, and training sessions.
  - `other`: Miscellaneous approved company visuals.
- `itemDate`: Optional ISO date (`YYYY-MM-DD`) when the photograph was captured.
- `sortOrder`: Integer for ordering (lower numbers appear first).
- `status`: `draft` or `published`.
- `showsPeople`: Boolean indicating if identifiable individuals appear in the image.
- `peoplePermissionConfirmed`: Boolean confirming written release forms are held.
- `peoplePermissionNote`: Internal reference string (max 300 chars).
- `image`: Object containing `storedName`, `ext`, `mime`, `sizeBytes`, `sha256`, `width`, `height`, and `alt`.

---

## 4. Admin Management Procedures

1. Navigate to **Gallery** under Content in the Admin sidebar (`/gallery`).
2. Click **Add Photo**:
   - Provide Title, optional Caption, Category, and optional Photo Date.
   - Choose image file (JPG, PNG, or WebP).
   - Enter accessible Alt Text.
   - If people are visible, check "This photo shows identifiable people", then check "Written consent / permission confirmed" and supply the reference note.
3. Click **Create Photo**. The item is saved in **Draft** status.
4. Review image preview and dimensions.
5. Click **Publish**. The API verifies all readiness criteria:
   - Valid image attached.
   - Valid Alt Text (10–160 chars).
   - If `showsPeople` is true, `peoplePermissionConfirmed` must be true.
   - No bracket tokens or placeholder words.
6. Once published, the Next.js on-demand revalidation webhook triggers:
   - `/gallery` is revalidated.
   - The Company navigation menu updates to active.
   - The item appears in `sitemap.xml`.

