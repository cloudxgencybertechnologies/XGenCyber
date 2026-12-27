import React, { useState } from 'react';
import type { Download } from '@site/shared';
import {
  listDownloads,
  publishDownload,
  unpublishDownload,
  deleteDownload,
  ApiError,
} from '../api/client.js';
import { useApiQuery } from '../hooks/useApiQuery.js';
import { Button, Alert, ConfirmDialog } from '../components/common/index.js';
import { DownloadsTable } from './downloads/DownloadsTable.js';
import { DownloadModal } from './downloads/DownloadModal.js';
import { DownloadUploadModal } from './downloads/DownloadUploadModal.js';

export function DownloadsPage(): React.JSX.Element {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDownload, setEditingDownload] = useState<Download | null>(null);

  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadTarget, setUploadTarget] = useState<Download | null>(null);

  // Publish / Unpublish confirm
  const [actionTarget, setActionTarget] = useState<Download | null>(null);
  const [actionType, setActionType] = useState<'publish' | 'unpublish' | 'delete' | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [announcement, setAnnouncement] = useState('');
  const announce = (msg: string) => setAnnouncement(msg);

  const { data, loading, error, retry } = useApiQuery(
    (signal) => listDownloads(undefined, signal),
    [],
  );

  const downloads = data?.data ?? [];

  const handleCreateClick = () => {
    setEditingDownload(null);
    setModalOpen(true);
  };

  const handleEditClick = (item: Download) => {
    setEditingDownload(item);
    setModalOpen(true);
  };

  const handleUploadClick = (item: Download) => {
    setUploadTarget(item);
    setUploadModalOpen(true);
  };

  const handleConfirmAction = async () => {
    if (!actionTarget || !actionType) return;
    setActionLoading(true);
    setActionError(null);

    try {
      if (actionType === 'publish') {
        await publishDownload(actionTarget.id);
        announce(`Download "${actionTarget.title}" published successfully.`);
      } else if (actionType === 'unpublish') {
        await unpublishDownload(actionTarget.id);
        announce(`Download "${actionTarget.title}" unpublished successfully.`);
      } else if (actionType === 'delete') {
        await deleteDownload(actionTarget.id);
        announce(`Download "${actionTarget.title}" deleted.`);
      }
      setActionTarget(null);
      setActionType(null);
      void retry();
    } catch (err) {
      if (err instanceof ApiError) {
        setActionError(err.message);
      } else {
        setActionError(`Failed to ${actionType} download.`);
      }
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Screen reader live announcement region */}
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {announcement}
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-ink">Downloads</h1>
          <p className="text-sm text-slate mt-1">
            Manage public downloadable guides, checklists, templates, and scripts.
          </p>
        </div>
        <Button variant="primary" onClick={handleCreateClick}>
          New Download
        </Button>
      </div>

      {error && (
        <Alert variant="danger">
          Failed to load downloads. <button onClick={() => void retry()} className="underline font-semibold">Retry</button>
        </Alert>
      )}

      {actionError && (
        <Alert variant="danger">
          {actionError}
        </Alert>
      )}

      {loading && (
        <div role="status" aria-live="polite" className="p-8 text-center text-sm text-slate">
          Loading downloads...
        </div>
      )}

      {!loading && (
        <DownloadsTable
          downloads={downloads}
          onEdit={handleEditClick}
          onUpload={handleUploadClick}
          onPublish={(item) => {
            setActionTarget(item);
            setActionType('publish');
            setActionError(null);
          }}
          onUnpublish={(item) => {
            setActionTarget(item);
            setActionType('unpublish');
            setActionError(null);
          }}
          onDelete={(item) => {
            setActionTarget(item);
            setActionType('delete');
            setActionError(null);
          }}
        />
      )}

      {modalOpen && (
        <DownloadModal
          open={modalOpen}
          download={editingDownload}
          onClose={() => setModalOpen(false)}
          onSaved={() => {
            announce(editingDownload ? 'Download updated.' : 'Download created.');
            void retry();
          }}
        />
      )}

      {uploadModalOpen && uploadTarget && (
        <DownloadUploadModal
          open={uploadModalOpen}
          download={uploadTarget}
          onClose={() => {
            setUploadModalOpen(false);
            setUploadTarget(null);
          }}
          onUploaded={() => {
            announce(`File uploaded for "${uploadTarget.title}".`);
            void retry();
          }}
        />
      )}

      {actionType && actionTarget && (
        <ConfirmDialog
          isOpen={Boolean(actionType && actionTarget)}
          title={
            actionType === 'delete'
              ? 'Delete Download'
              : actionType === 'publish'
                ? 'Publish Download'
                : 'Unpublish Download'
          }
          description={
            actionType === 'delete'
              ? `Are you sure you want to delete "${actionTarget.title}"?${
                  actionTarget.file
                    ? ' The attached file will also be permanently deleted from disk.'
                    : ''
                }`
              : actionType === 'publish'
                ? `Are you sure you want to publish "${actionTarget.title}"? It will immediately appear on the public /downloads page.`
                : `Are you sure you want to unpublish "${actionTarget.title}"? It will no longer be visible or downloadable by visitors.`
          }
          confirmLabel={
            actionType === 'delete'
              ? 'Delete Permanently'
              : actionType === 'publish'
                ? 'Publish'
                : 'Unpublish'
          }
          variant={actionType === 'delete' ? 'danger' : 'primary'}
          isLoading={actionLoading}
          onCancel={() => {
            setActionTarget(null);
            setActionType(null);
            setActionError(null);
          }}
          onConfirm={handleConfirmAction}
        />
      )}
    </div>
  );
}
