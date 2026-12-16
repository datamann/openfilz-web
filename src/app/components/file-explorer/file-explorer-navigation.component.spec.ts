import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { Location } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { TranslateService } from '@ngx-translate/core';
import { Subject } from 'rxjs';
import { FileExplorerComponent } from './file-explorer.component';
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
import { AncestorInfo, DocumentInfo, DocumentType, ElementInfo, FileItem, ListFolderAndCountResponse } from '../../models/document.models';

const folder = (id: string): FileItem => ({ id, name: id, type: DocumentType.FOLDER });
const file = (id: string): ElementInfo => ({ id, name: id + '.txt', type: DocumentType.FILE });

describe('FileExplorerComponent navigation responses', () => {
  let component: FileExplorerComponent;
  let folderRequests: Subject<ListFolderAndCountResponse>[];
  let pageRequests: Subject<ElementInfo[]>[];
  let info: Subject<DocumentInfo>;
  let ancestors: Subject<AncestorInfo[]>;
  let breadcrumbs: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    folderRequests = [];
    pageRequests = [];
    info = new Subject();
    ancestors = new Subject();
    breadcrumbs = vi.fn();
    const api = {
      listFolderAndCount: vi.fn(() => {
        const request = new Subject<ListFolderAndCountResponse>();
        folderRequests.push(request);
        return request;
      }),
      listFolder: vi.fn(() => {
        const request = new Subject<ElementInfo[]>();
        pageRequests.push(request);
        return request;
      }),
      getDocumentInfo: () => info,
      getDocumentAncestors: () => ancestors
    };
    const unused = [MatDialog, SearchService, KeyboardShortcutsService, OnlyOfficeService, ResumableUploadService,
      FolderUploadService, AiChatService, ImageGalleryService, SettingsService, SignatureAccessService, WorkflowAccessService,
      PdfToolsAccessService, UnzipAccessService, PdfToolsService, AiOrganizeAccessService, AiNoModelService, HttpClient, Location];
    TestBed.configureTestingModule({ providers: [
      ...unused.map(provide => ({ provide, useValue: {} })),
      { provide: DocumentApiService, useValue: api },
      { provide: Router, useValue: { navigate: vi.fn(() => Promise.resolve(true)) } },
      { provide: ActivatedRoute, useValue: {} },
      { provide: MatSnackBar, useValue: { open: vi.fn() } },
      { provide: TranslateService, useValue: { instant: (key: string) => key } },
      { provide: FileIconService, useValue: { getFileIcon: () => 'description' } },
      { provide: BreadcrumbService, useValue: { updateBreadcrumbs: breadcrumbs } },
      { provide: UserPreferencesService, useValue: { getPreferences: () => ({ pageSize: 25, sortBy: 'name', sortOrder: 'ASC' }) } },
      { provide: SmartFilingService, useValue: { foldersChanged$: new Subject(), showDocument$: new Subject() } }
    ] });
    component = TestBed.runInInjectionContext(() => new FileExplorerComponent());
  });

  afterEach(() => {
    component.ngOnDestroy();
    TestBed.resetTestingModule();
  });

  it('keeps the active folder and its count when a previous folder answers last', () => {
    component.loadFolder(folder('A'), true, false, false);
    component.loadFolder(folder('B'), true, false, false);
    folderRequests[1].next({ count: 40, listFolder: [file('B-file')] });
    folderRequests[0].next({ count: 5, listFolder: [file('A-file')] });

    expect(component.currentFolder?.id).toBe('B');
    expect(component.items.map(item => item.id)).toEqual(['B-file']);
    expect(component.totalItems).toBe(40);
  });

  it.each(['page', 'sort'] as const)('keeps the latest %s result when an earlier request answers last', change => {
    component.currentFolder = folder('B');
    component.pageIndex = 1;
    component.loadItems();
    if (change === 'page') component.pageIndex = 2;
    else { component.sortBy = 'updatedAt'; component.sortOrder = 'DESC'; }
    component.loadItems();
    pageRequests[1].next([file('latest')]);
    pageRequests[0].next([file('stale')]);

    expect(component.items.map(item => item.id)).toEqual(['latest']);
    if (change === 'page') expect(component.pageIndex).toBe(2);
    else expect(component.sortBy).toBe('updatedAt');
  });

  it('ignores folder information that finishes after navigation to another folder', () => {
    (component as unknown as { loadFolderById(id: string): void }).loadFolderById('A');
    component.loadFolder(folder('B'), true, false, false);
    folderRequests[0].next({ count: 1, listFolder: [file('B-file')] });

    info.next({ name: 'A', type: DocumentType.FOLDER });
    info.complete();
    ancestors.next([]);
    ancestors.complete();

    expect(component.currentFolder?.id).toBe('B');
    expect(component.items.map(item => item.id)).toEqual(['B-file']);
    expect(component.breadcrumbTrail.some(item => item.id === 'A')).toBe(false);
    expect(folderRequests).toHaveLength(1);
  });

  it('does not stop the latest loading state when an earlier request fails', () => {
    component.loadFolder(folder('A'), true, false, false);
    component.loadFolder(folder('B'), true, false, false);
    folderRequests[0].error({ status: 500 });

    expect(component.loading).toBe(true);
    folderRequests[1].next({ count: 1, listFolder: [file('B-file')] });
    expect(component.loading).toBe(false);
    expect(component.items.map(item => item.id)).toEqual(['B-file']);
  });
});
