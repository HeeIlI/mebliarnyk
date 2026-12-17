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
    const data = (e as MessageEvent<unknown>).data;
    let id: string | undefined;
    if (data !== 'close') {
      if (
        !data ||
        typeof data !== 'object' ||
        !('type' in data) ||
        data.type !== 'close' ||
        !('id' in data) ||
        typeof data.id !== 'string'
      )
        return;
      id = data.id;
    }
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
    void flush().then(
      (saved) => bridge?.postMessage({ type: 'close', id, saved }),
      () => bridge?.postMessage({ type: 'close', id, saved: false }),
    );
  };
  bridge?.addEventListener('message', listener);
  return () => bridge?.removeEventListener('message', listener);
}

export function desktopMessage(message: object) {
  bridge?.postMessage(message);
}

export function onDesktopMessage(receive: (data: unknown) => void) {
  if (!bridge) return;
  const listener = (event: Event) => receive((event as MessageEvent<unknown>).data);
  bridge.addEventListener('message', listener);
  return () => bridge.removeEventListener('message', listener);
}
