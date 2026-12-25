import{S as e,T as t,d as n,f as r,h as i,i as a,u as o,y as s}from"./lit-B0-dox5c.js";import{a as c,t as l,x as u}from"./alps-loader-CFLNndQb.js";import{i as d,n as f,r as p,s as m,t as h}from"./unsaved-CKQlC13z.js";import"./alps-button-Bmzz5pt_.js";import{v as g}from"./index-B6x7urRa.js";import"./alps-input-CpbLJGdr.js";import"./ui-confirm-2y9yyLfk.js";var _=class extends s{constructor(...e){super(...e),this.isDirty=!1,this.script=``,this.stored=``,this.isValidating=!1,this.isSaving=!1}get hasUnsavedChanges(){return this.script!==this.stored||this.isSaving}static{this.styles=t`
		.editor-container {
			display: flex;
			flex-direction: column;
			gap: 16px;
			width: 100%;
			height: 400px;
			margin-top: 12px;
		}

		.code-area {
			position: relative;
			flex: 1;
			width: 100%;
			border: var(--input-border-width, 1px) solid var(--input-border-color, var(--border-color, #e5e7eb));
			border-radius: var(--input-radius, 6px);
			background-color: var(--alps-input-bg, var(--bg-primary, #ffffff));
			overflow: hidden;
		}
		/* The text area fills the box, so the box shows focus, as the other
		   fields do. The transparent outline paints nothing here; forced
		   colors, which drop the border colour and the shadow, give it a
		   system colour. */
		.code-area:focus-within {
			border-color: var(--accent-color, #005A9E);
			box-shadow: 0 0 0 2px rgba(0, 90, 158, 0.2);
			outline: 2px solid transparent;
		}
		.highlight-layer, textarea {
			position: absolute;
			top: 0;
			inset-inline-start: 0;
			width: 100%;
			height: 100%;
			padding: 12px;
			margin: 0;
			border: none;
			font-family: monospace;
			font-size: 14px;
			line-height: 1.5;
			box-sizing: border-box;
			white-space: pre-wrap;
			word-wrap: break-word;
			overflow-y: auto;
			tab-size: 4;
		}
		.highlight-layer {
			color: var(--text-primary, #000);
			z-index: 1;
			pointer-events: none;
		}
		textarea {
			color: transparent;
			background: transparent;
			caret-color: var(--text-primary, #000);
			z-index: 2;
			resize: none;
			outline: none;
		}
		
		/* Each colour in a light and a dark version, picked by the scheme alps's
		   theme sets on the page. The system's own setting is only a fallback,
		   for a browser without light-dark(): it chose by itself the light
		   palette on alps's dark theme, and the dark one on its light theme. */
		:host {
			--sieve-keyword: #d73a49;
			--sieve-operator: #005cc5;
			--sieve-string: #032f62;
			--sieve-comment: #6a737d;
		}
		@media (prefers-color-scheme: dark) {
			:host {
				--sieve-keyword: #ff7b72;
				--sieve-operator: #79c0ff;
				--sieve-string: #a5d6ff;
				--sieve-comment: #8b949e;
			}
		}
		@supports (color: light-dark(white, black)) {
			:host {
				--sieve-keyword: light-dark(#d73a49, #ff7b72);
				--sieve-operator: light-dark(#005cc5, #79c0ff);
				--sieve-string: light-dark(#032f62, #a5d6ff);
				--sieve-comment: light-dark(#6a737d, #8b949e);
			}
		}

		.sieve-keyword { color: var(--sieve-keyword); font-weight: 600; }
		.sieve-operator { color: var(--sieve-operator); font-weight: 600; }
		.sieve-string { color: var(--sieve-string); }
		.sieve-comment { color: var(--sieve-comment); font-style: italic; }

		.actions {
			display: flex;
			gap: 12px;
			align-items: center;
		}
		/* Validate at the start, Save at the end. */
		.actions .spacer {
			flex: 1;
		}
	`}willUpdate(e){(e.has(`script`)||e.has(`stored`))&&(this.isDirty=this.script!==this.stored)}highlight(e){if(!e)return``;let t=e.replace(/&/g,`&amp;`).replace(/</g,`&lt;`).replace(/>/g,`&gt;`);return t=t.replace(/(#.*|\/\*[\s\S]*?\*\/)|("[^"\\]*(?:\\.[^"\\]*)*")|\b(require|if|else|elsif|stop|fileinto|keep|discard|redirect)\b|\b(anyof|allof|not|contains|is|matches|over|under)\b/gi,(e,t,n,r,i)=>t?`<span class="sieve-comment">${t}</span>`:n?`<span class="sieve-string">${n}</span>`:r?`<span class="sieve-keyword">${r}</span>`:i?`<span class="sieve-operator">${i}</span>`:e),t.endsWith(`
`)&&(t+=` `),a(t)}handleScroll(e){let t=e.target,n=this.shadowRoot?.querySelector(`.highlight-layer`);n&&(n.scrollTop=t.scrollTop,n.scrollLeft=t.scrollLeft)}handleInput(e){let t=e.target;this.script=t.value,this.dispatchEvent(new CustomEvent(`script-changed`,{detail:{script:this.script}}))}async validate(){this.isValidating=!0;let e=this.script;try{if(await p.validateScript(e),this.script!==e)return;window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore.t(`managesieve.toast.valid`),duration:3e3}}))}catch(t){if(this.script!==e)return;window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:d(t,this.i18nStore.t(`managesieve.toast.validateError`)),duration:5e3,type:`error`}}))}finally{this.isValidating=!1}}async save(){this.isSaving=!0;let e=g.generation(),t=this.script;try{let{autoReplyOn:n}=await p.saveScript(t,`PUT`);if(e!==g.generation())return;this.stored=t,this.dispatchEvent(new CustomEvent(`script-saved`,{detail:{script:t}}));let r=t.trim()===``&&!n?`managesieve.toast.deactivated`:`managesieve.toast.saved`;window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore.t(r),duration:3e3}}))}catch(t){if(e!==g.generation())return;let n=t instanceof f?this.i18nStore.t(`managesieve.toast.autoReplyOn`):d(t,this.i18nStore.t(`managesieve.toast.saveError`));window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:n,duration:5e3,type:`error`}}))}finally{this.isSaving=!1}}render(){return e`
			<div class="editor-container">
				<!-- A Sieve script is code, written left to right in every language. -->
				<div class="code-area" dir="ltr">
					<div class="highlight-layer">${this.highlight(this.script)}</div>
					<!-- Named by what it holds: nothing else on the page labels it. -->
					<textarea aria-label=${this.i18nStore?.t(`managesieve.raw.script`)??``} .value=${this.script} @input=${this.handleInput} @scroll=${this.handleScroll} spellcheck="false"></textarea>
				</div>
				<div class="actions">
					<alps-button variant="text" ?spinning=${this.isValidating} ?disabled=${this.isSaving} @click=${this.validate}>
						${this.i18nStore.t(`managesieve.raw.validate`)}
					</alps-button>
					<div class="spacer"></div>
					<alps-button variant="primary" ?spinning=${this.isSaving} ?disabled=${this.isValidating||!this.isDirty} @click=${this.save}>
						${this.i18nStore.t(`managesieve.raw.save`)}
					</alps-button>
				</div>
			</div>
		`}};l([o()],_.prototype,`isDirty`,void 0),l([i({context:c})],_.prototype,`i18nStore`,void 0),l([n({type:String})],_.prototype,`script`,void 0),l([n({type:String})],_.prototype,`stored`,void 0),l([o()],_.prototype,`isValidating`,void 0),l([o()],_.prototype,`isSaving`,void 0),_=l([r(`alps-raw-editor`)],_);var v=class extends s{constructor(...e){super(...e),this.isSaving=!1,this.initialSnapshot=``,this.state={rules:[]},this.folders=[]}willUpdate(e){e.has(`state`)&&this.initialSnapshot===``&&(this.initialSnapshot=JSON.stringify(this.state))}get isDirty(){return this.initialSnapshot!==``&&this.initialSnapshot!==JSON.stringify(this.state)}markClean(e=JSON.stringify(this.state)){this.initialSnapshot=e,this.requestUpdate()}static{this.styles=t`
		.editor-container {
			display: flex;
			flex-direction: column;
			gap: 24px;
			margin-top: 12px;
		}
		.rule-card {
			position: relative;
			border-radius: var(--radius-lg, 8px);
			padding: 16px;
			background: var(--bg-secondary);
			display: flex;
			flex-direction: column;
			gap: 12px;
		}
		.rule-header {
			position: absolute;
			top: 16px;
			inset-inline-end: 16px;
			display: flex;
			align-items: center;
		}
		.condition-row, .action-row {
			display: flex;
			gap: 8px;
			align-items: center;
		}
		.row-label {
			width: 80px;
			font-weight: 600;
			font-size: 13px;
			color: var(--text-secondary);
			text-align: end;
		}
		.row-content {
			display: flex;
			align-items: center;
			gap: 8px;
		}
		.row-text {
			color: var(--text-secondary);
			font-size: 13px;
			font-weight: 400;
		}
		.flex-1 {
			flex: 1;
		}
		.connector {
			display: flex;
			justify-content: center;
			color: var(--text-muted);
			opacity: 0.5;
			padding: 8px 0;
			margin-inline-start: 40px;
		}
		.connector-icon svg {
			width: 24px;
			height: 24px;
			fill: none;
			color: currentColor;
		}
		.actions-container {
			display: flex;
			gap: 16px;
			justify-content: flex-end;
		}
		.empty-state {
			color: var(--text-muted);
			font-style: italic;
			padding: 16px 0;
			text-align: start;
		}
	`}startingValue(e){return e===`fileinto`?this.folders[0]||`INBOX`:``}folderChoices(e){return(this.folders.includes(e)?this.folders:[...this.folders,e]).map(e=>({value:e,label:e}))}addRule(){this.state={...this.state,rules:[...this.state.rules,{id:Math.random().toString(36).substring(7),matchType:`all`,conditions:[{field:`Subject`,operator:`contains`,value:``}],actions:[{type:`fileinto`,value:this.startingValue(`fileinto`)}]}]},this.notifyChange()}deleteRule(e){let t=[...this.state.rules];t.splice(e,1),this.state={...this.state,rules:t},this.notifyChange()}updateRule(e,t){let n=[...this.state.rules];n[e]={...n[e],...t},this.state={...this.state,rules:n},this.notifyChange()}addCondition(e,t){let n=this.state.rules[e],r={field:`Subject`,operator:`contains`,value:``},i=[...n.conditions];t===void 0?i.push(r):i.splice(t,0,r),this.updateRule(e,{conditions:i})}deleteCondition(e,t){let n=[...this.state.rules[e].conditions];n.splice(t,1),this.updateRule(e,{conditions:n})}updateCondition(e,t,n){let r=[...this.state.rules[e].conditions],i=r[t];n.field&&n.field!==i.field&&(n.field===`Size`?i.operator!==`over`&&i.operator!==`under`&&(n.operator=`over`):(i.operator===`over`||i.operator===`under`)&&(n.operator=`contains`)),r[t]={...i,...n},this.updateRule(e,{conditions:r})}addAction(e,t){let n=this.state.rules[e],r={type:`fileinto`,value:this.startingValue(`fileinto`)},i=[...n.actions];t===void 0?i.push(r):i.splice(t,0,r),this.updateRule(e,{actions:i})}deleteAction(e,t){let n=[...this.state.rules[e].actions];n.splice(t,1),this.updateRule(e,{actions:n})}updateAction(e,t,n){let r=[...this.state.rules[e].actions];r[t]={...r[t],...n},this.updateRule(e,{actions:r})}notifyChange(){this.dispatchEvent(new CustomEvent(`state-changed`,{detail:{state:this.state}}))}save(){this.dispatchEvent(new CustomEvent(`save-requested`))}render(){return e`
			<div class="editor-container">
				${this.state.rules.length===0?e`
					<div class="empty-state">${this.i18nStore.t(`managesieve.visual.noRules`)}</div>
				`:this.state.rules.map((t,n)=>e`
					<!-- Each rule a group, and each condition and action one within
					     it, numbered: the same choices repeat from one to the next,
					     and a screen reader could not tell which it was in. -->
					<div class="rule-card" role="group" aria-label=${this.i18nStore.t(`managesieve.visual.ruleNumber`,{number:n+1})}>
						<div class="rule-header">
							<alps-icon-btn icon="x" title=${this.i18nStore.t(`managesieve.visual.deleteRule`)} @click=${()=>this.deleteRule(n)}></alps-icon-btn>
						</div>

						<div class="condition-row">
							<div class="row-label">${this.i18nStore.t(`managesieve.visual.if`)}</div>
							<div class="row-content">
								<alps-select 
									label=${this.i18nStore.t(`managesieve.visual.matchMode`)}
									.value=${t.matchType}
									.options=${[{value:`all`,label:this.i18nStore.t(`managesieve.visual.all`)},{value:`any`,label:this.i18nStore.t(`managesieve.visual.any`)}]}
									@change=${e=>this.updateRule(n,{matchType:e.target.value})}>
								</alps-select>
								<span class="row-text">${this.i18nStore.t(`managesieve.visual.ofTheFollowing`)}</span>
							</div>
						</div>
						

						${t.conditions.map((r,i)=>e`
							<div class="condition-row" role="group" aria-label=${this.i18nStore.t(`managesieve.visual.conditionNumber`,{number:i+1})}>
								<div class="row-label"></div>
								<alps-select 
									label=${this.i18nStore.t(`managesieve.visual.field`)}
									.value=${r.field}
									.options=${[{value:`Subject`,label:this.i18nStore.t(`managesieve.visual.fields.subject`)},{value:`From`,label:this.i18nStore.t(`managesieve.visual.fields.from`)},{value:`To`,label:this.i18nStore.t(`managesieve.visual.fields.to`)},{value:`Body`,label:this.i18nStore.t(`managesieve.visual.fields.body`)},{value:`Size`,label:this.i18nStore.t(`managesieve.visual.fields.size`)}]}
									@change=${e=>this.updateCondition(n,i,{field:e.target.value})}>
								</alps-select>
								<alps-select 
									label=${this.i18nStore.t(`managesieve.visual.operator`)}
									.value=${r.operator}
									.options=${r.field===`Size`?[{value:`over`,label:this.i18nStore.t(`managesieve.visual.operators.over`)},{value:`under`,label:this.i18nStore.t(`managesieve.visual.operators.under`)}]:[{value:`contains`,label:this.i18nStore.t(`managesieve.visual.operators.contains`)},{value:`not_contains`,label:this.i18nStore.t(`managesieve.visual.operators.not_contains`)},{value:`is`,label:this.i18nStore.t(`managesieve.visual.operators.is`)},{value:`not_is`,label:this.i18nStore.t(`managesieve.visual.operators.not_is`)}]}
									@change=${e=>this.updateCondition(n,i,{operator:e.target.value})}>
								</alps-select>
								<alps-input class="flex-1" label=${this.i18nStore.t(`managesieve.visual.value`)} .value=${r.value} @input=${e=>this.updateCondition(n,i,{value:e.target.value})}></alps-input>
								${t.conditions.length>1?e`<alps-icon-btn icon="minus-square" title=${this.i18nStore.t(`managesieve.visual.remove`)} @click=${()=>this.deleteCondition(n,i)}></alps-icon-btn>`:``}
								<alps-icon-btn icon="plus-square" title=${this.i18nStore.t(`managesieve.visual.add`)} @click=${()=>this.addCondition(n,i+1)}></alps-icon-btn>
							</div>
						`)}

						<div class="connector">
							<!-- From the sprite as every icon is: an address of its own named
							     an older version, which a browser may hold in its cache. -->
							<span class="connector-icon">${u(`arrow-fat-lines-down`)}</span>
						</div>

						${t.actions.map((r,i)=>e`
							<div class="action-row" role="group" aria-label=${this.i18nStore.t(`managesieve.visual.actionNumber`,{number:i+1})}>
								<div class="row-label">
									${i===0?this.i18nStore.t(`managesieve.visual.then`):``}
								</div>
								<alps-select 
									label=${this.i18nStore.t(`managesieve.visual.action`)}
									.value=${r.type}
									.options=${[{value:`fileinto`,label:this.i18nStore.t(`managesieve.visual.actions.fileinto`)},{value:`redirect`,label:this.i18nStore.t(`managesieve.visual.actions.redirect`)},{value:`discard`,label:this.i18nStore.t(`managesieve.visual.actions.discard`)},{value:`stop`,label:this.i18nStore.t(`managesieve.visual.actions.stop`)}]}
									@change=${e=>{let t=e.target.value;this.updateAction(n,i,{type:t,value:this.startingValue(t)})}}>
								</alps-select>
								${r.type===`fileinto`?e`
									<alps-select 
										class="flex-1" 
										label=${this.i18nStore.t(`managesieve.visual.folder`)}
										.value=${r.value||``}
										.options=${this.folderChoices(r.value||``)}
										@change=${e=>this.updateAction(n,i,{value:e.target.value})}>
									</alps-select>
								`:r.type===`redirect`?e`
									<alps-input type="email" class="flex-1" label=${this.i18nStore.t(`managesieve.visual.fields.emailAddress`)} placeholder=${this.i18nStore.t(`managesieve.visual.fields.emailAddress`)} .value=${r.value||``} @input=${e=>this.updateAction(n,i,{value:e.target.value})}></alps-input>
								`:``}
								${t.actions.length>1?e`<alps-icon-btn icon="minus-square" title=${this.i18nStore.t(`managesieve.visual.remove`)} @click=${()=>this.deleteAction(n,i)}></alps-icon-btn>`:``}
								${r.type===`stop`?``:e`<alps-icon-btn icon="plus-square" title=${this.i18nStore.t(`managesieve.visual.add`)} @click=${()=>this.addAction(n,i+1)}></alps-icon-btn>`}
							</div>
						`)}

					</div>
				`)}
				
				<div class="actions-container" >
					<alps-button variant="normal" @click=${this.addRule}>${this.i18nStore.t(`managesieve.visual.newRule`)}</alps-button>
					${this.state.rules.length>0?e`<alps-button variant="text" @click=${()=>this.dispatchEvent(new CustomEvent(`switch-raw-requested`))}>${this.i18nStore.t(`managesieve.tabs.switchToRaw`)}</alps-button>`:``}
					<div class="flex-1"></div>
					${this.isDirty?e`<alps-button variant="primary" ?spinning=${this.isSaving} ?disabled=${this.isSaving} @click=${this.save}>${this.i18nStore.t(`managesieve.visual.saveFilters`)}</alps-button>`:``}
				</div>
			</div>
		`}};l([n({type:Boolean})],v.prototype,`isSaving`,void 0),l([o()],v.prototype,`initialSnapshot`,void 0),l([i({context:c,subscribe:!0})],v.prototype,`i18nStore`,void 0),l([n({type:Object})],v.prototype,`state`,void 0),l([n({type:Array})],v.prototype,`folders`,void 0),v=l([r(`alps-visual-editor`)],v);var y=new h,b=class extends s{constructor(...e){super(...e),this.mode=`visual`,this.script=``,this.storedScript=``,this.visualState={rules:[]},this.storedVisualSnapshot=JSON.stringify(this.visualState),this.folders=[],this.isLoading=!0,this.loadFailed=!1,this.isSaving=!1,this.showSwitchRawConfirm=!1,this.visit=y.visit(),this.retainEdit=!0,this.loadRequest=0}static{this.styles=t`
		.loading {
			display: flex;
			justify-content: center;
			align-items: center;
			min-height: 300px;
		}
		.container {
			display: flex;
			flex-direction: column;
			gap: 20px;
			padding-bottom: 32px;
		}
		.load-error {
			display: flex;
			flex-direction: column;
			align-items: flex-start;
			gap: 12px;
			color: var(--text-secondary);
			line-height: 1.4;
		}
		.switch-btn-container {
			margin-top: 16px;
			padding-top: 16px;
			border-top: 1px solid var(--border-color, #eee);
		}
	`}connectedCallback(){super.connectedCallback(),this.visit=y.visit(),this.retainEdit=!0,this.fetchScript(),this.fetchFolders()}disconnectedCallback(){super.disconnectedCallback(),!this.retainEdit||this.isLoading||this.loadFailed||(this.unsaved?y.keep(this.storedScript,{mode:this.mode,script:this.script,visualState:this.visualState},this.visit):y.forget(this.visit))}discardUnsavedChanges(){this.retainEdit=!1,y.forget(this.visit)}get unsaved(){if(this.mode===`raw`){let e=this.shadowRoot?.querySelector(`alps-raw-editor`);return this.script!==this.storedScript||e?.hasUnsavedChanges===!0}return JSON.stringify(this.visualState)!==this.storedVisualSnapshot||this.isSaving}async restoreUnsaved(){if(this.loadFailed||!this.isConnected)return;let e=y.take(this.storedScript,this.visit);if(!e)return;let t=this.storedVisualSnapshot,n=this.visit,r=this.loadRequest;this.mode=e.mode,this.script=e.script,this.visualState=e.visualState,e.mode===`visual`&&(await this.updateComplete,this.isConnected&&this.visit===n&&this.loadRequest===r&&y.current(n)&&(this.shadowRoot?.querySelector(`alps-visual-editor`))?.markClean?.(t))}async fetchScript(){let e=this.visit,t=y.revision,n=++this.loadRequest,r=()=>this.visit===e&&n===this.loadRequest&&y.current(e);this.isLoading=!0,this.loadFailed=!1;try{let e=await p.fetchScript();if(!r())return;if(t!==y.revision)return this.fetchScript();if(this.script=e.content||``,this.storedScript=this.script,this.script.trim()===``)this.mode=`visual`,this.visualState={rules:[]};else{let e=m.visualStateOf(this.script);e?(this.visualState=e,this.mode=`visual`):this.mode=`raw`}this.storedVisualSnapshot=JSON.stringify(this.visualState)}catch(e){if(!r())return;console.error(`Failed to fetch Sieve script`,e),this.loadFailed=!0}finally{r()&&(this.isLoading=!1)}r()&&await this.restoreUnsaved()}async fetchFolders(){try{let e=await p.fetchFolders();e&&e.Mailboxes&&(this.folders=e.Mailboxes.map(e=>e.Name||e.Mailbox).filter(Boolean))}catch(e){console.error(`Failed to fetch folders`,e)}}get hasUnsavedChanges(){return this.isLoading||this.loadFailed?!1:this.unsaved}handleVisualStateChange(e){this.visualState=e.detail.state}handleRawScriptChange(e){this.script=e.detail.script}switchToRaw(){this.showSwitchRawConfirm=!0}confirmSwitchToRaw(){this.script=m.compile(this.visualState),this.mode=`raw`,this.showSwitchRawConfirm=!1}async saveVisual(){let e=this.visit,t=this.storedScript;this.isSaving=!0;try{let n=m.compile(this.visualState);this.script=n;let r=JSON.stringify(this.visualState),{autoReplyOn:i}=await p.saveScript(n,`PUT`);if(!y.current(e)||(y.savedAs(t,n,e),this.visit!==e))return;this.storedScript=n,this.storedVisualSnapshot=r;let a=n.trim()===``&&!i?`managesieve.toast.deactivated`:`managesieve.toast.saved`;window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore.t(a),duration:3e3}}));let o=this.shadowRoot?.querySelector(`alps-visual-editor`);o&&o.markClean&&o.markClean(r)}catch(t){if(this.visit!==e||!y.current(e))return;let n=t instanceof f?this.i18nStore.t(`managesieve.toast.autoReplyOn`):d(t,this.i18nStore.t(`managesieve.toast.saveError`));window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:n,duration:5e3,type:`error`}}))}finally{this.visit===e&&(this.isSaving=!1)}}render(){return e`
			<div class="container">
				<alps-setting-group label="${this.i18nStore.t(`managesieve.title`)}" description="${this.i18nStore.t(`managesieve.description`)}">
					${this.isLoading?e`
						<div class="loading">
							<alps-loader></alps-loader>
						</div>
					`:this.loadFailed?e`
						<div class="load-error">
							<div role="alert">${this.i18nStore.t(`managesieve.loadError`)}</div>
							<alps-button variant="normal" @click=${()=>this.fetchScript()}>
								${this.i18nStore.t(`managesieve.loadErrorRetry`)}
							</alps-button>
						</div>
					`:this.mode===`visual`?e`
						<alps-visual-editor 
							.isSaving=${this.isSaving} 
							.state=${this.visualState} 
							.folders=${this.folders}
							@state-changed=${this.handleVisualStateChange}
							@save-requested=${this.saveVisual}
							@switch-raw-requested=${this.switchToRaw}
						></alps-visual-editor>
					`:e`
						<alps-raw-editor 
							.script=${this.script}
							.stored=${this.storedScript}
							@script-changed=${this.handleRawScriptChange}
							@script-saved=${e=>{y.savedAs(this.storedScript,e.detail.script,this.visit),this.storedScript=e.detail.script}}
						></alps-raw-editor>
					`}
				</alps-setting-group>
			</div>

			${this.showSwitchRawConfirm?e`
				<ui-confirm
					heading=${this.i18nStore.t(`managesieve.warningRawSwitchTitle`)}
					message="${this.i18nStore.t(`managesieve.warningRawSwitch`)}"
					confirmText=${this.i18nStore.t(`managesieve.warningRawSwitchConfirm`)}
					isDanger=${!0}
					@confirm=${this.confirmSwitchToRaw}
					@cancel=${()=>this.showSwitchRawConfirm=!1}
				></ui-confirm>
			`:``}
		`}};l([i({context:c,subscribe:!0})],b.prototype,`i18nStore`,void 0),l([o()],b.prototype,`mode`,void 0),l([o()],b.prototype,`script`,void 0),l([o()],b.prototype,`storedScript`,void 0),l([o()],b.prototype,`visualState`,void 0),l([o()],b.prototype,`folders`,void 0),l([o()],b.prototype,`isLoading`,void 0),l([o()],b.prototype,`loadFailed`,void 0),l([o()],b.prototype,`isSaving`,void 0),l([o()],b.prototype,`showSwitchRawConfirm`,void 0),b=l([r(`alps-managesieve-page`)],b);export{b as ManageSievePage};