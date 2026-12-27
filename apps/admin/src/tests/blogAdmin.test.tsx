import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { BlogPage } from '../pages/BlogPage.js';
import type { Post } from '@site/shared';
import { setCachedCsrfToken } from '../api/client.js';

describe('Admin Blog Management UI (M12-4)', () => {
  const originalFetch = globalThis.fetch;

  const mockPosts: Post[] = [
    {
      id: '507f1f77bcf86cd799439021',
      slug: 'intro-to-threat-modeling',
      title: 'Intro to Threat Modeling',
      excerpt: 'A beginner guide to modern threat modeling techniques.',
      body: '## Getting Started\n\nThreat modeling helps teams identify risks.',
      category: 'security-insights',
      tags: ['security', 'threats'],
      authorName: 'Security Team',
      status: 'published',
      publishedAt: new Date('2026-10-01T10:00:00.000Z'),
      coverImage: {
        storedName: 'cover-1.png',
        ext: '.png',
        mime: 'image/png',
        sizeBytes: 15400,
        sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
        alt: 'Threat diagram illustration',
      },
      createdAt: new Date('2026-10-01T09:00:00.000Z'),
      updatedAt: new Date('2026-10-01T10:00:00.000Z'),
    },
    {
      id: '507f1f77bcf86cd799439022',
      slug: 'ai-code-auditing',
      title: 'AI Code Auditing Best Practices',
      excerpt: 'How to audit code written with AI assistants.',
      body: '## Code Review\n\nAlways verify LLM outputs.',
      category: 'ai',
      tags: ['ai', 'code-review'],
      authorName: 'Dev Team',
      status: 'draft',
      publishedAt: null,
      coverImage: null,
      createdAt: new Date('2026-10-02T10:00:00.000Z'),
      updatedAt: new Date('2026-10-02T10:00:00.000Z'),
    },
  ];

  beforeEach(() => {
    setCachedCsrfToken('test-csrf-token');
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  const renderBlogPage = () => {
    return render(
      <MemoryRouter initialEntries={['/blog']}>
        <Routes>
          <Route path="/blog" element={<BlogPage />} />
        </Routes>
      </MemoryRouter>,
    );
  };

  it('renders blog posts table with columns, items, and status badges', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/api/v1/admin/blog')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({ data: mockPosts, total: mockPosts.length }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      return Promise.reject(new Error(`Unhandled URL: ${url}`));
    });

    renderBlogPage();

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Blog Posts' })).toBeDefined();
    });

    expect(screen.getByText('Intro to Threat Modeling')).toBeDefined();
    expect(screen.getByText('AI Code Auditing Best Practices')).toBeDefined();
    expect(screen.getAllByText('Published').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Draft').length).toBeGreaterThan(0);
    expect(screen.getByText('Cover set')).toBeDefined();
    expect(screen.getByText('None')).toBeDefined();
  });

  it('handles create post modal with auto-slug generation and submission', async () => {
    let capturedBody: { title?: string; slug?: string } | null = null;
    globalThis.fetch = vi.fn().mockImplementation((url: string, opts?: RequestInit) => {
      if (url.includes('/api/v1/admin/blog') && opts?.method === 'POST') {
        capturedBody = JSON.parse(opts.body as string) as { title?: string; slug?: string };
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: {
                ...mockPosts[1],
                id: '507f1f77bcf86cd799439023',
                title: capturedBody.title,
                slug: capturedBody.slug,
              },
            }),
            { status: 201, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      if (url.includes('/api/v1/admin/blog')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({ data: mockPosts, total: mockPosts.length }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      return Promise.reject(new Error(`Unhandled URL: ${url}`));
    });

    renderBlogPage();

    await waitFor(() => {
      expect(screen.getByText('Intro to Threat Modeling')).toBeDefined();
    });

    fireEvent.click(screen.getByText('New Post'));

    let titleInput: HTMLElement | null = null;
    await waitFor(() => {
      titleInput = screen.getByLabelText(/^Title \(max 120\)/i);
      expect(titleInput).toBeDefined();
    });

    const slugInput = screen.getByLabelText(/^Slug/i);
    const excerptInput = screen.getByLabelText(/Excerpt/i);
    const bodyInput = screen.getByPlaceholderText(/Write article body/i);

    fireEvent.change(titleInput!, { target: { value: 'New Test Article' } });
    expect((slugInput as HTMLInputElement).value).toBe('new-test-article');

    fireEvent.change(excerptInput, { target: { value: 'Excerpt for test article.' } });
    fireEvent.change(bodyInput, { target: { value: '## Body content here.' } });

    fireEvent.click(screen.getByRole('button', { name: 'Create Draft' }));

    await waitFor(() => {
      expect(capturedBody).not.toBeNull();
    });
    const bodyObj = capturedBody as { title?: string; slug?: string } | null;
    expect(bodyObj?.title).toBe('New Test Article');
    expect(bodyObj?.slug).toBe('new-test-article');
  });

  it('handles publishing flow with confirmation dialog', async () => {
    let publishCalled = false;
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/api/v1/admin/blog/507f1f77bcf86cd799439022/publish')) {
        publishCalled = true;
        return Promise.resolve(
          new Response(
            JSON.stringify({ data: { ...mockPosts[1], status: 'published' } }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      if (url.includes('/api/v1/admin/blog')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({ data: mockPosts, total: mockPosts.length }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      return Promise.reject(new Error(`Unhandled URL: ${url}`));
    });

    renderBlogPage();

    await waitFor(() => {
      expect(screen.getByText('AI Code Auditing Best Practices')).toBeDefined();
    });

    const publishButtons = screen.getAllByRole('button', { name: 'Publish' });
    fireEvent.click(publishButtons[0]!);

    let dialog: HTMLElement | null = null;
    await waitFor(() => {
      dialog = screen.getByRole('dialog');
      expect(within(dialog).getByRole('heading', { level: 2, name: 'Publish Blog Post' })).toBeDefined();
    });

    const confirmBtn = within(dialog!).getByRole('button', { name: 'Publish' });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(publishCalled).toBe(true);
    });
  });

  it('handles delete flow with confirmation dialog', async () => {
    let deleteCalled = false;
    globalThis.fetch = vi.fn().mockImplementation((url: string, opts?: RequestInit) => {
      if (url.includes('/api/v1/admin/blog/507f1f77bcf86cd799439022') && opts?.method === 'DELETE') {
        deleteCalled = true;
        return Promise.resolve(
          new Response(
            JSON.stringify({ success: true }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      if (url.includes('/api/v1/admin/blog')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({ data: mockPosts, total: mockPosts.length }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      return Promise.reject(new Error(`Unhandled URL: ${url}`));
    });

    renderBlogPage();

    await waitFor(() => {
      expect(screen.getByText('AI Code Auditing Best Practices')).toBeDefined();
    });

    const deleteButtons = screen.getAllByRole('button', { name: 'Delete' });
    fireEvent.click(deleteButtons[1]!);

    let dialog: HTMLElement | null = null;
    await waitFor(() => {
      dialog = screen.getByRole('dialog');
      expect(within(dialog).getByRole('heading', { level: 2, name: 'Delete Blog Post' })).toBeDefined();
    });

    const confirmDeleteBtn = within(dialog!).getByRole('button', { name: 'Delete' });
    fireEvent.click(confirmDeleteBtn);

    await waitFor(() => {
      expect(deleteCalled).toBe(true);
    });
  });
});
