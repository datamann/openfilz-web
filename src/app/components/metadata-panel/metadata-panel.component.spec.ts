import { ElementRef, SimpleChange } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { TranslateService } from '@ngx-translate/core';
import { Subject, of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MetadataPanelComponent } from './metadata-panel.component';
import { DocumentApiService } from '../../services/document-api.service';
import { DocumentVersionsService } from '../../services/document-versions.service';
import { DragDropService } from '../../services/drag-drop.service';
import { FileIconService } from '../../services/file-icon.service';
import { AuditLog, DocumentInfo, DocumentType } from '../../models/document.models';
import { DocumentVersionInfo } from '../../models/document-versions.models';

describe('MetadataPanelComponent document ownership', () => {
  let panel: MetadataPanelComponent;
  let infos: Map<string, Subject<DocumentInfo>>;
  let audits: Map<string, Subject<AuditLog[]>>;
  let versions: Map<string, Subject<DocumentVersionInfo[]>>;
  let added: Subject<unknown>;
  let deleted: Subject<void>;

  const info = (id: string): DocumentInfo => ({
    type: DocumentType.FILE, name: `${id}.txt`, metadata: { owner: id, shared: `${id}-value` }
  });
  const log = (id: string): AuditLog => ({
    id, action: 'OPEN_DOCUMENT', resourceType: DocumentType.FILE,
    timestamp: '2026-12-15T00:00:00Z', username: id
  });
  const version = (id: string): DocumentVersionInfo => ({
    versionId: id, lastModified: '2026-12-15T00:00:00Z', latest: true
  });

  beforeEach(() => {
    TestBed.resetTestingModule();
    infos = new Map(['A', 'B'].map(id => [id, new Subject<DocumentInfo>()]));
    audits = new Map(['A', 'B'].map(id => [id, new Subject<AuditLog[]>()]));
    versions = new Map(['A', 'B'].map(id => [id, new Subject<DocumentVersionInfo[]>()]));
    added = new Subject();
    deleted = new Subject();
    TestBed.configureTestingModule({
      providers: [
        { provide: ElementRef, useValue: new ElementRef(document.createElement('div')) },
        { provide: DocumentApiService, useValue: {
          getDocumentInfo: (id: string) => infos.get(id),
          getAuditTrail: (id: string) => audits.get(id),
          updateDocumentMetadata: vi.fn(() => added),
          deleteDocumentMetadata: vi.fn(() => deleted)
        } },
        { provide: DocumentVersionsService, useValue: {
          isVersioningEnabled: () => true,
          listVersions: (id: string) => versions.get(id)
        } },
        { provide: DragDropService, useValue: { isExternalFileDragging$: of(false) } },
        { provide: FileIconService, useValue: {} },
        { provide: MatSnackBar, useValue: { open: vi.fn() } },
        { provide: TranslateService, useValue: { instant: (key: string) => key } }
      ]
    });
    panel = TestBed.runInInjectionContext(() => new MetadataPanelComponent());
    panel.isOpen = true;
  });

  function select(id: string): void {
    const previous = panel.documentId;
    panel.documentId = id;
    panel.ngOnChanges({ documentId: new SimpleChange(previous, id, !previous) });
  }

  function show(id: string): void {
    select(id);
    infos.get(id)!.next(info(id));
  }

  it('keeps B metadata when the previous A request answers last', () => {
    select('A');
    show('B');
    infos.get('A')!.next(info('A'));

    expect(panel.documentInfo?.name).toBe('B.txt');
    expect(panel.metadataEntries.find(entry => entry.key === 'owner')?.raw).toBe('B');
  });

  it('ignores a late error from A after B has loaded', () => {
    select('A');
    show('B');
    infos.get('A')!.error(new Error('A was deleted'));

    expect(panel.documentInfo?.name).toBe('B.txt');
    expect(panel.error).toBeUndefined();
    expect(panel.loading).toBe(false);
  });

  it('keeps B activity when A audit history answers last', () => {
    show('A');
    panel.loadAuditTrail();
    show('B');
    panel.loadAuditTrail();
    audits.get('B')!.next([log('B')]);
    audits.get('A')!.next([log('A')]);

    expect(panel.auditLogs.map(entry => entry.id)).toEqual(['B']);
  });

  it('keeps B versions when A version history answers last', () => {
    show('A');
    panel.loadAuditTrail();
    audits.get('A')!.next([log('A')]);
    show('B');
    panel.loadAuditTrail();
    audits.get('B')!.next([log('B')]);
    versions.get('B')!.next([version('B')]);
    versions.get('A')!.next([version('A')]);

    expect(panel.versions.map(entry => entry.versionId)).toEqual(['B']);
  });

  it('does not append A metadata to B or discard the B draft when an add completes', () => {
    show('A');
    panel.startAdd();
    panel.draft = { key: 'newKey', text: 'A addition', type: 'text', typeChosen: false };
    panel.commitAdd();
    show('B');
    panel.addingEntry = true;
    panel.draft = { key: 'B draft', text: 'keep typing', type: 'text', typeChosen: false };
    added.next({});

    expect(panel.documentInfo?.metadata).toEqual(info('B').metadata);
    expect(panel.metadataEntries.map(entry => entry.key)).toEqual(['owner', 'shared']);
    expect(panel.draft.text).toBe('keep typing');
    expect(panel.addingEntry).toBe(true);
  });

  it('still applies an add to the document that remains selected', () => {
    show('A');
    panel.startAdd();
    panel.draft = { key: 'newKey', text: 'A addition', type: 'text', typeChosen: false };
    panel.commitAdd();
    added.next({});

    expect(panel.documentInfo?.metadata?.['newKey']).toBe('A addition');
    expect(panel.metadataEntries.find(entry => entry.key === 'newKey')?.raw).toBe('A addition');
    expect(panel.addingEntry).toBe(false);
  });

  it('does not remove B metadata when the matching key was deleted from A', () => {
    show('A');
    panel.deleteEntry(panel.metadataEntries.find(entry => entry.key === 'shared')!);
    show('B');
    deleted.next();

    expect(panel.documentInfo?.metadata?.['shared']).toBe('B-value');
    expect(panel.metadataEntries.find(entry => entry.key === 'shared')?.raw).toBe('B-value');
  });

  it('still removes the deleted key from the document that remains selected', () => {
    show('A');
    panel.deleteEntry(panel.metadataEntries.find(entry => entry.key === 'shared')!);
    deleted.next();

    expect(panel.documentInfo?.metadata?.['shared']).toBeUndefined();
    expect(panel.metadataEntries.some(entry => entry.key === 'shared')).toBe(false);
  });

  it('clears busy flags on document change so B can load its own activity and edit metadata', () => {
    show('A');
    panel.loadAuditTrail();
    panel.startAdd();
    panel.draft = { key: 'newKey', text: 'A addition', type: 'text', typeChosen: false };
    panel.commitAdd();
    show('B');

    expect(panel.auditLoading).toBe(false);
    expect(panel.savingKey).toBeNull();
  });
});
