import { ElementRef, SecurityContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DomSanitizer } from '@angular/platform-browser';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FileViewerDialogComponent } from './file-viewer-dialog.component';
import { DocumentApiService } from '../../services/document-api.service';
import { DocumentVersionsService } from '../../services/document-versions.service';
import { OnlyOfficeService } from '../../services/onlyoffice.service';
import { RoleService } from '../../services/role.service';
import { PdfToolsAccessService } from '../../services/pdf-tools-access.service';
import { PdfToolsService } from '../../services/pdf-tools.service';
vi.mock('mammoth', () => ({ convertToHtml: vi.fn(async () => ({ value: '<p>Word text <a href="javascript:alert(1)">link</a><img src="x" onerror="alert(1)"></p>' })) }));
vi.mock('xlsx', () => ({ read: () => ({ SheetNames: ['<img src=x onerror=alert(1)>'], Sheets: { '<img src=x onerror=alert(1)>': {} } }), utils: { sheet_to_html: () => '<table><tr><td>Cell</td></tr></table>' } }));

describe('document preview sanitization', () => {
  let viewer: FileViewerDialogComponent;
  let api: { replaceDocumentContent: ReturnType<typeof vi.fn> };
  let close: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    TestBed.resetTestingModule();
    api = { replaceDocumentContent: vi.fn(() => of({})) };
    close = vi.fn();
    TestBed.configureTestingModule({providers: [
      ...[DocumentVersionsService, OnlyOfficeService, PdfToolsAccessService, PdfToolsService, MatDialog].map(provide => ({provide, useValue: {}})),
      { provide: DocumentApiService, useValue: api },
      { provide: RoleService, useValue: { hasRole: () => true } },
      { provide: MatDialogRef, useValue: { close } },
      { provide: MAT_DIALOG_DATA, useValue: { documentId: 'doc', fileName: 'notes.md', contentType: 'text/plain' } },
      { provide: MatSnackBar, useValue: { open: vi.fn() } },
      { provide: TranslateService, useValue: { instant: (key: string) => key } },
      { provide: ElementRef, useValue: new ElementRef(document.createElement('div')) }
    ]});
    viewer = TestBed.runInInjectionContext(() => new FileViewerDialogComponent());
  });
  function render(value: unknown): HTMLElement {
    const container = document.createElement('div');
    container.innerHTML = TestBed.inject(DomSanitizer).sanitize(SecurityContext.HTML, value as string) ?? '';
    return container;
  }
  function expectSafe(el: HTMLElement): void {
    expect(el.querySelector('script, iframe')).toBeNull();
    for (const node of el.querySelectorAll('*')) {
      for (const attr of Array.from(node.attributes)) {
        expect(attr.name).not.toMatch(/^on/i);
        expect(attr.value).not.toMatch(/^\s*javascript:/i);
      }
    }
  }
  it('removes executable Markdown HTML while preserving headings and emphasis', () => {
    viewer.textContent = '# Heading\n\n**Readable** <img src=x onerror="alert(1)"> [bad](javascript:alert(1))';
    (viewer as any).renderPreview();
    const el = render(viewer.renderedPreviewContent);
    expectSafe(el);
    expect(el.querySelector('h1')?.textContent).toBe('Heading');
    expect(el.querySelector('strong')?.textContent).toBe('Readable');
  });
  it('sanitizes DOCX conversion output before it becomes trusted content', async () => {
    viewer.fileBlob = { arrayBuffer: async () => new ArrayBuffer(0) } as Blob;
    await (viewer as any).loadDocx();
    const el = render(viewer.officeContent);
    expectSafe(el);
    expect(el.textContent).toContain('Word text');
  });
  it('renders XLSX sheet names as text and keeps the sheet table', async () => {
    viewer.fileBlob = { arrayBuffer: async () => new ArrayBuffer(0) } as Blob;
    await (viewer as any).loadXlsx();
    const el = render(viewer.officeContent);
    expectSafe(el);
    expect(el.querySelector('h3')?.textContent).toBe('<img src=x onerror=alert(1)>');
    expect(el.querySelector('td')?.textContent).toBe('Cell');
  });
});
