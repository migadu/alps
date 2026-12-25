import{i as e}from"./fetch-utils-CeS2oZ5G.js";import{S as t,T as n,f as r,h as i,u as a,y as o}from"./lit-B0-dox5c.js";import{a as s,t as c}from"./alps-loader-DQh_SYQR.js";import"./alps-button-CmgCdYMx.js";import"./index-CIkz1KHX.js";function l(e){return typeof e==`number`&&Number.isSafeInteger(e)&&e>0?e:0}var u=class extends o{constructor(...e){super(...e),this.passwordForm={old:``,new:``,confirm:``},this.isSubmitting=!1,this.minimumLength=0,this.loadPasswordPolicy=async()=>{this.policyRequest?.abort(),this.minimumLength=0;let e=new AbortController;this.policyRequest=e;try{let t=await fetch(`/password/policy`,{cache:`no-store`,signal:e.signal});if(!t.ok)return;let n=await t.json();e.signal.aborted||(this.minimumLength=l(n?.min_length))}catch{}}}static{this.styles=n`
		.update-btn {
			align-self: flex-start;
		}
	`}connectedCallback(){super.connectedCallback(),window.addEventListener(`alps-active-user-changed`,this.loadPasswordPolicy),this.loadPasswordPolicy()}disconnectedCallback(){super.disconnectedCallback(),window.removeEventListener(`alps-active-user-changed`,this.loadPasswordPolicy),this.policyRequest?.abort()}tooShortMessage(e){return e>0?this.i18nStore?.t(`settings.password.tooShortWithMinimum`,{count:e}):this.i18nStore?.t(`settings.password.tooShort`)}handlePasswordFormChange(e,t){let n=e.target;this.passwordForm={...this.passwordForm,[t]:n.value}}async submitPasswordChange(){if(!this.passwordForm.old||!this.passwordForm.new||!this.passwordForm.confirm)window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(`settings.password.fillAllFields`),type:`error`,timeout:3e3}}));else if(this.passwordForm.new!==this.passwordForm.confirm)window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(`settings.password.passwordMismatch`),type:`error`,timeout:3e3}}));else if(this.minimumLength>0&&[...this.passwordForm.new].length<this.minimumLength)window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.tooShortMessage(this.minimumLength),type:`error`,timeout:3e3}}));else{this.isSubmitting=!0;try{let t=await e(`/password/change`,{method:`POST`,headers:{"Content-Type":`application/json`},body:JSON.stringify({old_password:this.passwordForm.old,password:this.passwordForm.new})}),n=await t.json().catch(()=>({}));if(t.ok){let e=n.code===`reauthenticate`||n.message===`Password changed, but please log in again`?`changedSignInAgain`:n.warning===`linked_accounts_not_refreshed`?`changedLinkedWarning`:`changed`;window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(`settings.password.${e}`),duration:6e3}})),this.passwordForm={old:``,new:``,confirm:``}}else{let e=n.code===`current_password_incorrect`||n.error===`Current password is incorrect`?`webauthn.errors.wrong_password`:t.status===429?`settings.password.tooManyAttempts`:n.code===`password_required`?`settings.password.fillAllFields`:n.code===`password_change_disabled`||t.status>=500?`settings.password.serviceUnavailable`:n.code===`password_too_weak`?`settings.password.tooWeak`:`settings.password.changeFailed`,r=t.status===400&&n.code===`password_too_short`?this.tooShortMessage(l(n.min_length)):this.i18nStore?.t(e);window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:r,type:`error`,duration:6e3}}))}}catch{window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(`login.networkError`),type:`error`,timeout:3e3}}))}finally{this.isSubmitting=!1}}}render(){let e=this.minimumLength>0?this.i18nStore?.t(`settings.password.minimumLength`,{count:this.minimumLength}):this.i18nStore?.t(`settings.password.changePasswordDesc`);return t`
			<alps-setting-group label="${this.i18nStore?.t(`settings.password.changePassword`)}" description="${e}">
					<alps-input type="password" icon="key"
							placeholder="${this.i18nStore?.t(`settings.password.oldPassword`)}"
							.value=${this.passwordForm.old}
							@input=${e=>this.handlePasswordFormChange(e,`old`)}
					></alps-input>
					<alps-input type="password" icon="key"
							placeholder="${this.i18nStore?.t(`settings.password.newPassword`)}"
							.value=${this.passwordForm.new}
							@input=${e=>this.handlePasswordFormChange(e,`new`)}
					></alps-input>
					<alps-input type="password" icon="key"
							placeholder="${this.i18nStore?.t(`settings.password.confirmPassword`)}"
							.value=${this.passwordForm.confirm}
							@input=${e=>this.handlePasswordFormChange(e,`confirm`)}
					></alps-input>

					<alps-button
						class="update-btn"
						variant="normal"
						?disabled=${this.isSubmitting||!this.passwordForm.old||!this.passwordForm.new||!this.passwordForm.confirm}
						?spinning=${this.isSubmitting}
						@click=${this.submitPasswordChange}>
						${this.i18nStore?.t(`settings.password.updatePassword`)}
					</alps-button>
			</alps-setting-group>
	`}};c([i({context:s})],u.prototype,`i18nStore`,void 0),c([a()],u.prototype,`passwordForm`,void 0),c([a()],u.prototype,`isSubmitting`,void 0),c([a()],u.prototype,`minimumLength`,void 0),u=c([r(`alps-password-settings`)],u);export{u as PasswordSettings};