import React, { useState, useEffect } from 'react';
import {
  NewsCategories,
  NewsSeverities,
  NewsCategoryLabels,
  NewsSeverityLabels,
  validateSourceUrl,
  type NewsItem,
  type NewsCategory,
  type NewsSeverity,
} from '@site/shared';
import {
  Modal,
  TextField,
  Textarea,
  Select,
  Button,
  Alert,
} from '../../components/common/index.js';
import {
  createNewsItem,
  updateNewsItem,
  ApiError,
} from '../../api/client.js';
import { validateNewsroomForm } from './validateNewsroomModal.js';

interface NewsItemModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: (item: NewsItem) => void;
  item?: NewsItem | null;
}

export function NewsItemModal({
  open,
  onClose,
  onSaved,
  item,
}: NewsItemModalProps): React.JSX.Element {
  const isEdit = Boolean(item);
  const todayStr = new Date().toISOString().split('T')[0]!;

  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [category, setCategory] = useState<NewsCategory>('vulnerability');
  const [severity, setSeverity] = useState<NewsSeverity | ''>('');
  const [sourceName, setSourceName] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [itemDate, setItemDate] = useState(todayStr);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [urlWarning, setUrlWarning] = useState<string | null>(null);

  useEffect(() => {
    if (item) {
      setTitle(item.title);
      setSummary(item.summary);
      setCategory(item.category);
      setSeverity(item.severity || '');
      setSourceName(item.sourceName);
      setSourceUrl(item.sourceUrl);
      setItemDate(new Date(item.itemDate).toISOString().split('T')[0]!);
    } else {
      setTitle('');
      setSummary('');
      setCategory('vulnerability');
      setSeverity('');
      setSourceName('');
      setSourceUrl('');
      setItemDate(todayStr);
    }
    setError(null);
    setUrlWarning(null);
  }, [item, open]);

  const handleSourceUrlChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setSourceUrl(val);
    if (val.trim()) {
      const check = validateSourceUrl(val);
      setUrlWarning(check.valid ? null : check.error || 'Invalid source URL');
    } else {
      setUrlWarning(null);
    }
  };

  const handleClose = () => {
    const isDirty = item
      ? title !== item.title ||
        summary !== item.summary ||
        category !== item.category ||
        (severity || undefined) !== item.severity ||
        sourceName !== item.sourceName ||
        sourceUrl !== item.sourceUrl
      : title !== '' || summary !== '' || sourceName !== '' || sourceUrl !== '';

    if (isDirty && !window.confirm('You have unsaved changes. Discard them?')) {
      return;
    }
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const validation = validateNewsroomForm({
      title,
      summary,
      sourceName,
      sourceUrl,
      itemDate,
    });

    if (!validation.valid || !validation.clean) {
      setError(validation.error || 'Validation failed');
      return;
    }

    setLoading(true);
    try {
      if (isEdit && item) {
        const updated = await updateNewsItem(item.id, {
          ...validation.clean,
          category,
          severity: severity ? (severity as NewsSeverity) : null,
        });
        onSaved(updated);
      } else {
        const created = await createNewsItem({
          ...validation.clean,
          category,
          severity: severity ? (severity as NewsSeverity) : null,
          status: 'draft',
        });
        onSaved(created);
      }
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Failed to save news item.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      isOpen={open}
      onClose={handleClose}
      title={isEdit ? 'Edit News Item' : 'New News Item'}
      className="w-full max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error ? <Alert variant="danger">{error}</Alert> : null}

        <div>
          <TextField
            id="news-title"
            label="Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={140}
            required
          />
          <div className="mt-1 text-right text-xs text-slate">
            {title.length}/140
          </div>
        </div>

        <div>
          <Textarea
            id="news-summary"
            label="Summary"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            rows={4}
            maxLength={300}
            required
          />
          <div className="mt-1 flex items-center justify-between text-xs">
            <span className="text-slate italic">
              Write the summary in your own words. Do not paste text from the article.
            </span>
            <span className="text-slate shrink-0 ml-2">
              {summary.length}/300
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            id="news-category"
            label="Category"
            value={category}
            onChange={(e) => setCategory(e.target.value as NewsCategory)}
            options={NewsCategories.map((c) => ({
              value: c,
              label: NewsCategoryLabels[c] || c,
            }))}
            required
          />

          <Select
            id="news-severity"
            label="Severity (optional)"
            value={severity}
            onChange={(e) => setSeverity(e.target.value as NewsSeverity | '')}
            options={[
              { value: '', label: 'None' },
              ...NewsSeverities.map((s) => ({
                value: s,
                label: NewsSeverityLabels[s] || s,
              })),
            ]}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <TextField
              id="news-source-name"
              label="Source Name"
              value={sourceName}
              onChange={(e) => setSourceName(e.target.value)}
              placeholder="e.g. CISA, BleepingComputer"
              maxLength={80}
              required
            />
            <div className="mt-1 text-right text-xs text-slate">
              {sourceName.length}/80
            </div>
          </div>

          <div>
            <TextField
              id="news-item-date"
              label="Item Date"
              type="date"
              value={itemDate}
              onChange={(e) => setItemDate(e.target.value)}
              max={todayStr}
              required
            />
          </div>
        </div>

        <div>
          <TextField
            id="news-source-url"
            label="Source URL (https:// only)"
            type="url"
            value={sourceUrl}
            onChange={handleSourceUrlChange}
            placeholder="https://example.com/advisory"
            maxLength={500}
            required
          />
          <div className="mt-1 flex items-center justify-between text-xs">
            {urlWarning ? (
              <span className="text-danger-text font-medium">{urlWarning}</span>
            ) : (
              <span className="text-slate">Must be an external https:// URL</span>
            )}
            <span className="text-slate shrink-0 ml-2">
              {sourceUrl.length}/500
            </span>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-4 border-t border-border">
          <Button variant="ghost" onClick={handleClose} type="button">
            Cancel
          </Button>
          <Button variant="primary" type="submit" isLoading={loading}>
            {isEdit ? 'Save Changes' : 'Create Item'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
