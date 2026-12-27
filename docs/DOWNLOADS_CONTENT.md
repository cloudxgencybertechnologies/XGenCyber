# Operator Guide: Managing Free Downloads (M12-3.3)

This guide explains how to add, upload, publish, and maintain downloadable resources in the Download Center (`/downloads`) using the Admin Panel.

---

## 1. Architecture & Storage

- **Admin-Managed**: All downloads are managed through the Admin Panel (`/downloads`).
- **File Storage**: Uploaded files are stored on disk in the directory specified by `UPLOADS_DIR` (default: `./data/uploads`, gitignored).
- **Safe Filenames**: Files are saved with a randomly generated UUID and allowlisted extension (`<uuid>.<ext>`), never the user's uploaded filename.
- **Serving Files**: Public downloads are served via `GET /api/v1/public/downloads/:slug/file` with `Content-Disposition: attachment; filename="<original_name>"`, `X-Content-Type-Options: nosniff`, and `Cache-Control`. Only published entries with attached files can be downloaded.

---

## 2. Allowed File Types & Validation

### Allowed Extensions & Size
- `.pdf` (Portable Document Format)
- `.txt` (Plain text)
- `.md` (Markdown documentation)
- `.csv` (Comma-separated spreadsheets)
- `.zip` (Compressed archives)
- `.docx` (Word documents)
- **Maximum file size**: 10 MB.
- **Magic byte inspection**: Extension and magic byte headers are strictly validated (%PDF-, PK, valid UTF-8 without NUL bytes). Empty files (0 bytes) and executable files are rejected.

### Allowed Categories
- `checklist`, `guide`, `template`, `wordlist`, `script`, `cheat-sheet`, `tool`, `other`.

---

## 3. How to Manage Downloads in Admin Panel

1. Navigate to **Downloads** in the admin sidebar (`/downloads`).
2. Click **New Download** to create an entry:
   - Provide Title, auto-generated slug (editable), category, and description (max 300 characters).
   - Starts in **Draft** status.
3. Click **Upload** on the row to attach a reviewed file:
   - Client and server inspect file type and 10 MB limit.
   - Computes SHA-256 hash and records exact byte size.
4. Click **Publish** to make the download visible publicly:
   - Cannot publish without an attached file.
   - Triggers revalidation webhook for `/downloads` and `/`.
5. Click **Unpublish** anytime to immediately hide the download from public listing and return 404 on direct file download.
6. Click **Delete** to delete both the database record and the stored file from disk.

---

## 4. Why Download Counts Are Omitted

In accordance with our Content Honesty principles, the platform never displays fake counters or fabricated download statistics. Numbers shown on the site must be verifiably measured.

---

## 5. Production Deployment Checklist

When deploying to production:
- [ ] **Persistent Volume**: Mount a persistent volume to `UPLOADS_DIR` so uploaded assets survive container restarts.
- [ ] **Backups**: Include `UPLOADS_DIR` in automated snapshot and backup procedures alongside MongoDB.
- [ ] **Reverse Proxy Limit**: Ensure reverse proxy (e.g., NGINX, Cloudflare) allows request bodies $\ge 10$ MB for `/api/v1/admin/downloads/:id/file`.
- [ ] **Antivirus Integration**: Run ClamAV or equivalent scanning on uploaded files before publication.
