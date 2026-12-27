import React, { useRef } from 'react';
import { TextField } from '../../components/common/TextField.js';
import { Textarea } from '../../components/common/Textarea.js';
import { RepeatableList } from '../../components/common/RepeatableList.js';

export interface EngagementCardClientItem {
  _id: string;
  name: string;
  description: string;
  bullets: Array<{ _id: string; text: string }>;
  ctaLabel: string;
}

export interface HomeEngagementFormData {
  cards: EngagementCardClientItem[];
}

export interface HomeEngagementFormProps {
  data: HomeEngagementFormData;
  onChange: (updated: HomeEngagementFormData) => void;
  fieldErrors: Record<string, string>;
}

export function sanitizeEngagementSetting(form: HomeEngagementFormData): { cards: Array<{ name: string; description: string; bullets: string[]; ctaLabel: string }> } {
  const cards = (form.cards || []).map((card) => ({
    name: card.name ? card.name.trim() : '',
    description: card.description ? card.description.trim() : '',
    bullets: (card.bullets || [])
      .map((b) => {
        const text = typeof b === 'object' && b !== null && 'text' in b ? String(b.text) : typeof b === 'string' ? String(b) : '';
        return text.trim();
      })
      .filter((b) => b.length > 0),
    ctaLabel: card.ctaLabel ? card.ctaLabel.trim() : '',
  }));

  return { cards };
}

export function normalizeEngagementCards(raw: unknown): EngagementCardClientItem[] {
  if (!raw || typeof raw !== 'object' || !('cards' in raw) || !Array.isArray((raw as { cards: unknown[] }).cards)) {
    return [
      {
        _id: 'card-init-1',
        name: '',
        description: '',
        bullets: [{ _id: 'bullet-init-1', text: '' }],
        ctaLabel: '',
      },
    ];
  }

  const rawCards = (raw as { cards: unknown[] }).cards;
  return rawCards.map((card, idx) => {
    const c = (card && typeof card === 'object' ? card : {}) as Record<string, unknown>;
    const rawBullets = Array.isArray(c.bullets) ? c.bullets : [''];
    const clientBullets = rawBullets.map((b, bIdx) => ({
      _id: typeof b === 'object' && b !== null && '_id' in b ? String((b as { _id: unknown })._id) : `b-${idx}-${bIdx}-${Math.random()}`,
      text: typeof b === 'string' ? b : typeof b === 'object' && b !== null && 'text' in b ? String((b as { text: unknown }).text) : '',
    }));

    return {
      _id: typeof c._id === 'string' ? c._id : `c-${idx}-${Math.random()}`,
      name: typeof c.name === 'string' ? c.name : '',
      description: typeof c.description === 'string' ? c.description : '',
      bullets: clientBullets.length > 0 ? clientBullets : [{ _id: `b-${idx}-0`, text: '' }],
      ctaLabel: typeof c.ctaLabel === 'string' ? c.ctaLabel : '',
    };
  });
}

export function HomeEngagementForm({
  data,
  onChange,
  fieldErrors,
}: HomeEngagementFormProps): React.JSX.Element {
  const nextIdRef = useRef(100);
  const getNextId = (prefix: string) => `${prefix}-${++nextIdRef.current}`;

  const clientCards = normalizeEngagementCards(data);

  const handleCardsChange = (cards: EngagementCardClientItem[]) => {
    onChange({ cards });
  };

  return (
    <div className="space-y-6">
      <RepeatableList<EngagementCardClientItem>
        title="Engagement Model Cards"
        itemLabel="Card"
        description="Configure 1 to 6 consulting engagement offerings. Each card contains key bullets and a call to action."
        items={clientCards}
        minItems={1}
        maxItems={6}
        getItemId={(item) => item._id}
        createDefaultItem={() => ({
          _id: getNextId('card'),
          name: '',
          description: '',
          bullets: [{ _id: getNextId('bullet'), text: '' }],
          ctaLabel: '',
        })}
        itemHeading={(item, index) => item.name ? `Card ${index + 1}: ${item.name}` : `Card ${index + 1}`}
        errorMessage={fieldErrors.cards}
        onItemsChange={handleCardsChange}
        renderItem={(card, cardIdx, onCardChange) => {
          const cardErrorPrefix = `cards.${cardIdx}`;

          const handleBulletsChange = (newBullets: Array<{ _id: string; text: string }>) => {
            onCardChange({ ...card, bullets: newBullets });
          };

          return (
            <div className="space-y-4">
              <TextField
                id={`field-cards-${cardIdx}-name`}
                label="Model / Offering Name"
                required
                maxLength={60}
                value={card.name}
                onChange={(e) => onCardChange({ ...card, name: e.target.value })}
                error={fieldErrors[`${cardErrorPrefix}.name`]}
                helperText="e.g. Advisory Retainer or Red Team Exercise (max 60 characters)."
              />

              <Textarea
                id={`field-cards-${cardIdx}-description`}
                label="Offering Description"
                required
                rows={2}
                maxLength={240}
                showCount
                value={card.description}
                onChange={(e) => onCardChange({ ...card, description: e.target.value })}
                error={fieldErrors[`${cardErrorPrefix}.description`]}
                helperText="Summary of the scope and target outcome (max 240 characters)."
              />

              <div className="pt-2">
                <RepeatableList<{ _id: string; text: string }>
                  title="Deliverable Bullets"
                  itemLabel="Bullet"
                  items={card.bullets}
                  minItems={1}
                  maxItems={6}
                  getItemId={(b) => b._id}
                  createDefaultItem={() => ({ _id: getNextId('bullet'), text: '' })}
                  errorMessage={fieldErrors[`${cardErrorPrefix}.bullets`]}
                  onItemsChange={handleBulletsChange}
                  renderItem={(bullet, bIdx, onBulletChange) => (
                    <TextField
                      id={`field-cards-${cardIdx}-bullets-${bIdx}`}
                      label={`Bullet #${bIdx + 1}`}
                      required
                      maxLength={120}
                      value={bullet.text}
                      onChange={(e) => onBulletChange({ ...bullet, text: e.target.value })}
                      error={fieldErrors[`${cardErrorPrefix}.bullets.${bIdx}`]}
                      helperText="Key engagement benefit (max 120 characters)."
                    />
                  )}
                />
              </div>

              <TextField
                id={`field-cards-${cardIdx}-ctaLabel`}
                label="CTA Button Label"
                required
                maxLength={40}
                value={card.ctaLabel}
                onChange={(e) => onCardChange({ ...card, ctaLabel: e.target.value })}
                error={fieldErrors[`${cardErrorPrefix}.ctaLabel`]}
                helperText="Button text for this card (max 40 characters)."
              />
            </div>
          );
        }}
      />
    </div>
  );
}
