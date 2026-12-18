import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DecimalPipe } from '@angular/common';
import { ArchiveClient, ArchiveSessionError, type FilePage, type ArchiveContext, type ArchiveFile, type ArchiveSession, type SearchResults } from './archive-client';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [FormsModule, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './archive.component.html',
  styleUrl: './archive.component.css',
})
export class ArchiveComponent implements OnInit, OnDestroy {
  private readonly client = new ArchiveClient();
  private generation = 0;
  readonly session = signal<ArchiveSession | null>(null);
  readonly context = signal<ArchiveContext | null>(null);
  readonly files = signal<readonly ArchiveFile[]>([]);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly stopped = signal(false);
  readonly notice = signal('');
  readonly total = signal<number | null>(null);
  readonly hasMore = signal(false);
  readonly page = signal(0);
  readonly selectedMeeting = signal<string | null>(null);
  query = '';
  meeting = '';
  private activeQuery = '';

  async ngOnInit(): Promise<void> {
    try {
      const session = await this.client.initialize();
      this.session.set(session);
      this.selectedMeeting.set(session.selectedMeetingId ?? null);
      this.context.set(await (await this.client.request('/context')).json() as ArchiveContext);
      if (this.context()?.uploader && this.context()?.uploadMeetings.some(choice => choice.id === session.selectedMeetingId)) this.meeting = session.selectedMeetingId!;
      await this.load();
    } catch (error) { this.failed(error); }
  }
  ngOnDestroy(): void { this.client.invalidate(); }
  private failed(error: unknown): void {
    if (this.stopped() && !(error instanceof ArchiveSessionError)) return;
    if (error instanceof ArchiveSessionError) {
      this.generation++; this.selectedMeeting.set(null); this.meeting = ''; this.files.set([]); this.session.set(null); this.context.set(null); this.total.set(null); this.stopped.set(true);
    }
    this.error.set(error instanceof Error ? error.message : 'Kunne ikke hente dokumenter.');
  }
  async search(): Promise<void> { this.activeQuery = this.query.trim(); this.page.set(0); await this.load(); }
  async load(): Promise<void> {
    const generation = ++this.generation;
    const meetingFilter = this.selectedMeeting() ? `&meetingId=${encodeURIComponent(this.selectedMeeting()!)}` : '';
    this.busy.set(true); this.error.set(''); this.notice.set('');
    try {
      if (this.activeQuery) {
        const result = await (await this.client.request(`/search?q=${encodeURIComponent(this.activeQuery)}&page=${this.page()}&size=20${meetingFilter}`)).json() as SearchResults;
        if (generation !== this.generation) return;
        this.files.set(result.documents); this.total.set(result.total); this.hasMore.set((this.page()+1)*20 < result.total);
      } else {
        const result = await (await this.client.request(`/documents?page=${this.page()}&size=20${meetingFilter}`)).json() as FilePage;
        if (generation !== this.generation) return;
        this.total.set(null); this.files.set(result.documents); this.hasMore.set(result.hasMore);
      }
    } catch (error) { if (generation === this.generation) this.failed(error); }
    finally { if (generation === this.generation || this.stopped()) this.busy.set(false); }
  }
  async showWholeArchive(): Promise<void> { this.selectedMeeting.set(null); this.page.set(0); await this.load(); }
  async changePage(delta: number): Promise<void> { this.page.update(value => Math.max(0, value + delta)); await this.load(); }
  async download(file: ArchiveFile): Promise<void> {
    this.error.set('');
    try {
      const response = await this.client.request(`/documents/${file.id}/download`);
      const blob = await response.blob();
      if (this.stopped()) return;
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a'); anchor.href = url; anchor.download = file.name;
      anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) { this.failed(error); }
  }
  async upload(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file || !this.meeting || this.busy()) { input.value = ''; return; }
    const meeting = this.meeting;
    this.busy.set(true); this.error.set('');
    try {
      const body = new FormData(); body.append('file', file);
      await this.client.request(`/documents?meetingId=${encodeURIComponent(meeting)}`, { method: 'POST', body });
      await this.load(); this.notice.set('Dokumentet er lastet opp som møtevedlegg. Innholdssøk blir tilgjengelig når indekseringen er ferdig.');
    } catch (error) { this.failed(error); }
    finally { input.value = ''; this.busy.set(false); }
  }
  async logout(): Promise<void> {
    try { await this.client.logout(); this.failed(new ArchiveSessionError('Du er logget ut av dokumentarkivet.')); }
    catch (error) { this.failed(error); }
  }
}
