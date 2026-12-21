export function installSplitters(workspace) {
  const constraints = {
    explorer: { size: 194, min: 140, limit: () => Math.min(400, workspace.clientWidth - 500), axis: 'clientX', sign: 1 },
    inspector: { size: 300, min: 215, limit: () => Math.min(520, workspace.clientWidth - 430), axis: 'clientX', sign: -1 },
    table: { size: 210, min: 120, limit: () => workspace.clientHeight - 225, axis: 'clientY', sign: -1 },
  };
  for (const splitter of workspace.querySelectorAll('[data-splitter]')) {
    const key = splitter.dataset.splitter;
    const { min, limit, axis, sign } = constraints[key];
    let size = constraints[key].size;
    function resize(next) {
      const max = Math.max(min, limit());
      size = Math.max(min, Math.min(max, next));
      workspace.style.setProperty('--' + key + '-size', size + 'px');
      splitter.setAttribute('aria-valuemin', min);
      splitter.setAttribute('aria-valuemax', max);
      splitter.setAttribute('aria-valuenow', size);
    }
    function actualSize() { return key === 'table' ? document.getElementById(key).clientHeight : document.getElementById(key).clientWidth; }
    let start;
    splitter.onpointerdown = event => {
      if (event.button !== 0) return;
      start = [event[axis], actualSize()];
      splitter.focus();
      splitter.setPointerCapture(event.pointerId);
    };
    splitter.onpointermove = event => {
      if (start) resize(start[1] + sign * (event[axis] - start[0]));
    };
    splitter.onlostpointercapture = () => { start = undefined; };
    splitter.onkeydown = event => {
      const shift = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[event.key];
      if (!shift && !['Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      resize(shift ? actualSize() + sign * shift * 12 : event.key === 'Home' ? min : limit());
    };
    new ResizeObserver(() => resize(size)).observe(workspace);
    resize(size);
  }
}
