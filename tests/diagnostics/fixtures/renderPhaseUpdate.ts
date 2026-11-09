import { createElement, useState } from 'react';
import { createRoot } from 'react-dom/client';

function ProbeRenderWarningApp() {
  const [count, setCount] = useState(0);
  function requestProbeParentUpdate() {
    setCount(1);
  }
  return createElement(ProbeRenderWarningPreview, { count, requestProbeParentUpdate });
}

function ProbeRenderWarningPreview({ count, requestProbeParentUpdate }: { count: number; requestProbeParentUpdate: () => void }) {
  // Deliberate cross-component update for the diagnostic test. React reports it
  // during this render and the next render settles at one.
  if (count === 0) requestProbeParentUpdate();
  return createElement('div', { 'data-controlled-render-warning': '' }, count);
}

export function mountRenderPhaseUpdate(container: HTMLElement): void {
  createRoot(container).render(createElement(ProbeRenderWarningApp));
}
