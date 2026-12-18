export interface ArchiveSession {
  readonly contextId: string;
  readonly workspaceId: string;
  readonly workspaceName: string;
  readonly displayName: string;
  readonly roles: readonly string[];
  readonly csrfHeader: string;
  readonly csrfToken: string;
  readonly selectedMeetingId?: string | null;
}
export interface MeetingChoice { readonly id: string; readonly title: string; readonly date: string; }
export interface ArchiveContext { readonly uploader: boolean; readonly uploadMeetings: readonly MeetingChoice[]; }
export interface ArchiveFile {
  readonly id: string;
  readonly meetingId: string;
  readonly kind: string;
  readonly name: string;
  readonly size?: number;
  readonly excerpt?: string;
}
export interface FilePage { readonly documents: readonly ArchiveFile[]; readonly hasMore: boolean; }
export interface SearchResults { readonly total: number; readonly documents: readonly ArchiveFile[]; }
export class ArchiveSessionError extends Error { }

/** No OAuth tokens enter this client. Requests use the host-only BFF session. */
export class ArchiveClient {
  private session: ArchiveSession | null = null;
  private readonly requests = new Set<AbortController>();
  static readonly contextKey = 'openfilz.archive.context';
  constructor(private readonly fetcher: typeof fetch = window.fetch.bind(window), private readonly storage: Storage = window.sessionStorage) { }

  async initialize(): Promise<ArchiveSession> {
    const response = await this.fetcher('/api/openfile/session', { credentials: 'same-origin', cache: 'no-store' });
    if (!response.ok) throw new ArchiveSessionError('Åpne dokumentarkivet fra Protokollflyt for å fortsette.');
    const session = await response.json() as ArchiveSession;
    const previous = this.storage.getItem(ArchiveClient.contextKey);
    if (!session.contextId || !session.workspaceId || !session.csrfHeader || !session.csrfToken || (previous && previous !== session.contextId)) {
      this.invalidate();
      throw new ArchiveSessionError('Partiet er endret i en annen fane. Lukk denne fanen og åpne arkivet fra Protokollflyt på nytt.');
    }
    this.storage.setItem(ArchiveClient.contextKey, session.contextId);
    this.session = session;
    return session;
  }
  async request(path: string, options: RequestInit = {}): Promise<Response> {
    if (!this.session || !/^\/(context|documents(?:\/[0-9a-f-]{36}(?:\/download)?)?|search)(?:\?|$)/i.test(path)) {
      throw new ArchiveSessionError('Åpne dokumentarkivet fra Protokollflyt for å fortsette.');
    }
    const controller = new AbortController();
    this.requests.add(controller);
    const headers = new Headers(options.headers);
    headers.set('X-Archive-Context', this.session.contextId);
    if (options.method && options.method !== 'GET') headers.set(this.session.csrfHeader, this.session.csrfToken);
    try {
      const response = await this.fetcher(`/api/openfile/archive${path}`, { ...options, headers, credentials: 'same-origin', cache: 'no-store', signal: controller.signal });
      if (response.status === 401 || response.status === 409) {
        this.invalidate();
        throw new ArchiveSessionError('Tilgangen er utløpt eller partiet er endret. Åpne arkivet fra Protokollflyt på nytt.');
      }
      if (!response.ok) throw new Error(response.status === 403 ? 'Du har ikke rettighet til denne handlingen.' : 'Handlingen kunne ikke fullføres. Prøv igjen.');
      return response;
    } finally { this.requests.delete(controller); }
  }
  async logout(): Promise<void> {
    if (this.session) {
      const response = await this.fetcher('/api/openfile/logout', { method: 'POST', credentials: 'same-origin', headers: { [this.session.csrfHeader]: this.session.csrfToken } });
      if (!response.ok && response.status !== 401) throw new Error('Kunne ikke logge ut. Prøv igjen.');
    }
    this.storage.removeItem(ArchiveClient.contextKey);
    this.invalidate();
  }
  invalidate(): void {
    this.session = null;
    for (const request of this.requests) request.abort();
    this.requests.clear();
  }
}
