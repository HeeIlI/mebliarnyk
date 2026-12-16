type Bridge = EventTarget & { postMessage: (message: object) => void };
const bridge = (globalThis.window as Window & { chrome?: { webview?: Bridge } })?.chrome?.webview;
export function desktopExport(file: { name: string; text: string }) {
  if (!bridge) return;
  return new Promise<boolean>((resolve) => {
    const id = crypto.randomUUID();
    const receive = (event: Event) => {
      const data: unknown = (event as MessageEvent<unknown>).data;
      if (data && typeof data === 'object' && 'id' in data && data.id === id) {
        bridge.removeEventListener('message', receive);
        resolve('saved' in data && data.saved === true);
      }
    };
    bridge.addEventListener('message', receive);
    bridge.postMessage({ type: 'export', id, ...file });
  });
}
export function onDesktopClose(flush: () => Promise<boolean>) {
  const listener = (e: Event) => {
    if ((e as MessageEvent<unknown>).data !== 'close') return;
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
    void flush().then(
      (saved) => bridge?.postMessage({ type: 'close', saved }),
      () => bridge?.postMessage({ type: 'close', saved: false }),
    );
  };
  bridge?.addEventListener('message', listener);
  return () => bridge?.removeEventListener('message', listener);
}
