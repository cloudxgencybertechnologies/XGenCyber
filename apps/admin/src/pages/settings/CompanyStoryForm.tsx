import React, { useRef } from 'react';
import { TextField } from '../../components/common/TextField.js';
import { Textarea } from '../../components/common/Textarea.js';
import { RepeatableList } from '../../components/common/RepeatableList.js';

export interface StoryParagraphItem {
  _id: string;
  text: string;
}

export interface StoryFactItem {
  _id: string;
  label: string;
  value: string;
}

export interface CompanyStoryFormData {
  paragraphs: StoryParagraphItem[];
  facts: StoryFactItem[];
}

export interface CompanyStoryFormProps {
  data: CompanyStoryFormData;
  onChange: (updated: CompanyStoryFormData) => void;
  fieldErrors: Record<string, string>;
}

export function sanitizeStorySetting(form: CompanyStoryFormData): { paragraphs: string[]; facts: Array<{ label: string; value: string }> } {
  const paragraphs = (form.paragraphs || [])
    .map((p) => {
      const text = typeof p === 'object' && p !== null && 'text' in p ? String(p.text) : typeof p === 'string' ? String(p) : '';
      return text.trim();
    })
    .filter((p) => p.length > 0);

  const facts = (form.facts || [])
    .map((f) => ({
      label: f.label ? f.label.trim() : '',
      value: f.value ? f.value.trim() : '',
    }))
    .filter((f) => f.label.length > 0 || f.value.length > 0);

  return {
    paragraphs: paragraphs.length > 0 ? paragraphs : [''],
    facts,
  };
}

export function normalizeStoryData(raw: unknown): { paragraphs: StoryParagraphItem[]; facts: StoryFactItem[] } {
  if (!raw || typeof raw !== 'object') {
    return {
      paragraphs: [{ _id: 'para-init-1', text: '' }],
      facts: [],
    };
  }

  const obj = raw as Record<string, unknown>;
  const rawParagraphs = Array.isArray(obj.paragraphs) ? obj.paragraphs : [''];
  const clientParagraphs: StoryParagraphItem[] = rawParagraphs.map((p, idx) => ({
    _id: typeof p === 'object' && p !== null && '_id' in p ? String((p as { _id: unknown })._id) : `p-${idx}-${Math.random()}`,
    text: typeof p === 'string' ? p : typeof p === 'object' && p !== null && 'text' in p ? String((p as { text: unknown }).text) : '',
  }));

  const rawFacts = Array.isArray(obj.facts) ? obj.facts : [];
  const clientFacts: StoryFactItem[] = rawFacts.map((f, idx) => {
    const fObj = (f && typeof f === 'object' ? f : {}) as Record<string, unknown>;
    return {
      _id: typeof fObj._id === 'string' ? fObj._id : `fact-${idx}-${Math.random()}`,
      label: typeof fObj.label === 'string' ? fObj.label : '',
      value: typeof fObj.value === 'string' ? fObj.value : '',
    };
  });

  return {
    paragraphs: clientParagraphs.length > 0 ? clientParagraphs : [{ _id: 'para-0', text: '' }],
    facts: clientFacts,
  };
}

export function CompanyStoryForm({
  data,
  onChange,
  fieldErrors,
}: CompanyStoryFormProps): React.JSX.Element {
  const nextIdRef = useRef(200);
  const getNextId = (prefix: string) => `${prefix}-${++nextIdRef.current}`;

  const clientData = normalizeStoryData(data);

  const handleParagraphsChange = (paragraphs: StoryParagraphItem[]) => {
    onChange({ ...clientData, paragraphs });
  };

  const handleFactsChange = (facts: StoryFactItem[]) => {
    onChange({ ...clientData, facts });
  };

  return (
    <div className="space-y-8">
      {/* Narrative Paragraphs (1 to 6) */}
      <RepeatableList<StoryParagraphItem>
        title="Company Story Paragraphs"
        itemLabel="Paragraph"
        description="Enter 1 to 6 paragraphs telling the founding background and vision of the firm (10 to 800 characters each)."
        items={clientData.paragraphs}
        minItems={1}
        maxItems={6}
        getItemId={(item) => item._id}
        createDefaultItem={() => ({ _id: getNextId('para'), text: '' })}
        itemHeading={(_, index) => `Paragraph #${index + 1}`}
        errorMessage={fieldErrors.paragraphs}
        onItemsChange={handleParagraphsChange}
        renderItem={(item, index, onItemChange) => (
          <Textarea
            id={`field-paragraphs-${index}`}
            label={`Story Paragraph #${index + 1}`}
            required
            rows={4}
            minLength={10}
            maxLength={800}
            showCount
            value={item.text}
            onChange={(e) => onItemChange({ ...item, text: e.target.value })}
            error={fieldErrors[`paragraphs.${index}`]}
            helperText="Multiline narrative text (10 to 800 characters)."
          />
        )}
      />

      {/* Key Company Facts / Metrics (0 to 6) */}
      <RepeatableList<StoryFactItem>
        title="Company Metrics & Facts"
        itemLabel="Fact"
        description="Optionally highlight up to 6 quantitative proof-points (e.g. '100% Retained Clients', '15+ Years Defense')."
        items={clientData.facts}
        minItems={0}
        maxItems={6}
        getItemId={(item) => item._id}
        createDefaultItem={() => ({ _id: getNextId('fact'), label: '', value: '' })}
        itemHeading={(item, index) => item.label ? `Fact #${index + 1}: ${item.label}` : `Fact #${index + 1}`}
        errorMessage={fieldErrors.facts}
        onItemsChange={handleFactsChange}
        renderItem={(item, index, onItemChange) => (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <TextField
              id={`field-facts-${index}-label`}
              label="Fact Label"
              required
              maxLength={60}
              value={item.label}
              onChange={(e) => onItemChange({ ...item, label: e.target.value })}
              error={fieldErrors[`facts.${index}.label`]}
              helperText="e.g. Enterprises Protected (max 60 chars)."
            />
            <TextField
              id={`field-facts-${index}-value`}
              label="Fact Value"
              required
              maxLength={60}
              value={item.value}
              onChange={(e) => onItemChange({ ...item, value: e.target.value })}
              error={fieldErrors[`facts.${index}.value`]}
              helperText="e.g. 150+ or 99.9% (max 60 chars)."
            />
          </div>
        )}
      />
    </div>
  );
}
