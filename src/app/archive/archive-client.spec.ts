import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ArchiveClient, ArchiveSessionError, type ArchiveSession } from './archive-client';

const session: ArchiveSession = {
  contextId: '11111111-1111-4111-8111-111111111111', workspaceId: '22222222-2222-4222-8222-222222222222',
  workspaceName: 'Party', displayName: 'Secretary', roles: ['READER', 'CONTRIBUTOR'], csrfHeader: 'X-CSRF-TOKEN', csrfToken: 'csrf-only',
};
function response(body: unknown, status = 200): Response { return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }); }

describe('archive browser boundary', () => {
  beforeEach(() => sessionStorage.clear());
  it('stores only the per-tab context and sends server-session/CSRF headers on writes', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(response(session)).mockResolvedValueOnce(response({ id: 'file' }));
    const client = new ArchiveClient(fetcher, sessionStorage);
    await client.initialize();
    await client.request('/documents?meetingId=meeting', { method: 'POST', body: new FormData() });
    const options = fetcher.mock.calls[1][1] as RequestInit;
    const headers = new Headers(options.headers);
    expect(headers.get('X-Archive-Context')).toBe(session.contextId);
    expect(headers.get('X-CSRF-TOKEN')).toBe('csrf-only');
    expect(headers.has('Authorization')).toBe(false);
    expect(options.credentials).toBe('same-origin');
    expect(sessionStorage.length).toBe(1);
    expect(sessionStorage.getItem(ArchiveClient.contextKey)).toBe(session.contextId);
    expect(localStorage.length).toBe(0);
  });
  it('refuses silently adopting the workspace selected in another tab', async () => {
    sessionStorage.setItem(ArchiveClient.contextKey, 'previous-context');
    const fetcher = vi.fn().mockResolvedValue(response(session));
    const client = new ArchiveClient(fetcher, sessionStorage);
    await expect(client.initialize()).rejects.toBeInstanceOf(ArchiveSessionError);
    await expect(client.request('/documents')).rejects.toBeInstanceOf(ArchiveSessionError);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('stops all further requests after a stale context response', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(response(session)).mockResolvedValueOnce(response({}, 409));
    const client = new ArchiveClient(fetcher, sessionStorage);
    await client.initialize();
    await expect(client.request('/documents')).rejects.toBeInstanceOf(ArchiveSessionError);
    await expect(client.request('/documents')).rejects.toBeInstanceOf(ArchiveSessionError);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it('refuses global API paths and direct unauthenticated visits', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(response(session));
    const client = new ArchiveClient(fetcher, sessionStorage);
    await client.initialize();
    for (const path of ['/graphql', '//elsewhere/documents', '/documents/../settings']) {
      await expect(client.request(path)).rejects.toBeInstanceOf(ArchiveSessionError);
    }
    expect(fetcher).toHaveBeenCalledTimes(1);
    await expect(new ArchiveClient(vi.fn().mockResolvedValue(response({}, 401)), sessionStorage).initialize()).rejects.toBeInstanceOf(ArchiveSessionError);
  });
  it('logs out with CSRF and clears the local context', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(response(session)).mockResolvedValueOnce(new Response(null, { status: 204 }));
    const client = new ArchiveClient(fetcher, sessionStorage);
    await client.initialize(); await client.logout();
    expect(fetcher.mock.calls[1][0]).toBe('/api/openfile/logout');
    expect(fetcher.mock.calls[1][1].headers['X-CSRF-TOKEN']).toBe('csrf-only');
    expect(sessionStorage.getItem(ArchiveClient.contextKey)).toBeNull();
    await expect(client.request('/documents')).rejects.toBeInstanceOf(ArchiveSessionError);
  });
});
