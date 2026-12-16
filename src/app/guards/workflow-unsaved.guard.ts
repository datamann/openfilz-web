import { CanDeactivateFn } from '@angular/router';
import type { WorkflowEditorComponent } from '../pages/workflows/designer/workflow-editor.component';

export const workflowUnsavedGuard: CanDeactivateFn<WorkflowEditorComponent> = component => component.canDeactivate();
