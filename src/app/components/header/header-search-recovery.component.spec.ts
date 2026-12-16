import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ElementRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { DomSanitizer } from '@angular/platform-browser';
import { TranslateService } from '@ngx-translate/core';
import { config, of, Subject } from 'rxjs';
import { HeaderComponent } from './header.component';
import { SearchService } from '../../services/search.service';
import { DocumentApiService } from '../../services/document-api.service';
import { Suggestion } from '../../models/document.models';

describe('HeaderComponent search suggestion recovery', () => {
  let component: HeaderComponent;
  let responses: Map<string, Subject<Suggestion[]>>;
  let unhandled: unknown[];
  let previousErrorHandler: typeof config.onUnhandledError;
  const result = (id: string): Suggestion => ({ id, s: id, ext: 'txt' });

  function search(query: string): void {
    component.searchQuery = query;
    component.onSearchInput();
    vi.advanceTimersByTime(300);
  }

  beforeEach(() => {
    vi.useFakeTimers();
    responses = new Map();
    unhandled = [];
    previousErrorHandler = config.onUnhandledError;
    config.onUnhandledError = error => unhandled.push(error);
    TestBed.configureTestingModule({ providers: [
      { provide: SearchService, useValue: {
        getSuggestions: (query: string) => {
          if (!query.trim()) return of([]);
          const response = new Subject<Suggestion[]>();
          responses.set(query, response);
          return response;
        },
        filters$: new Subject(),
        advancedFiltersRequested$: new Subject()
      } },
      { provide: DocumentApiService, useValue: {} },
      { provide: Router, useValue: { url: '/', events: new Subject() } },
      { provide: ElementRef, useValue: new ElementRef(document.createElement('header')) },
      { provide: DomSanitizer, useValue: {} },
      { provide: TranslateService, useValue: { getBrowserLang: () => 'en', use: vi.fn() } }
    ] });
    component = TestBed.runInInjectionContext(() => new HeaderComponent());
    component.ngOnInit();
  });

  afterEach(() => {
    component.ngOnDestroy();
    TestBed.resetTestingModule();
    config.onUnhandledError = previousErrorHandler;
    vi.useRealTimers();
  });

  it('clears failed suggestions and fetches the next query after an HTTP error', () => {
    search('first');
    responses.get('first')!.next([result('first-result')]);
    responses.get('first')!.complete();
    expect(component.suggestions).toEqual([result('first-result')]);

    search('failing');
    responses.get('failing')!.error(new HttpErrorResponse({ status: 503 }));
    vi.advanceTimersByTime(0);
    expect(component.suggestions).toEqual([]);

    search('recovered');
    expect(responses.has('recovered')).toBe(true);
    responses.get('recovered')!.next([result('recovered-result')]);
    expect(component.suggestions).toEqual([result('recovered-result')]);
    expect(unhandled).toEqual([]);
  });

  it('starts a new request after an initial network failure', () => {
    search('offline');
    responses.get('offline')!.error(new HttpErrorResponse({ status: 0 }));
    vi.advanceTimersByTime(0);

    search('online');
    expect(responses.has('online')).toBe(true);
    responses.get('online')!.next([result('online-result')]);
    expect(component.suggestions).toEqual([result('online-result')]);
    expect(unhandled).toEqual([]);
  });

  it('clears an empty query and ignores a canceled previous request failure', () => {
    search('pending');
    component.clearSearch();
    vi.advanceTimersByTime(300);
    responses.get('pending')!.error(new HttpErrorResponse({ status: 500 }));
    vi.advanceTimersByTime(0);
    expect(component.suggestions).toEqual([]);

    search('next');
    responses.get('next')!.next([result('next-result')]);
    expect(component.suggestions).toEqual([result('next-result')]);
    expect(unhandled).toEqual([]);
  });

  it('retains current suggestions when an older canceled query fails', () => {
    search('old');
    search('current');
    responses.get('current')!.next([result('current-result')]);
    responses.get('old')!.error(new HttpErrorResponse({ status: 500 }));
    vi.advanceTimersByTime(0);

    expect(component.suggestions).toEqual([result('current-result')]);
    search('latest');
    responses.get('latest')!.next([result('latest-result')]);
    expect(component.suggestions).toEqual([result('latest-result')]);
    expect(unhandled).toEqual([]);
  });
});
