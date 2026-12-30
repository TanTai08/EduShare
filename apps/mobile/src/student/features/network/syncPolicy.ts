// Điều chỉnh chu kỳ làm mới dữ liệu và gộp các yêu cầu đồng bộ.
export function pollingDelay(connected: boolean, channel: 'chat' | 'deals' | 'summary') {
  if (connected) return 30_000;
  return channel === 'chat' ? 3000 : channel === 'deals' ? 4000 : 5000;
}

// One request at a time per channel. A burst during a request needs only one follow-up.
export function coalesce(refresh: () => Promise<void>) {
  let running = false;
  let queued = false;
  return async () => {
    if (running) {
      queued = true;
      return;
    }
    running = true;
    try {
      do {
        queued = false;
        await refresh();
      } while (queued);
    } finally {
      running = false;
    }
  };
}
