import { environment } from './environments/environment';

if (environment.archive.enabled) {
  void import('./archive-main');
} else {
  void import('./classic-main');
}
