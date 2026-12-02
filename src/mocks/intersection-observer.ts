import {vi} from 'vitest';

export class MockIntersectionObserver implements IntersectionObserver {
  static instances: MockIntersectionObserver[] = [];
  readonly root = null;
  readonly rootMargin = '0px';
  readonly thresholds = [0];
  readonly scrollMargin = '0px';
  readonly delay = 0;
  readonly trackVisibility = false;
  readonly observe = vi.fn<(target: Element) => void>();
  readonly disconnect = vi.fn();
  readonly unobserve = vi.fn();
  readonly takeRecords = vi.fn(() => []);
  private callback: IntersectionObserverCallback;
  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback;
    MockIntersectionObserver.instances.push(this);
  }

  intersect(isIntersecting = true) {
    const target = this.observe.mock.calls[0]?.[0];
    if (target instanceof Element) {
      const bounds = target.getBoundingClientRect();
      this.callback([{target, isIntersecting, intersectionRatio: Number(isIntersecting), boundingClientRect: bounds, intersectionRect: bounds, rootBounds: null, time: 0}], this);
    }
  }
}

export function installIntersectionObserver() {
  MockIntersectionObserver.instances = [];
  vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);
}
