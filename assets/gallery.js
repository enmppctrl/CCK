(() => {
  const dialog = document.querySelector('#image-viewer');
  if (!dialog || typeof dialog.showModal !== 'function') return;

  const viewport = dialog.querySelector('.viewer-viewport');
  const stage = dialog.querySelector('.viewer-stage');
  const image = stage.querySelector('img');
  const title = dialog.querySelector('.viewer-title');
  const fitButton = dialog.querySelector('[data-action="fit"]');
  const outButton = dialog.querySelector('[data-action="out"]');
  const inButton = dialog.querySelector('[data-action="in"]');
  const closeButton = dialog.querySelector('[data-action="close"]');
  let zoom = 1;
  let fitScale = 1;
  let opener = null;
  let drag = null;
  let pinch = null;
  let touchPan = null;
  let lastTap = null;
  const maxZoom = 6;

  function render() {
    if (!image.naturalWidth || !dialog.open) return;
    const width = Math.round(image.naturalWidth * fitScale * zoom);
    const height = Math.round(image.naturalHeight * fitScale * zoom);
    image.style.width = width + 'px';
    image.style.height = height + 'px';
    stage.style.width = 'max(100%, ' + width + 'px)';
    stage.style.height = 'max(100%, ' + height + 'px)';
    fitButton.textContent = Math.round(zoom * 100) + '%';
    outButton.disabled = zoom <= 1;
    inButton.disabled = zoom >= maxZoom;
    viewport.classList.toggle('can-pan', zoom > 1);
  }

  function fit() {
    if (!image.naturalWidth) return;
    fitScale = Math.min(1, viewport.offsetWidth / image.naturalWidth,
      viewport.offsetHeight / image.naturalHeight);
    zoom = 1;
    render();
    viewport.scrollLeft = 0;
    viewport.scrollTop = 0;
  }

  function imagePoint(point) {
    const rect = image.getBoundingClientRect();
    return {
      x: rect.width ? Math.max(0, Math.min(1, (point.x - rect.left) / rect.width)) : .5,
      y: rect.height ? Math.max(0, Math.min(1, (point.y - rect.top) / rect.height)) : .5
    };
  }

  function setZoom(value, point, anchor) {
    const view = viewport.getBoundingClientRect();
    const position = point || { x: view.left + view.width / 2, y: view.top + view.height / 2 };
    const reference = anchor || imagePoint(position);
    zoom = Math.max(1, Math.min(maxZoom, value));
    render();
    const after = image.getBoundingClientRect();
    viewport.scrollLeft += after.left + reference.x * after.width - position.x;
    viewport.scrollTop += after.top + reference.y * after.height - position.y;
  }

  document.querySelectorAll('.image-link').forEach(link => {
    const thumb = link.querySelector('img');
    link.setAttribute('aria-label', 'Открыть изображение: ' + thumb.alt);
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      opener = link;
      image.alt = thumb.alt;
      title.textContent = link.closest('figure')?.querySelector('figcaption')?.textContent || thumb.alt;
      image.style.width = '';
      image.style.height = '';
      stage.style.width = '';
      stage.style.height = '';
      image.onload = fit;
      dialog.showModal();
      image.src = link.href;
      if (image.complete && image.naturalWidth) fit();
      closeButton.focus();
    });
  });

  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
    const action = event.target.closest('button')?.dataset.action;
    if (action === 'in') setZoom(zoom * 1.5);
    if (action === 'out') setZoom(zoom / 1.5);
    if (action === 'fit') fit();
    if (action === 'close') dialog.close();
  });
  dialog.addEventListener('close', () => {
    drag = null;
    pinch = null;
    touchPan = null;
    lastTap = null;
    viewport.classList.remove('dragging');
    opener?.focus();
  });
  dialog.addEventListener('keydown', event => {
    if (event.key === '+' || event.key === '=') { event.preventDefault(); setZoom(zoom * 1.5); }
    if (event.key === '-') { event.preventDefault(); setZoom(zoom / 1.5); }
    if (event.key === '0') { event.preventDefault(); fit(); }
  });
  viewport.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'mouse' || event.button !== 0 || zoom <= 1) return;
    drag = { x: event.clientX, y: event.clientY, left: viewport.scrollLeft, top: viewport.scrollTop };
    viewport.setPointerCapture(event.pointerId);
    viewport.classList.add('dragging');
    event.preventDefault();
  });
  viewport.addEventListener('pointermove', event => {
    if (!drag) return;
    viewport.scrollLeft = drag.left - (event.clientX - drag.x);
    viewport.scrollTop = drag.top - (event.clientY - drag.y);
  });
  function endDrag() {
    drag = null;
    viewport.classList.remove('dragging');
  }
  viewport.addEventListener('pointerup', endDrag);
  viewport.addEventListener('pointercancel', endDrag);
  viewport.addEventListener('lostpointercapture', endDrag);

  function touchInfo(touches) {
    const a = touches[0], b = touches[1];
    return {
      distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
      point: { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 }
    };
  }
  viewport.addEventListener('touchstart', event => {
    if (event.touches.length === 2) {
      const info = touchInfo(event.touches);
      pinch = { distance: info.distance, zoom, anchor: imagePoint(info.point) };
      touchPan = null;
      lastTap = null;
    } else if (event.touches.length === 1 && !pinch) {
      const touch = event.touches[0];
      touchPan = {
        x: touch.clientX, y: touch.clientY,
        left: viewport.scrollLeft, top: viewport.scrollTop,
        time: performance.now(), moved: false
      };
    }
  }, { passive: true });
  viewport.addEventListener('touchmove', event => {
    event.preventDefault();
    if (pinch && event.touches.length === 2) {
      const info = touchInfo(event.touches);
      if (pinch.distance) setZoom(pinch.zoom * info.distance / pinch.distance, info.point, pinch.anchor);
    } else if (touchPan && event.touches.length === 1) {
      const touch = event.touches[0];
      const dx = touch.clientX - touchPan.x;
      const dy = touch.clientY - touchPan.y;
      if (Math.hypot(dx, dy) > 10) touchPan.moved = true;
      if (zoom > 1) {
        viewport.scrollLeft = touchPan.left - dx;
        viewport.scrollTop = touchPan.top - dy;
      }
    }
  }, { passive: false });
  viewport.addEventListener('touchend', event => {
    if (pinch) {
      pinch = null;
      touchPan = null;
      if (event.touches.length === 1) {
        const touch = event.touches[0];
        touchPan = {
          x: touch.clientX, y: touch.clientY,
          left: viewport.scrollLeft, top: viewport.scrollTop, moved: true
        };
      }
      return;
    }
    if (touchPan && event.touches.length === 0 && !touchPan.moved &&
        performance.now() - touchPan.time < 300) {
      const point = { x: touchPan.x, y: touchPan.y };
      const now = performance.now();
      if (lastTap && now - lastTap.time < 320 &&
          Math.hypot(point.x - lastTap.x, point.y - lastTap.y) < 30) {
        setZoom(zoom > 1 ? 1 : 2.5, point);
        lastTap = null;
        if (event.cancelable) event.preventDefault();
      } else {
        lastTap = { ...point, time: now };
      }
    }
    touchPan = null;
  }, { passive: false });
  viewport.addEventListener('touchcancel', () => {
    pinch = null;
    touchPan = null;
    lastTap = null;
  });
  window.addEventListener('resize', () => { if (dialog.open) fit(); });

})();
