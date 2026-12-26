import { LitElement, html, css, render } from 'lit';
import type { PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { ref, createRef } from 'lit/directives/ref.js';
import type { Ref } from 'lit/directives/ref.js';
import type { Attachment } from '../utils/attachment-utils';
import { Editor, Extension, Node as TiptapNode, getSchema } from '@tiptap/core';
import type { JSONContent } from '@tiptap/core';
import { DOMParser as SchemaParser, DOMSerializer } from '@tiptap/pm/model';
import type { Node as ProseMirrorNode, Schema } from '@tiptap/pm/model';
import type { EditorState } from '@tiptap/pm/state';
import { NodeSelection, Plugin, PluginKey, TextSelection } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import type { NodeView } from '@tiptap/pm/view';
import StarterKit from '@tiptap/starter-kit';
import TextAlign from '@tiptap/extension-text-align';
import { TextStyle } from '@tiptap/extension-text-style';
import { Color } from '@tiptap/extension-color';
import { renderIcon } from '../utils/ui';
import { isComposingKey } from '../utils/active-element';
import { popupStyles } from './alps-popup';
import './alps-popup';
import './alps-input.js';
import './alps-button.js';
import { BubbleMenu } from '@tiptap/extension-bubble-menu';
import { getMarkRange } from '@tiptap/core';
import { consume } from '@lit/context';
import { i18nContext, I18nStore } from '../store/i18n-store';
import { readUserSettings, settingsContext } from '../store/settings-store';
import type { SettingsStore } from '../store/settings-store';
import type { QuoteSource } from '../store/compose-store';
import { QUOTE_ATTRIBUTE } from '../utils/email-quote';
import { cidFromUrl, cidReferencesOf, escapeHtml, sanitizeMessageHTML, sanitizeQuotedHTML, stripCssUrls, withoutCidReferences } from '../utils/html-sanitizer';
import type { SanitizeOptions } from '../utils/html-sanitizer';
import { applyThemeToIframe, htmlToPlainText, setupIframeSizing } from '../utils/reader-utils';
import {
  applyAutoDirections, AUTO_DIRECTION_ATTRIBUTE, createDirectionResolver, createDOMDirectionResolver,
  getAuthoredDirection, getAuthoredStyle,
} from '../utils/content-direction';
import { inlineImageStyles, inlineImageView } from './inline-image-view';
import { cleanSignature, hostedImage, inlineImageWidth, SIGNATURE_ATTRIBUTE, signatureTextOf } from '../utils/signature';
import { motionStyles } from '../utils/motion';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    indent: {
      indent: () => ReturnType;
      outdent: () => ReturnType;
    };
  }
}

/**
 * Where a quote, or a signature kept whole, sits in editor.getHTML(): an empty
 * placeholder that serializeEditorHtml fills from the document, so the editor
 * never serializes the block's markup itself. See QuotedMessage.
 */
const QUOTE_SLOT_ATTRIBUTE = 'data-alps-quote-slot';
const QUOTE_SLOT = `<div ${QUOTE_SLOT_ATTRIBUTE}=""></div>`;

interface QuotedMessageOptions {
  /** Whether the quote frame follows the app's theme, read when it is drawn. */
  themed: () => boolean;
  /** What the quote frame resolves the quote's `cid:` images against. */
  inlineImages: () => Pick<SanitizeOptions, 'mailbox' | 'messageUid' | 'messageStructure'>;
  /** Where one of the message's own images is, which may be in this page. */
  source: ImageSource;
  /** The Content-IDs of the parts a save let go: see discardedInlineIds. */
  discarded: () => readonly string[];
  /** Accessible title for the iframe containing the block. */
  title: string;
}

/**
 * The plain text of each block held whole, kept for the life of the node
 * object. The text/plain part is read on every edit, and a node the edit did not touch is
 * the same object as before, so the original is converted once.
 */
const plainTextOf = new WeakMap<ProseMirrorNode, string>();

/** The text of a quote or a whole signature, its separator as mail programs look for it. */
function heldText(node: ProseMirrorNode): string {
  let text = plainTextOf.get(node);
  if (text === undefined) {
    text = node.type.name === SignatureBlock.name
      // Images alone leave only the separator, which separates nothing.
      ? signatureTextOf(node.attrs.html).replace(/^--(?:\n|$)/, (dashes) => (dashes === '--' ? '' : '-- \n'))
      : htmlToPlainText(node.attrs.html);
    plainTextOf.set(node, text);
  }
  return text;
}

/** A block the editor keeps as markup and does not look inside. */
const isHeldWhole = (node: ProseMirrorNode) =>
  node.type.name === QuotedMessage.name || node.type.name === SignatureBlock.name;

/**
 * The list of discarded parts each quote was last found clear of. A node an
 * edit did not touch is the same object as before, so a quote is read again
 * only once it is new to the document or the list has changed.
 */
const clearedOf = new WeakMap<ProseMirrorNode, readonly string[]>();

type ImageSource = (id: string) => File | string | undefined;

// The editor stores only the Content-ID. A live image can use a local file
// or a part of this draft, never a URL supplied by pasted or saved HTML.
const InlineImage = TiptapNode.create<{ source: ImageSource; widthLabel: string }>({
  name: 'inlineImage',
  inline: true,
  group: 'inline',
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      cid: { parseHTML: () => null }, alt: { default: '' },
      width: { default: null, parseHTML: el => inlineImageWidth(el, 9999) },
    };
  },
  parseHTML() {
    return [{
      tag: 'img[src]',
      getAttrs: el => {
        const cid = cidFromUrl(el.getAttribute('src') || '');
        return cid && this.options.source(cid) ? { cid } : false;
      },
    }];
  },
  renderHTML({ node }) {
    return ['img', { src: 'cid:' + node.attrs.cid, alt: node.attrs.alt, width: node.attrs.width, style: 'max-width: 100%; height: auto;' }];
  },
  addNodeView() {
    return props => inlineImageView(props, this.options.source(props.node.attrs.cid), this.options.widthLabel);
  },
});

// Also runs after Undo, which can bring back nodes whose parts a draft
// save has already discarded. Map positions past any earlier deletions.
function clearDiscardedImages(state: EditorState, discarded: readonly string[]) {
  const lost = new Set(discarded);
  const tr = state.tr;
  state.doc.descendants((node, position) => {
    if (node.type.name === InlineImage.name && lost.has(node.attrs.cid)) {
      const from = tr.mapping.map(position);
      tr.delete(from, from + node.nodeSize);
    }
    if (!isHeldWhole(node) || clearedOf.get(node) === discarded) return;
    const html = withoutCidReferences(node.attrs.html, lost);
    if (html !== node.attrs.html) tr.setNodeMarkup(tr.mapping.map(position), undefined, { ...node.attrs, html });
    else clearedOf.set(node, discarded);
  });
  return tr;
}

/**
 * The original message in a reply or forward, held as one block the editor
 * does not look inside.
 *
 * Mail is laid out with tables, fonts, inline styles and images, and the
 * editor's schema has no node or mark for most of that. ProseMirror drops what
 * it cannot represent, so a quote loaded as ordinary content lost its
 * formatting as soon as the composer opened. Held as the markup generateQuote
 * built, it goes out as it came in, and can still be selected and deleted.
 *
 * That markup never becomes live DOM in this page. The quoting sanitizer
 * leaves remote image addresses as the sender wrote them, for the recipient,
 * and an image created in this document fetches its source even while
 * detached: a read receipt the reader's remote-content block exists to refuse.
 * So the quote is shown in a sandboxed frame through the display sanitizer,
 * renderHTML writes an empty placeholder in its place, and serializeEditorHtml
 * fills the placeholder from the document as a string.
 */
