/**
 * Lightweight, dependency-free HTML sanitizer for Markdown previews.
 * Uses the browser's DOMParser to strip executable elements, event handler
 * attributes (`on*`), and dangerous URI schemes (`javascript:`, `vbscript:`).
 */

const BLOCKED_TAGS = new Set([
  'SCRIPT',
  'IFRAME',
  'OBJECT',
  'EMBED',
  'APPLET',
  'STYLE',
  'LINK',
  'META',
  'BASE',
  'FORM',
  'INPUT',
  'TEXTAREA',
  'SELECT',
  'BUTTON',
  'SVG',
  'MATH',
]);

const URL_ATTRS = new Set(['href', 'src', 'xlink:href', 'action', 'formaction']);

function isSafeUrl(raw: string): boolean {
  const cleaned = raw.replace(/[\u0000-\u0020]+/g, '').toLowerCase();
  if (!cleaned) return true;
  if (
    cleaned.startsWith('http://') ||
    cleaned.startsWith('https://') ||
    cleaned.startsWith('mailto:') ||
    cleaned.startsWith('#') ||
    cleaned.startsWith('/') ||
    cleaned.startsWith('./') ||
    cleaned.startsWith('../')
  ) {
    return true;
  }
  if (cleaned.startsWith('data:image/')) {
    return !cleaned.startsWith('data:image/svg');
  }
  return false;
}

export function sanitizeMarkdownHtml(dirtyHtml: string): string {
  if (!dirtyHtml) return '';
  if (typeof window === 'undefined' || typeof DOMParser === 'undefined') {
    return dirtyHtml.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '');
  }

  const doc = new DOMParser().parseFromString(dirtyHtml, 'text/html');

  const cleanNode = (node: Node) => {
    const children = Array.from(node.childNodes);
    for (const child of children) {
      if (child.nodeType === Node.ELEMENT_NODE) {
        const el = child as Element;
        if (BLOCKED_TAGS.has(el.tagName)) {
          el.remove();
          continue;
        }
        const attrs = Array.from(el.attributes);
        for (const attr of attrs) {
          const name = attr.name.toLowerCase();
          if (name.startsWith('on') || name === 'srcdoc') {
            el.removeAttribute(attr.name);
            continue;
          }
          if (URL_ATTRS.has(name) && !isSafeUrl(attr.value)) {
            el.removeAttribute(attr.name);
          }
        }
        if (el.tagName === 'A' && el.hasAttribute('href')) {
          el.setAttribute('rel', 'noopener noreferrer');
          el.setAttribute('target', '_blank');
        }
        cleanNode(el);
      } else if (child.nodeType === Node.COMMENT_NODE) {
        child.remove();
      }
    }
  };

  cleanNode(doc.body);
  return doc.body.innerHTML;
}
