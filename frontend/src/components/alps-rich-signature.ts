import { LitElement, css, html, nothing, type PropertyValues } from 'lit';
import { customElement, eventOptions, property, state } from 'lit/decorators.js';
import { consume } from '@lit/context';
import { Editor, Node as TiptapNode, getHTMLFromFragment } from '@tiptap/core';
import { inlineImageStyles, inlineImageView } from './inline-image-view';
import { Link } from '@tiptap/extension-link';
import StarterKit from '@tiptap/starter-kit';
import { i18nContext, type I18nStore } from '../store/i18n-store';
import { isComposingKey } from '../utils/active-element';
import { motionStyles } from '../utils/motion';
import { fieldStyles } from '../utils/field-styles';
import { clipboardImages, imageTypes, pickFiles } from '../utils/attachment-utils';
import { embeddedImages, HTML_FILES, maxLogoWidth, scaleEmbedded, signatureFile, signaturePaste } from '../utils/signature-images';
import { inlineImageWidth, looksLikeSource, sameSignature, signatureImage, signatureLink, signatureMarkup, signatureSize, type Signature } from '../utils/signature';
import './alps-button';
import './alps-icon-btn';
import './alps-input';

const Logo = TiptapNode.create<{ widthLabel: string }>({
  name: 'signatureImage',
  inline: true,
  group: 'inline',
  atom: true,
  addAttributes() {
    return {
      src: { parseHTML: () => null }, alt: { default: '' },
      width: { default: null, parseHTML: inlineImageWidth },
    };
  },
  parseHTML() {
    return [{
      tag: 'img[src]',
      getAttrs: el => {
        const src = el.getAttribute('src') ?? '';
        return signatureImage(src) ? { src } : false;
      },
    }];
  },
  addNodeView() {
    return props => inlineImageView(props, props.node.attrs.src, this.options.widthLabel, maxLogoWidth);
  },
  renderHTML({ node }) {
    return ['img', { src: node.attrs.src, alt: node.attrs.alt, width: node.attrs.width }];
  },
});

/** A link keeps its address alone. The target, class and title it was copied
 * with are nothing this editor can show or change. */
const SignatureLink = Link.extend({
  addAttributes: () => ({ href: { default: null } }),
}).configure({
  openOnClick: false, defaultProtocol: 'https', isAllowedUri: signatureLink,
  HTMLAttributes: { target: null, rel: null },
});

/** Loaded only for a formatted signature. Pasted HTML goes through the same
 * restricted schema as typed text. A paste that schema would take apart, a
 * table, an image on the web or the source of either, is not put through it.
 * The whole signature leaves as `signature-source` with the paste in it, for
 * the owner to clean and show in the editor that holds it. */
@customElement('alps-rich-signature')
export class AlpsRichSignature extends LitElement {
  @consume({ context: i18nContext }) private i18n!: I18nStore;
  @property({ attribute: false }) value: Signature = '';
  @property() label = '';
  @property() errorMessage = '';
  @state() private link: string | null = null;
  @state() pendingImage?: Promise<void>;
  private editor?: Editor;
  private displayed?: Signature;

  static styles = [motionStyles, fieldStyles, inlineImageStyles, css`
    :host { display: block; min-inline-size: 0; }
    .tools, .link { display: flex; flex-wrap: wrap; gap: 4px; margin-block-end: 6px; }
    alps-input { flex: 1 1 160px; min-inline-size: 0; }
    .ProseMirror {
      min-block-size: 100px;
      padding: 8px 12px;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      line-height: 1.5;
    }
    p { margin: 0; }
    img.ProseMirror-separator { inline-size: 0; block-size: 0; }
    a { color: var(--accent-color); }
  `];

  override focus() { this.editor?.view.focus(); }

  disconnectedCallback() {
    this.editor?.destroy();
    this.editor = undefined;
    super.disconnectedCallback();
  }

  connectedCallback() {
    super.connectedCallback();
    this.requestUpdate();
  }

