import React, { useState } from 'react';
import type { AdminLeadsQuery } from '@site/shared';
import { exportLeadsCsv, ApiError } from '../../api/client.js';
import { Button, Alert } from '../../components/common/index.js';

export interface LeadExportButtonProps {
  query: Partial<AdminLeadsQuery>;
  announce: (msg: string) => void;
}

export function LeadExportButton({
  query,
  announce,
}: LeadExportButtonProps): React.JSX.Element {
  const [exporting, setExporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    setErrorMsg(null);
    announce('Export started');

    try {
      const { blob, filename } = await exportLeadsCsv(query);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename || 'leads-export.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      announce('Export finished');
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.status === 429) {
          const sec = err.retryAfterSeconds;
          if (sec !== undefined && sec !== null) {
            setErrorMsg(`Too many exports. Try again in ${sec} seconds.`);
          } else {
            setErrorMsg('Too many exports. Please wait a few minutes.');
          }
        } else {
          setErrorMsg(err.message || 'Export failed.');
        }
      } else {
        setErrorMsg('Network error. Failed to export leads.');
      }
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="flex flex-col items-start sm:items-end gap-1.5">
      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          onClick={handleExport}
          disabled={exporting}
          isLoading={exporting}
        >
          {exporting ? 'Exporting...' : 'Export CSV'}
        </Button>
      </div>
      <p className="text-[11px] text-slate font-sans max-w-xs text-left sm:text-right">
        Exports up to 10,000 leads matching the current filters. Limited to 5 exports per 10 minutes.
      </p>
      {errorMsg && (
        <div className="w-full max-w-sm mt-1">
          <Alert variant="danger">{errorMsg}</Alert>
        </div>
      )}
    </div>
  );
}
