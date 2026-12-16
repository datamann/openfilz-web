import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { TranslateService } from '@ngx-translate/core';
import { BehaviorSubject, Observable, of, Subject } from 'rxjs';
import { FavoritesComponent } from './favorites.component';
import { DocumentApiService } from '../../services/document-api.service';
import { FileIconService } from '../../services/file-icon.service';
import { SearchService } from '../../services/search.service';
import { UserPreferencesService } from '../../services/user-preferences.service';
import { AiChatService } from '../../services/ai-chat.service';
import { ImageGalleryService } from '../../services/image-gallery.service';
import { SettingsService } from '../../services/settings.service';
import { SignatureAccessService } from '../../services/signature-access.service';
import { WorkflowAccessService } from '../../services/workflow-access.service';
import { PdfToolsAccessService } from '../../services/pdf-tools-access.service';
import { UnzipAccessService } from '../../services/unzip-access.service';
import { PdfToolsService } from '../../services/pdf-tools.service';
import { AiOrganizeAccessService } from '../../services/ai-organize-access.service';
import { AiNoModelService } from '../../services/ai-no-model.service';
import { SmartFilingService } from '../../services/smart-filing.service';
import { DocumentType, ElementInfo, ListFolderAndCountResponse, SearchFilters } from '../../models/document.models';

const dataset: ElementInfo[] = Array.from({ length: 80 }, (_, index) => ({
  id: 'file-' + index, name: 'Favorite ' + index, type: DocumentType.FILE, createdBy: index < 12 ? 'alice' : 'bob'
}));

describe('FavoritesComponent pagination', () => {
  let component: FavoritesComponent;
  let filters: Subject<SearchFilters>;
  let list: ReturnType<typeof vi.fn<(page: number, size: number, filters?: SearchFilters) => Observable<ListFolderAndCountResponse>>>;

  beforeEach(() => {
    filters = new Subject();
    list = vi.fn((page: number, size: number, criteria?: SearchFilters): Observable<ListFolderAndCountResponse> => {
      const matching = criteria?.owner ? dataset.filter(item => item.createdBy === criteria.owner) : dataset;
      return of({ count: matching.length, listFolder: matching.slice((page - 1) * size, page * size) });
    });
    const prefs = { theme: 'light', pageSize: 25, sortBy: 'name', sortOrder: 'ASC' as const, openPdfToolResult: true };
    const unused = [MatDialog, ImageGalleryService, SettingsService, SignatureAccessService, WorkflowAccessService,
      PdfToolsAccessService, UnzipAccessService, AiOrganizeAccessService, AiNoModelService, AiChatService];
    TestBed.configureTestingModule({ providers: [
      ...unused.map(provide => ({ provide, useValue: {} })),
      { provide: DocumentApiService, useValue: { listFavoritesAndCount: list } },
      { provide: Router, useValue: { navigate: vi.fn(() => Promise.resolve(true)) } },
      { provide: ActivatedRoute, useValue: {} },
      { provide: MatSnackBar, useValue: { open: vi.fn() } },
      { provide: TranslateService, useValue: { instant: (key: string) => key } },
      { provide: FileIconService, useValue: { getFileIcon: () => 'description' } },
      { provide: UserPreferencesService, useValue: { getPreferences: () => prefs, preferences$: new BehaviorSubject(prefs) } },
      { provide: PdfToolsService, useValue: { documentsChanged$: new Subject() } },
      { provide: SearchService, useValue: { filters$: filters } },
      { provide: SmartFilingService, useValue: { foldersChanged$: new Subject(), showDocument$: new Subject() } }
    ] });
    component = TestBed.runInInjectionContext(() => new FavoritesComponent());
    component.ngOnInit();
  });

  afterEach(() => TestBed.resetTestingModule());

  function expectPage(page: number): void {
    expect(component.items.map(item => item.id)).toEqual(dataset.slice((page - 1) * 25, page * 25).map(item => item.id));
    expect(component.pageIndex).toBe(page - 1);
    expect(component.totalItems).toBe(dataset.length);
  }

  it('advances from page one to two and three and returns to two', () => {
    filters.next({});
    expectPage(1);
    component.onNextPage();
    expectPage(2);
    component.onNextPage();
    expectPage(3);
    component.onPreviousPage();
    expectPage(2);
    expect(list.mock.calls.map(call => call[0])).toEqual([1, 2, 3, 2]);
  });

  it('returns to the first page before querying a changed filter', () => {
    filters.next({});
    component.pageIndex = 2;
    filters.next({ owner: 'alice' });

    expect(list).toHaveBeenLastCalledWith(1, 25, { owner: 'alice' }, 'name', 'ASC');
    expect(component.items.map(item => item.id)).toEqual(dataset.slice(0, 12).map(item => item.id));
    expect(component.totalItems).toBe(12);
    expect(component.pageIndex).toBe(0);
  });

  it('keeps the newest page when an older page request finishes afterwards', () => {
    const oldPage = new Subject<ListFolderAndCountResponse>();
    const newPage = new Subject<ListFolderAndCountResponse>();
    list.mockImplementationOnce(() => oldPage).mockImplementationOnce(() => newPage);
    component.loadFavorites();
    component.pageIndex = 1;
    component.loadFavorites();
    newPage.next({ count: dataset.length, listFolder: dataset.slice(25, 50) });
    oldPage.next({ count: dataset.length, listFolder: dataset.slice(0, 25) });

    expectPage(2);
  });
});
