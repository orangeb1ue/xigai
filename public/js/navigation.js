export const pastEssayIds = {
  'past-01': 'ch03-q03',
  'past-02': 'ch06-q01',
  'past-03': 'ch01-q04',
  'past-04': 'ch12-q01',
  'past-05': 'ch00-q01',
  'past-06': 'ch09-q02',
};

// A search term may occur in several sections. Match the passage first.
export function findPassage(paragraphs, text) {
  const lines = text.split(/\n+/);
  const start = paragraphs.findIndex((p) => p.textContent === lines[0]);
  if (start < 0) return null;
  const range = paragraphs.slice(start, start + lines.length);
  return range.find((p) => p.querySelector('.hl-mark')) || range[0];
}

export function bindRelatedLinks(button, list, items, go) {
  list.replaceChildren();
  list.hidden = true;
  button.hidden = !items.length;
  button.removeAttribute('aria-expanded');
  if (items.length <= 1) {
    button.onclick = items.length ? () => go(items[0].id) : null;
    return;
  }
  button.setAttribute('aria-expanded', 'false');
  button.onclick = () => {
    list.hidden = !list.hidden;
    button.setAttribute('aria-expanded', String(!list.hidden));
  };
  for (const { id, label } of items) {
    const link = document.createElement('button');
    link.type = 'button';
    link.className = 'inspector-link-item';
    link.textContent = label;
    link.onclick = () => go(id);
    list.appendChild(link);
  }
}
