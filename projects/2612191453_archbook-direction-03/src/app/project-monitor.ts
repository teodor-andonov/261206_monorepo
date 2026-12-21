export function monitorProject(
  refresh: () => Promise<unknown>,
  processRequests: (isClosed: () => boolean) => Promise<unknown>,
  report: (message: string) => void,
) {
  let closed = false;
  let task: Promise<void> | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let warning: string | undefined;

  function check() {
    if (closed || task) return;
    clearTimeout(timer);
    task = (async () => {
      try {
        await refresh();
        warning = undefined;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (warning !== message) report('Project sync · ' + message);
        warning = message;
      }
      if (!closed) await processRequests(() => closed);
    })().catch(error => {
      if (!closed) report('File requests · ' + (error instanceof Error ? error.message : String(error)));
    }).finally(() => {
      task = undefined;
      if (!closed) timer = setTimeout(check, 2000);
    });
  }

  function wake() {
    if (!document.hidden) check();
  }

  window.addEventListener('focus', wake);
  document.addEventListener('visibilitychange', wake);
  timer = setTimeout(check, 0);
  return () => {
    closed = true;
    clearTimeout(timer);
    window.removeEventListener('focus', wake);
    document.removeEventListener('visibilitychange', wake);
  };
}
