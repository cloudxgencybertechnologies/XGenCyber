import React, { useState, useEffect } from 'react';
import type { Post, CreatePost, UpdatePost, BlogCategory } from '@site/shared';
import { createPost, updatePost, ApiError } from '../../api/client.js';
import { Modal, Button, Alert, ConfirmDialog } from '../../components/common/index.js';
import { PostBodyField } from './PostBodyField.js';
import { PostMetaFields } from './PostMetaFields.js';

export interface PostModalProps {
  isOpen: boolean;
  onClose: () => void;
  post: Post | null;
  onSuccess: () => void;
  defaultAuthor?: string;
}

function slugify(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFC')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 80);
}

export function PostModal({
  isOpen,
  onClose,
  post,
  onSuccess,
  defaultAuthor = 'Admin',
}: PostModalProps): React.JSX.Element | null {
  const isEditing = Boolean(post);
  const isPublished = post?.status === 'published';

  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [category, setCategory] = useState<BlogCategory>('security-insights');
  const [tagsInput, setTagsInput] = useState('');
  const [authorName, setAuthorName] = useState(defaultAuthor);
  const [excerpt, setExcerpt] = useState('');
  const [body, setBody] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const [isDirty, setIsDirty] = useState(false);

  useEffect(() => {
    if (post) {
      setTitle(post.title);
      setSlug(post.slug);
      setSlugManuallyEdited(true);
      setCategory(post.category);
      setTagsInput(post.tags?.join(', ') || '');
      setAuthorName(post.authorName);
      setExcerpt(post.excerpt);
      setBody(post.body);
    } else {
      setTitle('');
      setSlug('');
      setSlugManuallyEdited(false);
      setCategory('security-insights');
      setTagsInput('');
      setAuthorName(defaultAuthor);
      setExcerpt('');
      setBody('');
    }
    setError(null);
    setIsDirty(false);
  }, [post, isOpen, defaultAuthor]);

  if (!isOpen) return null;

  const handleTitleChange = (val: string) => {
    setTitle(val);
    setIsDirty(true);
    if (!slugManuallyEdited && !isPublished) {
      setSlug(slugify(val));
    }
  };

  const handleCloseAttempt = () => {
    if (isDirty) {
      setShowDiscardConfirm(true);
    } else {
      onClose();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedTags = tagsInput
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);

    if (parsedTags.length > 5) {
      setError('A post can have at most 5 tags.');
      return;
    }

    setLoading(true);

    try {
      if (isEditing && post) {
        const payload: UpdatePost = {
          title,
          excerpt,
          body,
          category,
          tags: parsedTags,
          authorName,
        };
        if (!isPublished && slug !== post.slug) {
          payload.slug = slug;
        }
        await updatePost(post.id, payload);
      } else {
        const payload: CreatePost = {
          title,
          slug: slug || slugify(title),
          excerpt,
          body,
          category,
          tags: parsedTags,
          authorName: authorName || defaultAuthor,
        };
        await createPost(payload);
      }
      setIsDirty(false);
      onSuccess();
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Failed to save post.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={handleCloseAttempt}
        title={isEditing ? `Edit Post: ${post?.title}` : 'New Blog Post'}
      >
        <form onSubmit={handleSubmit} className="space-y-4 max-h-[80vh] overflow-y-auto pr-1">
          {error ? <Alert variant="danger">{error}</Alert> : null}

          <PostMetaFields
            title={title}
            onTitleChange={handleTitleChange}
            slug={slug}
            onSlugChange={(val) => {
              setSlug(val);
              setSlugManuallyEdited(true);
              setIsDirty(true);
            }}
            isPublished={isPublished}
            category={category}
            onCategoryChange={(cat) => {
              setCategory(cat);
              setIsDirty(true);
            }}
            authorName={authorName}
            onAuthorChange={(val) => {
              setAuthorName(val);
              setIsDirty(true);
            }}
            tagsInput={tagsInput}
            onTagsChange={(val) => {
              setTagsInput(val);
              setIsDirty(true);
            }}
            excerpt={excerpt}
            onExcerptChange={(val) => {
              setExcerpt(val);
              setIsDirty(true);
            }}
          />

          <PostBodyField
            value={body}
            onChange={(val) => {
              setBody(val);
              setIsDirty(true);
            }}
          />

          <div className="flex justify-end gap-3 pt-3 border-t border-border">
            <Button type="button" variant="secondary" onClick={handleCloseAttempt} disabled={loading}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={loading || !title.trim() || !body.trim()}>
              {loading ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Draft'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={showDiscardConfirm}
        title="Discard Unsaved Changes?"
        description="You have unsaved changes in this post. Discarding will lose your edits."
        confirmLabel="Discard"
        cancelLabel="Keep Editing"
        variant="danger"
        onConfirm={() => {
          setShowDiscardConfirm(false);
          setIsDirty(false);
          onClose();
        }}
        onCancel={() => setShowDiscardConfirm(false)}
      />
    </>
  );
}
