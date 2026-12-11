import { LitElement, html, css } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { renderIcon } from '../utils/ui';
import { motionStyles } from '../utils/motion';

/**
 * Work under way: the turning edelweiss, and `text` saying what the work is.
 * It is a status, so a screen reader reads the text when the loader appears.
 * Inside a status region of the page's own, which stays to announce what
 * comes after, give it role="none".
 */
@customElement('alps-loader')
export class AlpsLoader extends LitElement {
  @property({ type: String }) text = '';
  @property({ type: Boolean, attribute: 'full-height' }) fullHeight = false;

  connectedCallback() {
    super.connectedCallback();
    if (!this.hasAttribute('role')) this.setAttribute('role', 'status');
  }

  static styles = [motionStyles, css`
    :host {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 12px;
      color: currentColor;
    }
    
    :host([full-height]) {
      display: flex;
      height: 100%;
    }

    .spinner {
      animation: spin 1.5s linear infinite;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .spinner .icon {
      width: var(--loader-size, 32px);
      height: var(--loader-size, 32px);
    }

    @keyframes spin {
      100% { transform: rotate(360deg); }
    }
  `];

  render() {
    return html`
      <div class="spinner">${renderIcon('edelweiss')}</div>
      ${this.text ? html`<span>${this.text}</span>` : ''}
    `;
  }
}