const QuotedMessage = TiptapNode.create<QuotedMessageOptions>({
  name: 'quotedMessage',
  group: 'block',
  atom: true,
  draggable: false,
  // Above the editor's own keymap, so the shortcuts below see a Backspace or
  // Delete beside a quote before the editor's join commands do.
  priority: 1000,

  addOptions() {
    return {
      themed: () => true,
      inlineImages: () => ({ mailbox: '', messageUid: '' }),
      source: () => undefined,
      discarded: () => [],
      title: 'Quote',
    };
  },

  addAttributes() {
    return {
      html: {
        default: '',
        rendered: false,
        // Set by the parse rule alone. Left to the editor, the attribute is
        // also read off a literal `html="…"` on the element, unsanitized, and
        // that reading wins over the rule's.
        parseHTML: () => null,
      },
    };
  },

  parseHTML() {
    return [
      {
        // A quote as generateQuote marks it, which includes a saved draft.
        // Sanitized again on the way in, because a draft reopened from the
        // server was not necessarily built by generateQuote.
        tag: `div[${QUOTE_ATTRIBUTE}]`,
        getAttrs: (el) => {
          const safe = sanitizeQuotedHTML(el.outerHTML);
          return safe ? { html: safe } : false;
        },
      },
    ];
  },

  renderHTML() {
    return ['div', { [QUOTE_SLOT_ATTRIBUTE]: '' }];
  },

  // The text/plain part of the message is editor.getText(), and a leaf node
  // contributes nothing to it without this.
  renderText({ node }) {
    return heldText(node);
  },

  addKeyboardShortcuts() {
    // A quote beside the caret is selected by the first press and deleted by
    // the next. The editor's own Backspace and Delete delete an adjacent atom
    // outright, which for a quote is the whole original gone for a key the
    // user meant for one character.
    const selectBeside = (side: 'before' | 'after') => () => {
      const { state } = this.editor;
      const { selection } = state;
      if (!(selection instanceof TextSelection) || !selection.$cursor) return false;
      const $cursor = selection.$cursor;
      if (side === 'after') {
        if ($cursor.parentOffset < $cursor.parent.content.size) return false;
        const pos = $cursor.after();
        if (state.doc.nodeAt(pos)?.type !== this.type) return false;
        return this.editor.commands.setNodeSelection(pos);
      }
      if ($cursor.parentOffset > 0) return false;
      const before = state.doc.resolve($cursor.before()).nodeBefore;
      if (before?.type !== this.type) return false;
      return this.editor.commands.setNodeSelection($cursor.before() - before.nodeSize);
    };
    return {
      Backspace: selectBeside('before'),
      'Mod-Backspace': selectBeside('before'),
      'Shift-Backspace': selectBeside('before'),
      Delete: selectBeside('after'),
      'Mod-Delete': selectBeside('after'),
    };
  },

  addProseMirrorPlugins() {
    const base = DOMSerializer.fromSchema(this.editor.schema);
    // A copy carries the quote as the markup it is, for whatever it is pasted
    // into: the placeholder renderHTML writes would paste as nothing. The
    // editor serializes a copy into a document with no browsing context, so
    // the quote's images load nothing here either.
    const markupOf = (node: ProseMirrorNode) => inertElement(node.attrs.html);
    const clipboardSerializer = new DOMSerializer(
      { ...base.nodes, [this.name]: markupOf, [SignatureBlock.name]: markupOf },
      base.marks,
    );
    return [
      new Plugin({
        key: new PluginKey(this.name),
        props: {
          clipboardSerializer,
          // Pasted markup is content, never a quote. A quote's references
          // belong to the message it was built for — its `cid:` parts, and the
          // reader's rewrites of them if it was copied out of the reader — and
          // the composer pasting it may hold none of them. Markup copied from
          // this editor is stripped too, so a cut quote pastes back as text the
          // schema keeps; a quote is moved whole by dragging it.
          transformPastedHTML: unmarkBlocks,
        },
        // A quote that comes back once a save has let its images go, as by
        // Undo after the quote was deleted, comes back without them: the
        // composer no longer holds those parts, and a reference to one would
        // go out as a broken image. Not an edit of its own to undo, as when
        // the store applies the same list (see `updated`).
        appendTransaction: (transactions, _before, state) => {
          const discarded = this.options.discarded();
          if (!discarded.length || !transactions.some((tr) => tr.docChanged)) return null;
          const tr = clearDiscardedImages(state, discarded);
          return tr.docChanged ? tr.setMeta('addToHistory', false) : null;
        },
      }),
    ];
  },

  addNodeView() {
    const { themed, inlineImages, source, title } = this.options;
    return ({ node }) => {
      const { inlineParts, release } = heldImages(node.attrs.html, source);
      return blockFrame('quoted-message', title, themed(),
        sanitizeMessageHTML(node.attrs.html, { ...inlineImages(), inlineParts, allowRemoteResources: false }), release);
    };
  },
});

/**
 * The images of a block that are in this page and not on the server, as those
 * of an encrypted draft are: a URL for each Content-ID, until `release`.
 */
function heldImages(markup: string, source: ImageSource): { inlineParts: Map<string, string>; release: () => void } {
  const inlineParts = new Map<string, string>();
  for (const id of cidReferencesOf(markup)) {
    const image = source(id);
    if (image instanceof File) inlineParts.set(id, URL.createObjectURL(image));
    else if (image?.startsWith('data:')) inlineParts.set(id, image);
  }
  return { inlineParts, release: () => inlineParts.forEach(url => URL.revokeObjectURL(url)) };
}

/** A block held whole, shown in a frame that is sized to its content. */
function blockFrame(className: string, title: string, theme: boolean, srcdoc: string, release: () => void): NodeView {
  const dom = document.createElement('div');
  dom.className = `held-block ${className}`;
  dom.contentEditable = 'false';

  // No scripts; same origin only so the frame can be sized to its content.
  // Out of the tab order, frame and its links alike: Tab goes from the body
  // to the send row, and a key pressed with focus inside the frame would
  // reach neither the editor nor the composer's shortcuts.
  render(html`<iframe
    title=${title}
    sandbox="allow-same-origin"
    tabindex="-1"
    .srcdoc=${srcdoc}
    @load=${(e: Event) => {
      const frame = e.target as HTMLIFrameElement;
      setupIframeSizing(frame, theme);
      fitQuoteWidth(frame, dom);
    }}
  ></iframe>`, dom);

  return {
    dom,
    ignoreMutation: () => true,
    // The frame's observers watch its document and this block, and
    // nothing else lets go of them: a quote deleted, or a composer closed,
    // kept both alive and measuring.
    destroy: () => {
      const frame = dom.querySelector('iframe') as ObservedFrame | null;
      frame?._ro?.disconnect();
      frame?._widthRo?.disconnect();
      release();
    },
  };
}

/**
 * The user's signature when it has a layout: tables, styles, images on the
 * web. The editor's schema would take it apart as it would a quote, so it is
 * held the same way, beside which it inherits the quote's keys and copying.
 *
 * Unlike a quote's, its images are the user's own, so the ones on the web are
 * shown, through the proxy. The embedded ones are parts of this message, found
 * as any image in the body is.
 */
const SignatureBlock = QuotedMessage.extend<QuotedMessageOptions>({
  name: 'signatureBlock',

  parseHTML() {
    return [
      {
        tag: `div[${SIGNATURE_ATTRIBUTE}]`,
        getAttrs: (el) => {
          const safe = cleanSignature(el.innerHTML, (src) => (hostedImage(src) || cidFromUrl(src) ? src : null));
          return safe ? { html: `<div class="alps-signature" ${SIGNATURE_ATTRIBUTE}="">${safe}</div>` } : false;
        },
      },
    ];
  },

  // The quote's own plugin already covers both kinds of block.
  addProseMirrorPlugins: () => [],

  addNodeView() {
    const { themed, source, title } = this.options;
    return ({ node }) => {
      const partUrls: string[] = [];
      const { inlineParts, release } = heldImages(node.attrs.html, source);
      const markup = cleanSignature(node.attrs.html, (src) => {
        const id = cidFromUrl(src);
        if (!id) return hostedImage(src) ? src : null;
        if (inlineParts.has(id)) return inlineParts.get(id)!;
        const image = source(id);
        if (typeof image !== 'string') return null;
        partUrls.push(image);
        return image;
      });
      return blockFrame('signature-block', title, themed(),
        sanitizeMessageHTML(markup, { mailbox: '', messageUid: '', allowRemoteResources: true, partUrls, flush: true }), release);
    };
  },
});

/** A quote's frame, with the observers that size it. */
type ObservedFrame = HTMLIFrameElement & { _ro?: ResizeObserver; _widthRo?: ResizeObserver };

/**
 * Lets a quote wider than the composer scroll sideways.
 *
 * setupIframeSizing locks a frame to its container's width and leaves wide
 * content to scroll inside the frame, which is right for the reader and out of
 * reach here: the frame takes no pointer events, so that a click on the quote
 * selects it. So the frame is widened to its content instead, and the block
 * around it scrolls, which the wheel and the scrollbar both reach. The frame
 * is measured at the block's width each time, so content that fits the block
 * again once it grows is not held at an old width.
 */
function fitQuoteWidth(frame: ObservedFrame, block: HTMLElement): void {
  const doc = frame.contentDocument;
  if (!doc?.body) return;
  // Each load of the frame calls this again, as setupIframeSizing is called
  // again, and the observer of the load before must not outlive it.
  frame._widthRo?.disconnect();
  const fit = () => {
    frame.style.width = '100%';
    const width = Math.max(doc.documentElement?.scrollWidth || 0, doc.body?.scrollWidth || 0);
    if (width > block.clientWidth) frame.style.width = `${Math.ceil(width)}px`;
  };
  fit();
  const observer = new ResizeObserver(fit);
  observer.observe(doc.body);
  observer.observe(block);
  frame._widthRo = observer;
}

/** The markup in a `<div>` of a document with no browsing context, so an
 * image in it fetches nothing. A serializer takes an element, not a fragment. */
