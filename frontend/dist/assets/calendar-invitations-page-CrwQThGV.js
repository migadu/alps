import{C as e,d as t,l as n,m as r,o as i,v as a,x as o,y as s}from"./lit-L0IAGrW1.js";import{a as c,t as l}from"./alps-button-Q_NVZVeG.js";import{b as u}from"./settings-store-BVIVCK6a.js";import{c as d,o as f,s as p}from"./fetch-utils-_wf5weve.js";import{$t as m,Xt as h,Zt as g,_t as _}from"./index-D6TbhDsh.js";var v=class extends a{constructor(...e){super(...e),this.loading=!0,this.responding=!1,this.loadError=``,this.answerNotice=``,this.reviewedMessages=new Set,this.generation=0}static{this.styles=e`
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
    `}connectedCallback(){super.connectedCallback(),this.view=void 0,this.answerNotice=``,this.responding=!1,this.reviewedMessages=new Set,this.load()}disconnectedCallback(){super.disconnectedCallback(),this.generation++}async load(){let e=++this.generation;this.loading=!0,this.loadError=``;try{let t=await h.fetchInbox();e===this.generation&&(this.view=t)}catch(t){e===this.generation&&!p(t)&&(this.loadError=m(t)?`calendar.notConfigured`:`invitations.inboxFailed`)}finally{e===this.generation&&(this.loading=!1)}}refresh(){this.load()}async respond(e,t){if(!e.copy||this.responding||this.loading)return;let n=this.generation;this.responding=!0,this.answerNotice=``;try{let r=e.copy;if(await _.respondToEvent({...r,task:e.kind===`task`?r:void 0},t,this.i18nStore?.getLanguage()),n!==this.generation)return;this.answerNotice=`invitations.saved`,this.renderRoot.querySelector(`h1`)?.focus({preventScroll:!0}),this.dispatchEvent(new Event(`invitations-updated`,{bubbles:!0,composed:!0}))}catch(e){if(n!==this.generation||p(e))return;this.answerNotice=f(e)?`calendar.deletedElsewhere`:d(e)?`invitations.inboxChanged`:`invitations.answerFailed`}finally{n===this.generation&&(this.responding=!1,this.load())}}renderEmailReview(e){return i(e,o`
            <details @toggle=${t=>{t.currentTarget.open&&!this.reviewedMessages.has(e)&&(this.reviewedMessages=new Set(this.reviewedMessages).add(e))}}>
                <summary>${this.i18nStore?.t(`invitations.inboxReview`)}</summary>
                ${this.reviewedMessages.has(e)?o`
                    <calendar-invitation-banner inbox mailbox="INBOX" .uid=${e}
                        @invitation-saved=${e=>{this.answerNotice=e.detail,this.renderRoot.querySelector(`h1`)?.focus({preventScroll:!0}),this.dispatchEvent(new Event(`invitations-updated`,{bubbles:!0,composed:!0})),this.load()}}
                    ></calendar-invitation-banner>
                `:s}
            </details>
        `)}renderItem(e){let t=e=>this.i18nStore?.t(e),n=e.summary||t(`calendar.noTitle`),r=e.method===`cancel`?`cancelled`:e.method===`reply`?`reply`:e.state===`update`?`updated`:`invitation`,i=(n,r)=>o`
            <alps-button ?disabled=${this.responding||this.loading}
                @click=${()=>this.respond(e,n)}>${t(r)}</alps-button>
        `;return o`
            <li>
                <div class="row">
                    <div>
                        <h2 class="summary">${e.messageUid?o`<a href=${`#/mailbox/INBOX?${new URLSearchParams({uid:e.messageUid})}`}><bdi>${n}</bdi></a>`:o`<bdi>${n}</bdi>`}</h2>
                        <p class="meta">${t(`invitations.kinds.${r}`)}${e.person?o` · ${u(e.person.name,e.person.email)}`:``}</p>
                        ${e.source===`server`?o`<p class="meta">${t(`invitations.inboxServerItem`)}</p>`:``}
                        ${e.state===`unsupported`?o`<p class="meta">${t(`invitations.states.unsupported`)}</p>`:``}
                    </div>
                    ${e.source===`server`&&e.canRespond&&e.copy?o`<div class="actions">
                        ${i(`accepted`,`invitations.accept`)}
                        ${i(`tentative`,`invitations.maybe`)}
                        ${i(`declined`,`invitations.decline`)}
                    </div>`:``}
                </div>
                ${e.source===`email`&&e.method===`request`&&e.messageUid?this.renderEmailReview(e.messageUid):s}
            </li>
        `}render(){let e=(e,t)=>this.i18nStore?.t(e,t),t=this.view?.mailFailed||this.view?.serverFailed||this.view?.calendarError,n=g(this.view?.items??[]),r=this.loading?`messageList.loading`:this.loadError||(t?`invitations.inboxPartial`:this.view?.items.length?``:`invitations.inboxEmpty`);return o`<section aria-labelledby="inbox-title">
            <header>
                <a href="#/calendar">${e(`navigation.calendar`)}</a>
                <alps-button ?disabled=${this.loading||this.responding} @click=${()=>this.load()}>${e(`mailboxPage.refresh`)}</alps-button>
            </header>
            <h1 id="inbox-title" tabindex="-1">${e(`invitations.inboxTitle`)}</h1>
            <div role="status">
                ${this.answerNotice?o`<p>${e(this.answerNotice)}</p>`:``}
                ${this.view?.items.length?o`<p>${e(`invitations.inboxPending`,{count:n})}</p>`:``}
                ${r?o`<p>${e(r)}</p>`:``}
                ${this.view?.mailLimited?o`<p>${e(`invitations.inboxMailLimited`)}</p>`:``}
            </div>
            ${this.view?.items.length?o`<ul>${this.view.items.map(e=>this.renderItem(e))}</ul>`:``}
        </section>`}};l([r({context:c,subscribe:!0})],v.prototype,`i18nStore`,void 0),l([n()],v.prototype,`view`,void 0),l([n()],v.prototype,`loading`,void 0),l([n()],v.prototype,`responding`,void 0),l([n()],v.prototype,`loadError`,void 0),l([n()],v.prototype,`answerNotice`,void 0),l([n()],v.prototype,`reviewedMessages`,void 0),v=l([t(`calendar-invitations-page`)],v);export{v as CalendarInvitationsPage};