import React, { useState, useRef } from 'react';
import type { Download } from '@site/shared';
import {
  Modal,
  Button,
  Alert,
} from '../../components/common/index.js';
import {
  uploadDownloadFile,
  ApiError,
} from '../../api/client.js';

interface DownloadUploadModalProps {
  open: boolean;
  onClose: () => void;
  onUploaded: (download: Download) => void;
  download: Download;
}

const ALLOWED_EXTENSIONS = ['.pdf', '.txt', '.md', '.csv', '.zip', '.docx'];
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

export function DownloadUploadModal({
  open,
  onClose,
  onUploaded,
  download,
}: DownloadUploadModalProps): React.JSX.Element {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) {
      setSelectedFile(null);
      return;
    }

    if (file.size === 0) {
      setError('Selected file is empty (0 bytes).');
      setSelectedFile(null);
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      setError(
        `File exceeds maximum limit of 10 MB (selected: ${formatBytes(file.size)}).`,
      );
      setSelectedFile(null);
      return;
    }

    const ext = '.' + file.name.split('.').pop()?.toLowerCase();
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      setError(
        `Extension "${ext}" is not permitted. Only .pdf, .txt, .md, .csv, .zip, and .docx files are allowed.`,
      );
      setSelectedFile(null);
      return;
    }

    setSelectedFile(file);
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setError('Please select a file to upload.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const updated = await uploadDownloadFile(download.id, selectedFile);
      onUploaded(updated);
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Failed to upload file. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title={`Upload File — ${download.title}`}
    >
      <form onSubmit={handleUpload} className="space-y-4">
        {/* Security Warning banner per Item 8 */}
        <Alert variant="warn" className="text-xs leading-relaxed font-medium">
          Warning: Only upload files you have reviewed and have the right to distribute.
        </Alert>

        {download.file && (
          <div className="text-xs text-slate bg-cream/50 rounded-card p-3 border border-border">
            <span className="font-semibold text-ink">Current file: </span>
            {download.file.originalName} ({formatBytes(download.file.sizeBytes)},{' '}
            {download.file.ext.toUpperCase().replace('.', '')})
            <p className="mt-1 text-slate/80">
              Uploading a new file will replace the current file on disk.
            </p>
          </div>
        )}

        {error && <Alert variant="danger">{error}</Alert>}

        <div>
          <label
            htmlFor="download-file-picker"
            className="block text-sm font-medium text-ink mb-1"
          >
            Select file (.pdf, .txt, .md, .csv, .zip, .docx — max 10 MB)
          </label>
          <input
            ref={fileInputRef}
            id="download-file-picker"
            type="file"
            accept=".pdf,.txt,.md,.csv,.zip,.docx"
            onChange={handleFileChange}
            disabled={loading}
            className="block w-full text-sm text-slate file:mr-4 file:py-2 file:px-4 file:rounded-btn file:border-0 file:text-sm file:font-semibold file:bg-blue file:text-white hover:file:bg-blue-hover cursor-pointer"
          />
          {selectedFile && (
            <p className="mt-2 text-xs text-ink font-medium">
              Ready to upload: {selectedFile.name} ({formatBytes(selectedFile.size)})
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
          <Button
            type="button"
            variant="ghost"
            onClick={onClose}
            disabled={loading}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            isLoading={loading}
            disabled={!selectedFile || loading}
          >
            {download.file ? 'Replace File' : 'Upload File'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
