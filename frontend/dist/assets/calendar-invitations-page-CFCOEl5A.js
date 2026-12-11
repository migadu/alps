import{S as e,_ as t,b as n,f as r,o as i,p as a,u as o,v as s}from"./lit-C1JpwTAY.js";import{a as c,t as l}from"./alps-button-CNWUPMlW.js";import{b as u}from"./settings-store-DIDLY9td.js";import{c as d,o as f,s as p}from"./fetch-utils-DkZDSAfW.js";import{Jt as m,Xt as h,mt as g,qt as _}from"./index-CvE-u6Id.js";var v=class extends t{constructor(...e){super(...e),this.loading=!0,this.responding=!1,this.loadError=``,this.answerNotice=``,this.reviewedMessages=new Set,this.generation=0}static{this.styles=e`
        :host {
            display: block;
            height: 100%;
            overflow: auto;
            background: var(--bg-primary);
            color: var(--text-primary);
        }
        section {
            max-inline-size: 52rem;
            margin-inline: auto;
            padding: 1rem;
        }
        header, .row, .actions {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: .625rem;
        }
        header, .row {
            justify-content: space-between;
        }
        h1 {
            margin-block: .75rem;
            font-size: 1.5rem;
        }
        a {
            color: var(--accent-color);
        }
        ul {
            list-style: none;
            padding-inline-start: 0;
        }
        li {
            border-block-start: 1px solid var(--border-color);
            padding-block: .75rem;
        }
        details {
            margin-block-start: .625rem;
        }
        summary {
            inline-size: fit-content;
            color: var(--accent-color);
            cursor: pointer;
        }
        .summary {
            margin: 0;
            font-size: 1rem;
            overflow-wrap: anywhere;
        }
        .meta {
            color: var(--text-secondary);
            margin-block: .25rem 0;
        }
    `}connectedCallback(){super.connectedCallback(),this.view=void 0,this.answerNotice=``,this.responding=!1,this.reviewedMessages=new Set,this.load()}disconnectedCallback(){super.disconnectedCallback(),this.generation++}async load(){let e=++this.generation;this.loading=!0,this.loadError=``;try{let t=await _.fetchInbox();e===this.generation&&(this.view=t)}catch(t){e===this.generation&&!p(t)&&(this.loadError=h(t)?`calendar.notConfigured`:`invitations.inboxFailed`)}finally{e===this.generation&&(this.loading=!1)}}refresh(){this.load()}async respond(e,t){if(!e.copy||this.responding||this.loading)return;let n=this.generation;this.responding=!0,this.answerNotice=``;try{let r=e.copy;if(await g.respondToEvent({...r,task:e.kind===`task`?r:void 0},t,this.i18nStore?.getLanguage()),n!==this.generation)return;this.answerNotice=`invitations.saved`,this.renderRoot.querySelector(`h1`)?.focus({preventScroll:!0}),this.dispatchEvent(new Event(`invitations-updated`,{bubbles:!0,composed:!0}))}catch(e){if(n!==this.generation||p(e))return;this.answerNotice=f(e)?`calendar.deletedElsewhere`:d(e)?`invitations.inboxChanged`:`invitations.answerFailed`}finally{n===this.generation&&(this.responding=!1,this.load())}}renderEmailReview(e){return i(e,n`
            <details @toggle=${t=>{t.currentTarget.open&&!this.reviewedMessages.has(e)&&(this.reviewedMessages=new Set(this.reviewedMessages).add(e))}}>
                <summary>${this.i18nStore?.t(`invitations.inboxReview`)}</summary>
                ${this.reviewedMessages.has(e)?n`
                    <calendar-invitation-banner inbox mailbox="INBOX" .uid=${e}
                        @invitation-saved=${e=>{this.answerNotice=e.detail,this.renderRoot.querySelector(`h1`)?.focus({preventScroll:!0}),this.dispatchEvent(new Event(`invitations-updated`,{bubbles:!0,composed:!0})),this.load()}}
                    ></calendar-invitation-banner>
                `:s}
            </details>
        `)}renderItem(e){let t=e=>this.i18nStore?.t(e),r=e.summary||t(`calendar.noTitle`),i=e.method===`cancel`?`cancelled`:e.method===`reply`?`reply`:e.state===`update`?`updated`:`invitation`,a=(r,i)=>n`
            <alps-button ?disabled=${this.responding||this.loading}
                @click=${()=>this.respond(e,r)}>${t(i)}</alps-button>
        `;return n`
            <li>
                <div class="row">
                    <div>
                        <h2 class="summary">${e.messageUid?n`<a href=${`#/mailbox/INBOX?${new URLSearchParams({uid:e.messageUid})}`}><bdi>${r}</bdi></a>`:n`<bdi>${r}</bdi>`}</h2>
                        <p class="meta">${t(`invitations.kinds.${i}`)}${e.person?n` · ${u(e.person.name,e.person.email)}`:``}</p>
                        ${e.source===`server`?n`<p class="meta">${t(`invitations.inboxServerItem`)}</p>`:``}
                        ${e.state===`unsupported`?n`<p class="meta">${t(`invitations.states.unsupported`)}</p>`:``}
                    </div>
                    ${e.source===`server`&&e.canRespond&&e.copy?n`<div class="actions">
                        ${a(`accepted`,`invitations.accept`)}
                        ${a(`tentative`,`invitations.maybe`)}
                        ${a(`declined`,`invitations.decline`)}
                    </div>`:``}
                </div>
                ${e.source===`email`&&e.method===`request`&&e.messageUid?this.renderEmailReview(e.messageUid):s}
            </li>
        `}render(){let e=(e,t)=>this.i18nStore?.t(e,t),t=this.view?.mailFailed||this.view?.serverFailed||this.view?.calendarError,r=m(this.view?.items??[]),i=this.loading?`messageList.loading`:this.loadError||(t?`invitations.inboxPartial`:this.view?.items.length?``:`invitations.inboxEmpty`);return n`<section aria-labelledby="inbox-title">
            <header>
                <a href="#/calendar">${e(`navigation.calendar`)}</a>
                <alps-button ?disabled=${this.loading||this.responding} @click=${()=>this.load()}>${e(`mailboxPage.refresh`)}</alps-button>
            </header>
            <h1 id="inbox-title" tabindex="-1">${e(`invitations.inboxTitle`)}</h1>
            <div role="status">
                ${this.answerNotice?n`<p>${e(this.answerNotice)}</p>`:``}
                ${this.view?.items.length?n`<p>${e(`invitations.inboxPending`,{count:r})}</p>`:``}
                ${i?n`<p>${e(i)}</p>`:``}
                ${this.view?.mailLimited?n`<p>${e(`invitations.inboxMailLimited`)}</p>`:``}
            </div>
            ${this.view?.items.length?n`<ul>${this.view.items.map(e=>this.renderItem(e))}</ul>`:``}
        </section>`}};l([a({context:c,subscribe:!0})],v.prototype,`i18nStore`,void 0),l([o()],v.prototype,`view`,void 0),l([o()],v.prototype,`loading`,void 0),l([o()],v.prototype,`responding`,void 0),l([o()],v.prototype,`loadError`,void 0),l([o()],v.prototype,`answerNotice`,void 0),l([o()],v.prototype,`reviewedMessages`,void 0),v=l([r(`calendar-invitations-page`)],v);export{v as CalendarInvitationsPage};