function inertElement(markup: string): HTMLDivElement {
  const doc = new DOMParser().parseFromString(markup, 'text/html');
  const wrapper = doc.createElement('div');
  while (doc.body.firstChild) wrapper.appendChild(doc.body.firstChild);
  return wrapper;
}

/** The markup with every mark of a block removed, so no parse rule takes it for one. */
function unmarkBlocks(markup: string): string {
  const marks = [QUOTE_ATTRIBUTE, SIGNATURE_ATTRIBUTE, QUOTE_SLOT_ATTRIBUTE];
  if (!marks.some((mark) => markup.includes(mark))) return markup;
  const doc = new DOMParser().parseFromString(markup, 'text/html');
  for (const el of doc.querySelectorAll(marks.map((mark) => `[${mark}]`).join())) {
    for (const mark of marks) el.removeAttribute(mark);
  }
  return doc.body.innerHTML;
}

/**
 * The editor's HTML with each quoted original, and a signature kept whole,
 * written into its place.
 *
 * Whatever is saved or sent must come from here rather than editor.getHTML(),
 * which leaves an empty placeholder where each quote is. The quotes are read
 * off the document in order and spliced in as strings, so the editor never
 * serializes a quote's markup and nothing here parses it: an edit costs the
 * same whatever the size of the original.
 *
 * The directions the editor shows are written into the HTML first, for the
 * recipient's client: see TextDirection and Indent.
 */
function serializeEditorHtml(editor: Editor): string {
  let html = editor.getHTML();
  if (/<(?:blockquote|ul|ol)\b|margin-inline-start\s*:/.test(html)) {
    const body = new DOMParser().parseFromString(html, 'text/html').body;
    // The editor resolves an automatic quote or list with a decoration, which
    // getHTML() leaves out. Written in here, the recipient sees what the user
    // saw, and the marker lets a reopened draft stay automatic.
    applyAutoDirections(body, true);
    // An indent is a logical margin in the editor, so it follows a
    // right-to-left paragraph to its right. Gmail, Outlook and Yahoo drop
    // logical properties from mail they receive, so it goes out as a margin
    // on the side the paragraph resolves to.
    const resolve = createDOMDirectionResolver();
    for (const block of body.querySelectorAll<HTMLElement>('[style]')) {
      const indent = block.style.marginInlineStart;
      if (!indent) continue;
      const side = resolve(block) === 'rtl' ? 'margin-right' : 'margin-left';
      block.style.removeProperty('margin-inline-start');
      block.style.setProperty(side, indent);
    }
    html = body.innerHTML;
  }
  if (!html.includes(QUOTE_SLOT)) return html;
  const quotes: string[] = [];
  editor.state.doc.descendants((node) => {
    if (isHeldWhole(node)) quotes.push(node.attrs.html);
    return true;
  });
  return html.split(QUOTE_SLOT).reduce((out, part, i) => out + (i ? quotes[i - 1] ?? '' : '') + part, '');
}

/**
 * Editor content parsed from HTML by the editor's own schema, without the
 * editor's whitespace pass.
 *
 * Handed a string, the editor first deletes every text node that is only a
 * newline, throughout the markup, and a quote is read off its element after
 * that: `<b>Total:</b>\n<span>$5</span>` went out as `Total:$5`. Parsed here,
 * in an inert document, the quote is read as it was written.
 *
 * Markup made from plain text by paragraphsOf keeps its spaces: the parser
 * otherwise drops the space at the end of a paragraph and at the start of a
 * line, and runs of spaces, and the text the editor gives back would not be
 * the text it was given. HTML, a saved draft's included, is read as HTML, its
 * spaces collapsed as a browser collapses them.
 */
function contentFromHtml(schema: Schema, markup: string, preserveWhitespace = false): JSONContent {
  const body = new DOMParser().parseFromString(markup, 'text/html').body;
  const doc = SchemaParser.fromSchema(schema).parse(body, { preserveWhitespace }).toJSON();
  // A block with no direction of its own inside one that has a fixed
  // direction takes it, through every level, so that it is written out when
  // the draft is saved: see TextDirection.
  const inheritDir = (node: JSONContent, parentDir?: string | null) => {
    const direction = node.attrs?.dir ?? parentDir;
    if (node.attrs?.dir === null && (direction === 'ltr' || direction === 'rtl')) {
      node.attrs.dir = direction;
    }
    node.content?.forEach((child) => inheritDir(child, direction));
  };
  inheritDir(doc);
  return doc;
}

/**
 * The indent a block was saved with. It went out as a margin on the side its
 * direction starts from, and is read back from there; a zero edge of a
 * `margin` shorthand must not hide the other.
 */
function readIndent(element: HTMLElement) {
  const side = createDOMDirectionResolver()(element) === 'rtl' ? 'right' : 'left';
  const properties = ['margin-inline-start', `margin-${side}`, `margin-${side === 'right' ? 'left' : 'right'}`];
  for (const property of properties) {
    const value = parseInt(element.style.getPropertyValue(property), 10) || 0;
    if (value) return { property, value, side };
  }
  return { property: '', value: 0, side };
}

/**
 * Plain text as the editor's paragraphs, escaped so that it reads as it was
 * typed: a line with `<b>` or `a<b` in it is text, not markup.
 *
 * A blank line ends a paragraph and any other line break is a `<br>` within
 * one, as in the signature an HTML message is given. The editor's text, which
 * is the message's text/plain part, separates paragraphs with a blank line: a
 * paragraph a line put a blank line between every two, and a separator `-- `
 * alone in its paragraph lost its space.
 */
function paragraphsOf(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n\n')
    .map(block => `<p>${block.split('\n').map(escapeHtml).join('<br>')}</p>`)
    .join('');
}

/**
 * A text-only original is quoted as an editable blockquote, so it can be
 * trimmed, and the editor's blockquote kept none of what marks it as a quote
 * to the recipient's client: the `gmail_quote` class and the bar down its
 * left. Both are kept on the node and go out with it. A declaration in the
 * style that loads something, a `url()` however it is written, is dropped, as
 * the quote sanitizer drops it: pasted markup comes this way too, and a
 * background is a fetch on the recipient's side.
 */
const QuoteBar = Extension.create({
  name: 'quoteBar',
  addGlobalAttributes() {
    return [
      {
        types: ['blockquote'],
        attributes: {
          class: {
            default: null,
            parseHTML: (element) => element.getAttribute('class'),
            renderHTML: (attributes) => (attributes.class ? { class: attributes.class } : {}),
          },
          style: {
            default: null,
            parseHTML: (element) => {
              // Without a direction the editor itself wrote, so an automatic
              // quote stays automatic once reopened.
              const style = getAuthoredStyle(element);
              if (!style) return null;
              const indent = readIndent(element);
              if (!indent.value) return stripCssUrls(style) || null;
              // The indent attribute owns this offset. Kept in the quote's own
              // style as well, Outdent would leave it behind.
              const base = element.ownerDocument.createElement('div');
              base.style.cssText = style;
              const baseline = element.classList.contains('gmail_quote') ? '0.8ex' : '0px';
              base.style.setProperty(indent.property, baseline);
              return stripCssUrls(base.style.cssText) || null;
            },
            renderHTML: (attributes) => (attributes.style ? { style: attributes.style } : {}),
          },
        },
      },
    ];
  },
});

const FontSize = Extension.create({
  name: 'fontSize',
  addOptions() {
    return { types: ['textStyle'] };
  },
  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          fontSize: {
            default: null,
            parseHTML: element => element.style.fontSize?.replace(/['"]+/g, ''),
            renderHTML: attributes => {
              if (!attributes.fontSize) return {};
              return { style: `font-size: ${attributes.fontSize}` };
            },
          },
        },
      },
    ];
  },
  addCommands() {
    return {
      setFontSize: fontSize => ({ chain }) => {
        return chain().setMark('textStyle', { fontSize }).run();
      },
      unsetFontSize: () => ({ chain }) => {
        return chain().setMark('textStyle', { fontSize: null }).removeEmptyTextStyle().run();
      },
    };
  },
});

/**
 * Each block keeps the direction its author gave it, and one left automatic
 * is laid out by its own first letter, whatever the interface's language.
 *
 * Every block is written with a `dir`: the one it was given, or `auto`. A
 * block with none, pasted or typed into a quote whose direction is fixed,
 * takes the quote's, so it goes out the way it was shown. A browser lays out
 * an automatic quote or list by its first letter, but skips every paragraph
 * inside it, since each carries a `dir`. The plugin below resolves such a
 * quote or list, and the editor itself, from their content instead, and
 * decorates them with the answer.
 */
