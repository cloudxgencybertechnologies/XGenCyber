import React, { useState, useEffect } from 'react';
import { hasBracketPlaceholder, isPlaceholderQuote, type AdminTestimonial } from '@site/shared';
import { Modal, TextField, Textarea, Button, Alert } from '../../components/common/index.js';
import { createTestimonial, updateTestimonial, ApiError } from '../../api/client.js';

interface TestimonialModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: (item: AdminTestimonial) => void;
  item?: AdminTestimonial | null;
  services?: Array<{ slug: string; title: string }>;
}

export function TestimonialModal({ open, onClose, onSaved, item, services = [] }: TestimonialModalProps): React.JSX.Element {
  const isEdit = Boolean(item);
  const [quote, setQuote] = useState('');
  const [anonymous, setAnonymous] = useState(false);
  const [authorName, setAuthorName] = useState('');
  const [authorRole, setAuthorRole] = useState('');
  const [organization, setOrganization] = useState('');
  const [relatedServiceSlug, setRelatedServiceSlug] = useState('');
  const [permissionConfirmed, setPermissionConfirmed] = useState(false);
  const [permissionNote, setPermissionNote] = useState('');
  const [featured, setFeatured] = useState(false);
  const [sortOrder, setSortOrder] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setQuote(item?.quote || '');
    setAnonymous(item?.anonymous ?? false);
    setAuthorName(item?.authorName || '');
    setAuthorRole(item?.authorRole || '');
    setOrganization(item?.organization || '');
    setRelatedServiceSlug(item?.relatedServiceSlug || '');
    setPermissionConfirmed(item?.permissionConfirmed ?? false);
    setPermissionNote(item?.permissionNote || '');
    setFeatured(item?.featured ?? false);
    setSortOrder(item?.sortOrder ?? 0);
    setError(null);
  }, [item, open]);

  const quotePlaceholderError = isPlaceholderQuote(quote) && quote.trim().length > 0;
  const quoteLength = quote.trim().length;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (quoteLength < 20 || quoteLength > 500) {
      setError('Quote must be between 20 and 500 characters.');
      return;
    }
    if (quotePlaceholderError) {
      setError('Quote contains forbidden placeholder or sample text.');
      return;
    }
    if (!anonymous && !authorName.trim()) {
      setError('Author name is required unless marked anonymous.');
      return;
    }
    if (authorName && hasBracketPlaceholder(authorName)) {
      setError('Author name must not contain bracket placeholders.');
      return;
    }
    if (!authorRole.trim()) {
      setError('Author role is required.');
      return;
    }
    if (permissionConfirmed && !permissionNote.trim()) {
      setError('Permission note is required when permission is confirmed.');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        quote: quote.trim(),
        anonymous,
        authorName: anonymous ? null : authorName.trim() || null,
        authorRole: authorRole.trim(),
        organization: organization.trim() || null,
        relatedServiceSlug: relatedServiceSlug.trim() || null,
        permissionConfirmed,
        permissionNote: permissionNote.trim() || null,
        featured,
        sortOrder,
        status: isEdit && item ? item.status : ('draft' as const),
      };
      const saved = isEdit && item ? await updateTestimonial(item.id, payload) : await createTestimonial(payload);
      onSaved(saved);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError || err instanceof Error ? err.message : 'An unexpected error occurred.');
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    const isDirty = item
      ? quote !== item.quote ||
        anonymous !== item.anonymous ||
        authorName !== (item.authorName || '') ||
        authorRole !== item.authorRole ||
        organization !== (item.organization || '') ||
        relatedServiceSlug !== (item.relatedServiceSlug || '') ||
        permissionConfirmed !== item.permissionConfirmed ||
        permissionNote !== (item.permissionNote || '') ||
        featured !== item.featured ||
        sortOrder !== item.sortOrder
      : quote.trim().length > 0 ||
        authorName.trim().length > 0 ||
        authorRole.trim().length > 0;
    if (isDirty && !window.confirm('You have unsaved changes. Discard them?')) {
      return;
    }
    onClose();
  };

  return (
    <Modal isOpen={open} onClose={handleClose} title={isEdit ? 'Edit Testimonial' : 'New Testimonial'} className="w-full max-w-2xl max-h-[90vh] overflow-y-auto">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <Alert variant="danger">{error}</Alert>}

        <div>
          <Textarea
            id="testimonial-quote"
            label="Quote"
            value={quote}
            onChange={(e) => setQuote(e.target.value)}
            rows={3}
            required
            helperText={`${quoteLength}/500 characters (min 20). No sample or bracketed text.`}
            error={quotePlaceholderError ? 'Quote must not contain placeholder or sample text.' : undefined}
          />
        </div>

        <div className="flex items-center gap-2">
          <input
            id="testimonial-anon-checkbox"
            type="checkbox"
            checked={anonymous}
            onChange={(e) => setAnonymous(e.target.checked)}
            className="h-4 w-4 rounded border-border text-blue focus:ring-blue"
          />
          <label htmlFor="testimonial-anon-checkbox" className="text-sm font-medium text-ink">
            Publish Anonymously (client name will never be exposed on the public site)
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <TextField
            id="testimonial-author-name"
            label="Author Name"
            value={anonymous ? '' : authorName}
            onChange={(e) => setAuthorName(e.target.value)}
            disabled={anonymous}
            required={!anonymous}
            helperText={anonymous ? 'Disabled for anonymous testimonials' : 'Full name of the client (max 80 chars)'}
          />
          <TextField
            id="testimonial-author-role"
            label="Author Role"
            value={authorRole}
            onChange={(e) => setAuthorRole(e.target.value)}
            required
            helperText="e.g. CISO, Head of Security (max 80 chars)"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <TextField
            id="testimonial-organization"
            label="Organization (Optional)"
            value={organization}
            onChange={(e) => setOrganization(e.target.value)}
            helperText="Company or enterprise name (max 80 chars)"
          />

          <div>
            <label htmlFor="relatedServiceSlug" className="block text-xs font-semibold uppercase tracking-wider text-slate mb-1">
              Related Service
            </label>
            <select
              id="relatedServiceSlug"
              value={relatedServiceSlug}
              onChange={(e) => setRelatedServiceSlug(e.target.value)}
              className="w-full rounded-[var(--radius-btn)] border border-border bg-white px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-blue"
            >
              <option value="">None / General</option>
              {services.map((s) => (
                <option key={s.slug} value={s.slug}>{s.title} ({s.slug})</option>
              ))}
            </select>
          </div>
        </div>

        <div className="rounded-lg border border-border/80 bg-cream/30 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <input
              id="testimonial-permission-checkbox"
              type="checkbox"
              checked={permissionConfirmed}
              onChange={(e) => setPermissionConfirmed(e.target.checked)}
              className="h-4 w-4 rounded border-border text-blue focus:ring-blue"
            />
            <label htmlFor="testimonial-permission-checkbox" className="text-sm font-semibold text-ink">
              Written Permission Confirmed (Mandatory for Publishing)
            </label>
          </div>

          <TextField
            id="testimonial-permission-note"
            label="Permission Reference Note (Internal Only)"
            value={permissionNote}
            onChange={(e) => setPermissionNote(e.target.value)}
            required={permissionConfirmed}
            helperText="Internal reference only (e.g. 'Signed release form on file', 'Client email dated 2026-10-15'). Never exposed publicly."
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
          <div className="flex items-center gap-2">
            <input
              id="testimonial-featured-checkbox"
              type="checkbox"
              checked={featured}
              onChange={(e) => setFeatured(e.target.checked)}
              className="h-4 w-4 rounded border-border text-blue focus:ring-blue"
            />
            <label htmlFor="testimonial-featured-checkbox" className="text-sm font-medium text-ink">
              Feature on Home Page (Max 3 published featured allowed)
            </label>
          </div>

          <TextField
            id="testimonial-sort-order"
            label="Sort Order"
            type="number"
            value={String(sortOrder)}
            onChange={(e) => setSortOrder(parseInt(e.target.value, 10) || 0)}
            helperText="Lower numbers appear first (default 0)"
          />
        </div>

        {/* Live Card Preview */}
        <div className="mt-4 pt-4 border-t border-border">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate mb-2">Live Public Preview</h4>
          <div className="rounded-xl border border-border bg-cream/20 p-5 shadow-xs">
            <blockquote className="text-sm text-ink italic leading-relaxed">
              &ldquo;{quote.trim() || 'Your quote text will appear here.'}&rdquo;
            </blockquote>
            <div className="mt-4 pt-3 border-t border-border/50 flex items-center justify-between text-xs">
              <div>
                {!anonymous && <div className="font-semibold text-ink">{authorName.trim() || 'Author Name'}</div>}
                <div className="text-slate">
                  {authorRole.trim() || 'Author Role'}{organization.trim() ? ` · ${organization.trim()}` : ''}
                </div>
              </div>
              {relatedServiceSlug && (
                <span className="rounded-full bg-cream px-2 py-0.5 font-medium text-slate">
                  {relatedServiceSlug}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-4 border-t border-border">
          <Button variant="ghost" onClick={handleClose} disabled={loading} type="button">Cancel</Button>
          <Button variant="primary" type="submit" disabled={loading}>
            {loading ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Testimonial'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
