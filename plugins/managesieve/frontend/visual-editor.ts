import { LitElement, html, css } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { VisualState, FilterRule, FilterCondition, FilterAction } from './sieve-compiler';
import '../../../frontend/src/components/alps-button';
import '../../../frontend/src/components/alps-input';
import '../../../frontend/src/components/alps-select';
import '../../../frontend/src/components/alps-icon-btn';
import { renderIcon } from '../../../frontend/src/utils/ui';

import { consume } from '@lit/context';
import { i18nContext, I18nStore } from '../../../frontend/src/store/i18n-store';


@customElement('alps-visual-editor')
export class VisualEditor extends LitElement {
	@property({ type: Boolean }) isSaving = false;
	@state() private initialSnapshot = '';

	willUpdate(changedProperties: Map<string, any>) {
		if (changedProperties.has('state') && this.initialSnapshot === '') {
			this.initialSnapshot = JSON.stringify(this.state);
		}
	}

	get isDirty() {
		return this.initialSnapshot !== '' && this.initialSnapshot !== JSON.stringify(this.state);
	}

	/** Records `snapshot` as the saved state: the state that was SENT, which by
	 * the time the save lands need not be this.state any more. */
	markClean(snapshot: string = JSON.stringify(this.state)) {
		this.initialSnapshot = snapshot;
		this.requestUpdate();
	}

	@consume({ context: i18nContext, subscribe: true })
	i18nStore!: I18nStore;

	@property({ type: Object }) state: VisualState = { rules: [] };
	@property({ type: Array }) folders: string[] = [];


	static styles = css`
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
	`;

	/**
	 * What an action of `type` holds until the user says otherwise: the first
	 * folder for one that files, which is the folder its picker then shows,
	 * and nothing for the others.
	 *
	 * An action changed to another kind was given nothing whatever the kind.
	 * Changed back to "Move to folder", it had no folder under a picker that
	 * showed the first one as chosen, and the rule was saved filing into a
	 * folder with no name.
	 */
	private startingValue(type: FilterAction['type']): string {
		return type === 'fileinto' ? this.folders[0] || 'INBOX' : '';
	}

	/**
	 * The folders to choose from, and after them the one the action holds when
	 * it is none of them: a folder since deleted or renamed, or no folder at
	 * all, which a rule saved by an earlier version can hold. A select shows
	 * the entry that carries its value, and with no such entry the picker
	 * showed the first folder, which is not where the rule files.
	 *
	 * After the folders, so that they keep their places in the list whether it
	 * is there or not.
	 */
	private folderChoices(held: string) {
		const names = this.folders.includes(held) ? this.folders : [...this.folders, held];
		return names.map(name => ({ value: name, label: name }));
	}

	private addRule() {
		this.state = {
			...this.state,
			rules: [...this.state.rules, {
				id: Math.random().toString(36).substring(7),
				matchType: 'all',
				conditions: [{ field: 'Subject', operator: 'contains', value: '' }],
				actions: [{ type: 'fileinto', value: this.startingValue('fileinto') }]
			}]
		};
		this.notifyChange();
	}

	private deleteRule(index: number) {
		const newRules = [...this.state.rules];
		newRules.splice(index, 1);
		this.state = { ...this.state, rules: newRules };
		this.notifyChange();
	}

	private updateRule(index: number, updates: Partial<FilterRule>) {
		const newRules = [...this.state.rules];
		newRules[index] = { ...newRules[index], ...updates };
		this.state = { ...this.state, rules: newRules };
		this.notifyChange();
	}

	private addCondition(ruleIndex: number, insertAt?: number) {
		const rule = this.state.rules[ruleIndex];
		const newCond = { field: 'Subject', operator: 'contains', value: '' } as any;
		const newConditions = [...rule.conditions];
		if (insertAt !== undefined) {
			newConditions.splice(insertAt, 0, newCond);
		} else {
			newConditions.push(newCond);
		}
		this.updateRule(ruleIndex, { conditions: newConditions });
	}

	private deleteCondition(ruleIndex: number, condIndex: number) {
		const rule = this.state.rules[ruleIndex];
		const newConditions = [...rule.conditions];
		newConditions.splice(condIndex, 1);
		this.updateRule(ruleIndex, { conditions: newConditions });
	}

	private updateCondition(ruleIndex: number, condIndex: number, updates: Partial<FilterCondition>) {
		const rule = this.state.rules[ruleIndex];
		const newConditions = [...rule.conditions];
		const currentCond = newConditions[condIndex];

		if (updates.field && updates.field !== currentCond.field) {
			if (updates.field === 'Size') {
				if (currentCond.operator !== 'over' && currentCond.operator !== 'under') {
					updates.operator = 'over' as any;
				}
			} else {
				if (currentCond.operator === 'over' || currentCond.operator === 'under') {
					updates.operator = 'contains' as any;
				}
			}
		}

		newConditions[condIndex] = { ...currentCond, ...updates };
		this.updateRule(ruleIndex, { conditions: newConditions });
	}

