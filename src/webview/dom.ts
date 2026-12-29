const SVG_NS = 'http://www.w3.org/2000/svg';

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs?: Record<string, string | boolean | undefined>,
  ...children: Array<Node | string | null | undefined>
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === false) continue;
      if (v === true) {
        node.setAttribute(k, '');
      } else {
        node.setAttribute(k, v);
      }
    }
  }
  for (const child of children) {
    if (child === null || child === undefined) continue;
    node.append(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

export function clearNode(node: Element): void {
  while (node.firstChild) {
    node.removeChild(node.firstChild);
  }
}

export function svgIcon(id: string, className = 'icon'): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG_NS, 'use');
  use.setAttribute('href', `#${id}`);
  svg.appendChild(use);
  return svg;
}

export function createCopyButton(
  getText: () => string,
  onCopy: (text: string) => void,
  label = 'Copy'
): HTMLButtonElement {
  const btn = el(
    'button',
    { type: 'button', class: 'btn btn-sm', 'aria-label': label, title: label },
    svgIcon('icon-copy'),
    el('span', {}, label)
  );
  let timer: number | undefined;
  btn.addEventListener('click', () => {
    const text = getText();
    if (!text) return;
    onCopy(text);
    const span = btn.querySelector('span');
    if (span) span.textContent = 'Copied';
    if (timer) window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (span) span.textContent = label;
    }, 1400);
  });
  return btn;
}

export function createClearButton(onClear: () => void): HTMLButtonElement {
  const btn = el(
    'button',
    {
      type: 'button',
      class: 'btn btn-sm',
      'aria-label': 'Clear all inputs and outputs',
      title: 'Clear all inputs and outputs',
      'data-testid': 'clear-btn',
    },
    svgIcon('icon-clear'),
    el('span', {}, 'Clear')
  );
  btn.addEventListener('click', onClear);
  return btn;
}
