import { fetchWithTimeout } from '../../../frontend/src/utils/fetch-utils';
import { LitElement, html, css } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { consume } from '@lit/context';
import { i18nContext, I18nStore } from '../../../frontend/src/store/i18n-store';
import '../../../frontend/src/components/alps-button';
import '../../../frontend/src/components/alps-setting-group';

function positiveMinLength(value: unknown): number {
	return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : 0;
}

@customElement('alps-password-settings')
export class PasswordSettings extends LitElement {
	@consume({ context: i18nContext })
	i18nStore!: I18nStore;

	@state() private passwordForm = { old: '', new: '', confirm: '' };
	@state() private isSubmitting = false;
	@state() private minimumLength = 0;
	private policyRequest?: AbortController;

	static styles = css`
		.update-btn {
			align-self: flex-start;
		}
		input[type="password"] {
			width: 100%;
			box-sizing: border-box;
			padding: var(--input-padding, 8px 12px);
			border: 1px solid var(--border-color);
			border-radius: var(--input-radius, 6px);
			background-color: var(--bg-primary);
			color: var(--text-primary);
			font-size: var(--input-font-size, 14px);
			outline: none;
			font-family: var(--font-base);
		}

		/* The transparent outline paints nothing here; forced colors, which drop
		   the border colour and the shadow, give it a system colour. */
		input:focus {
			border-color: var(--accent-color, #2563eb);
			box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.2);
			outline: 2px solid transparent;
		}
	`;

	connectedCallback() {
		super.connectedCallback();
		window.addEventListener('alps-active-user-changed', this.loadPasswordPolicy);
		void this.loadPasswordPolicy();
	}

	disconnectedCallback() {
		super.disconnectedCallback();
		window.removeEventListener('alps-active-user-changed', this.loadPasswordPolicy);
		this.policyRequest?.abort();
	}

	private loadPasswordPolicy = async () => {
		this.policyRequest?.abort();
		this.minimumLength = 0;
		const request = new AbortController();
		this.policyRequest = request;
		try {
			const response = await fetch('/password/policy', { cache: 'no-store', signal: request.signal });
			if (!response.ok) return;
			const policy = await response.json();
			if (!request.signal.aborted) this.minimumLength = positiveMinLength(policy?.min_length);
		} catch {
			// This read supplies a hint. The change endpoint enforces the policy if the read fails.
		}
	};

	private tooShortMessage(minimumLength: number) {
		return minimumLength > 0
			? this.i18nStore?.t('settings.password.tooShortWithMinimum', { count: minimumLength })
			: this.i18nStore?.t('settings.password.tooShort');
	}

	private handlePasswordFormChange(e: Event, field: 'old' | 'new' | 'confirm') {
		const target = e.target as HTMLInputElement;
		this.passwordForm = { ...this.passwordForm, [field]: target.value };
	}

	private async submitPasswordChange() {
		if (!this.passwordForm.old || !this.passwordForm.new || !this.passwordForm.confirm) {
			window.dispatchEvent(new CustomEvent('show-toast', { detail: { message: this.i18nStore?.t('settings.password.fillAllFields'), type: 'error', timeout: 3000 } }));
			return;
		}
		if (this.passwordForm.new !== this.passwordForm.confirm) {
			window.dispatchEvent(new CustomEvent('show-toast', { detail: { message: this.i18nStore?.t('settings.password.passwordMismatch'), type: 'error', timeout: 3000 } }));
			return;
		}
		// String iteration counts the same Unicode code points as the server.
		if (this.minimumLength > 0 && [...this.passwordForm.new].length < this.minimumLength) {
			window.dispatchEvent(new CustomEvent('show-toast', { detail: { message: this.tooShortMessage(this.minimumLength), type: 'error', timeout: 3000 } }));
			return;
		}

		this.isSubmitting = true;
		try {
			const response = await fetchWithTimeout('/password/change', {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json'
				},
				body: JSON.stringify({
					old_password: this.passwordForm.old,
					password: this.passwordForm.new
				})
			});

			const data = await response.json().catch(() => ({}));
			if (response.ok) {
				const key = data.code === 'reauthenticate' || data.message === 'Password changed, but please log in again'
					? 'changedSignInAgain'
					: data.warning === 'linked_accounts_not_refreshed' ? 'changedLinkedWarning' : 'changed';
				window.dispatchEvent(new CustomEvent('show-toast', { detail: { message: this.i18nStore?.t(`settings.password.${key}`), duration: 6000 } }));
				this.passwordForm = { old: '', new: '', confirm: '' };
			} else {
				const key = data.code === 'current_password_incorrect' || data.error === 'Current password is incorrect'
					? 'webauthn.errors.wrong_password'
					: response.status === 429 ? 'settings.password.tooManyAttempts'
					: data.code === 'password_required' ? 'settings.password.fillAllFields'
					: data.code === 'password_change_disabled' || response.status >= 500 ? 'settings.password.serviceUnavailable'
					: data.code === 'password_too_weak' ? 'settings.password.tooWeak'
					: 'settings.password.changeFailed';
				const message = response.status === 400 && data.code === 'password_too_short'
					? this.tooShortMessage(positiveMinLength(data.min_length)) : this.i18nStore?.t(key);
				window.dispatchEvent(new CustomEvent('show-toast', { detail: { message, type: 'error', duration: 6000 } }));
			}
		} catch (e) {
			window.dispatchEvent(new CustomEvent('show-toast', { detail: { message: this.i18nStore?.t('login.networkError'), type: 'error', timeout: 3000 } }));
		} finally {
			this.isSubmitting = false;
		}
	}

	render() {
		const description = this.minimumLength > 0
			? this.i18nStore?.t('settings.password.minimumLength', { count: this.minimumLength })
			: this.i18nStore?.t('settings.password.changePasswordDesc');
		return html`
			<alps-setting-group label="${this.i18nStore?.t('settings.password.changePassword')}" description="${description}">
					<alps-input type="password" icon="key"
							placeholder="${this.i18nStore?.t('settings.password.oldPassword')}"
							.value=${this.passwordForm.old}
							@input=${(e: Event) => this.handlePasswordFormChange(e, 'old')}
					></alps-input>
					<alps-input type="password" icon="key"
							placeholder="${this.i18nStore?.t('settings.password.newPassword')}"
							.value=${this.passwordForm.new}
							@input=${(e: Event) => this.handlePasswordFormChange(e, 'new')}
					></alps-input>
					<alps-input type="password" icon="key"
							placeholder="${this.i18nStore?.t('settings.password.confirmPassword')}"
							.value=${this.passwordForm.confirm}
							@input=${(e: Event) => this.handlePasswordFormChange(e, 'confirm')}
					></alps-input>

					<alps-button
						class="update-btn"
						variant="normal"
						?disabled=${this.isSubmitting || !this.passwordForm.old || !this.passwordForm.new || !this.passwordForm.confirm}
						?spinning=${this.isSubmitting}
						@click=${this.submitPasswordChange}>
						${this.i18nStore?.t('settings.password.updatePassword')}
					</alps-button>
			</alps-setting-group>
	`;
	}
}
