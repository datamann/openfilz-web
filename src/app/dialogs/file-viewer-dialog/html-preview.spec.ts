import { readFileSync } from 'node:fs';
import { parseTemplate, TmplAstElement } from '@angular/compiler';

describe('uploaded HTML preview boundary', () => {
  it('renders uploaded HTML in an opaque sandbox with scripts disabled', () => {
    const template = readFileSync('src/app/dialogs/file-viewer-dialog/file-viewer-dialog.component.html', 'utf8');
    const parsed = parseTemplate(template, 'file-viewer-dialog.component.html');
    const elements: TmplAstElement[] = [];
    const visit = (nodes: readonly any[]) => {
      for (const node of nodes) {
        if (node instanceof TmplAstElement) elements.push(node);
        if (node.children) visit(node.children);
        if (node.branches) visit(node.branches);
      }
    };
    visit(parsed.nodes);
    const frame = elements.find(el => el.name === 'iframe' && el.inputs.some(input => input.name === 'srcdoc'))!;
    expect(frame).toBeDefined();
    const sandbox = frame.attributes.find(attr => attr.name === 'sandbox');
    expect(sandbox).toBeDefined();
    expect(sandbox!.value).toBe('');
    expect(frame.inputs.some(input => input.name === 'title') || frame.attributes.some(attr => attr.name === 'title' && attr.value)).toBe(true);
  });
});
