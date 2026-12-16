import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { firstValueFrom, isObservable, Observable, of, Subject } from 'rxjs';
import { WorkflowEditorComponent } from './workflow-editor.component';
import { WorkflowService } from '../../../services/workflow.service';
import { DocumentApiService } from '../../../services/document-api.service';
import { routes } from '../../../app.routes';
import { UnsavedChangesResult } from '../../../dialogs/unsaved-changes-dialog/unsaved-changes-dialog.component';

vi.mock('pdfjs-dist', () => ({ version: '4.10.38', GlobalWorkerOptions: { workerSrc: '' } }));

type GuardedEditor = WorkflowEditorComponent & {
  canDeactivate(): boolean | Observable<boolean> | Promise<boolean>;
  onBeforeUnload(event: BeforeUnloadEvent): void;
};

async function decision(result: boolean | Observable<boolean> | Promise<boolean>): Promise<boolean> {
  return isObservable(result) ? firstValueFrom(result) : result;
}

describe('Workflow editor unsaved changes', () => {
  let editor: GuardedEditor;
  let dialogResult: UnsavedChangesResult | undefined;
  let saved: Subject<{ id: string; name: string }>;
  let open: ReturnType<typeof vi.fn>;
  let create: ReturnType<typeof vi.fn>;
  let navigate: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    TestBed.resetTestingModule();
    dialogResult = undefined;
    saved = new Subject();
    open = vi.fn(() => ({ afterClosed: () => of(dialogResult) }));
    create = vi.fn(() => saved);
    navigate = vi.fn(() => Promise.resolve(true));
    TestBed.configureTestingModule({ providers: [
      { provide: ActivatedRoute, useValue: { snapshot: {
        paramMap: convertToParamMap({ id: 'new' }), queryParamMap: convertToParamMap({ template: 'approval' })
      } } },
      { provide: Router, useValue: { navigate } },
      { provide: WorkflowService, useValue: { createDefinition: create } },
      { provide: DocumentApiService, useValue: {} },
      { provide: MatDialog, useValue: { open } },
      { provide: MatSnackBar, useValue: { open: vi.fn() } },
      { provide: TranslateService, useValue: { instant: (key: string) => key } }
    ] });
    editor = TestBed.runInInjectionContext(() => new WorkflowEditorComponent()) as GuardedEditor;
    editor.ngOnInit();
    editor.name = 'Approval workflow';
  });

  afterEach(() => TestBed.resetTestingModule());

  it('connects the editor route to the unsaved changes decision', async () => {
    const route = routes.find(r => r.path === 'workflows/definitions/:id');
    expect(route?.canDeactivate?.length).toBeGreaterThan(0);
    editor.dirty = true;
    const guard = route!.canDeactivate![0] as (component: GuardedEditor) => ReturnType<GuardedEditor['canDeactivate']>;
    expect(await decision(TestBed.runInInjectionContext(() => guard(editor)))).toBe(false);
  });

  it('allows leaving a clean editor without a dialog', async () => {
    expect(await decision(editor.canDeactivate())).toBe(true);
    expect(open).not.toHaveBeenCalled();
  });

  it('does not block leaving a read-only definition', async () => {
    editor.canEdit = false;
    editor.dirty = true;
    expect(await decision(editor.canDeactivate())).toBe(true);
    expect(open).not.toHaveBeenCalled();
  });

  it('keeps the draft when the confirmation is dismissed', async () => {
    editor.dirty = true;
    expect(await decision(editor.canDeactivate())).toBe(false);
    expect(editor.dirty).toBe(true);
    expect(create).not.toHaveBeenCalled();
  });

  it('allows an explicit discard without saving', async () => {
    editor.dirty = true;
    dialogResult = 'discard';
    expect(await decision(editor.canDeactivate())).toBe(true);
    expect(create).not.toHaveBeenCalled();
  });

  it('waits for a successful save before allowing the requested navigation', async () => {
    editor.dirty = true;
    dialogResult = 'save';
    expect(editor.canSave).toBe(true);
    const pending = decision(editor.canDeactivate());
    expect(create).toHaveBeenCalledOnce();
    expect(editor.dirty).toBe(true);
    saved.next({ id: 'saved-workflow', name: editor.name });
    saved.complete();
    expect(await pending).toBe(true);
    expect(editor.dirty).toBe(false);
    // The router must finish the user's requested navigation, not be redirected to the designer list.
    expect(navigate).not.toHaveBeenCalled();
  });

  it('retains the draft and prevents navigation when save fails', async () => {
    editor.dirty = true;
    dialogResult = 'save';
    const pending = decision(editor.canDeactivate());
    saved.error({ status: 500 });
    expect(await pending).toBe(false);
    expect(editor.dirty).toBe(true);
    expect(editor.saving).toBe(false);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('does not discard an invalid draft when the user chooses save', async () => {
    editor.dirty = true;
    editor.name = '';
    dialogResult = 'save';
    expect(await decision(editor.canDeactivate())).toBe(false);
    expect(editor.dirty).toBe(true);
    expect(create).not.toHaveBeenCalled();
  });

  it('requests the browser unload confirmation only for an editable dirty draft', () => {
    const event = () => new Event('beforeunload', { cancelable: true }) as BeforeUnloadEvent;
    let attempt = event();
    editor.onBeforeUnload(attempt);
    expect(attempt.defaultPrevented).toBe(false);
    editor.dirty = true;
    attempt = event();
    editor.onBeforeUnload(attempt);
    expect(attempt.defaultPrevented).toBe(true);
    editor.canEdit = false;
    attempt = event();
    editor.onBeforeUnload(attempt);
    expect(attempt.defaultPrevented).toBe(false);
  });
});
