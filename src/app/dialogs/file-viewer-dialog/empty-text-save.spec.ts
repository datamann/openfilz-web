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
describe('saving an empty text document', () => {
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
  it('saves a zero-byte replacement and closes after all text was removed', () => {
    viewer.viewerMode = 'text';
    viewer.textContent = '';
    (viewer as any).originalContent = 'previous content';
    viewer.onClose();
    expect(api.replaceDocumentContent).toHaveBeenCalledOnce();
    const [id, file] = api.replaceDocumentContent.mock.calls[0];
    expect(id).toBe('doc');
    expect(file.size).toBe(0);
    expect(close).toHaveBeenCalledOnce();
  });
  it('allows saving a deliberately empty file without closing', () => {
    viewer.textContent = '';
    viewer.saveDocument();
    expect(api.replaceDocumentContent).toHaveBeenCalledOnce();
    expect(close).not.toHaveBeenCalled();
  });
  it('does not save content that has not loaded', () => {
    viewer.textContent = undefined;
    viewer.saveDocument();
    expect(api.replaceDocumentContent).not.toHaveBeenCalled();
  });
});
