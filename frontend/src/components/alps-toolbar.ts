import { LitElement, html, css } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { motionStyles } from '../utils/motion';

@customElement('alps-toolbar')
export class AlpsToolbar extends LitElement {
  @property({ type: Boolean, reflect: true }) scrolled = false;

  static styles = [motionStyles, css`
    :host {
      display: flex;
      align-items: center;
      height: 57px;
      box-sizing: border-box;
      flex-shrink: 0;
      border-bottom: 1px solid var(--border-color);
      transition: box-shadow 0.2s ease;
      position: relative;
      overflow: visible;
    }

    :host([scrolled]) {
      box-shadow: var(--edge-shadow-color, rgba(95, 95, 95, 0.1)) 0 4px var(--edge-shadow-blur, 4px) -2px;
    }
  `];

  render() {
    return html`<slot></slot>`;
  }
}