  protected updated(changed: PropertyValues) {
    const attributes: Record<string, string> = {
      class: 'field', dir: 'auto', role: 'textbox', 'aria-multiline': 'true',
      'aria-label': this.label, 'aria-invalid': String(!!this.errorMessage),
      ...(this.errorMessage ? { 'aria-describedby': 'signature-error' } : {}),
    };
    if (!this.editor) {
      this.displayed = this.value;
      this.editor = new Editor({
        element: this.renderRoot.querySelector('.editor')!,
        injectCSS: false,
        extensions: [Logo.configure({ widthLabel: this.i18n?.t('messageComposer.imageWidth') || 'Image width' }), SignatureLink, StarterKit.configure({
          heading: false, blockquote: false, code: false, codeBlock: false,
          bulletList: false, orderedList: false, listItem: false, listKeymap: false,
          horizontalRule: false, trailingNode: false, link: false,
        })],
        content: signatureMarkup(this.value),
        parseOptions: { preserveWhitespace: true },
        editorProps: { attributes },
        onTransaction: () => this.requestUpdate(),
        onUpdate: ({ editor }) => {
          const text = editor.getText({ blockSeparator: '\n' });
          this.displayed = editor.isEmpty ? '' : { text, html: editor.getHTML() };
          this.dispatchEvent(new CustomEvent('signature-input', { detail: this.displayed }));
        },
        onBlur: () => this.dispatchEvent(new Event('signature-blur')),
      });
      this.requestUpdate();
    } else {
      if (changed.has('label') || changed.has('errorMessage')) this.editor.setOptions({ editorProps: { attributes } });
      // The store echoes each input. Replacing that document loses the caret.
      if (changed.has('value') && !sameSignature(this.displayed ?? '', this.value)) {
        this.displayed = this.value;
        this.editor.commands.setContent(signatureMarkup(this.value), { emitUpdate: false, parseOptions: { preserveWhitespace: true } });
      }
    }
  }

  private get used() { return signatureSize(this.displayed ?? ''); }

  @eventOptions({ capture: true })
  private paste(e: ClipboardEvent) {
    const data = e.clipboardData;
    if (!data) return;
    const text = data.getData('text/plain');
    const source = looksLikeSource(text);
    const markup = source ? text : data.getData('text/html');
    const paste = signaturePaste(markup, source ? [] : clipboardImages(data), this.used);
    if (!source && !paste.layout && !paste.scaled) return;
    e.preventDefault();
    e.stopPropagation();
    if (source || paste.layout) this.openSource(paste.scaled ?? markup);
    else if (paste.scaled) this.insertLogo(paste.scaled);
  }

  /** Hands over the whole signature, with the paste where the selection is. */
  private openSource(paste: Promise<string> | string) {
    this.track(async editor => {
      const markup = await paste;
      if (editor.isDestroyed) return;
      const { doc, selection, schema } = editor.state;
      const part = (from: number, to: number) => {
        const cut = doc.cut(from, to);
        return cut.textContent || cut.content.size > 2 ? getHTMLFromFragment(cut.content, schema) : '';
      };
      this.dispatchEvent(new CustomEvent('signature-source', {
        detail: part(0, selection.from) + markup + part(selection.to, doc.content.size),
      }));
    });
  }

  private pickLogo() {
    pickFiles(imageTypes.join(','), files => {
      const { scaled } = signaturePaste('', files, this.used);
      if (scaled) this.insertLogo(scaled);
    });
  }

  /** A file's source, its images scaled. One that is no image is given a
   * source of no kind that is kept, so it is left out like one on the disk. */
  private async readFile(file: File) {
    const markup = await signatureFile(file);
    const scaled = await scaleEmbedded(markup, embeddedImages(markup), this.used);
    return [...scaled].reduce((source, [src, logo]) => source.split(src).join(logo ?? 'about:invalid'), markup);
  }

  private insertLogo(paste: Promise<string>) {
    this.track(async editor => {
      const markup = await paste;
      if (editor.isDestroyed) return;
      editor.view.pasteHTML(markup);
      if (this.matches(':focus-within')) editor.view.focus();
    });
  }

