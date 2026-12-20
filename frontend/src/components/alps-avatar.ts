import { LitElement, html, css } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { consume } from '@lit/context';
import { settingsContext, SettingsStore } from '../store/settings-store';
import { getAvatarColor } from '../utils/ui';

@customElement('alps-avatar')
export class AlpsAvatar extends LitElement {
  @consume({ context: settingsContext })
  settingsStore!: SettingsStore;
  @property({ type: String }) name = '';
  @property({ type: String }) email = '';
  /** An account has a known login, even when its label matches another account's name. */
  @property({ type: String }) accountUsername = '';
  @property({ type: String }) src = '';
  @property({ type: Number }) size = 40;

  @state() private imageError = false;

  willUpdate(changedProperties: Map<string, any>) {
    if (changedProperties.has('src')) {
      this.imageError = false;
    }
  }

  private _handleStoreChange = () => {
    this.requestUpdate();
  };

  connectedCallback() {
    super.connectedCallback();
    this.updateComplete.then(() => {
      if (!this.isConnected) return;
      this.settingsStore?.addEventListener('change', this._handleStoreChange);
    });
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.settingsStore?.removeEventListener('change', this._handleStoreChange);
  }

  static styles = css`
    :host {
      display: inline-block;
      flex-shrink: 0;
    }
    .avatar {
      width: var(--avatar-size);
      height: var(--avatar-size);
      font-size: var(--avatar-font-size);
      background-color: var(--avatar-color);
      border-radius: var(--round-radius, 50%);
      color: white;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 600;
      user-select: none;
      overflow: hidden; /* Ensure image doesn't overflow border-radius */
    }
    .avatar img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      background-color: white;
    }
  `;

  private getInitials(name: string): string {
    if (!name) return 'U';
    const parts = name.trim().split(/[\s.@]+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.substring(0, 2).toUpperCase();
  }

  render() {
    const settings = this.settingsStore?.getState();
    const loginUser = settings?.loginUsername || '';
    const loginName = settings?.name || '';
    const accountSeed = this.accountUsername.trim().toLowerCase();
    const isSelf = !accountSeed && (
      (loginUser && this.email?.toLowerCase() === loginUser.toLowerCase()) ||
      (loginName && this.name?.toLowerCase() === loginName.toLowerCase()) ||
      (loginUser && this.name?.toLowerCase() === loginUser.toLowerCase())
    );
    const selfName = isSelf ? loginName || loginUser : '';
    const effectiveAvatarSeed = accountSeed || selfName || this.email || this.name;
    const effectiveInitialsSeed = selfName || this.name;

    const fontSize = Math.round(this.size / 2.3);

    return html`
      <div class="avatar" style="--avatar-size: ${this.size}px; --avatar-font-size: ${fontSize}px; --avatar-color: ${getAvatarColor(effectiveAvatarSeed)}">
        ${this.src && !this.imageError
          ? html`<img src="${this.src}" alt="${this.name}" @error="${() => this.imageError = true}" />`
          : this.getInitials(effectiveInitialsSeed)
        }
      </div>
    `;
  }
}