const TextDirection = Extension.create({
  name: 'messageTextDirection',
  addGlobalAttributes() {
    return [{
      types: ['paragraph', 'heading', 'blockquote', 'listItem', 'bulletList', 'orderedList'],
      attributes: {
        dir: {
          default: null,
          parseHTML: (element) => {
            for (let node: HTMLElement | null = element; node; node = node.parentElement) {
              // The nearest direction an author set wins over any farther up.
              const direction = getAuthoredDirection(node);
              if (direction) return direction;
            }
            // None: the block inherits from wherever it lands, which is not
            // the same as an explicit auto. See appendTransaction below.
            return null;
          },
          renderHTML: (attributes) => ({ dir: attributes.dir || 'auto' }),
        },
      },
    }];
  },
  addProseMirrorPlugins() {
    const key = new PluginKey<ReturnType<typeof directionsFor>>('messageDirection');
    function directionsFor(doc: ProseMirrorNode) {
      const resolve = createDirectionResolver<ProseMirrorNode>((node) => ({
        text: node.isText ? node.text : undefined,
        direction: node.attrs.dir,
        children: node.content.content,
      }));
      const decorations: Decoration[] = [];
      doc.descendants((node, position) => {
        if (['blockquote', 'listItem', 'bulletList', 'orderedList'].includes(node.type.name)
          && node.attrs.dir !== 'ltr' && node.attrs.dir !== 'rtl') {
          const direction = resolve(node);
          if (direction) {
            decorations.push(Decoration.node(position, position + node.nodeSize, {
              [AUTO_DIRECTION_ATTRIBUTE]: direction,
              style: `direction: ${direction}`,
            }));
          }
        }
      });
      return { decorations: DecorationSet.create(doc, decorations), direction: resolve(doc) ?? 'ltr' };
    }
    return [new Plugin({
      key,
      appendTransaction: (transactions, _oldState, newState) => {
        if (!transactions.some((tr) => tr.docChanged)) return null;
        let tr: typeof newState.tr | null = null;
        const inheritDir = (node: ProseMirrorNode, position: number, parentDir?: string | null) => {
          // A pasted container's own blocks still have no direction during
          // this walk, so the inherited one is carried down to them. An
          // explicit auto starts a subtree that follows its own content.
          const direction = node.attrs.dir ?? parentDir;
          if (node.attrs.dir === null && (direction === 'ltr' || direction === 'rtl')) {
            tr ??= newState.tr;
            tr.setNodeMarkup(position, undefined, { ...node.attrs, dir: direction });
          }
          node.forEach((child, offset) => inheritDir(child, position + 1 + offset, direction));
        };
        inheritDir(newState.doc, -1);
        return tr;
      },
      state: {
        init: (_config, state) => directionsFor(state.doc),
        apply: (transaction, previous) => transaction.docChanged ? directionsFor(transaction.doc) : previous,
      },
      props: {
        decorations: (state) => key.getState(state)?.decorations,
        attributes: (state) => ({ style: `direction: ${key.getState(state)?.direction ?? 'ltr'}` }),
      },
    })];
  },
});

const Indent = Extension.create({
  name: 'indent',
  addOptions() {
    return {
      types: ['paragraph', 'heading', 'blockquote'],
      minIndent: 0,
      maxIndent: 240,
      step: 40,
    };
  },
  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          indent: {
            default: 0,
            parseHTML: element => readIndent(element).value,
            // Logical, so the indent follows a right-to-left block to its
            // right. serializeEditorHtml writes it out as a physical margin.
            renderHTML: attributes => {
              if (!attributes.indent) return {};
              return { style: `margin-inline-start: ${attributes.indent}px` };
            },
          },
        },
      },
    ];
  },
  addCommands() {
    return {
      indent: () => ({ tr, state, dispatch, editor }: any) => {
        if (editor.can().sinkListItem('listItem')) {
          return editor.chain().sinkListItem('listItem').run();
        }
        let indentApplied = false;
        state.doc.nodesBetween(state.selection.from, state.selection.to, (node: any, pos: number) => {
          if (this.options.types.includes(node.type.name)) {
            const currentIndent = node.attrs.indent || 0;
            if (currentIndent < this.options.maxIndent) {
              if (dispatch) tr.setNodeMarkup(pos, null, { ...node.attrs, indent: currentIndent + this.options.step });
              indentApplied = true;
            }
          }
        });
        return indentApplied;
      },
      outdent: () => ({ tr, state, dispatch, editor }: any) => {
        if (editor.can().liftListItem('listItem')) {
          return editor.chain().liftListItem('listItem').run();
        }
        let outdentApplied = false;
        state.doc.nodesBetween(state.selection.from, state.selection.to, (node: any, pos: number) => {
          if (this.options.types.includes(node.type.name)) {
            const currentIndent = node.attrs.indent || 0;
            if (currentIndent > this.options.minIndent) {
              if (dispatch) tr.setNodeMarkup(pos, null, { ...node.attrs, indent: Math.max(this.options.minIndent, currentIndent - this.options.step) });
              outdentApplied = true;
            }
          }
        });
        return outdentApplied;
      },
    } as any;
  },
});

@customElement('alps-message-composer')
export class AlpsMessageComposer extends LitElement {
  @consume({ context: i18nContext })
  i18nStore!: I18nStore;

  @property({ type: Boolean }) isSending = false;
  @property({ type: String }) text = '';
  @property({ type: String }) htmlText = '';
  @property({ type: String }) format: 'html' | 'text' = 'text';
  /** The text the message opened with, as the compose window keeps it. */
  @property({ attribute: false }) initialText = '';

  /**
   * The plain text the editor's content stands for, while the textarea holds
   * the message: what it held when the textarea took over, and so what the
   * switch back to HTML compares the textarea with. A reply's text and its
   * editor never read alike, its quote `> ` lines in one and a block in the
   * other, so the editor's own text could not tell whether anything had been
   * typed. Null when that is not known.
   */
  private syncedText: string | null = null;

  /** Sources omitted by a completed save, also removed from the live quote. */
  @property({ attribute: false }) discardedInlineIds: string[] = [];

  @property({ attribute: false }) imageSource: ImageSource = () => undefined;

  @state() private attachments: Attachment[] = [];

  @state() private bubbleMenuState: 'view' | 'edit' = 'view';
  @state() private activeLinkUrl = '';
  @state() private activeLinkText = '';

  private replyInputRef: Ref<HTMLTextAreaElement> = createRef();
  private editorContainerRef: Ref<HTMLDivElement> = createRef();
  private bubbleMenuRef: Ref<HTMLDivElement> = createRef();
  public editor?: Editor;

  /**
   * Focuses the body, with the caret at its start: where a new message, or a
   * reply above its quote, begins. `keepCaret` leaves the caret where the user
   * put it, for a return to the window or a toolbar action; moved to the
   * start, a link from the toolbar went in before the text it followed.
   */
  public focusEditor(keepCaret = false) {
    if (this.format === 'html' && this.editor && !this.editor.isDestroyed) {
      this.editor.commands.focus(keepCaret ? null : 'start');
      // The command only places the caret now and focuses on the next frame; a
      // key pressed before that frame would go to whatever held focus.
      this.editor.view.focus();
    } else if (this.replyInputRef.value) {
      this.replyInputRef.value.focus();
      if (!keepCaret) this.replyInputRef.value.setSelectionRange(0, 0);
    }
  }

  /**
   * The message a quote's `cid:` images belong to, for the frame to show
   * them: a forwarded original, or the draft a forward was saved into.
   */
  @property({ attribute: false }) quoteSource?: QuoteSource;

  @consume({ context: settingsContext })
  settingsStore?: SettingsStore;

  public hasSelection(): boolean {
    if (this.format === 'html' && this.editor && !this.editor.isDestroyed) {
      // A selected quote is not text: nothing to prefill a link with.
      const { selection } = this.editor.state;
      return !selection.empty && !(selection instanceof NodeSelection);
    }
    const textarea = this.replyInputRef.value;
    if (textarea) {
      return textarea.selectionStart !== textarea.selectionEnd;
    }
    return false;
  }

  public getSelectionText(): string {
    if (this.format === 'html' && this.editor && !this.editor.isDestroyed) {
      if (this.editor.state.selection.empty) return '';
      const { from, to } = this.editor.state.selection;
      return this.editor.state.doc.textBetween(from, to, ' ');
    }
    const textarea = this.replyInputRef.value;
    if (textarea) {
      return textarea.value.substring(textarea.selectionStart, textarea.selectionEnd);
    }
    return '';
  }

  public getActiveLink(): string | null {
    if (this.format === 'html' && this.editor && !this.editor.isDestroyed) {
      if (this.editor.isActive('link')) {
        return this.editor.getAttributes('link').href || null;
      }
    }
    return null;
  }

  private _getLinkDetails() {
    if (!this.editor || this.editor.isDestroyed || !this.editor.isActive('link')) return { url: '', text: '', range: null };
    const url = this.editor.getAttributes('link').href || '';
    const range = getMarkRange(this.editor.state.selection.$from, this.editor.schema.marks.link);
    let text = '';
    if (range) {
      text = this.editor.state.doc.textBetween(range.from, range.to, ' ');
    }
    return { url, text, range };
  }

