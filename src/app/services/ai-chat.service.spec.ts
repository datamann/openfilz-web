import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { OidcSecurityService } from 'angular-auth-oidc-client';
import { of } from 'rxjs';
import { AiChatService } from './ai-chat.service';
import { AiNoModelService } from './ai-no-model.service';
import { SettingsService } from './settings.service';
import { environment } from '../../environments/environment';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

/** A transport may deliver already queued data even after its abort signal has changed. */
function stream() {
  const pending = deferred<ReadableStreamReadResult<Uint8Array>>();
  let first = true;
  const read = vi.fn(() => {
    if (first) { first = false; return pending.promise; }
    return Promise.resolve({ done: true, value: undefined } as ReadableStreamReadResult<Uint8Array>);
  });
  const response = { ok: true, body: { getReader: () => ({ read }) } } as unknown as Response;
  return {
    response, read,
    message(content: string, conversationId: string) {
      pending.resolve({ done: false, value: new TextEncoder().encode(
        `data: ${JSON.stringify({ type: 'MESSAGE', content, conversationId })}\n`
      ) });
    },
    finish() { pending.resolve({ done: true, value: undefined }); }
  };
}

function history(conversationId: string, content: string) {
  return [{ conversationId, content, type: 'MESSAGE' }];
}

const API = `${environment.apiURL}/ai/conversations`;

describe('AiChatService conversation isolation', () => {
  let service: AiChatService;
  let http: HttpTestingController;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: OidcSecurityService, useValue: { getAccessToken: () => of('token') } },
        { provide: SettingsService, useValue: { isAiChatOffered: true } },
        { provide: AiNoModelService, useValue: { noModel: false, keyUnreadable: false } }
      ]
    });
    service = TestBed.inject(AiChatService);
    http = TestBed.inject(HttpTestingController);
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    service.destroy();
    http.verify();
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
  });

  it('does not append an old fetch response to the new conversation', async () => {
    const oldResponse = deferred<Response>();
    const oldStream = stream();
    const newStream = stream();
    fetchMock.mockReturnValueOnce(oldResponse.promise).mockResolvedValueOnce(newStream.response);
    const oldTurn = service.sendMessage('old question');
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    service.startNewConversation();
    const newTurn = service.sendMessage('new question');
    await vi.waitFor(() => expect(newStream.read).toHaveBeenCalledTimes(1));
    oldResponse.resolve(oldStream.response);
    oldStream.message('old answer', 'old-conversation');
    await oldTurn;
    // Capture the visible state before allowing the new response to finish.
    const messages = service.currentMessages$.value.map(m => ({ ...m }));
    const conversationId = service.currentConversationId$.value;
    newStream.finish();
    await newTurn;

    expect(messages.map(m => m.content)).toEqual(['new question', '']);
    expect(conversationId).toBeNull();
  });

  it('keeps the replacement stream active and cancellable when an aborted reader finally ends', async () => {
    const oldStream = stream();
    const newStream = stream();
    fetchMock.mockResolvedValueOnce(oldStream.response).mockResolvedValueOnce(newStream.response);
    const oldTurn = service.sendMessage('old question');
    await vi.waitFor(() => expect(oldStream.read).toHaveBeenCalledTimes(1));
    service.cancelStreaming();
    service.startNewConversation();
    const newTurn = service.sendMessage('new question');
    await vi.waitFor(() => expect(newStream.read).toHaveBeenCalledTimes(1));
    const newSignal = fetchMock.mock.calls[1][1].signal as AbortSignal;

    oldStream.finish();
    await oldTurn;
    const wasStreaming = service.isStreaming$.value;
    service.cancelStreaming();
    const wasAborted = newSignal.aborted;
    newStream.finish();
    await newTurn;

    expect(wasStreaming).toBe(true);
    expect(wasAborted).toBe(true);
  });

  it('keeps the latest selected conversation when an earlier history request answers last', () => {
    service.openConversation('A');
    service.openConversation('B');
    const a = http.expectOne(`${API}/A`);
    const b = http.expectOne(`${API}/B`);
    b.flush(history('B', 'history B'));
    if (!a.cancelled) a.flush(history('A', 'history A'));

    expect(service.currentConversationId$.value).toBe('B');
    expect(service.currentMessages$.value.map(m => m.content)).toEqual(['history B']);
  });

  it('keeps a new conversation empty when a previously selected history arrives', () => {
    service.openConversation('A');
    const a = http.expectOne(`${API}/A`);
    service.startNewConversation();
    if (!a.cancelled) a.flush(history('A', 'history A'));

    expect(service.currentConversationId$.value).toBeNull();
    expect(service.currentMessages$.value).toEqual([]);
  });
});
