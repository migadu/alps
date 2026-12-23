import { css, html, nothing } from 'lit';
import { imageTypes, pickFiles } from '../utils/attachment-utils';
import { HTML_FILES } from '../utils/signature-images';
import './alps-icon-btn';
import './alps-loader';

const MARKS = { bold: 'textB', italic: 'textItalic', underline: 'textUnderline' };

export interface SignatureTools {
  t: (key: string) => string;
  /** The formatting of the rich text editor, which the others do not have. */
  text?: {
    isActive: (mark: string) => boolean;
    toggleMark: (mark: string) => void;
    linkOpen: boolean;
    toggleLink: () => void;
  };
  /** Left out where there is no caret to put an image at. */
  insertImage?: (files: File[]) => void;
  insertFile: (files: File[]) => void;
  sourceOpen: boolean;
  empty: boolean;
  /** Whether an image is still being scaled. */
  pending: boolean;
}

/**
 * The toolbar of a formatted signature, the same over each of its editors: a
 * tool that one has no use for is turned off, and none moves as another takes
 * its place. What concerns the whole signature is told by an event on `host`:
 * `signature-source-toggle` and `signature-remove`.
 */
export function signatureTools(host: HTMLElement, { t, text, insertImage, insertFile, sourceOpen, empty, pending }: SignatureTools) {
  const tell = (event: string) => () => host.dispatchEvent(new Event(event));
  return html`
    <div class="tools" role="toolbar" aria-label=${t('settings.identity.signature')} @mousedown=${(e: Event) => { e.preventDefault(); }}>
      ${Object.entries(MARKS).map(([mark, icon]) => html`
        <alps-icon-btn icon=${icon} title=${t('messageComposer.' + mark)} ?disabled=${!text}
          ?active=${text?.isActive(mark)} .pressed=${!!text?.isActive(mark)} @click=${() => text?.toggleMark(mark)}></alps-icon-btn>
      `)}
      <alps-icon-btn icon="linkSimple" title=${t('floatingComposer.insertLink')} ?disabled=${!text}
        ?active=${text?.isActive('link')} .expanded=${!!text?.linkOpen} @click=${() => text?.toggleLink()}></alps-icon-btn>
      <alps-icon-btn icon="image" title=${t('floatingComposer.insertImage')} ?disabled=${!insertImage || pending}
        @click=${() => insertImage && pickFiles(imageTypes.join(','), insertImage)}></alps-icon-btn>
      <alps-icon-btn icon="fileText" title=${t('settings.identity.signatureInsertFile')} ?disabled=${pending}
        @click=${() => pickFiles(HTML_FILES, insertFile)}></alps-icon-btn>
      <alps-icon-btn class="source-toggle" icon="code" title=${t('settings.identity.signatureSource')}
        ?active=${sourceOpen} .pressed=${sourceOpen} @click=${tell('signature-source-toggle')}></alps-icon-btn>
      ${pending ? html`<alps-loader .text=${t('settings.loading')}></alps-loader>` : nothing}
      <alps-icon-btn class="remove" icon="trash" title=${t('settings.identity.signatureRemove')} ?disabled=${empty}
        @click=${tell('signature-remove')}></alps-icon-btn>
    </div>
  `;
}

export const signatureToolsStyles = css`
  .tools { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; margin-block-end: 6px; }
  .remove { margin-inline-start: auto; }
`;