  /** Settings waits for the image before it closes or shows another editor. */
  private track(work: (editor: Editor) => Promise<void>) {
    const editor = this.editor;
    if (!editor) return;
    const pending = Promise.all([this.pendingImage, work(editor).catch(() => {
      if (editor.isDestroyed) return;
      window.dispatchEvent(new CustomEvent('show-toast', {
        detail: { message: this.i18n.t('settings.identity.signatureImageFailed'), type: 'error' },
      }));
    })]).then(() => {
      if (this.pendingImage === pending) this.pendingImage = undefined;
    });
    this.pendingImage = pending;
  }

  private toggleLink() {
    const opening = this.link === null;
    this.link = opening ? this.editor?.getAttributes('link').href ?? '' : null;
    if (opening) {
      void this.updateComplete.then(() => {
        this.renderRoot.querySelector<HTMLElement>('.link alps-input')?.focus();
      });
    }
  }

  private applyLink() {
    const editor = this.editor;
    const href = this.link?.trim() ?? '';
    if (!editor || !signatureLink(href)) return;
    const chain = editor.chain().focus().extendMarkRange('link');
    if (editor.state.selection.empty && !editor.isActive('link')) {
      chain.insertContent({ type: 'text', text: href, marks: [{ type: 'link', attrs: { href } }] });
    } else chain.setLink({ href });
    chain.run();
    this.link = null;
  }

  render() {
    const editor = this.editor;
    const t = (key: string) => this.i18n.t(key);
    return html`
      <div class="tools" @mousedown=${(e: Event) => { e.preventDefault(); }}>
        ${Object.entries({ bold: 'textB', italic: 'textItalic', underline: 'textUnderline' }).map(([mark, icon]) => html`
          <alps-icon-btn icon=${icon}
            title=${t('messageComposer.' + mark)} ?active=${editor?.isActive(mark)} .pressed=${!!editor?.isActive(mark)}
            @click=${() => editor?.chain().focus().toggleMark(mark).run()}></alps-icon-btn>
        `)}
        <alps-icon-btn icon="linkSimple" title=${t('floatingComposer.insertLink')} ?active=${editor?.isActive('link')} .expanded=${this.link !== null}
          @click=${this.toggleLink}></alps-icon-btn>
        <alps-icon-btn icon="image" title=${t('floatingComposer.insertImage')} ?disabled=${this.pendingImage}
          @click=${this.pickLogo}></alps-icon-btn>
        <alps-icon-btn icon="fileText" title=${t('settings.identity.signatureInsertFile')}
          @click=${() => pickFiles(HTML_FILES, ([file]) => this.openSource(this.readFile(file)))}></alps-icon-btn>
        <alps-icon-btn icon="code" title=${t('settings.identity.signatureSource')}
          @click=${() => this.dispatchEvent(new Event('signature-source-toggle'))}></alps-icon-btn>
        ${this.pendingImage ? html`<alps-loader .text=${t('settings.loading')}></alps-loader>` : nothing}
      </div>
      ${this.link === null ? nothing : html`
        <div class="link">
          <alps-input type="url" .value=${this.link} label=${t('floatingComposer.linkUrl')}
            placeholder=${t('floatingComposer.linkUrlPlaceholder')}
            @input=${(e: Event) => { this.link = (e.target as HTMLInputElement).value; }}
            @keydown=${(e: KeyboardEvent) => {
              if (isComposingKey(e)) return;
              if (e.key === 'Enter') this.applyLink();
              if (e.key === 'Escape') { e.preventDefault(); this.link = null; this.focus(); }
            }}></alps-input>
          <alps-button ?disabled=${!signatureLink(this.link.trim())} @click=${this.applyLink}>${t('messageComposer.apply')}</alps-button>
          ${editor?.isActive('link') ? html`
            <alps-button @click=${() => { editor.chain().focus().extendMarkRange('link').unsetLink().run(); this.link = null; }}>${t('messageComposer.remove')}</alps-button>
          ` : nothing}
        </div>
      `}
      <div class="editor" @paste=${this.paste}></div>
      ${this.errorMessage ? html`<p id="signature-error" class="field-error" role="alert">${this.errorMessage}</p>` : nothing}
    `;
  }
}
