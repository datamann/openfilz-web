import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { TranslateService } from '@ngx-translate/core';
import { Subject, of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RecycleBinComponent } from './recycle-bin.component';
import { DocumentApiService } from '../../services/document-api.service';
import { BreadcrumbService } from '../../services/breadcrumb.service';
import { FileIconService } from '../../services/file-icon.service';
import { DocumentType, ElementInfo, FileItem } from '../../models/document.models';

describe('RecycleBinComponent pagination', () => {
  let component: RecycleBinComponent;
  let folderRows: Record<string, ElementInfo[]>;
  let rootRows: ElementInfo[];

  const folder = (id: string): FileItem => ({ id, name: id, type: DocumentType.FOLDER });
  const rows = (prefix: string, count: number): ElementInfo[] => Array.from({ length: count }, (_, i) => ({
    id: `${prefix}-${i}`, name: `${prefix} document ${i}`, type: DocumentType.FILE
  }));

  beforeEach(() => {
    TestBed.resetTestingModule();
    folderRows = { A: rows('A', 125), B: rows('B', 55) };
    rootRows = rows('root', 73);
    TestBed.configureTestingModule({
      providers: [
        { provide: DocumentApiService, useValue: {
          listDeletedItems: () => of(rootRows),
          listDeletedFolderAndCount: (id: string, page: number, size: number) => of({
            listFolder: folderRows[id].slice((page - 1) * size, page * size), count: folderRows[id].length
          }),
          permanentlyDeleteItems: ({ documentIds }: { documentIds: string[] }) => {
            rootRows = rootRows.filter(item => !documentIds.includes(item.id));
            for (const id of Object.keys(folderRows)) {
              folderRows[id] = folderRows[id].filter(item => !documentIds.includes(item.id));
            }
            return of(undefined);
          }
        } },
        { provide: BreadcrumbService, useValue: { navigation$: new Subject(), updateBreadcrumbs: vi.fn() } },
        { provide: FileIconService, useValue: { getFileIcon: () => 'description' } },
        { provide: MatSnackBar, useValue: { open: vi.fn() } },
        { provide: MatDialog, useValue: { open: () => ({ afterClosed: () => of(true) }) } },
        { provide: TranslateService, useValue: { instant: (key: string) => key } }
      ]
    });
    component = TestBed.runInInjectionContext(() => new RecycleBinComponent());
    component.pageSize = 25;
  });

  it('makes folder document 101 reachable and moves back to the previous page', () => {
    component.loadFolder(folder('A'));
    for (let i = 0; i < 4; i++) component.onNextPage();

    expect(component.pageIndex).toBe(4);
    expect(component.totalItems).toBe(125);
    expect(component.items).toHaveLength(25);
    expect(component.items[0].id).toBe('A-100');

    component.onPreviousPage();
    expect(component.pageIndex).toBe(3);
    expect(component.items[0].id).toBe('A-75');
  });

  it('paginates the root REST listing while keeping the overall total', () => {
    component.loadDeletedItems();

    expect(component.items).toHaveLength(25);
    expect(component.totalItems).toBe(73);
    expect(component.items[0].id).toBe('root-0');
    component.onNextPage();
    expect(component.items).toHaveLength(25);
    expect(component.pageIndex).toBe(1);
    expect(component.items[0].id).toBe('root-25');
    component.onPreviousPage();
    expect(component.pageIndex).toBe(0);
    expect(component.items[0].id).toBe('root-0');
  });

  it('resets to the first page and reloads when the page size changes', () => {
    component.loadFolder(folder('A'));
    component.pageIndex = 2;
    component.onPageSizeChange(50);

    expect(component.pageSize).toBe(50);
    expect(component.pageIndex).toBe(0);
    expect(component.items).toHaveLength(50);
    expect(component.items[0].id).toBe('A-0');
    expect(component.totalItems).toBe(125);
  });

  it('starts a newly entered folder at page one', () => {
    component.loadFolder(folder('A'));
    component.pageIndex = 3;
    component.loadFolder(folder('B'));

    expect(component.pageIndex).toBe(0);
    expect(component.items).toHaveLength(25);
    expect(component.items[0].id).toBe('B-0');
    expect(component.totalItems).toBe(55);
  });

  it('preserves a valid folder page when refreshing its contents', () => {
    component.loadFolder(folder('A'));
    component.pageIndex = 2;
    component.loadDeletedItems();

    expect(component.pageIndex).toBe(2);
    expect(component.items[0].id).toBe('A-50');
    expect(component.items).toHaveLength(25);
  });

  it('preserves a valid root page when refreshing its contents', () => {
    component.pageIndex = 2;
    component.loadDeletedItems();

    expect(component.pageIndex).toBe(2);
    expect(component.items[0].id).toBe('root-50');
    expect(component.items).toHaveLength(23);
    expect(component.totalItems).toBe(73);
  });

  it('clamps a folder page after deleting its last document', () => {
    folderRows['A'] = rows('A', 51);
    component.loadFolder(folder('A'));
    component.pageIndex = 2;
    component.items = [folderRows['A'][50]];
    component.onDeleteItem(component.items[0]);

    expect(component.pageIndex).toBe(1);
    expect(component.totalItems).toBe(50);
    expect(component.items).toHaveLength(25);
    expect(component.items[0].id).toBe('A-25');
  });

  it('clamps the root page after deleting its last document', () => {
    rootRows = rows('root', 51);
    component.loadDeletedItems();
    component.pageIndex = 2;
    component.items = [rootRows[50]];
    component.onDeleteItem(component.items[0]);

    expect(component.pageIndex).toBe(1);
    expect(component.totalItems).toBe(50);
    expect(component.items).toHaveLength(25);
    expect(component.items[0].id).toBe('root-25');
  });

  it('resets pagination when returning from a folder to the recycle-bin root', () => {
    component.loadFolder(folder('A'));
    component.pageIndex = 2;
    component.navigateToHome();

    expect(component.currentFolder).toBeUndefined();
    expect(component.pageIndex).toBe(0);
    expect(component.items).toHaveLength(25);
    expect(component.items[0].id).toBe('root-0');
  });

  it('retains the folder total and clears selection on a fresh listing', () => {
    component.loadFolder(folder('A'));

    expect(component.totalItems).toBe(125);
    expect(component.items.every(item => item.selected === false)).toBe(true);
    expect(component.loading).toBe(false);
  });
});
