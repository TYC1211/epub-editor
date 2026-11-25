export function revealInScrollContainer(container: HTMLElement, item: HTMLElement) {
  const viewportTop = container.getBoundingClientRect().top + container.clientTop;
  const viewportBottom = viewportTop + container.clientHeight;
  const bounds = item.getBoundingClientRect();
  // Change only this container's scroll position, leaving its ancestors alone.
  if (bounds.top < viewportTop || bounds.height > container.clientHeight) container.scrollTop += bounds.top - viewportTop;
  else if (bounds.bottom > viewportBottom) container.scrollTop += bounds.bottom - viewportBottom;
}
