import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { WorkflowEditorComponent } from './workflow-editor.component';
import { WorkflowService } from '../../../services/workflow.service';
import { DocumentApiService } from '../../../services/document-api.service';
import { templateSpec, validateSpec, WorkflowTemplateId } from '../../../utils/workflow-spec';

describe('Workflow editor status identity', () => {
  let editor: WorkflowEditorComponent;

  beforeEach(() => TestBed.resetTestingModule());
  afterEach(() => TestBed.resetTestingModule());

  function open(template: WorkflowTemplateId = 'approval', stored = false): WorkflowEditorComponent {
    TestBed.configureTestingModule({ providers: [
      { provide: ActivatedRoute, useValue: { snapshot: {
        paramMap: convertToParamMap({ id: stored ? 'existing-definition' : 'new' }),
        queryParamMap: convertToParamMap({ template })
      } } },
      { provide: Router, useValue: { navigate: vi.fn(() => Promise.resolve(true)) } },
      { provide: WorkflowService, useValue: { getDefinition: () => of({
        id: 'existing-definition', name: 'Existing approval', description: null, active: true, canEdit: true,
        createdBy: 'owner@example.com', triggerFolderIds: [], spec: templateSpec(template, key => key)
      }) } },
      { provide: DocumentApiService, useValue: {} },
      { provide: MatDialog, useValue: {} },
      { provide: MatSnackBar, useValue: { open: vi.fn() } },
      { provide: TranslateService, useValue: { instant: (key: string) => key } }
    ] });
    editor = TestBed.runInInjectionContext(() => new WorkflowEditorComponent());
    editor.ngOnInit();
    return editor;
  }

  it('preserves incoming transitions and a valid graph when renaming a status in a new template', () => {
    open();
    expect(validateSpec(editor.spec)).toEqual([]);
    const review = editor.states.find(s => s.key === 'pending_approval')!;
    const originalKey = review.key;
    const incoming = editor.states.flatMap(s => s.transitions).filter(t => t.to === originalKey);
    expect(incoming).toHaveLength(1);

    review.label = 'Legal department review';
    editor.onLabelChange(review);

    expect(review.key).toBe(originalKey);
    expect(incoming.every(t => t.to === review.key)).toBe(true);
    expect(validateSpec(editor.spec)).toEqual([]);
    expect(editor.dirty).toBe(true);
  });

  it('keeps internal identities stable for non-Latin display labels', () => {
    open();
    const review = editor.states.find(s => s.key === 'pending_approval')!;
    const approved = editor.states.find(s => s.key === 'approved')!;
    review.label = 'مراجعة قانونية';
    editor.onLabelChange(review);
    approved.label = 'موافق عليه';
    editor.onLabelChange(approved);

    expect(review.key).toBe('pending_approval');
    expect(approved.key).toBe('approved');
    expect(validateSpec(editor.spec)).toEqual([]);
  });

  it('preserves already stored status keys when their display labels change', () => {
    open('approval', true);
    const review = editor.states.find(s => s.key === 'pending_approval')!;
    expect(review.keyLocked).toBe(true);
    review.label = 'Renamed existing status';
    editor.onLabelChange(review);

    expect(review.key).toBe('pending_approval');
    expect(validateSpec(editor.spec)).toEqual([]);
  });

  it('keeps the parallel review approval linked when a transition display label changes', () => {
    open('parallel-review');
    const review = editor.states.find(s => s.key === 'in_review')!;
    const approval = review.transitions.find(t => t.key === review.approveTransition)!;
    approval.label = 'Approve this proposal';
    editor.onTransitionLabelChange(review, approval);

    expect(review.approveTransition).toBe(approval.key);
    expect(editor.spec.states.find(s => s.key === review.key)?.review?.approveTransition).toBe(approval.key);
    expect(validateSpec(editor.spec)).toEqual([]);
  });
});
