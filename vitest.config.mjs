// Unit specs: `npm test`
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

// Components use templateUrl / styleUrls, which only the Angular builder resolves.
// Inline the template and drop the styles so TestBed can compile them.
const inlineTemplates = {
  name: 'inline-angular-templates',
  enforce: 'pre',
  transform(code, id) {
    if (!id.endsWith('.component.ts') || !code.includes('templateUrl')) return null;
    return code
      .replace(/templateUrl:\s*['"](.+?)['"]/, (_, url) =>
        'template: ' + JSON.stringify(readFileSync(resolve(dirname(id), url), 'utf8')))
      .replace(/styleUrls?:\s*(\[[^\]]*\]|['"][^'"]*['"])/, 'styles: []');
  }
};

export default {
  plugins: [inlineTemplates],
  test: {
    globals: true,
    environment: 'jsdom',
    include: ['src/**/*.spec.ts'],
    setupFiles: ['src/test-setup.ts']
  }
};
