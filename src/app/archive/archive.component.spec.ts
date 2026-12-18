import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { ArchiveComponent } from './archive.component';
import { ArchiveClient, ArchiveSessionError, type ArchiveSession } from './archive-client';

const session: ArchiveSession = { contextId: 'ctx', workspaceId: 'workspace', workspaceName: 'Party', displayName: 'Reader', roles: ['READER'], csrfHeader: 'X-CSRF-TOKEN', csrfToken: 'csrf' };
function response(body: unknown): Response { return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } }); }

describe('archive document GUI', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.fetch = vi.fn();
    TestBed.configureTestingModule({ imports: [ArchiveComponent] });
    vi.spyOn(ArchiveClient.prototype, 'initialize').mockResolvedValue(session);
  });
  it('shows the selected party, hides upload controls for readers and renders excerpts as text', async () => {
    vi.spyOn(ArchiveClient.prototype, 'request').mockResolvedValueOnce(response({ uploader: false, uploadMeetings: [] }))
      .mockResolvedValueOnce(response({ documents: [{ id: 'file', name: 'Annual.pdf', kind: 'APPROVED_PROTOCOL', excerpt: '<img src=x onerror=alert(1)>' }], hasMore: false }));
    const fixture = TestBed.createComponent(ArchiveComponent);
    fixture.detectChanges(); await vi.waitFor(() => expect(fixture.componentInstance.files()).toHaveLength(1)); fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    expect(page.textContent).toContain('Party');
    expect(page.querySelector('#archive-upload')).toBeNull();
    expect(page.querySelector('.excerpt')?.textContent).toContain('<img src=x onerror=alert(1)>');
    expect(page.querySelector('.excerpt img')).toBeNull();
  });
  it('clears visible documents and upload controls after a context mismatch', async () => {
    const request = vi.spyOn(ArchiveClient.prototype, 'request').mockResolvedValueOnce(response({ uploader: true, uploadMeetings: [{ id: 'meeting', title: 'Board', date: '2026-12-18' }] }))
      .mockResolvedValueOnce(response({ documents: [{ id: 'file', name: 'Private.pdf', kind: 'MEETING_ATTACHMENT' }], hasMore: false }));
    const fixture = TestBed.createComponent(ArchiveComponent);
    fixture.detectChanges(); await vi.waitFor(() => expect(fixture.componentInstance.files()).toHaveLength(1)); fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Private.pdf');
    request.mockRejectedValueOnce(new ArchiveSessionError('Context changed'));
    await fixture.componentInstance.load(); fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Private.pdf');
    expect((fixture.nativeElement as HTMLElement).querySelector('#archive-upload')).toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelector('[role=alert]')?.textContent).toContain('Context changed');
  });
  it('retains a server-selected meeting for list/search and preselects permitted uploads', async () => {
    vi.spyOn(ArchiveClient.prototype, 'initialize').mockResolvedValue({ ...session, selectedMeetingId: 'meeting' });
    const request = vi.spyOn(ArchiveClient.prototype, 'request').mockResolvedValueOnce(response({ uploader: true, uploadMeetings: [{ id: 'meeting', title: 'Board', date: '2026-12-18' }] }))
      .mockResolvedValueOnce(response({ documents: [], hasMore: false }));
    const fixture = TestBed.createComponent(ArchiveComponent);
    fixture.detectChanges(); await vi.waitFor(() => expect(fixture.componentInstance.busy()).toBe(false));
    await vi.waitFor(() => expect(request).toHaveBeenCalledWith('/documents?page=0&size=20&meetingId=meeting'));
    expect(fixture.componentInstance.meeting).toBe('meeting');
    request.mockResolvedValueOnce(response({ total: 0, documents: [] }));
    fixture.componentInstance.query = 'budget'; await fixture.componentInstance.search();
    expect(request).toHaveBeenLastCalledWith('/search?q=budget&page=0&size=20&meetingId=meeting');
    request.mockResolvedValueOnce(response({ total: 0, documents: [] })); await fixture.componentInstance.showWholeArchive();
    expect(request).toHaveBeenLastCalledWith('/search?q=budget&page=0&size=20');
  });

});
