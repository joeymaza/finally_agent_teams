import "@testing-library/jest-dom/vitest";

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}

if (typeof window !== "undefined" && !("ResizeObserver" in window)) {
  // recharts and lightweight-charts both rely on ResizeObserver in jsdom.
  Object.defineProperty(window, "ResizeObserver", {
    writable: true,
    configurable: true,
    value: ResizeObserverMock,
  });
}

if (typeof window !== "undefined" && !("EventSource" in window)) {
  class EventSourceMock {
    onopen: ((ev: Event) => void) | null = null;
    onmessage: ((ev: MessageEvent) => void) | null = null;
    onerror: ((ev: Event) => void) | null = null;
    close() {}
  }
  Object.defineProperty(window, "EventSource", {
    writable: true,
    configurable: true,
    value: EventSourceMock,
  });
}