  private _enterEditMode() {
    const details = this._getLinkDetails();
    this.activeLinkUrl = details.url;
    this.activeLinkText = details.text;
    this.bubbleMenuState = 'edit';
  }

  private _applyBubbleLink(e: Event) {
    e.preventDefault();
    const urlInput = this.shadowRoot?.querySelector('#bubbleUrl') as HTMLInputElement;
    const textInput = this.shadowRoot?.querySelector('#bubbleText') as HTMLInputElement;
    const newUrl = urlInput?.value || '';
    const newText = textInput?.value || '';

    if (!newUrl || !this.editor || this.editor.isDestroyed) return;

    const details = this._getLinkDetails();
    if (details.range) {
      if (newText !== details.text) {
        this.editor.chain()
          .focus()
          .setTextSelection({ from: details.range.from, to: details.range.to })
          .insertContent(newText)
          .setTextSelection({ from: details.range.from, to: details.range.from + newText.length })
          .setLink({ href: newUrl })
          .run();
      } else {
        this.editor.chain()
          .focus()
          .setLink({ href: newUrl })
          .run();
      }
    }
    this.bubbleMenuState = 'view';
  }

  public get messageText(): string {
    return this.text;
  }

  public get messageHtml(): string {
    return this.htmlText;
  }

  public getAttachments(): Attachment[] {
    return this.attachments;
  }

  private _handleI18nChange = () => {
    this.requestUpdate();
  };

  connectedCallback() {
    super.connectedCallback();
    this.updateComplete.then(() => {
      if (!this.isConnected) return;
      this.i18nStore?.addEventListener('change', this._handleI18nChange);
      this.settingsStore?.addEventListener('change', this._handleSettingsChange);
    });
  }

  firstUpdated() {
    this.initEditor();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.i18nStore?.removeEventListener('change', this._handleI18nChange);
    this.settingsStore?.removeEventListener('change', this._handleSettingsChange);
    this.editor?.destroy();
  }

  /** Whether message frames follow the app's theme, from the store when one is
   * provided and the saved settings otherwise. */
  private _themed(): boolean {
    return this.settingsStore?.getState().themeIframeContent ?? !!readUserSettings().themeIframeContent;
  }

  /**
   * Re-themes every quote frame, as the reader does its frames. A frame is
   * themed when it loads, and the composer stays open across a change of
   * theme: it is docked beside the routes, not inside one.
   */
  private _handleSettingsChange = () => {
    const themed = this._themed();
    this.shadowRoot?.querySelectorAll<HTMLIFrameElement>('.held-block iframe').forEach((frame) => {
      applyThemeToIframe(frame, themed);
    });
  };

  updated(changedProperties: PropertyValues) {
    if (changedProperties.has('discardedInlineIds') && this.editor && this.discardedInlineIds.length) {
      const transaction = clearDiscardedImages(this.editor.state, this.discardedInlineIds);
      if (transaction.docChanged) {
        // The store already reconciled this HTML as part of the save result.
        this.editor.view.dispatch(transaction.setMeta('preventUpdate', true).setMeta('addToHistory', false));
        this.htmlText = serializeEditorHtml(this.editor);
      }
    }
    if (changedProperties.has('isSending') && this.editor) {
      // Pass emitUpdate=false: TipTap v3's setEditable emits an "update" event by
      // default, which fires onUpdate. In plaintext mode that would overwrite the
      // user's text with the editor's stale, HTML-derived content right before the
      // message is assembled for sending. See GitHub issue #6.
      this.editor.setEditable(!this.isSending, false);
    }
    if (changedProperties.has('format')) {
      const oldFormat = changedProperties.get('format');
      if (oldFormat === 'text' && this.format === 'html') {
        const synced = this.syncedText;
        this.syncedText = null;
        const untouched = synced !== null && this.text === synced;
        if (this.editor && !untouched && this._rewriteAroundBlocks(synced)) {
          // Rewritten around the quote and the signature, which stay as they
          // are: see _rewriteAroundBlocks.
        } else if (this.editor && !untouched && this.editor.getText() !== this.text) {
          this.editor.commands.setContent(contentFromHtml(this.editor.schema, paragraphsOf(this.text), true));
          this.htmlText = serializeEditorHtml(this.editor);
        } else if (this.editor && !this.htmlText) {
          // A draft saved as plain text reopens with no HTML part, and the
          // editor, which read its text when the composer opened, can already
          // hold it, as it holds a single line. Its content does not change
          // and it announces nothing, so the HTML part is made and announced
          // here: the compose window saves and sends what it is told.
          this.htmlText = serializeEditorHtml(this.editor);
          this.dispatchEvent(new CustomEvent('text-changed', {
            detail: { text: this.text, html: this.htmlText },
            bubbles: true,
            composed: true
          }));
        }
      } else if (oldFormat === 'html' && this.format === 'text') {
        if (this.editor) {
          this.text = this.editor.getText();
          this.syncedText = this.text;
          // Announced, as the switch the other way is: the window saves and
          // sends the text it last heard, which was the opening text of a
          // reply, its quote in `> ` lines, until the user typed.
          this.dispatchEvent(new CustomEvent('text-changed', {
            detail: { text: this.text, html: this.htmlText },
            bubbles: true,
            composed: true
          }));
        }
      }
    }
  }

  /**
   * Makes HTML of the text around the blocks the editor holds whole, and keeps
   * each block whose own text is still in the message: what was typed in plain
   * text, a reply written above its quote, goes in as the text has it, and the
   * quote and the signature, with their tables, fonts and images, are not made
   * into paragraphs. A block whose text was changed becomes the text it is
   * now. False, changing nothing, when no block is left to keep.
   */
  private _rewriteAroundBlocks(synced: string | null): boolean {
    const editor = this.editor;
    if (!editor || !synced) return false;
    /** Where `part` stands in `text` as lines of its own, from `from` on. */
    const linesAt = (text: string, part: string, from: number) => {
      for (let at = text.indexOf(part, from); at >= 0; at = text.indexOf(part, at + 1)) {
        const end = at + part.length;
        if ((!at || text[at - 1] === '\n') && (end === text.length || text[end] === '\n')) return at;
      }
      return -1;
    };

    // Where each block's text starts and ends in the text the editor stood
    // for. A signature reads the same there. A quote does not, its `> ` lines
    // in one and a block in the other, so it is found by its first line and
    // runs to the next block or the end.
    const blocks: { at: number; size: number; start: number; end: number; quote: boolean }[] = [];
    let from = 0;
    editor.state.doc.forEach((node, at) => {
      if (!isHeldWhole(node)) return;
      const quote = node.type.name === QuotedMessage.name;
      const text = quote ? heldText(node).split('\n').map(line => line.trim()).find(Boolean) : heldText(node);
      const start = !text ? -1 : quote ? synced.indexOf(text, from) : linesAt(synced, text, from);
      if (start < 0) return;
      from = start + text!.length;
      blocks.push({ at, size: node.nodeSize, start, end: from, quote });
    });
    blocks.forEach((block, i) => {
      if (block.quote) block.end = blocks[i + 1]?.start ?? synced.length;
    });

    // The gaps between the blocks that are kept, in the document, in the text
    // the editor stood for, and in the text as it is now.
    const gaps: { doc: [number, number]; was: string; now: string }[] = [];
    let last = { doc: 0, synced: 0, text: 0 };
    for (const { at, size, start, end, quote } of blocks) {
      const part = synced.slice(start, end);
      const found = !quote ? linesAt(this.text, part, last.text)
        : end < synced.length ? this.text.indexOf(part, last.text)
        : this.text.endsWith(part) && this.text.length - part.length >= last.text ? this.text.length - part.length : -1;
      if (found < 0) continue;
      gaps.push({ doc: [last.doc, at], was: synced.slice(last.synced, start), now: this.text.slice(last.text, found) });
      last = { doc: at + size, synced: end, text: found + part.length };
    }
    if (!gaps.length) return false;
    gaps.push({ doc: [last.doc, editor.state.doc.content.size], was: synced.slice(last.synced), now: this.text.slice(last.text) });

    // From the last to the first, so the positions before stay as they are.
    const chain = editor.chain();
    for (const { doc: [start, end], was, now } of gaps.reverse()) {
      if (was === now) continue;
      if (start < end) chain.deleteRange({ from: start, to: end });
      // The line break that ends the block before is not a line of the gap.
      const text = start ? now.replace(/^\n/, '') : now;
      if (text) chain.insertContentAt(start, contentFromHtml(editor.schema, paragraphsOf(text), true).content ?? []);
    }
    chain.run();
    return true;
  }

