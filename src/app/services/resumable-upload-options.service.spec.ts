import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { OidcSecurityService } from 'angular-auth-oidc-client';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ResumableUploadService } from './resumable-upload.service';
import { FileIconService } from './file-icon.service';
import { UploadProgress } from '../models/upload.models';
import { environment } from '../../environments/environment';

const fakeTus = vi.hoisted(() => {
  interface Options {
    uploadUrl?: string;
    onProgress?: (uploaded: number, total: number) => void;
    onSuccess?: () => void;
  }
  const instances: Upload[] = [];
  class Upload {
    url: string;
    constructor(readonly file: File, readonly options: Options) {
      this.url = options.uploadUrl ?? 'https://uploads.example/tus/server-1';
      instances.push(this);
    }
    findPreviousUploads() { return Promise.resolve([]); }
    resumeFromPreviousUpload() { }
    start() { }
    abort() { return Promise.resolve(); }
  }
  return { Upload, instances };
});

vi.mock('tus-js-client', () => ({ Upload: fakeTus.Upload }));

describe('ResumableUploadService persisted finalize choices', () => {
  let service: ResumableUploadService;
  let http: HttpTestingController;
  const file = () => new File(['file content'], 'report.pdf', { type: 'application/pdf' });

  function initialize(): void {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: OidcSecurityService, useValue: { getAccessToken: () => of('test-token') } },
        { provide: FileIconService, useValue: {} }
      ]
    });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(ResumableUploadService);
  }

  beforeEach(() => {
    localStorage.removeItem('tus-uploads');
    fakeTus.instances.length = 0;
    initialize();
  });

  afterEach(() => {
    http.verify();
    localStorage.removeItem('tus-uploads');
    TestBed.resetTestingModule();
  });

  for (const choices of [
    { allowDuplicateFileNames: true, autoFile: true },
    { allowDuplicateFileNames: true, autoFile: false },
    { allowDuplicateFileNames: false, autoFile: false }
  ]) {
    it(`keeps duplicate=${choices.allowDuplicateFileNames} and autoFile=${choices.autoFile} through restart and finalize`, async () => {
      let started: UploadProgress[] = [];
      const progressSub = service.activeUploads$.subscribe(progress => started = progress);
      const uploadSub = service.startUpload({
        file: file(), parentFolderId: 'parent-folder', metadata: { department: 'legal' }, ...choices
      }).subscribe();
      await Promise.resolve();
      fakeTus.instances[0].options.onProgress!(4, 12);
      const uploadId = started[0].uploadId;
      const uploadUrl = started[0].uploadUrl!;
      progressSub.unsubscribe();
      uploadSub.unsubscribe();
      http.verify();

      // New injector models a fresh application after browser restart. Only localStorage survives.
      initialize();
      http.expectOne(request => request.method === 'HEAD' && request.url === uploadUrl)
        .flush(null, { headers: { 'Upload-Offset': '4' } });
      let result: UploadProgress | undefined;
      service.resumePersistedUpload(uploadId, file()).subscribe(value => result = value);
      fakeTus.instances.at(-1)!.options.onSuccess!();
      const finalize = http.expectOne(`${environment.apiURL}/tus/server-1/finalize`);
      const body = finalize.request.body;
      expect(finalize.request.method).toBe('POST');
      finalize.flush({ id: 'document-1', name: 'report.pdf', contentType: 'application/pdf', size: 12 });

      expect(body).toMatchObject({
        filename: 'report.pdf', parentFolderId: 'parent-folder', metadata: { department: 'legal' }, ...choices
      });
      expect(result?.documentId).toBe('document-1');
    });
  }

  it('resumes legacy records with conservative duplicate handling and no explicit smart-filing choice', () => {
    const uploadUrl = 'https://uploads.example/tus/legacy-upload';
    localStorage.setItem('tus-uploads', JSON.stringify({
      legacy: {
        filename: 'report.pdf', fileSize: 12, parentFolderId: 'old-folder',
        startTime: '2026-12-15T00:00:00Z', uploadUrl
      }
    }));
    initialize();
    http.expectOne(request => request.method === 'HEAD' && request.url === uploadUrl)
      .flush(null, { headers: { 'Upload-Offset': '4' } });
    let result: UploadProgress | undefined;
    service.resumePersistedUpload('legacy', file()).subscribe(value => result = value);
    fakeTus.instances.at(-1)!.options.onSuccess!();
    const finalize = http.expectOne(`${environment.apiURL}/tus/legacy-upload/finalize`);
    const body = finalize.request.body;
    finalize.flush({ id: 'legacy-document', name: 'report.pdf', contentType: 'application/pdf', size: 12 });

    expect(body.parentFolderId).toBe('old-folder');
    expect(body.allowDuplicateFileNames).toBe(false);
    expect(body.autoFile).toBeUndefined();
    expect(result?.documentId).toBe('legacy-document');
  });
});
