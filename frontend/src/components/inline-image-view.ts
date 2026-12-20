import { css } from 'lit';
import type { NodeViewRendererProps } from '@tiptap/core';
import type { NodeView } from '@tiptap/pm/view';

export const inlineImageStyles = css`
  .inline-image {
    display: inline-block;
    position: relative;
    direction: ltr;
    max-inline-size: 100%;
    line-height: 0;
  }
  .inline-image img { display: block; max-inline-size: 100%; block-size: auto; }
  .inline-image.ProseMirror-selectednode { outline: 2px solid var(--accent-color); }
  .image-resize {
    display: none;
    place-items: center;
    position: absolute;
    inset-inline-end: 0;
    inset-block-end: 0;
    transform: translate(50%, 50%);
    z-index: 1;
    inline-size: 24px;
    block-size: 24px;
    cursor: nwse-resize;
    touch-action: none;
    -webkit-user-select: none;
    user-select: none;
  }
  .ProseMirror[contenteditable="true"] .image-resize {
    display: grid;
    opacity: 0;
    pointer-events: none;
  }
  .ProseMirror[contenteditable="true"] .ProseMirror-selectednode .image-resize,
  .ProseMirror[contenteditable="true"] .image-resize:is(:focus, .dragging) {
    opacity: 1;
    pointer-events: auto;
  }
  @media (any-hover: hover) {
    .ProseMirror[contenteditable="true"] .inline-image:hover:not(.ProseMirror-selectednode) {
      outline: 1px solid color-mix(in srgb, var(--accent-color) 45%, transparent);
      outline-offset: 1px;
    }
    /* Hover the wrapper so the grip stays visible past the image edge. */
    .ProseMirror[contenteditable="true"] .inline-image:hover .image-resize {
      opacity: 1;
      pointer-events: auto;
    }
  }
  .image-resize::after {
    content: '';
    box-sizing: border-box;
    inline-size: 8px;
    block-size: 8px;
    border: 1px solid var(--bg-primary);
    border-radius: var(--radius-xs, 2px);
    background: var(--accent-color);
    box-shadow: 0 0 0 1px var(--accent-color);
  }
  .image-resize:focus-visible { outline: 2px solid var(--accent-color); }
  .image-resize:focus-visible::before, .image-resize.dragging::before {
    content: attr(aria-valuetext);
    position: absolute;
    inset-block-end: 100%;
    inset-inline-end: 8px;
    color: var(--bg-primary);
    background: var(--text-primary);
    padding: 4px 6px;
    border-radius: var(--radius-sm, 4px);
    font: 12px/1.3 var(--font-base, sans-serif);
    white-space: nowrap;
  }
`;

/** The wrapper and grip exist only in the editing view. The document keeps
 * the image source and a pixel width, so undo and drafts need no UI markup. */
export function inlineImageView(
  { node, getPos, view }: NodeViewRendererProps,
  source: File | string | undefined,
  label: string,
  limit?: (width: number, height: number) => number,
): NodeView {
  const dom = document.createElement('span');
  dom.className = 'inline-image';
  const image = document.createElement('img');
  image.alt = node.attrs.alt;
  image.decoding = 'async';
  const grip = document.createElement('span');
  grip.className = 'image-resize';
  grip.tabIndex = 0;
  grip.setAttribute('role', 'slider');
  grip.setAttribute('aria-label', label);
  dom.append(image, grip);

  const maximum = () => Math.max(1, Math.min(
    dom.parentElement?.clientWidth || view.dom.clientWidth || 9999,
    limit && image.naturalWidth ? limit(image.naturalWidth, image.naturalHeight) : 9999,
  ));
  const minimum = () => Math.min(16, image.naturalWidth || 16, node.attrs.width || 16);
  function display(width: number | null) {
    if (width) image.width = width;
    else image.removeAttribute('width');
    const min = minimum();
    const max = maximum();
    grip.setAttribute('aria-valuemin', String(min));
    grip.setAttribute('aria-valuemax', String(max));
    const rawSize = width ?? image.width;
    if (rawSize > 0) {
      const size = Math.max(min, Math.min(max, rawSize));
      grip.setAttribute('aria-valuenow', String(size));
      grip.setAttribute('aria-valuetext', size + ' px');
    } else {
      grip.removeAttribute('aria-valuenow');
      grip.removeAttribute('aria-valuetext');
    }
  }
  image.onload = () => display(node.attrs.width);
  const url = source instanceof File ? URL.createObjectURL(source) : source;
  if (url) image.src = url;
  display(node.attrs.width);

  function commit(width: number) {
    const pos = getPos();
    if (pos === undefined || !view.editable) return;
    view.dispatch(view.state.tr.setNodeAttribute(pos, 'width', width));
  }

  // Preview in the DOM and write a single undoable transaction on release.
  let drag: { id: number; x: number; y: number; width: number; height: number } | undefined;
  grip.onpointerdown = e => {
    if (drag || e.button !== 0 || !view.editable || !image.naturalWidth || !image.width) return;
    e.preventDefault();
    e.stopPropagation();
    grip.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, width: image.width, height: image.height };
    grip.classList.add('dragging');
  };
  grip.onpointermove = e => {
    if (drag?.id !== e.pointerId) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    // Project the pointer onto the diagonal so moving across it never jumps.
    const slope = drag.height / drag.width;
    const delta = (dx + dy * slope) / (1 + slope * slope);
    display(Math.max(minimum(), Math.min(maximum(), Math.round(drag.width + delta))));
  };
  grip.onpointerup = e => {
    if (drag?.id !== e.pointerId) return;
    const changed = drag.width !== image.width;
    drag = undefined;
    grip.classList.remove('dragging');
    if (changed) commit(image.width);
  };
  grip.onlostpointercapture = () => {
    if (!drag) return;
    drag = undefined;
    grip.classList.remove('dragging');
    display(node.attrs.width);
  };
  grip.onkeydown = e => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      view.focus();
      return;
    }
    if (!view.editable || !image.width) return;
    const step = e.shiftKey ? 10 : 1;
    const widths: Record<string, number> = {
      ArrowLeft: image.width - step, ArrowDown: image.width - step,
      ArrowRight: image.width + step, ArrowUp: image.width + step,
      Home: minimum(), End: maximum(),
    };
    if (!Object.hasOwn(widths, e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    commit(Math.max(minimum(), Math.min(maximum(), widths[e.key])));
  };

  return {
    dom,
    stopEvent: event => event.target === grip,
    update(next) {
      if (next.type !== node.type || next.attrs.src !== node.attrs.src ||
          next.attrs.cid !== node.attrs.cid || next.attrs.alt !== node.attrs.alt) return false;
      node = next;
      display(node.attrs.width);
      return true;
    },
    destroy() {
      if (source instanceof File && url) URL.revokeObjectURL(url);
    },
  };
}