  private initEditor() {
    if (!this.editorContainerRef.value) return;
    const extensions = [
        StarterKit.configure({
          link: { openOnClick: false }
        }),
        TextAlign.configure({
          types: ['heading', 'paragraph'],
        }),
        TextStyle,
        Color,
        FontSize,
        TextDirection,
        Indent,
        QuoteBar,
        InlineImage.configure({
          source: id => this.imageSource(id),
          widthLabel: this.i18nStore?.t('messageComposer.imageWidth') || 'Image width',
        }),
        QuotedMessage.configure({
          themed: () => this._themed(),
          inlineImages: () => ({
            mailbox: this.quoteSource?.mailbox ?? '',
            messageUid: this.quoteSource?.uid ?? '',
            messageStructure: this.quoteSource?.structure,
          }),
          source: id => this.imageSource(id),
          discarded: () => this.discardedInlineIds,
          title: this.i18nStore?.t('messageComposer.quote') || 'Quote',
        }),
        SignatureBlock.configure({
          themed: () => this._themed(),
          source: id => this.imageSource(id),
          title: this.i18nStore?.t('settings.identity.signature') || 'Signature',
        }),
        BubbleMenu.configure({
          element: this.bubbleMenuRef.value,
          options: {
            placement: 'bottom',
          },
          shouldShow: ({ editor }) => {
            if (this.bubbleMenuState === 'edit') return true;
            return editor.isActive('link');
          },
        }),
    ];
    // With no HTML part the editor is made of the text, in either format. In
    // plain text it was made of the text read as markup, and the switch to
    // HTML showed that: `a<b` gone, `<b>` turned bold.
    const fromText = !this.htmlText;
    const initial = this.htmlText || paragraphsOf(this.text);
    this.editor = new Editor({
      element: this.editorContainerRef.value,
      extensions,
      // Parsed here rather than by the editor: see contentFromHtml. The schema
      // is the same one the editor builds from these extensions.
      content: contentFromHtml(getSchema(extensions), initial, fromText),
      editorProps: { attributes: { dir: 'auto' } },
      // The editor's stylesheet goes into document.head, which this shadow root
      // never sees; the rules it needs are in this component's own CSS.
      injectCSS: false,
      onUpdate: ({ editor, transaction }) => {
        // The TipTap editor is only the source of truth in HTML mode. In plaintext
        // mode the <textarea> owns the content, so ignore editor updates there;
        // otherwise a programmatic editor update (e.g. setEditable(false) on send)
        // would clobber the user's plaintext with stale, HTML-derived text.
        // See GitHub issue #6.
        if (this.format !== 'html') return;
        this.htmlText = serializeEditorHtml(editor);
        this.text = editor.getText();
        this.dispatchEvent(new CustomEvent('text-changed', {
          detail: {
            text: this.text,
            html: this.htmlText,
            // A change the transaction did not make itself is the editor's
            // own, made by a plugin after it: the empty paragraph after a
            // quote that ends the message, added on the first transaction,
            // when the compose window gives the editor the keyboard. It is
            // announced as `initial`, as no edit of the user's; counted as
            // one, every reply and forward was saved as a draft as it opened.
            ...(!transaction.docChanged && { initial: true }),
          },
          bubbles: true,
          composed: true
        }));
      },
      onTransaction: ({ editor }) => {
        if (!editor.isActive('link') && this.bubbleMenuState === 'edit') {
          this.bubbleMenuState = 'view';
        }
        this.requestUpdate();
      }
    });
    // No update event: in plaintext mode one would overwrite the textarea's
    // text with the editor's, as `updated` says of the same call.
    this.editor.setEditable(!this.isSending, false);
    // In plain text the textarea holds the message, and the editor stands for
    // its opening text: the text as it opened, or the text the editor was
    // made of. A message restored with text typed in an earlier session, its
    // HTML older than that, is neither, and is not known.
    if (this.format !== 'html' && (fromText || this.text === this.initialText)) this.syncedText = this.text;
    if (fromText && this.format === 'html' && this.text.trim()) {
      // A draft saved as plain text opens here with no HTML part, and the
      // editor that read its text announces nothing until the first edit. So
      // the HTML part is made and announced now, as `updated` does on the
      // switch to HTML: the compose window saves and sends what it is told.
      // Unlike the switch, it is no edit of the user's, and is announced as
      // `initial` so the window does not count it as one: the draft has not
      // changed, and saved again for being opened it was stored anew, under
      // a new UID. A new message, with no text, has nothing to make one of.
      this.htmlText = serializeEditorHtml(this.editor);
      this.dispatchEvent(new CustomEvent('text-changed', {
        detail: { text: this.text, html: this.htmlText, initial: true },
        bubbles: true,
        composed: true
      }));
    }
    this.requestUpdate();
  }

  public clear() {
    if (this.replyInputRef.value) {
      this.replyInputRef.value.value = '';
    }
    this.text = '';
    this.htmlText = '';
    if (this.editor && !this.editor.isDestroyed) {
      this.editor.commands.clearContent();
    }
    this.attachments = [];
    this.dispatchEvent(new CustomEvent('text-changed', {
      detail: { text: '', html: '' },
      bubbles: true,
      composed: true
    }));
  }

  public insertFormatting(prefix: string, suffix: string = '') {
    if (this.format === 'html' && this.editor && !this.editor.isDestroyed) {
      if (prefix === '**') {
        this.editor.chain().focus().toggleBold().run();
      } else if (prefix === '*') {
        this.editor.chain().focus().toggleItalic().run();
      }
      return;
    }

    const textarea = this.replyInputRef.value;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const value = textarea.value;
    const selectedText = value.substring(start, end);

    if (selectedText.startsWith(prefix) && selectedText.endsWith(suffix) && selectedText.length >= prefix.length + suffix.length) {
      const newText = selectedText.substring(prefix.length, selectedText.length - suffix.length);
      textarea.setRangeText(newText, start, end, 'select');
    } else if (
      start >= prefix.length &&
      value.substring(start - prefix.length, start) === prefix &&
      end + suffix.length <= value.length &&
      value.substring(end, end + suffix.length) === suffix
    ) {
      textarea.setRangeText(selectedText, start - prefix.length, end + suffix.length, 'select');
    } else {
      textarea.setRangeText(prefix + selectedText + suffix, start, end, 'select');
      if (start === end) {
        textarea.selectionStart = start + prefix.length;
        textarea.selectionEnd = start + prefix.length;
      }
    }

    this.text = textarea.value;
    if (this.editor && !this.editor.isDestroyed) {
      this.htmlText = serializeEditorHtml(this.editor);
    }

    this.dispatchEvent(new CustomEvent('text-changed', {
      detail: { text: this.text, html: this.htmlText },
      bubbles: true,
      composed: true
    }));
    textarea.focus();
  }

  /**
   * Moves the caret past a selected quote before content is inserted.
   *
   * Inserting replaces the selection, and with the quote selected that is the
   * whole original replaced by an emoji or a link: the link dialog reaches
   * its insert with the quote selected, since a click on the quote selects it
   * and the toolbar keeps the selection. The caret goes into the text block
   * after the quote, which is made when there is none.
   */
  public leaveSelectedNode() {
    const editor = this.editor;
    if (!editor || editor.isDestroyed) return;
    const { selection, doc } = editor.state;
    if (!(selection instanceof NodeSelection)) return;
    const after = selection.to;
    if (selection.node.isInline) {
      editor.commands.setTextSelection(after);
      return;
    }
    if (doc.resolve(after).nodeAfter?.isTextblock) {
      editor.commands.setTextSelection(after + 1);
      return;
    }
    editor.chain().insertContentAt(after, { type: 'paragraph' }).setTextSelection(after + 1).run();
  }

  public insertImage(cid: string, alt: string, drop?: DragEvent) {
    const editor = this.editor;
    if (!editor || editor.isDestroyed || this.format !== 'html') return;
    const point = drop && editor.view.posAtCoords({ left: drop.clientX, top: drop.clientY });
    if (point) editor.commands.setTextSelection(point.pos);
    else this.leaveSelectedNode();
    editor.chain().focus().insertContent({ type: InlineImage.name, attrs: { cid, alt } }).run();
  }

  public insertEmoji(emoji: string) {
    if (this.format === 'html' && this.editor && !this.editor.isDestroyed) {
      this.leaveSelectedNode();
      this.editor.chain().focus().insertContent(emoji).run();
    } else {
      const textarea = this.replyInputRef.value;
      if (!textarea) return;
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      textarea.setRangeText(emoji, start, end, 'end');
      this.text = textarea.value;
      if (this.editor && !this.editor.isDestroyed) {
        this.htmlText = serializeEditorHtml(this.editor);
      }
      this.dispatchEvent(new CustomEvent('text-changed', {
        detail: { text: this.text, html: this.htmlText },
        bubbles: true,
        composed: true
      }));
      textarea.focus();
    }
  }

