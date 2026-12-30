(() => {
  const records = window.SSK_REMARKS || [];
  const query = document.querySelector('#remarks-query');
  const nav = document.querySelector('.remarks-nav');
  const groups = document.querySelector('.remarks-groups');
  const count = document.querySelector('.remarks-count');
  const empty = document.querySelector('.remarks-empty');
  const toast = document.querySelector('.remarks-toast');
  const header = document.querySelector('.remarks-topbar');
  const normalize = value => String(value).toLocaleLowerCase('ru').replace(/ё/g, 'е').trim();
  const byGroup = new Map();
  let toastTimer;

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function notify(message) {
    toast.textContent = message;
    toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 2200);
  }

  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      try { await navigator.clipboard.writeText(text); return true; } catch {}
    }
    const previous = document.activeElement;
    const field = element('textarea', 'clipboard-fallback');
    field.value = text;
    field.setAttribute('readonly', '');
    document.body.append(field);
    field.select();
    let copied = false;
    try { copied = document.execCommand('copy'); } catch {}
    field.remove();
    if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
    return copied;
  }

  for (const record of records) {
    if (!byGroup.has(record.group)) byGroup.set(record.group, []);
    byGroup.get(record.group).push(record);
  }

  const sections = [];
  for (const [name, items] of byGroup) {
    const id = 'group-' + (sections.length + 1);
    const jump = element('a', 'construct-link', name);
    jump.href = '#' + id;
    const section = element('details', 'remark-group');
    section.id = id;
    section.open = true;
    const summary = element('summary', 'remark-group-title', name);
    const badge = element('span', 'group-count');
    summary.append(badge);
    section.append(summary);
    const list = element('div', 'remark-list');
    const entries = [];
    for (const item of items) {
      const button = element('button', 'remark-item');
      button.type = 'button';
      button.title = 'Скопировать замечание';
      const heading = element('span', 'remark-meta');
      heading.append(element('strong', '', name));
      button.append(heading, element('span', 'remark-text', item.text));
      if (item.note) button.append(element('span', 'remark-note', item.note));
      button.addEventListener('click', async () => {
        notify(await copyText(item.text) ? 'Замечание скопировано' : 'Не удалось скопировать. Выделите текст вручную.');
      });
      list.append(button);
      entries.push({ button, search: normalize([name, item.text, item.note].join(' ')) });
    }
    section.append(list);
    jump.addEventListener('click', event => {
      event.preventDefault();
      section.open = true;
      history.replaceState(null, '', '#' + id);
      section.scrollIntoView({ behavior: 'instant', block: 'start' });
    });
    nav.append(jump);
    groups.append(section);
    sections.push({ section, jump, entries, badge });
  }

  function filter() {
    const terms = normalize(query.value).split(/\s+/).filter(Boolean);
    let visible = 0;
    for (const group of sections) {
      let matches = 0;
      for (const entry of group.entries) {
        const found = terms.every(term => entry.search.includes(term));
        entry.button.hidden = !found;
        if (found) matches++;
      }
      group.section.hidden = group.jump.hidden = matches === 0;
      if (terms.length && matches) group.section.open = true;
      group.badge.textContent = String(matches);
      visible += matches;
    }
    count.textContent = `Показано ${visible} из ${records.length}`;
    empty.hidden = visible !== 0;
  }
  query.addEventListener('input', filter);
  filter();

  const updateHeaderHeight = () => document.documentElement.style.setProperty('--remarks-header-height', header.offsetHeight + 'px');
  updateHeaderHeight();
  if ('ResizeObserver' in window) new ResizeObserver(updateHeaderHeight).observe(header);
  else window.addEventListener('resize', updateHeaderHeight);
  document.querySelector('.remarks-up').addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  });
})();