	private addAction(ruleIndex: number, insertAt?: number) {
		const rule = this.state.rules[ruleIndex];
		const newAct = { type: 'fileinto', value: this.startingValue('fileinto') } as any;
		const newActions = [...rule.actions];
		if (insertAt !== undefined) {
			newActions.splice(insertAt, 0, newAct);
		} else {
			newActions.push(newAct);
		}
		this.updateRule(ruleIndex, { actions: newActions });
	}

	private deleteAction(ruleIndex: number, actionIndex: number) {
		const rule = this.state.rules[ruleIndex];
		const newActions = [...rule.actions];
		newActions.splice(actionIndex, 1);
		this.updateRule(ruleIndex, { actions: newActions });
	}

	private updateAction(ruleIndex: number, actionIndex: number, updates: Partial<FilterAction>) {
		const rule = this.state.rules[ruleIndex];
		const newActions = [...rule.actions];
		newActions[actionIndex] = { ...newActions[actionIndex], ...updates };
		this.updateRule(ruleIndex, { actions: newActions });
	}

	private notifyChange() {
		this.dispatchEvent(new CustomEvent('state-changed', { detail: { state: this.state } }));
	}

	private save() {
		this.dispatchEvent(new CustomEvent('save-requested'));
		// Parent handles the actual API call
	}

