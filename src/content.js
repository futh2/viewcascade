(async function launchViewCascade() {
  'use strict';

  const existing = document.getElementById('viewcascade-root');
  if (existing) {
    existing.focus();
    return;
  }

  const Core = globalThis.ViewCascadeCore;
  if (!Core) return;

  const language = chrome.i18n.getUILanguage().toLowerCase().startsWith('ar') ? 'ar' : 'en';
  const copy = {
    en: {
      title: 'ViewCascade', subtitle: '10-size responsive overview', close: 'Close ViewCascade',
      presets: 'Preview preset', add: 'Add preview', width: 'Width', height: 'Height', custom: 'Add custom',
      manage: 'Manage sizes', closePanel: 'Close size panel', overview: '10 live sizes', approximate: 'Device names represent approximate CSS viewports, not hardware emulation.',
      boardShot: 'Capture board', compatibility: 'Compatibility mode', compatibilityHint: 'Temporarily relaxes frame headers for this tab and host only.',
      record: 'Record tab', stop: 'Stop recording', recordFormat: 'Recording format', theme: 'Appearance', system: 'System', light: 'Light', dark: 'Dark',
      rawWebm: 'WebM · standard', muxedWebm: 'WebM · WebCodecs', muxedMp4: 'MP4 · WebCodecs', formatHint: 'Standard WebM is the safest default. WebCodecs formats use the bundled MIT-licensed muxers locally.',
      breakpoints: 'CSS breakpoint map', noBreakpoints: 'No readable width breakpoints were found.', partialBreakpoints: 'Some cross-origin stylesheets could not be inspected.',
      rotate: 'Rotate', capture: 'Capture preview', remove: 'Remove preview', viewport: 'viewport', moveEarlier: 'Move preview earlier', moveLater: 'Move preview later', drag: 'Drag to reorder; arrow keys also move this preview',
      ready: 'Ten-size overview ready.', max: 'You can show up to ten previews.', min: 'Keep at least one preview open.', moved: 'Preview order updated.',
      captureDone: 'PNG downloaded.', captureFailed: 'Capture failed.', modeOn: 'Compatibility mode enabled; previews reloaded.', modeOff: 'Compatibility mode disabled.',
      recording: 'Recording started.', recordingStopped: 'Recording downloaded.', error: 'Something went wrong.',
      addBreakpoint: 'Add preview at {width}px', sync: 'Sync scroll',
    },
    ar: {
      title: 'ViewCascade', subtitle: 'نظرة متجاوبة عبر 10 مقاسات', close: 'إغلاق ViewCascade',
      presets: 'مقاس جاهز', add: 'إضافة معاينة', width: 'العرض', height: 'الارتفاع', custom: 'إضافة مخصص',
      manage: 'إدارة المقاسات', closePanel: 'إغلاق لوحة المقاسات', overview: '10 مقاسات مباشرة', approximate: 'أسماء الأجهزة تمثل مقاسات CSS تقريبية وليست محاكاة للعتاد.',
      boardShot: 'التقاط اللوحة', compatibility: 'وضع التوافق', compatibilityHint: 'يخفف ترويسات الإطارات مؤقتًا لهذا التبويب والمضيف فقط.',
      record: 'تسجيل التبويب', stop: 'إيقاف التسجيل', recordFormat: 'صيغة التسجيل', theme: 'المظهر', system: 'النظام', light: 'فاتح', dark: 'داكن',
      rawWebm: 'WebM · قياسي', muxedWebm: 'WebM · WebCodecs', muxedMp4: 'MP4 · WebCodecs', formatHint: 'صيغة WebM القياسية هي الخيار الأكثر أمانًا. صيغ WebCodecs تستخدم مكتبات MIT المرفقة محليًا.',
      breakpoints: 'خريطة نقاط توقف CSS', noBreakpoints: 'لم يتم العثور على نقاط عرض قابلة للقراءة.', partialBreakpoints: 'تعذر فحص بعض ملفات الأنماط من مصادر أخرى.',
      rotate: 'تدوير', capture: 'التقاط المعاينة', remove: 'إزالة المعاينة', viewport: 'نافذة', moveEarlier: 'نقل المعاينة للخلف', moveLater: 'نقل المعاينة للأمام', drag: 'اسحب لإعادة الترتيب، أو استخدم مفاتيح الأسهم',
      ready: 'نظرة المقاسات العشرة جاهزة.', max: 'يمكن عرض عشر معاينات كحد أقصى.', min: 'يجب إبقاء معاينة واحدة على الأقل.', moved: 'تم تحديث ترتيب المعاينات.',
      captureDone: 'تم تنزيل صورة PNG.', captureFailed: 'تعذر التقاط الصورة.', modeOn: 'تم تشغيل وضع التوافق وإعادة تحميل المعاينات.', modeOff: 'تم إيقاف وضع التوافق.',
      recording: 'بدأ التسجيل.', recordingStopped: 'تم تنزيل التسجيل.', error: 'حدث خطأ غير متوقع.',
      addBreakpoint: 'إضافة معاينة بعرض {width} بكسل', sync: 'مزامنة التمرير',
    },
  }[language];

  const host = document.createElement('section');
  host.id = 'viewcascade-root';
  host.tabIndex = -1;
  host.setAttribute('aria-label', copy.subtitle);
  host.setAttribute('dir', language === 'ar' ? 'rtl' : 'ltr');
  const previousRootOverflow = document.documentElement.style.overflow;
  const previousBodyOverflow = document.body?.style.overflow || '';
  document.documentElement.style.overflow = 'hidden';
  if (document.body) document.body.style.overflow = 'hidden';
  document.documentElement.append(host);
  const shadow = host.attachShadow({ mode: 'open' });
  const cssText = await fetch(chrome.runtime.getURL('src/workspace.css')).then((response) => response.text());
  const style = document.createElement('style');
  style.textContent = cssText;
  shadow.append(style);

  const state = {
    devices: Core.PRESETS.map((device, index) => ({ ...device, key: `${device.id}-${index}` })),
    compatibility: false,
    recording: false,
    recordingFormat: 'raw-webm',
    syncScroll: true,
    syncing: false,
    partialBreakpoints: false,
    breakpoints: [],
    observers: [],
    draggedKey: null,
  };

  function element(tag, options = {}, children = []) {
    const node = document.createElement(tag);
    if (options.className) node.className = options.className;
    if (options.text !== undefined) node.textContent = options.text;
    if (options.type) node.type = options.type;
    if (options.id) node.id = options.id;
    if (options.title) node.title = options.title;
    if (options.value !== undefined) node.value = options.value;
    if (options.src) node.src = options.src;
    if (options.alt !== undefined) node.alt = options.alt;
    for (const [name, value] of Object.entries(options.attrs || {})) node.setAttribute(name, String(value));
    for (const child of Array.isArray(children) ? children : [children]) if (child) node.append(child);
    return node;
  }

  const iconFiles = {
    close: 'x', sliders: 'adjustments-horizontal', sync: 'refresh', frame: 'frame', capture: 'camera',
    rotate: 'rotate-clockwise', remove: 'trash', drag: 'grip-vertical', system: 'device-desktop', light: 'sun', dark: 'moon',
  };

  function libraryIcon(name) {
    const icon = element('span', { className: 'button-icon', attrs: { 'aria-hidden': 'true' } });
    const file = iconFiles[name];
    if (file) icon.style.setProperty('--vc-icon', `url("${chrome.runtime.getURL(`vendor/tabler-icons-3.46.0/${file}.svg`)}")`);
    return icon;
  }

  function addButtonIcon(button, name) {
    button.prepend(libraryIcon(name));
    return button;
  }

  function iconButton(label, iconName, className = 'icon-button') {
    return element('button', { type: 'button', className, title: label, attrs: { 'aria-label': label } }, [
      libraryIcon(iconName),
    ]);
  }

  const app = element('div', { className: 'app' });
  const header = element('header', { className: 'topbar' });
  const brand = element('div', { className: 'brand' });
  const logo = element('img', { className: 'brand-logo', src: chrome.runtime.getURL('icons/viewcascade-mark-v2.png'), alt: '' });
  const headings = element('div', { className: 'brand-copy' }, [
    element('h1', { text: copy.title }),
    element('p', { text: copy.subtitle }),
  ]);
  const closeButton = iconButton(copy.close, 'close', 'close-button');
  brand.append(logo, headings);

  const controls = element('div', { className: 'controls', attrs: { 'aria-label': copy.subtitle } });
  const overviewBadge = element('span', { className: 'overview-badge', text: copy.overview });
  const addPanelToggle = element('button', {
    type: 'button', className: 'primary-button', text: copy.manage,
    attrs: { 'aria-expanded': 'false', 'aria-controls': 'vc-add-panel', 'data-control': 'manage-sizes' },
  });
  addButtonIcon(addPanelToggle, 'sliders');
  const presetLabel = element('label', { className: 'field' }, [element('span', { text: copy.presets })]);
  const presetSelect = element('select', { attrs: { 'aria-label': copy.presets } });
  for (const preset of Core.PRESETS) presetSelect.append(element('option', { text: `${preset.name} · ${preset.width}×${preset.height}`, value: preset.id }));
  presetLabel.append(presetSelect);
  const addPreset = element('button', { type: 'button', className: 'primary-button', text: copy.add });

  const widthLabel = element('label', { className: 'field compact' }, [element('span', { text: copy.width })]);
  const widthInput = element('input', { type: 'number', value: '414', attrs: { min: '240', max: '2560', inputmode: 'numeric' } });
  widthLabel.append(widthInput);
  const heightLabel = element('label', { className: 'field compact' }, [element('span', { text: copy.height })]);
  const heightInput = element('input', { type: 'number', value: '896', attrs: { min: '320', max: '2560', inputmode: 'numeric' } });
  heightLabel.append(heightInput);
  const addCustom = element('button', { type: 'button', className: 'secondary-button', text: copy.custom });

  const scrollButton = element('button', { type: 'button', className: 'toggle-button', text: copy.sync, attrs: { 'aria-pressed': 'true' } });
  addButtonIcon(scrollButton, 'sync');
  const compatibilityButton = element('button', {
    type: 'button', className: 'toggle-button', text: copy.compatibility,
    title: copy.compatibilityHint, attrs: { 'aria-pressed': 'false', 'aria-describedby': 'vc-compatibility-hint', 'data-control': 'compatibility' },
  });
  const compatibilityHint = element('span', { id: 'vc-compatibility-hint', className: 'sr-only', text: copy.compatibilityHint });
  const captureBoard = element('button', { type: 'button', className: 'secondary-button', text: copy.boardShot, attrs: { 'data-control': 'capture-board' } });
  addButtonIcon(compatibilityButton, 'frame');
  addButtonIcon(captureBoard, 'capture');
  const recordFormatLabel = element('label', { className: 'record-format', title: copy.formatHint }, [
    element('span', { className: 'sr-only', text: copy.recordFormat }),
  ]);
  const recordFormatSelect = element('select', { attrs: { 'aria-label': copy.recordFormat, 'data-control': 'record-format' } });
  for (const [value, label] of [
    ['raw-webm', copy.rawWebm],
    ['muxed-webm', copy.muxedWebm],
    ['muxed-mp4', copy.muxedMp4],
  ]) recordFormatSelect.append(element('option', { value, text: label }));
  recordFormatLabel.append(recordFormatSelect);
  const recordButton = element('button', { type: 'button', className: 'record-button', text: copy.record, attrs: { 'aria-pressed': 'false', 'data-control': 'record' } });

  const themeGroup = element('div', { className: 'theme-group', attrs: { role: 'group', 'aria-label': copy.theme } });
  const themeButtons = ['system', 'light', 'dark'].map((mode) => iconButton(copy[mode], mode, 'theme-button'));
  themeButtons.forEach((button, index) => {
    button.dataset.mode = ['system', 'light', 'dark'][index];
    button.setAttribute('aria-pressed', 'false');
  });
  themeGroup.append(...themeButtons);
  const commandGroup = element('div', { className: 'command-group' }, [addPanelToggle, scrollButton, compatibilityButton, compatibilityHint, captureBoard]);
  const recordCluster = element('div', { className: 'record-cluster' }, [recordFormatLabel, recordButton]);
  controls.append(commandGroup, recordCluster, themeGroup);
  header.append(brand, overviewBadge, controls, closeButton);

  const breakpointSection = element('section', { className: 'breakpoints', attrs: { 'aria-labelledby': 'vc-breakpoints-title' } });
  const breakpointTitle = element('h2', { id: 'vc-breakpoints-title', text: copy.breakpoints });
  const breakpointList = element('div', { className: 'breakpoint-list' });
  breakpointSection.append(breakpointTitle, breakpointList);

  const addPanel = element('aside', { id: 'vc-add-panel', className: 'add-panel', attrs: { hidden: '', 'aria-labelledby': 'vc-add-panel-title' } });
  const addPanelHead = element('div', { className: 'add-panel-head' }, [
    element('div', {}, [
      element('h2', { id: 'vc-add-panel-title', text: copy.manage }),
      element('p', { text: copy.approximate }),
    ]),
  ]);
  const closePanelButton = iconButton(copy.closePanel, 'close', 'panel-close');
  addPanelHead.append(closePanelButton);
  const presetGroup = element('div', { className: 'field-group preset-group' }, [presetLabel, addPreset]);
  const customGroup = element('div', { className: 'field-group custom-group' }, [widthLabel, heightLabel, addCustom]);
  const addFields = element('div', { className: 'add-fields' }, [presetGroup, customGroup]);
  addPanel.append(addPanelHead, addFields, breakpointSection);

  const board = element('main', { className: 'board', attrs: { 'aria-label': copy.subtitle } });
  const status = element('div', { className: 'status', text: copy.ready, attrs: { role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' } });
  let statusTimer;
  app.append(header, addPanel, board, status);
  shadow.append(app);

  function announce(message) {
    clearTimeout(statusTimer);
    status.classList.add('is-visible');
    status.textContent = '';
    requestAnimationFrame(() => { status.textContent = message; });
    statusTimer = setTimeout(() => status.classList.remove('is-visible'), 4200);
  }

  function safeFilePart(value) {
    return String(value).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'preview';
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  async function capture(rect, filename) {
    const response = await chrome.runtime.sendMessage({ type: 'viewcascade:capture' });
    if (!response?.ok || typeof response.dataUrl !== 'string') throw new Error(response?.error || copy.captureFailed);
    if (!rect) {
      const blob = await fetch(response.dataUrl).then((item) => item.blob());
      downloadBlob(blob, filename);
      return;
    }
    const image = new Image();
    image.src = response.dataUrl;
    await image.decode();
    const scaleX = image.naturalWidth / window.innerWidth;
    const scaleY = image.naturalHeight / window.innerHeight;
    const left = Math.max(0, Math.round(rect.left * scaleX));
    const top = Math.max(0, Math.round(rect.top * scaleY));
    const width = Math.max(1, Math.min(image.naturalWidth - left, Math.round(rect.width * scaleX)));
    const height = Math.max(1, Math.min(image.naturalHeight - top, Math.round(rect.height * scaleY)));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d').drawImage(image, left, top, width, height, 0, 0, width, height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error(copy.captureFailed);
    downloadBlob(blob, filename);
  }

  function attachScrollSync(frame) {
    frame.addEventListener('load', () => {
      try {
        frame.contentWindow.addEventListener('scroll', () => {
          if (!state.syncScroll || state.syncing) return;
          state.syncing = true;
          const source = frame.contentWindow;
          const maxX = Math.max(1, source.document.documentElement.scrollWidth - source.innerWidth);
          const maxY = Math.max(1, source.document.documentElement.scrollHeight - source.innerHeight);
          const ratioX = source.scrollX / maxX;
          const ratioY = source.scrollY / maxY;
          for (const other of board.querySelectorAll('iframe')) {
            if (other === frame) continue;
            try {
              const target = other.contentWindow;
              target.scrollTo(
                ratioX * Math.max(0, target.document.documentElement.scrollWidth - target.innerWidth),
                ratioY * Math.max(0, target.document.documentElement.scrollHeight - target.innerHeight),
              );
            } catch { /* Cross-origin previews cannot be synchronized. */ }
          }
          requestAnimationFrame(() => { state.syncing = false; });
        }, { passive: true });
      } catch { /* Cross-origin preview. */ }
    });
  }

  function moveDevice(key, offset) {
    const from = state.devices.findIndex((item) => item.key === key);
    const to = Math.max(0, Math.min(state.devices.length - 1, from + offset));
    if (from < 0 || from === to) return;
    const next = [...state.devices];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    state.devices = next;
    renderBoard();
    board.querySelector(`[data-key="${CSS.escape(key)}"] .device-header`)?.focus();
    announce(copy.moved);
  }

  function fitPreview(shell, fit, scaled, device) {
    const update = () => {
      const availableWidth = Math.max(1, shell.clientWidth - 10);
      const availableHeight = Math.max(1, shell.clientHeight - 10);
      const scale = Math.min(1, availableWidth / device.width, availableHeight / device.height);
      fit.style.width = `${Math.max(1, Math.floor(device.width * scale))}px`;
      fit.style.height = `${Math.max(1, Math.floor(device.height * scale))}px`;
      scaled.style.width = `${device.width}px`;
      scaled.style.height = `${device.height}px`;
      scaled.style.transform = `scale(${scale})`;
    };
    const observer = new ResizeObserver(update);
    observer.observe(shell);
    state.observers.push(observer);
    requestAnimationFrame(update);
  }

  function renderBoard() {
    for (const observer of state.observers) observer.disconnect();
    state.observers = [];
    board.replaceChildren();
    board.style.setProperty('--vc-device-count', String(state.devices.length));
    state.devices.forEach((device, index) => {
      const card = element('article', {
        className: 'device-card',
        attrs: { 'data-key': device.key, 'aria-label': `${device.name}, ${device.width} × ${device.height}` },
      });
      const cardHeader = element('div', {
        className: 'device-header', title: copy.drag,
        attrs: { draggable: 'true', tabindex: '0', 'aria-label': `${device.name}. ${copy.drag}` },
      });
      const dragGrip = element('span', { className: 'drag-grip', title: copy.drag, attrs: { 'aria-hidden': 'true' } }, [libraryIcon('drag')]);
      const cardTitle = element('div', { className: 'device-title' }, [
        element('h3', { text: device.name }),
        element('span', { text: `${device.width} × ${device.height}` }),
      ]);
      const actions = element('div', { className: 'device-actions' });
      const rotate = iconButton(copy.rotate, 'rotate');
      const shot = iconButton(copy.capture, 'capture');
      const remove = iconButton(copy.remove, 'remove');
      rotate.dataset.control = 'rotate';
      shot.dataset.control = 'capture-preview';
      remove.dataset.control = 'remove-preview';
      actions.append(rotate, shot, remove);
      cardHeader.append(cardTitle, actions, dragGrip);

      const shell = element('div', { className: 'viewport-shell' });
      const fit = element('div', { className: 'viewport-fit' });
      const scaled = element('div', { className: 'viewport-scaled' });
      const frame = element('iframe', {
        title: `${device.name} — ${device.width} × ${device.height}`,
        src: location.href,
        attrs: { loading: 'eager', referrerpolicy: 'strict-origin-when-cross-origin' },
      });
      frame.style.width = `${device.width}px`;
      frame.style.height = `${device.height}px`;
      scaled.append(frame);
      fit.append(scaled);
      shell.append(fit);
      card.append(cardHeader, shell);
      board.append(card);
      fitPreview(shell, fit, scaled, device);
      attachScrollSync(frame);

      cardHeader.addEventListener('dragstart', (event) => {
        state.draggedKey = device.key;
        card.classList.add('is-dragging');
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', device.key);
      });
      cardHeader.addEventListener('dragend', () => {
        state.draggedKey = null;
        card.classList.remove('is-dragging');
      });
      cardHeader.addEventListener('keydown', (event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        const leftOffset = language === 'ar' ? 1 : -1;
        moveDevice(device.key, event.key === 'ArrowLeft' ? leftOffset : -leftOffset);
      });
      card.addEventListener('dragover', (event) => {
        if (!state.draggedKey || state.draggedKey === device.key) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
      });
      card.addEventListener('drop', (event) => {
        event.preventDefault();
        const draggedKey = state.draggedKey || event.dataTransfer.getData('text/plain');
        const from = state.devices.findIndex((item) => item.key === draggedKey);
        const to = state.devices.findIndex((item) => item.key === device.key);
        if (from < 0 || to < 0 || from === to) return;
        const next = [...state.devices];
        const [moved] = next.splice(from, 1);
        next.splice(to, 0, moved);
        state.devices = next;
        renderBoard();
        announce(copy.moved);
      });
      rotate.addEventListener('click', () => {
        const deviceIndex = state.devices.findIndex((item) => item.key === device.key);
        state.devices[deviceIndex] = { ...Core.rotateDevice(device), key: device.key };
        renderBoard();
      });
      remove.addEventListener('click', () => {
        if (state.devices.length === 1) return announce(copy.min);
        state.devices = state.devices.filter((item) => item.key !== device.key);
        renderBoard();
      });
      shot.addEventListener('click', async () => {
        try {
          await capture(shell.getBoundingClientRect(), `viewcascade-${safeFilePart(device.name)}.png`);
          announce(copy.captureDone);
        } catch (error) {
          console.warn(error);
          announce(copy.captureFailed);
        }
      });
    });
  }

  function addDevice(device) {
    if (state.devices.length >= 10) return announce(copy.max);
    const normalized = Core.normalizeDevice(device);
    state.devices.push({ ...normalized, key: `${normalized.id}-${Date.now()}-${state.devices.length}` });
    renderBoard();
    closeAddPanel();
  }

  function collectBreakpoints() {
    const values = [];
    function visitRules(rules) {
      for (const rule of rules) {
        if (typeof CSSMediaRule !== 'undefined' && rule instanceof CSSMediaRule) {
          values.push(...Core.parseBreakpointCondition(rule.conditionText));
        }
        if (rule.cssRules) visitRules(rule.cssRules);
      }
    }
    for (const sheet of document.styleSheets) {
      try { visitRules(sheet.cssRules); } catch { state.partialBreakpoints = true; }
    }
    state.breakpoints = Core.collectUniqueBreakpoints(values);
  }

  function renderBreakpoints() {
    breakpointList.replaceChildren();
    if (!state.breakpoints.length) {
      breakpointList.append(element('p', { className: 'breakpoint-empty', text: copy.noBreakpoints }));
    } else {
      for (const width of state.breakpoints) {
        const button = element('button', {
          type: 'button', className: 'breakpoint-chip', text: `${width}px`,
          attrs: { 'aria-label': copy.addBreakpoint.replace('{width}', width), 'data-width': width },
        });
        button.addEventListener('click', () => addDevice({ id: `breakpoint-${width}`, name: `CSS ${width}px`, width, height: 800, zoom: 0.75 }));
        breakpointList.append(button);
      }
    }
    if (state.partialBreakpoints) breakpointList.append(element('span', { className: 'partial-note', text: copy.partialBreakpoints }));
  }

  function resolveTheme(mode) {
    return mode === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : mode;
  }

  function applyTheme(mode) {
    const safeMode = ['system', 'light', 'dark'].includes(mode) ? mode : 'system';
    app.dataset.themeMode = safeMode;
    app.dataset.theme = resolveTheme(safeMode);
    for (const button of themeButtons) button.setAttribute('aria-pressed', String(button.dataset.mode === safeMode));
  }

  async function saveTheme(mode) {
    try { await chrome.storage.local.set({ 'viewcascade.themeMode': mode }); } catch (error) { console.warn('Theme preference was not saved.', error); }
  }

  function openAddPanel() {
    addPanel.hidden = false;
    addPanelToggle.setAttribute('aria-expanded', 'true');
    presetSelect.focus();
  }

  function closeAddPanel() {
    if (addPanel.hidden) return;
    addPanel.hidden = true;
    addPanelToggle.setAttribute('aria-expanded', 'false');
    addPanelToggle.focus();
  }

  addPanelToggle.addEventListener('click', () => (addPanel.hidden ? openAddPanel() : closeAddPanel()));
  closePanelButton.addEventListener('click', closeAddPanel);
  addPreset.addEventListener('click', () => addDevice(Core.PRESETS.find((item) => item.id === presetSelect.value) || Core.PRESETS[0]));
  addCustom.addEventListener('click', () => addDevice({
    id: 'custom', name: `Custom ${widthInput.value}×${heightInput.value}`,
    width: widthInput.value, height: heightInput.value, zoom: 0.75,
  }));
  scrollButton.addEventListener('click', () => {
    state.syncScroll = !state.syncScroll;
    scrollButton.setAttribute('aria-pressed', String(state.syncScroll));
  });
  compatibilityButton.addEventListener('click', async () => {
    compatibilityButton.disabled = true;
    const next = !state.compatibility;
    try {
      const response = await chrome.runtime.sendMessage({ type: 'viewcascade:compatibility', enabled: next });
      if (!response?.ok) throw new Error(response?.error || copy.error);
      state.compatibility = next;
      compatibilityButton.setAttribute('aria-pressed', String(next));
      if (next) for (const frame of board.querySelectorAll('iframe')) frame.src = frame.src;
      announce(next ? copy.modeOn : copy.modeOff);
    } catch (error) {
      console.warn(error);
      announce(copy.error);
    } finally { compatibilityButton.disabled = false; }
  });
  captureBoard.addEventListener('click', async () => {
    try {
      await capture(null, 'viewcascade-board.png');
      announce(copy.captureDone);
    } catch (error) {
      console.warn(error);
      announce(copy.captureFailed);
    }
  });
  recordButton.addEventListener('click', async () => {
    recordButton.disabled = true;
    try {
      const type = state.recording ? 'viewcascade:record-stop' : 'viewcascade:record-start';
      const response = await chrome.runtime.sendMessage({ type, format: state.recordingFormat });
      if (!response?.ok) throw new Error(response?.error || copy.error);
      state.recording = !state.recording;
      recordFormatSelect.disabled = state.recording;
      recordButton.textContent = state.recording ? copy.stop : copy.record;
      recordButton.setAttribute('aria-pressed', String(state.recording));
      recordButton.classList.toggle('is-recording', state.recording);
      announce(state.recording ? copy.recording : copy.recordingStopped);
    } catch (error) {
      console.warn(error);
      announce(copy.error);
    } finally { recordButton.disabled = false; }
  });
  recordFormatSelect.addEventListener('change', () => {
    state.recordingFormat = Core.normalizeRecordingFormat(recordFormatSelect.value);
    recordFormatSelect.value = state.recordingFormat;
  });
  for (const button of themeButtons) button.addEventListener('click', () => {
    applyTheme(button.dataset.mode);
    saveTheme(button.dataset.mode);
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', async () => {
    try {
      const stored = await chrome.storage.local.get('viewcascade.themeMode');
      if ((stored['viewcascade.themeMode'] || 'system') === 'system') applyTheme('system');
    } catch { applyTheme('system'); }
  });

  async function closeWorkspace() {
    if (state.recording) await chrome.runtime.sendMessage({ type: 'viewcascade:record-stop' }).catch(() => {});
    chrome.runtime.sendMessage({ type: 'viewcascade:close' }).catch(() => {});
    document.documentElement.style.overflow = previousRootOverflow;
    if (document.body) document.body.style.overflow = previousBodyOverflow;
    host.remove();
  }
  closeButton.addEventListener('click', closeWorkspace);
  shadow.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      if (!addPanel.hidden) closeAddPanel();
      else closeWorkspace();
    }
  });

  collectBreakpoints();
  renderBreakpoints();
  renderBoard();
  try {
    const stored = await chrome.storage.local.get('viewcascade.themeMode');
    applyTheme(stored['viewcascade.themeMode'] || 'system');
  } catch { applyTheme('system'); }
  host.focus();
}());
