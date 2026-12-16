import { ElementRef, NgZone } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatTabGroup } from '@angular/material/tabs';
import { SwipeTabsDirective } from './swipe-tabs.directive';

describe('Material tab animation duration compatibility', () => {
  it.each([
    [250, 250], ['300ms', 300], ['0.4s', 400],
    [{ body: 200, header: 100 }, 200],
    [{ body: '0.3s', header: '100ms' }, 300],
    ['invalid', 500]
  ])('uses the body duration for %j', (duration, expected) => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [
      { provide: ElementRef, useValue: new ElementRef(document.createElement('div')) },
      { provide: MatTabGroup, useValue: { animationDuration: duration } },
      { provide: NgZone, useValue: {} }
    ] });
    const directive = TestBed.runInInjectionContext(() => new SwipeTabsDirective());
    expect((directive as any).animationDuration()).toBe(expected);
  });
});