	render() {
		return html`
			<div class="editor-container">
				${this.state.rules.length === 0 ? html`
					<div class="empty-state">${this.i18nStore.t('managesieve.visual.noRules')}</div>
				` : this.state.rules.map((rule, rIdx) => html`
					<!-- Each rule a group, and each condition and action one within
					     it, numbered: the same choices repeat from one to the next,
					     and a screen reader could not tell which it was in. -->
					<div class="rule-card" role="group" aria-label=${this.i18nStore.t('managesieve.visual.ruleNumber', { number: rIdx + 1 })}>
						<div class="rule-header">
							<alps-icon-btn icon="x" title=${this.i18nStore.t('managesieve.visual.deleteRule')} @click=${() => this.deleteRule(rIdx)}></alps-icon-btn>
						</div>

						<div class="condition-row">
							<div class="row-label">${this.i18nStore.t('managesieve.visual.if')}</div>
							<div class="row-content">
								<alps-select 
									label=${this.i18nStore.t('managesieve.visual.matchMode')}
									.value=${rule.matchType}
									.options=${[
				{ value: 'all', label: this.i18nStore.t('managesieve.visual.all') },
				{ value: 'any', label: this.i18nStore.t('managesieve.visual.any') }
			]}
									@change=${(e: Event) => this.updateRule(rIdx, { matchType: (e.target as HTMLSelectElement).value as any })}>
								</alps-select>
								<span class="row-text">${this.i18nStore.t('managesieve.visual.ofTheFollowing')}</span>
							</div>
						</div>
						

						${rule.conditions.map((cond, cIdx) => html`
							<div class="condition-row" role="group" aria-label=${this.i18nStore.t('managesieve.visual.conditionNumber', { number: cIdx + 1 })}>
								<div class="row-label"></div>
								<alps-select 
									label=${this.i18nStore.t('managesieve.visual.field')}
									.value=${cond.field}
									.options=${[
					{ value: 'Subject', label: this.i18nStore.t('managesieve.visual.fields.subject') },
					{ value: 'From', label: this.i18nStore.t('managesieve.visual.fields.from') },
					{ value: 'To', label: this.i18nStore.t('managesieve.visual.fields.to') },
					{ value: 'Body', label: this.i18nStore.t('managesieve.visual.fields.body') },
					{ value: 'Size', label: this.i18nStore.t('managesieve.visual.fields.size') }
				]}
									@change=${(e: Event) => this.updateCondition(rIdx, cIdx, { field: (e.target as HTMLSelectElement).value as any })}>
								</alps-select>
								<alps-select 
									label=${this.i18nStore.t('managesieve.visual.operator')}
									.value=${cond.operator}
									.options=${cond.field === 'Size' ? [
										{ value: 'over', label: this.i18nStore.t('managesieve.visual.operators.over') },
										{ value: 'under', label: this.i18nStore.t('managesieve.visual.operators.under') }
									] : [
										{ value: 'contains', label: this.i18nStore.t('managesieve.visual.operators.contains') },
										{ value: 'not_contains', label: this.i18nStore.t('managesieve.visual.operators.not_contains') },
										{ value: 'is', label: this.i18nStore.t('managesieve.visual.operators.is') },
										{ value: 'not_is', label: this.i18nStore.t('managesieve.visual.operators.not_is') }
									]}
									@change=${(e: Event) => this.updateCondition(rIdx, cIdx, { operator: (e.target as HTMLSelectElement).value as any })}>
								</alps-select>
								<alps-input class="flex-1" label=${this.i18nStore.t('managesieve.visual.value')} .value=${cond.value} @input=${(e: Event) => this.updateCondition(rIdx, cIdx, { value: (e.target as any).value })}></alps-input>
								${rule.conditions.length > 1 ? html`<alps-icon-btn icon="minus-square" title=${this.i18nStore.t('managesieve.visual.remove')} @click=${() => this.deleteCondition(rIdx, cIdx)}></alps-icon-btn>` : ''}
								<alps-icon-btn icon="plus-square" title=${this.i18nStore.t('managesieve.visual.add')} @click=${() => this.addCondition(rIdx, cIdx + 1)}></alps-icon-btn>
							</div>
						`)}

						<div class="connector">
							<!-- From the sprite as every icon is: an address of its own named
							     an older version, which a browser may hold in its cache. -->
							<span class="connector-icon">${renderIcon('arrow-fat-lines-down')}</span>
						</div>

						${rule.actions.map((act, aIdx) => html`
							<div class="action-row" role="group" aria-label=${this.i18nStore.t('managesieve.visual.actionNumber', { number: aIdx + 1 })}>
								<div class="row-label">
									${aIdx === 0 ? this.i18nStore.t('managesieve.visual.then') : ''}
								</div>
								<alps-select 
									label=${this.i18nStore.t('managesieve.visual.action')}
									.value=${act.type}
									.options=${[
						{ value: 'fileinto', label: this.i18nStore.t('managesieve.visual.actions.fileinto') },
						{ value: 'redirect', label: this.i18nStore.t('managesieve.visual.actions.redirect') },
						{ value: 'discard', label: this.i18nStore.t('managesieve.visual.actions.discard') },
						{ value: 'stop', label: this.i18nStore.t('managesieve.visual.actions.stop') }
					]}
									@change=${(e: Event) => {
										const type = (e.target as HTMLSelectElement).value as FilterAction['type'];
										this.updateAction(rIdx, aIdx, { type, value: this.startingValue(type) });
									}}>
								</alps-select>
								${act.type === 'fileinto' ? html`
									<alps-select 
										class="flex-1" 
										label=${this.i18nStore.t('managesieve.visual.folder')}
										.value=${act.value || ''}
										.options=${this.folderChoices(act.value || '')}
										@change=${(e: Event) => this.updateAction(rIdx, aIdx, { value: (e.target as HTMLSelectElement).value })}>
									</alps-select>
								` : act.type === 'redirect' ? html`
									<alps-input type="email" class="flex-1" label=${this.i18nStore.t('managesieve.visual.fields.emailAddress')} placeholder=${this.i18nStore.t('managesieve.visual.fields.emailAddress')} .value=${act.value || ''} @input=${(e: Event) => this.updateAction(rIdx, aIdx, { value: (e.target as any).value })}></alps-input>
								` : ''}
								${rule.actions.length > 1 ? html`<alps-icon-btn icon="minus-square" title=${this.i18nStore.t('managesieve.visual.remove')} @click=${() => this.deleteAction(rIdx, aIdx)}></alps-icon-btn>` : ''}
								${act.type !== 'stop' ? html`<alps-icon-btn icon="plus-square" title=${this.i18nStore.t('managesieve.visual.add')} @click=${() => this.addAction(rIdx, aIdx + 1)}></alps-icon-btn>` : ''}
							</div>
						`)}

					</div>
				`)}
				
				<div class="actions-container" >
					<alps-button variant="normal" @click=${this.addRule}>${this.i18nStore.t('managesieve.visual.newRule')}</alps-button>
					${this.state.rules.length > 0 ? html`<alps-button variant="text" @click=${() => this.dispatchEvent(new CustomEvent('switch-raw-requested'))}>${this.i18nStore.t('managesieve.tabs.switchToRaw')}</alps-button>` : ''}
					<div class="flex-1"></div>
					${this.isDirty ? html`<alps-button variant="primary" ?spinning=${this.isSaving} ?disabled=${this.isSaving} @click=${this.save}>${this.i18nStore.t('managesieve.visual.saveFilters')}</alps-button>` : ''}
				</div>
			</div>
		`;
	}
}