  private _handleInput(e: Event) {
    this.text = (e.target as HTMLTextAreaElement).value;
    this.dispatchEvent(new CustomEvent('text-changed', {
      detail: { text: this.text, html: this.htmlText },
      bubbles: true,
      composed: true
    }));
  }

  static styles = [
    motionStyles,
    popupStyles,
    inlineImageStyles,
    css`
    :host {
      display: flex;
      flex-direction: column;
      height: 100%;
      width: 100%;
      min-height: 0;
    }

    .compose-area {
      flex: 1;
      display: flex;
      flex-direction: column;
      position: relative;
      min-height: 0;
    }

    .formatting-toolbar {
      display: flex;
      align-items: center;
      gap: 4px;
      padding: 8px 16px;
      border-bottom: 1px solid var(--border-color);
      background-color: var(--bg-primary);
      flex-wrap: wrap;
    }

    /* Opened by the text colour button before it, and never seen itself. */
    .formatting-toolbar .color-input {
      visibility: hidden;
      position: absolute;
      width: 0;
      height: 0;
    }

    .formatting-toolbar .divider {
      width: 1px;
      height: 20px;
      background-color: var(--border-color);
      margin: 0 4px;
    }

    .reply-box {
      flex: 1;
      width: 100%;
      padding: 12px 16px;
      border: none;
      resize: none;
      font-family: inherit;
      font-size: 14px;
      color: var(--text-color);
      outline: none;
      box-sizing: border-box;
      background: transparent;
    }

    .editor-container {
      flex: 1;
      display: flex;
      flex-direction: column;
      overflow-y: auto;
      padding: 12px 16px;
      font-family: inherit;
      font-size: 14px;
      color: var(--text-color);
      min-height: 0;
    }

    .editor-container .ProseMirror {
      flex: 1;
      outline: none;
      white-space: pre-wrap;
    }

    .editor-container:focus-within {
      outline: 2px solid var(--accent-color, #005A9E);
      outline-offset: -2px;
    }

    .editor-container .ProseMirror p {
      margin: 0 0 1em 0;
    }

    .editor-container .ProseMirror a {
      color: var(--accent-color);
      cursor: pointer;
    }

    /* Logical sides, so a right-to-left list or quote has its markers and
       its bar on the right. */
    .editor-container .ProseMirror ul,
    .editor-container .ProseMirror ol {
      margin: 0 0 1em 0;
      padding-inline-start: 1.5em;
    }

    .editor-container .ProseMirror blockquote {
      border-inline-start: 3px solid var(--border-color, #e5e7eb);
      margin: 0 0 1em 0;
      padding-inline-start: 1em;
      color: var(--text-muted, #6b7280);
    }

    /* The editor's own rules, which it injects into document.head and this
       shadow root never sees (injectCSS is off). A selected node hides the
       native selection, or its tint paints over the quote frame; a gap cursor
       has no caret without its rule; the separator is an editor-internal image.
       The gap cursor's bar is steady where the editor's blinks: the blink is an
       infinite animation, and a still bar reads as a caret. */
    .editor-container .ProseMirror [contenteditable="false"] {
      white-space: normal;
    }

    .editor-container .ProseMirror img.ProseMirror-separator {
      display: inline !important;
      border: none !important;
      margin: 0 !important;
      width: 0 !important;
      height: 0 !important;
    }

    .editor-container .ProseMirror-gapcursor {
      display: none;
      pointer-events: none;
      position: absolute;
      margin: 0;
    }

    .editor-container .ProseMirror-gapcursor:after {
      content: "";
      display: block;
      position: absolute;
      top: -2px;
      width: 20px;
      border-top: 1px solid currentColor;
    }

    .editor-container .ProseMirror-hideselection *::selection {
      background: transparent;
    }

    .editor-container .ProseMirror-hideselection * {
      caret-color: transparent;
    }

    .editor-container .ProseMirror-focused .ProseMirror-gapcursor {
      display: block;
    }

    .editor-container .ProseMirror .held-block {
      margin: 0 0 1em 0;
      /* A quote wider than the composer scrolls here, not inside the frame,
         which takes no pointer events. See fitQuoteWidth. */
      overflow-x: auto;
    }

    .editor-container .ProseMirror .held-block iframe {
      display: block;
      min-width: 100%;
      border: none;
      /* Clicks land on the block instead, so it can be selected and deleted. */
      pointer-events: none;
    }

    /* Measured from nothing: a frame's document is never shorter than the
       frame, and a signature is often shorter than a frame starts out. */
    .editor-container .ProseMirror .signature-block iframe {
      block-size: 1px;
    }

    .editor-container .ProseMirror .held-block.ProseMirror-selectednode {
      outline: 2px solid var(--accent-color);
    }

    .bubble-menu-container {
      visibility: hidden;
      opacity: 0;
      z-index: 50000;
      transition: opacity 0.2s, visibility 0.2s;
      position: absolute;
    }

    .bubble-menu-wrapper {
      background: var(--bg-primary, #ffffff);
      border: var(--raised-border-width, 1px) solid var(--raised-border-color, var(--border-color, #e5e7eb));
      border-radius: var(--raised-radius, 6px);
      box-shadow: var(--raised-shadow, rgba(95, 95, 95, 0.15) 0 4px 12px 0px);
      padding: 8px 12px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      font-size: 13px;
      min-width: 200px;
    }

    .bubble-menu-wrapper .bubble-view {
      display: flex;
      align-items: center;
      gap: 8px;
      color: var(--text-primary);
    }

    .bubble-menu-wrapper .bubble-view a {
      color: var(--accent-color, #005A9E);
      text-decoration: none;
      max-width: 150px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      display: inline-block;
      vertical-align: bottom;
    }

    .bubble-menu-wrapper .bubble-view a:hover {
      text-decoration: underline;
    }

    .bubble-menu-wrapper .divider {
      color: var(--border-color);
    }

    .bubble-menu-wrapper .bubble-btn {
      background: none;
      border: none;
      padding: 0;
      font-size: 13px;
      color: var(--accent-color, #005A9E);
      cursor: pointer;
    }

    .bubble-menu-wrapper .bubble-btn:hover {
      text-decoration: underline;
    }

    .bubble-menu-wrapper .bubble-edit {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .bubble-menu-wrapper .field-row {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .bubble-menu-wrapper .field-row label {
      font-size: 12px;
      font-weight: 500;
      color: var(--text-primary);
    }

    .bubble-menu-wrapper .field-row input {
      width: 100%;
      box-sizing: border-box;
      padding: 6px 8px;
      border: 1px solid var(--border-color);
      border-radius: var(--radius-sm, 4px);
      font-family: inherit;
      font-size: 13px;
    }

    .bubble-menu-wrapper .bubble-actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 4px;
    }

    .hidden {
      display: none !important;
    }

    .mobile-only {
      display: none !important;
    }

    @media (max-width: 768px) {
      .desktop-only {
        display: none !important;
      }
      .mobile-only {
        display: flex !important;
      }
    }
  `];

