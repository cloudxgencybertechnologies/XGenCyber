import React, { useState } from 'react';
import { addLeadNote, ApiError, type LeadNote } from '../../api/client.js';
import { Alert, Button, Textarea } from '../../components/common/index.js';

interface LeadNotesSectionProps {
  leadId: string;
  notes: LeadNote[];
  onNotesUpdated: (notes: LeadNote[]) => void;
  announce: (msg: string) => void;
}

export function LeadNotesSection({
  leadId,
  notes,
  onNotesUpdated,
  announce,
}: LeadNotesSectionProps): React.JSX.Element {
  const [noteText, setNoteText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = noteText.trim();
    if (!trimmed || submitting) return;

    setSubmitting(true);
    setErrorMsg(null);

    try {
      const result = await addLeadNote(leadId, { text: trimmed });
      onNotesUpdated(result.data.notes);
      setNoteText('');
      announce('Internal note added');
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setErrorMsg(err.message || 'Failed to add note.');
      } else {
        setErrorMsg('Network error. Failed to add note.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-[var(--radius-card)] border border-border bg-white p-5 shadow-xs space-y-4">
      <div className="flex items-center justify-between border-b border-border pb-2">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate">
          Internal Notes ({notes.length} / 100)
        </h2>
      </div>

      {errorMsg && (
        <Alert variant="danger">
          {errorMsg}
        </Alert>
      )}

      {/* Existing Notes List */}
      <div className="space-y-3">
        {notes.length === 0 ? (
          <p className="text-sm text-slate italic">No internal notes yet.</p>
        ) : (
          <div className="divide-y divide-border rounded-[var(--radius-card)] border border-border bg-sand/10 overflow-hidden">
            {notes.map((note, idx) => {
              const noteDate = new Date(note.at);
              return (
                <div key={`${note.authorId}-${noteDate.getTime()}-${idx}`} className="p-3.5 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between text-xs text-slate gap-2">
                    <span className="font-mono">
                      Author:{' '}
                      <span aria-hidden="true">{note.authorId.slice(0, 8)}</span>
                      <span className="sr-only">{note.authorId}</span>
                    </span>
                    <time dateTime={noteDate.toISOString()}>
                      {noteDate.toLocaleString()}
                    </time>
                  </div>
                  <div className="whitespace-pre-wrap break-words text-sm text-ink font-sans">
                    {note.text}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Append Note Form */}
      <form onSubmit={handleSubmit} className="space-y-3 pt-2 border-t border-border">
        <Textarea
          id="lead-add-note"
          label="Add internal note"
          value={noteText}
          onChange={(e) => {
            setNoteText(e.target.value);
            setErrorMsg(null);
          }}
          maxLength={1000}
          showCount={true}
          placeholder="Enter internal follow-up notes, customer status updates, or call logs..."
          rows={3}
        />
        <div className="flex justify-end">
          <Button
            type="submit"
            variant="primary"
            disabled={!noteText.trim() || submitting}
          >
            {submitting ? 'Adding note...' : 'Add note'}
          </Button>
        </div>
      </form>
    </div>
  );
}
