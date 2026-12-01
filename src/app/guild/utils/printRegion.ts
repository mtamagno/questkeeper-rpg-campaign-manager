/** Print one reviewed region without the surrounding application chrome. */
export function printRegion(document: Document, region: HTMLElement): void {
  const view = document.defaultView;
  if (!view || document.body.classList.contains('questkeeper-print-region')) return;

  const body = document.body;
  const printRoot = region.cloneNode(true) as HTMLElement;
  printRoot.classList.add('questkeeper-print-root');
  body.append(printRoot);
  body.classList.add('questkeeper-print-region');
  const cleanup = (): void => {
    view.removeEventListener('afterprint', cleanup);
    if (!printRoot.isConnected) return;
    body.classList.remove('questkeeper-print-region');
    printRoot.remove();
  };
  view.addEventListener('afterprint', cleanup, { once: true });
  view.print();
  view.setTimeout(cleanup, 30_000);
}
