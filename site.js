'use strict';

function enableProjectFilters() {
  const projects = document.querySelector('#projects');
  if (!projects) return;

  const filters = projects.querySelectorAll('[data-filter]');
  const entries = projects.querySelectorAll('[data-category]');
  const groups = projects.querySelectorAll('.features, .archive');
  const status = document.querySelector('#filter-status');
  for (const filter of filters) {
    filter.addEventListener('click', () => {
      for (const button of filters) {
        button.setAttribute('aria-pressed', String(button === filter));
      }
      let count = 0;
      for (const entry of entries) {
        entry.hidden = filter.dataset.filter !== 'all' && entry.dataset.category !== filter.dataset.filter;
        if (!entry.hidden) count++;
      }
      for (const group of groups) group.hidden = !group.querySelector('[data-category]:not([hidden])');
      status.textContent = filter.textContent + '，共 ' + count + ' 项。';
    });
  }
}

function enableImageViewer() {
  const dialog = document.querySelector('#viewer');
  if (!dialog || typeof dialog.showModal !== 'function') return;

  const links = Array.from(document.querySelectorAll('a[data-zoom]'));
  const close = dialog.querySelector('[data-close]');
  const previous = dialog.querySelector('[data-prev]');
  const next = dialog.querySelector('[data-next]');
  const image = dialog.querySelector('#viewer-image');
  const title = dialog.querySelector('#viewer-title');
  const count = dialog.querySelector('#viewer-count');
  let group = [];
  let position = 0;
  let origin = null;

  function show(offset) {
    position = (position + offset + group.length) % group.length;
    const link = group[position];
    image.alt = link.dataset.caption;
    image.src = link.href;
    title.textContent = link.dataset.caption;
    count.textContent = (position + 1) + ' / ' + group.length;
    previous.hidden = next.hidden = group.length < 2;
  }
  for (const link of links) {
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      origin = link;
      group = links.filter(item => item.dataset.zoom === link.dataset.zoom);
      position = group.indexOf(link);
      show(0);
      dialog.showModal();
      close.focus();
    });
  }
  previous.addEventListener('click', () => show(-1));
  next.addEventListener('click', () => show(1));
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
  dialog.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      show(event.key === 'ArrowLeft' ? -1 : 1);
    }
  });
  dialog.addEventListener('close', () => {
    image.removeAttribute('src');
    if (origin) origin.focus({preventScroll: true});
  });
}

const conditions = {
  tracking: ['TRACKING', '持续收到新观测，控制端在两个观测点之间继续更新。'],
  coast: ['COASTING', '短时缺少视觉观测，控制端沿用预测状态，等待下一帧。'],
  stop: ['FAILSAFE', '观测持续中断，系统进入保护状态。控制任务继续按节拍运行。'],
  recover: ['TRACKING', '新观测重新到达，控制端恢复跟踪。']
};

function drawTiming(canvas, mode) {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const scale = Math.min(window.devicePixelRatio || 1, 3);
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  ctx.scale(scale, scale);

  // The full diagram spans 300 ms. Each pulse marks a scheduled event.
  const duration = 300;
  const left = 5;
  const right = width - 3;
  const x = ms => left + ms / duration * (right - left);
  const gapStart = mode === 'stop' ? 84 : mode === 'recover' ? 88 : 181;
  const gapEnd = mode === 'recover' ? 214 : duration;
  const missing = ms => mode !== 'tracking' && ms >= gapStart && ms < gapEnd;
  if (mode !== 'tracking') {
    ctx.fillStyle = mode === 'stop' ? 'rgba(235,145,104,.16)' : 'rgba(231,197,135,.12)';
    ctx.fillRect(x(gapStart), 0, x(gapEnd) - x(gapStart), height);
    ctx.setLineDash([3, 4]);
    ctx.strokeStyle = '#bda889';
    ctx.beginPath();
    ctx.moveTo(x(gapStart), 0);
    ctx.lineTo(x(gapStart), height);
    if (mode === 'recover') {
      ctx.moveTo(x(gapEnd), 0);
      ctx.lineTo(x(gapEnd), height);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }
  function pulseTrain(rate, baseline, amplitude, color, isObservation) {
    const step = 1000 / rate;
    const pulseWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(left, baseline);
    for (let ms = step * .18; ms + pulseWidth < duration; ms += step) {
      if (isObservation && missing(ms)) continue;
      ctx.lineTo(x(ms), baseline);
      ctx.lineTo(x(ms), baseline - amplitude);
      ctx.lineTo(x(ms + pulseWidth), baseline - amplitude);
      ctx.lineTo(x(ms + pulseWidth), baseline);
    }
    ctx.lineTo(right, baseline);
    ctx.lineWidth = width < 420 ? 1.5 : 2;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  pulseTrain(30, height * .39, height * .21, '#a2dfba', true);
  pulseTrain(100, height * .83, height * .22, '#f2b575', false);
}

function enableTiming() {
  const cleanup = [];
  for (const canvas of document.querySelectorAll('.scope')) {
    let mode = 'tracking';
    const panel = canvas.closest('[data-mode-panel]');
    if (panel) {
      const buttons = panel.querySelectorAll('[data-mode]');
      const result = panel.querySelector('.mode-result');
      for (const button of buttons) {
        button.addEventListener('click', () => {
          mode = button.dataset.mode;
          for (const item of buttons) item.setAttribute('aria-pressed', String(item === button));
          const [state, caption] = conditions[mode];
          result.querySelector('strong').textContent = state;
          result.querySelector('span').textContent = caption;
          canvas.closest('[role="img"]').setAttribute('aria-label', '时序示意。' + caption);
          drawTiming(canvas, mode);
        });
      }
    }
    const redraw = () => drawTiming(canvas, mode);
    redraw();
    if ('ResizeObserver' in window) {
      const observer = new ResizeObserver(redraw);
      observer.observe(canvas);
      cleanup.push(() => observer.disconnect());
    } else {
      window.addEventListener('resize', redraw);
      cleanup.push(() => window.removeEventListener('resize', redraw));
    }
  }
  return () => cleanup.forEach(remove => remove());
}

function initializePage() {
  enableProjectFilters();
  enableImageViewer();
  return enableTiming();
}

if (!document.querySelector('#portfolio-page')) initializePage();
