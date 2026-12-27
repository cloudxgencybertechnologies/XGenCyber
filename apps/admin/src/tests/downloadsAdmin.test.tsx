import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { DownloadsPage } from '../pages/DownloadsPage.js';
import type { Download } from '@site/shared';
import { setCachedCsrfToken } from '../api/client.js';

describe('Admin Downloads Management UI (M12-3.3)', () => {
  const originalFetch = globalThis.fetch;

  const mockDownloads: Download[] = [
    {
      id: '507f1f77bcf86cd799439011',
      slug: 'incident-response-template',
      title: 'Incident Response Template',
      description: 'Fill-in template for recording and reviewing a security incident.',
      category: 'template',
      status: 'published',
      file: {
        storedName: '123e4567-e89b-12d3-a456-426614174000.docx',
        originalName: 'incident-response-template.docx',
        ext: '.docx',
        mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        sizeBytes: 38092,
        sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      },
      createdAt: new Date('2026-10-01T10:00:00.000Z'),
      updatedAt: new Date('2026-10-01T10:00:00.000Z'),
    },
    {
      id: '507f1f77bcf86cd799439012',
      slug: 'linux-hardening-checklist',
      title: 'Linux Hardening Checklist',
      description: 'Checklist for Linux systems.',
      category: 'checklist',
      status: 'draft',
      file: undefined,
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

  const renderDownloadsPage = () => {
    return render(
      <MemoryRouter initialEntries={['/downloads']}>
        <Routes>
          <Route path="/downloads" element={<DownloadsPage />} />
        </Routes>
      </MemoryRouter>,
    );
  };

  it('renders downloads table with all required columns, items, and status badges', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/api/v1/admin/downloads')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({ data: mockDownloads, total: mockDownloads.length }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      return Promise.reject(new Error(`Unhandled URL: ${url}`));
    });

    renderDownloadsPage();

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Downloads' })).toBeDefined();
    });

    expect(screen.getByText('Incident Response Template')).toBeDefined();
    expect(screen.getByText('Linux Hardening Checklist')).toBeDefined();
    expect(screen.getByText('Published')).toBeDefined();
    expect(screen.getByText('Draft')).toBeDefined();
    expect(screen.getByText('DOCX')).toBeDefined();
    expect(screen.getByText('37.2 KB')).toBeDefined();
  });

  it('opens create modal, auto-suggests kebab-case slug, and enforces client-side validation', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/api/v1/admin/downloads')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({ data: [], total: 0 }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      return Promise.reject(new Error(`Unhandled URL: ${url}`));
    });

    renderDownloadsPage();

    await waitFor(() => {
      expect(screen.getByText('New Download')).toBeDefined();
    });

    fireEvent.click(screen.getByText('New Download'));

    expect(screen.getByRole('heading', { level: 2, name: 'New Download' })).toBeDefined();

    // Type title and check auto-slugification
    const titleInput = screen.getByLabelText(/Title/i) as HTMLInputElement;
    fireEvent.change(titleInput, { target: { value: 'Kubernetes Hardening Guide' } });

    const slugInput = screen.getByLabelText(/Slug/i) as HTMLInputElement;
    expect(slugInput.value).toBe('kubernetes-hardening-guide');

    // Trigger validation with bracket placeholder
    const descInput = screen.getByLabelText(/Description/i) as HTMLTextAreaElement;
    fireEvent.change(descInput, { target: { value: 'Guide for [COMPANY_NAME]' } });

    const submitBtn = screen.getByRole('button', { name: 'Create Download' });
    fireEvent.click(submitBtn);

    expect(screen.getByText(/bracket placeholders are not allowed/i)).toBeDefined();
  });

  it('file upload modal displays security warning and rejects disallowed extension on client-side', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/api/v1/admin/downloads')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({ data: [mockDownloads[1]], total: 1 }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      return Promise.reject(new Error(`Unhandled URL: ${url}`));
    });

    renderDownloadsPage();

    await waitFor(() => {
      expect(screen.getByText('Upload')).toBeDefined();
    });

    fireEvent.click(screen.getByText('Upload'));

    // Verify warning banner per Item 8
    expect(
      screen.getByText(/Only upload files you have reviewed and have the right to distribute/i),
    ).toBeDefined();

    const fileInput = screen.getByLabelText(/Select file/i) as HTMLInputElement;

    // Disallowed extension (.exe)
    const badFile = new File(['content'], 'malware.exe', { type: 'application/x-msdownload' });
    fireEvent.change(fileInput, { target: { files: [badFile] } });

    expect(
      screen.getByText(/Extension "\.exe" is not permitted/i),
    ).toBeDefined();
  });

  it('publish requires file, disables button when no file, and shows delete confirm dialog', async () => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/api/v1/admin/downloads')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({ data: mockDownloads, total: 2 }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      return Promise.reject(new Error(`Unhandled URL: ${url}`));
    });

    renderDownloadsPage();

    await waitFor(() => {
      expect(screen.getByText('Incident Response Template')).toBeDefined();
    });

    // Item without file has disabled Publish button
    const publishBtn = screen.getByTitle('Upload a file before publishing');
    expect(publishBtn).toBeDefined();
    expect(publishBtn.hasAttribute('disabled')).toBe(true);

    // Click delete on published item opens confirm dialog
    const deleteBtns = screen.getAllByRole('button', { name: 'Delete' });
    fireEvent.click(deleteBtns[0]!);

    expect(screen.getByText(/The attached file will also be permanently deleted from disk/i)).toBeDefined();
  });
});
