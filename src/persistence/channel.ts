export function watchTabs(getId: () => string, onConflict: () => void) {
  let id = getId();
  let channel: BroadcastChannel;
  try {
    channel = new window.BroadcastChannel('mebliarnyk');
  } catch {
    return;
  }
  const hello = () => channel.postMessage({ hello: id });
  channel.onmessage = ({ data }: MessageEvent<unknown>) => {
    if (!data || typeof data !== 'object') return;
    if ('hello' in data && data.hello === id) channel.postMessage({ open: id });
    if ('open' in data && data.open === id) onConflict();
  };
  hello();
  return {
    update() {
      if (getId() !== id) {
        id = getId();
        hello();
      }
    },
    dispose() {
      channel.close();
    },
  };
}