  private renderFormattingToolbar() {
    if (!this.editor || this.format !== 'html') return '';

    const currentSize = this.editor.getAttributes('textStyle').fontSize || '14px';

    let alignIcon = 'textAlignLeft';
    const isCenter = this.editor.isActive({ textAlign: 'center' });
    const isRight = this.editor.isActive({ textAlign: 'right' });
    const isLeft = !isCenter && !isRight;

    if (isCenter) alignIcon = 'textAlignCenter';
    if (isRight) alignIcon = 'textAlignRight';

    return html`
      <div class="formatting-toolbar">
        <alps-popup align="start" class="size-popup">
          <alps-icon-btn slot="trigger" title=${this.i18nStore?.t('messageComposer.fontSize')} icon="textSize"></alps-icon-btn>
          <button class="dropdown-item ${currentSize === '10px' ? 'active' : ''}" @click=${() => this.editor?.chain().focus().setFontSize('10px').run()}>${this.i18nStore?.t('messageComposer.small')}</button>
          <button class="dropdown-item ${currentSize === '14px' ? 'active' : ''}" @click=${() => this.editor?.chain().focus().setFontSize('14px').run()}>${this.i18nStore?.t('messageComposer.normal')}</button>
          <button class="dropdown-item ${currentSize === '18px' ? 'active' : ''}" @click=${() => this.editor?.chain().focus().setFontSize('18px').run()}>${this.i18nStore?.t('messageComposer.large')}</button>
          <button class="dropdown-item ${currentSize === '24px' ? 'active' : ''}" @click=${() => this.editor?.chain().focus().setFontSize('24px').run()}>${this.i18nStore?.t('messageComposer.huge')}</button>
        </alps-popup>

        <div class="divider"></div>

        <alps-icon-btn ?active=${this.editor.isActive('bold')} @click=${() => this.editor?.chain().focus().toggleBold().run()} title=${this.i18nStore?.t('messageComposer.bold')} icon="textB"></alps-icon-btn>
        <alps-icon-btn ?active=${this.editor.isActive('italic')} @click=${() => this.editor?.chain().focus().toggleItalic().run()} title=${this.i18nStore?.t('messageComposer.italic')} icon="textItalic"></alps-icon-btn>
        <alps-icon-btn ?active=${this.editor.isActive('underline')} @click=${() => this.editor?.chain().focus().toggleUnderline().run()} title=${this.i18nStore?.t('messageComposer.underline')} icon="textUnderline"></alps-icon-btn>
        
        <alps-icon-btn 
          title=${this.i18nStore?.t('messageComposer.textColor')} 
          icon="textAUnderline" 
          @click=${(e: Event) => {
        const btn = e.currentTarget as HTMLElement;
        const input = btn.nextElementSibling as HTMLInputElement;
        if (input) input.click();
      }}>
        </alps-icon-btn>
        <input type="color" class="color-input"
          .value=${this.editor.getAttributes('textStyle').color || '#000000'}
          @input=${(e: any) => this.editor?.chain().focus().setColor(e.target.value).run()} />

        <div class="divider"></div>

        <alps-popup align="start" class="align-popup">
          <alps-icon-btn slot="trigger" title=${this.i18nStore?.t('messageComposer.align')} icon="${alignIcon}"></alps-icon-btn>
          <button class="dropdown-item ${isLeft ? 'active' : ''}" @click=${() => this.editor?.chain().focus().setTextAlign('left').run()}>
            ${renderIcon('textAlignLeft')} <span class="item-text">${this.i18nStore?.t('messageComposer.left')}</span>
          </button>
          <button class="dropdown-item ${isCenter ? 'active' : ''}" @click=${() => this.editor?.chain().focus().setTextAlign('center').run()}>
            ${renderIcon('textAlignCenter')} <span class="item-text">${this.i18nStore?.t('messageComposer.center')}</span>
          </button>
          <button class="dropdown-item ${isRight ? 'active' : ''}" @click=${() => this.editor?.chain().focus().setTextAlign('right').run()}>
            ${renderIcon('textAlignRight')} <span class="item-text">${this.i18nStore?.t('messageComposer.right')}</span>
          </button>
        </alps-popup>

        <div class="divider"></div>

        <alps-icon-btn class="desktop-only" ?active=${this.editor.isActive('orderedList')} @click=${() => this.editor?.chain().focus().toggleOrderedList().run()} title=${this.i18nStore?.t('messageComposer.numberedList')} icon="listNumbers"></alps-icon-btn>
        <alps-icon-btn ?active=${this.editor.isActive('bulletList')} @click=${() => this.editor?.chain().focus().toggleBulletList().run()} title=${this.i18nStore?.t('messageComposer.bulletedList')} icon="listBullets"></alps-icon-btn>
        <alps-icon-btn @click=${() => this.editor?.chain().focus().indent().run()} title=${this.i18nStore?.t('messageComposer.indentMore')} icon="textIndent"></alps-icon-btn>
        <alps-icon-btn class="desktop-only" @click=${() => this.editor?.chain().focus().outdent().run()} title=${this.i18nStore?.t('messageComposer.indentLess')} icon="textOutdent"></alps-icon-btn>
        
        <div class="divider"></div>
        <alps-popup align="end" class="more-formatting-popup">
          <alps-icon-btn slot="trigger" title=${this.i18nStore?.t('messageComposer.moreFormatting')} icon="dotsThreeVertical"></alps-icon-btn>
          <button class="dropdown-item" @click=${() => this.editor?.chain().focus().undo().run()}>
            ${renderIcon('arrowUUpLeft')} ${this.i18nStore?.t('messageComposer.undo')}
          </button>
          <button class="dropdown-item" @click=${() => this.editor?.chain().focus().redo().run()}>
            ${renderIcon('arrowUUpRight')} ${this.i18nStore?.t('messageComposer.redo')}
          </button>
          <div class="dropdown-divider mobile-only"></div>
          <button class="dropdown-item mobile-only ${this.editor.isActive('orderedList') ? 'active' : ''}" @click=${() => this.editor?.chain().focus().toggleOrderedList().run()}>
            ${renderIcon('listNumbers')} ${this.i18nStore?.t('messageComposer.numberedList')}
          </button>
          <button class="dropdown-item mobile-only" @click=${() => this.editor?.chain().focus().outdent().run()}>
            ${renderIcon('textOutdent')} ${this.i18nStore?.t('messageComposer.indentLess')}
          </button>
          <div class="dropdown-divider"></div>
          <button class="dropdown-item ${this.editor.isActive('blockquote') ? 'active' : ''}" @click=${() => this.editor?.chain().focus().toggleBlockquote().run()}>
            ${renderIcon('textQuote')} ${this.i18nStore?.t('messageComposer.quote')}
          </button>
          <button class="dropdown-item ${this.editor.isActive('strike') ? 'active' : ''}" @click=${() => this.editor?.chain().focus().toggleStrike().run()}>
            ${renderIcon('textStrikethrough')} ${this.i18nStore?.t('messageComposer.strikethrough')}
          </button>
          <div class="dropdown-divider"></div>
          <button class="dropdown-item" @click=${() => this.editor?.chain().focus().clearNodes().unsetAllMarks().run()}>
            ${renderIcon('textClearFormat')} ${this.i18nStore?.t('messageComposer.clearFormatting')}
          </button>
        </alps-popup>
      </div>
    `;
  }

  render() {
    return html`
      <div class="compose-area">
        ${this.renderFormattingToolbar()}
        <div class="editor-container ${this.format === 'html' ? '' : 'hidden'}" ${ref(this.editorContainerRef)}></div>
        
        <!-- Bubble Menu Container -->
        <div class="bubble-menu-container" ${ref(this.bubbleMenuRef)} 
             @mousedown=${(e: Event) => e.stopPropagation()} 
             @mouseup=${(e: Event) => e.stopPropagation()} 
             @click=${(e: Event) => e.stopPropagation()} 
             @touchstart=${(e: Event) => e.stopPropagation()} 
             @touchend=${(e: Event) => e.stopPropagation()}
             @pointerdown=${(e: Event) => e.stopPropagation()}
             @pointerup=${(e: Event) => e.stopPropagation()}>
          <div class="bubble-menu-wrapper">
            ${this.bubbleMenuState === 'view' ? html`
              <div class="bubble-view" @mousedown=${(e: Event) => e.preventDefault()}>
                <span class="link-label">${this.i18nStore?.t('messageComposer.goToLink')} <a href="${this._getLinkDetails().url}" target="_blank">${this._getLinkDetails().url}</a></span>
                <span class="divider">|</span>
                <button class="bubble-btn" @click=${(e: Event) => { e.preventDefault(); this._enterEditMode(); }}>${this.i18nStore?.t('messageComposer.change')}</button>
                <span class="divider">|</span>
                <button class="bubble-btn" @click=${(e: Event) => { e.preventDefault(); this.editor?.chain().focus().unsetLink().run(); }}>${this.i18nStore?.t('messageComposer.remove')}</button>
              </div>
            ` : html`
              <div class="bubble-edit">
                <div class="field-row">
                  <label for="bubble-text">${this.i18nStore?.t('messageComposer.text')}</label>
                  <alps-input id="bubble-text" inputId="bubbleText" label=${this.i18nStore?.t('messageComposer.text')} .value=${this.activeLinkText} @keydown=${(e: KeyboardEvent) => { if (e.key === 'Enter' && !isComposingKey(e)) this._applyBubbleLink(e); e.stopPropagation(); }}></alps-input>
                </div>
                <div class="field-row">
                  <label for="bubble-link">${this.i18nStore?.t('messageComposer.link')}</label>
                  <alps-input type="url" id="bubble-link" inputId="bubbleUrl" label=${this.i18nStore?.t('messageComposer.link')} .value=${this.activeLinkUrl} @keydown=${(e: KeyboardEvent) => { if (e.key === 'Enter' && !isComposingKey(e)) this._applyBubbleLink(e); e.stopPropagation(); }}></alps-input>
                </div>
                <div class="bubble-actions">
                  <alps-button variant="text" @click=${(e: Event) => { e.preventDefault(); this.bubbleMenuState = 'view'; }}>${this.i18nStore?.t('general.cancel')}</alps-button>
                  <alps-button variant="normal" @click=${this._applyBubbleLink}>${this.i18nStore?.t('messageComposer.apply')}</alps-button>
                </div>
              </div>
            `}
          </div>
        </div>
        <textarea
          dir="auto"
          ${ref(this.replyInputRef)}
          class="reply-box ${this.format === 'html' ? 'hidden' : ''}"
          placeholder=${this.i18nStore?.t('messageComposer.writeMessage')}
          ?disabled=${this.isSending}
          .value=${this.text}
          @input=${this._handleInput}
        ></textarea>
      </div>
    `;
  }
}
