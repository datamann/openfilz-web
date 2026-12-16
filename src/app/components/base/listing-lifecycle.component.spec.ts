import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Location } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { TranslateService } from '@ngx-translate/core';
import { BehaviorSubject, of, Subject } from 'rxjs';
import { FileOperationsComponent } from './file-operations.component';
import { FileExplorerComponent } from '../file-explorer/file-explorer.component';
import { FavoritesComponent } from '../../pages/favorites/favorites.component';
import { RecycleBinComponent } from '../../pages/recycle-bin/recycle-bin.component';
import { DocumentApiService } from '../../services/document-api.service';
import { FileIconService } from '../../services/file-icon.service';
import { BreadcrumbService } from '../../services/breadcrumb.service';
import { SearchService } from '../../services/search.service';
import { UserPreferencesService } from '../../services/user-preferences.service';
import { KeyboardShortcutsService } from '../../services/keyboard-shortcuts.service';
import { OnlyOfficeService } from '../../services/onlyoffice.service';
import { ResumableUploadService } from '../../services/resumable-upload.service';
import { FolderUploadService } from '../../services/folder-upload.service';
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
import { FileItem, SearchFilters } from '../../models/document.models';

@Component({ standalone: true, template: '' })
class ListingHarnessComponent extends FileOperationsComponent {
  reloadCount = 0;
  reloadData(): void { this.reloadCount++; }
  loadItems(): void {}
}

describe('listing subscriptions follow Angular component destruction', () => {
  const preferences = () => ({ theme: 'light', pageSize: 25, sortBy: 'name', sortOrder: 'ASC' as const, openPdfToolResult: true });
  let prefs: BehaviorSubject<ReturnType<typeof preferences>>;
  let pdfChanges: Subject<void>;
  let filters: Subject<SearchFilters>;
  let navigation: Subject<FileItem | null>;
  let api: { listFolderAndCount: ReturnType<typeof vi.fn>; listFavoritesAndCount: ReturnType<typeof vi.fn>; listDeletedItems: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    prefs = new BehaviorSubject(preferences());
    pdfChanges = new Subject();
    filters = new Subject();
    navigation = new Subject();
    api = {
      listFolderAndCount: vi.fn(() => of({ count: 0, listFolder: [] })),
      listFavoritesAndCount: vi.fn(() => of({ count: 0, listFolder: [] })),
      listDeletedItems: vi.fn(() => of([]))
    };
    const unused = [MatDialog, ResumableUploadService, FolderUploadService, ImageGalleryService, SettingsService,
      SignatureAccessService, WorkflowAccessService, PdfToolsAccessService, UnzipAccessService,
      AiOrganizeAccessService, AiNoModelService, HttpClient, Location];
    TestBed.configureTestingModule({ providers: [
      ...unused.map(provide => ({ provide, useValue: {} })),
      { provide: DocumentApiService, useValue: api },
      { provide: Router, useValue: { navigate: vi.fn(() => Promise.resolve(true)) } },
      { provide: ActivatedRoute, useValue: { queryParams: new Subject() } },
      { provide: MatSnackBar, useValue: { open: vi.fn() } },
      { provide: TranslateService, useValue: { instant: (key: string) => key } },
      { provide: FileIconService, useValue: { getFileIcon: () => 'description' } },
      { provide: BreadcrumbService, useValue: { navigation$: navigation, updateBreadcrumbs: vi.fn() } },
      { provide: UserPreferencesService, useValue: { getPreferences: () => prefs.value, preferences$: prefs } },
      { provide: PdfToolsService, useValue: { documentsChanged$: pdfChanges } },
      { provide: SearchService, useValue: { filters$: filters } },
      { provide: SmartFilingService, useValue: { foldersChanged$: new Subject(), showDocument$: new Subject() } },
      { provide: AiChatService, useValue: { folderContentChanged$: new Subject() } },
      { provide: OnlyOfficeService, useValue: { isAvailable: () => of(false) } },
      { provide: KeyboardShortcutsService, useValue: { registerShortcut: vi.fn(), shortcutTriggered$: new Subject() } }
    ] });
    for (const component of [FavoritesComponent, FileExplorerComponent, RecycleBinComponent]) {
      TestBed.overrideComponent(component, { set: { template: '', imports: [], styles: [], styleUrls: [] } });
    }
  });

  afterEach(() => TestBed.resetTestingModule());

  it('stops preference-driven reloads when the listing is destroyed', () => {
    const fixture = TestBed.createComponent(ListingHarnessComponent);
    fixture.detectChanges();
    prefs.next({ ...preferences(), pageSize: 50 });
    expect(fixture.componentInstance.reloadCount).toBe(1);

    fixture.destroy();
    prefs.next({ ...preferences(), pageSize: 100 });
    expect(fixture.componentInstance.reloadCount).toBe(1);
  });

  it('stops PDF-tool reloads when the listing is destroyed', () => {
    const fixture = TestBed.createComponent(ListingHarnessComponent);
    fixture.detectChanges();
    pdfChanges.next();
    expect(fixture.componentInstance.reloadCount).toBe(1);

    fixture.destroy();
    pdfChanges.next();
    expect(fixture.componentInstance.reloadCount).toBe(1);
  });

  it('does not reload an old favorites page when shared filters change', () => {
    const fixture = TestBed.createComponent(FavoritesComponent);
    fixture.detectChanges();
    filters.next({});
    expect(api.listFavoritesAndCount).toHaveBeenCalledTimes(1);

    fixture.destroy();
    filters.next({ owner: 'another-user' });
    expect(api.listFavoritesAndCount).toHaveBeenCalledTimes(1);
  });

  it('does not navigate or load an old explorer when shared breadcrumbs change', () => {
    const fixture = TestBed.createComponent(FileExplorerComponent);
    fixture.detectChanges();
    navigation.next(null);
    expect(api.listFolderAndCount).toHaveBeenCalledTimes(1);

    fixture.destroy();
    navigation.next(null);
    expect(api.listFolderAndCount).toHaveBeenCalledTimes(1);
  });

  it('does not reload an old recycle bin when shared breadcrumbs change', () => {
    const fixture = TestBed.createComponent(RecycleBinComponent);
    fixture.detectChanges();
    navigation.next(null);
    expect(api.listDeletedItems).toHaveBeenCalledTimes(2);

    fixture.destroy();
    navigation.next(null);
    expect(api.listDeletedItems).toHaveBeenCalledTimes(2);
  });
});
