import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { OidcSecurityService } from 'angular-auth-oidc-client';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ResumableUploadService } from './resumable-upload.service';
import { FileIconService } from './file-icon.service';

describe('ResumableUploadService recovery probes', () => {
  let service: ResumableUploadService;
  let http: HttpTestingController;
  const uploadId = 'upload-before-restart';
  const uploadUrl = 'https://uploads.example/tus/existing-upload';
  const persisted = {
    filename: 'report.pdf', fileSize: 100, parentFolderId: 'folder-1',
    metadata: { department: 'legal' }, startTime: '2026-12-15T00:00:00Z', uploadUrl
  };

  beforeEach(() => {
    TestBed.resetTestingModule();
    localStorage.setItem('tus-uploads', JSON.stringify({ [uploadId]: persisted }));
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: OidcSecurityService, useValue: { getAccessToken: () => of('test-token') } },
        { provide: FileIconService, useValue: {} }
      ]
    });
    http = TestBed.inject(HttpTestingController);
    // Construction restores the entry and issues its HEAD probe.
    service = TestBed.inject(ResumableUploadService);
  });

  afterEach(() => {
    http.verify();
    localStorage.removeItem('tus-uploads');
    TestBed.resetTestingModule();
  });

  for (const status of [0, 401, 403, 500]) {
    it(`retains the recoverable upload after a HEAD failure with status ${status}`, () => {
      const head = http.expectOne(request => request.method === 'HEAD' && request.url === uploadUrl);
      if (status === 0) {
        head.error(new ProgressEvent('error'));
      } else {
        head.flush(null, { status, statusText: 'Temporary or authorization failure' });
      }

      expect(service.getUploadProgress(uploadId)).toMatchObject({
        uploadId, filename: 'report.pdf', status: 'paused', uploadUrl, parentFolderId: 'folder-1'
      });
      expect(service.hasActiveUploads()).toBe(true);
      expect(JSON.parse(localStorage.getItem('tus-uploads')!)[uploadId]).toEqual(persisted);
    });
  }

  for (const status of [404, 410]) {
    it(`removes an upload when HEAD confirms it is unavailable with status ${status}`, () => {
      http.expectOne(request => request.method === 'HEAD' && request.url === uploadUrl)
        .flush(null, { status, statusText: 'Upload is gone' });

      expect(service.getUploadProgress(uploadId)).toBeUndefined();
      expect(service.hasActiveUploads()).toBe(false);
      expect(JSON.parse(localStorage.getItem('tus-uploads')!)[uploadId]).toBeUndefined();
    });
  }

  it('uses a successful HEAD offset to show the retained upload progress', () => {
    http.expectOne(request => request.method === 'HEAD' && request.url === uploadUrl)
      .flush(null, { headers: { 'Upload-Offset': '40' } });

    expect(service.getUploadProgress(uploadId)).toMatchObject({
      status: 'paused', uploadedBytes: 40, totalSize: 100, progress: 40
    });
    expect(JSON.parse(localStorage.getItem('tus-uploads')!)[uploadId]).toEqual(persisted);
  });
});
