import{_ as e,d as t,f as n,g as r,l as i,o as a,x as o,y as s}from"./lit-l8X9rfR5.js";import{a as c,t as l}from"./alps-button-CwbemwiK.js";import{b as u}from"./settings-store-DEhasc4t.js";import{c as d,o as f,s as p}from"./fetch-utils-BrHjnQpo.js";import{Qt as m,Xt as h,Yt as g,gt as _}from"./index-CjI-GOvc.js";var v=class extends r{constructor(...e){super(...e),this.loading=!0,this.responding=!1,this.loadError=``,this.answerNotice=``,this.reviewedMessages=new Set,this.generation=0}static{this.styles=o`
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
    `}connectedCallback(){super.connectedCallback(),this.view=void 0,this.answerNotice=``,this.responding=!1,this.reviewedMessages=new Set,this.load()}disconnectedCallback(){super.disconnectedCallback(),this.generation++}async load(){let e=++this.generation;this.loading=!0,this.loadError=``;try{let t=await g.fetchInbox();e===this.generation&&(this.view=t)}catch(t){e===this.generation&&!p(t)&&(this.loadError=m(t)?`calendar.notConfigured`:`invitations.inboxFailed`)}finally{e===this.generation&&(this.loading=!1)}}refresh(){this.load()}async respond(e,t){if(!e.copy||this.responding||this.loading)return;let n=this.generation;this.responding=!0,this.answerNotice=``;try{let r=e.copy;if(await _.respondToEvent({...r,task:e.kind===`task`?r:void 0},t,this.i18nStore?.getLanguage()),n!==this.generation)return;this.answerNotice=`invitations.saved`,this.renderRoot.querySelector(`h1`)?.focus({preventScroll:!0}),this.dispatchEvent(new Event(`invitations-updated`,{bubbles:!0,composed:!0}))}catch(e){if(n!==this.generation||p(e))return;this.answerNotice=f(e)?`calendar.deletedElsewhere`:d(e)?`invitations.inboxChanged`:`invitations.answerFailed`}finally{n===this.generation&&(this.responding=!1,this.load())}}renderEmailReview(t){return a(t,s`
            <details @toggle=${e=>{e.currentTarget.open&&!this.reviewedMessages.has(t)&&(this.reviewedMessages=new Set(this.reviewedMessages).add(t))}}>
                <summary>${this.i18nStore?.t(`invitations.inboxReview`)}</summary>
                ${this.reviewedMessages.has(t)?s`
                    <calendar-invitation-banner inbox mailbox="INBOX" .uid=${t}
                        @invitation-saved=${e=>{this.answerNotice=e.detail,this.renderRoot.querySelector(`h1`)?.focus({preventScroll:!0}),this.dispatchEvent(new Event(`invitations-updated`,{bubbles:!0,composed:!0})),this.load()}}
                    ></calendar-invitation-banner>
                `:e}
            </details>
        `)}renderItem(t){let n=e=>this.i18nStore?.t(e),r=t.summary||n(`calendar.noTitle`),i=t.method===`cancel`?`cancelled`:t.method===`reply`?`reply`:t.state===`update`?`updated`:`invitation`,a=(e,r)=>s`
            <alps-button ?disabled=${this.responding||this.loading}
                @click=${()=>this.respond(t,e)}>${n(r)}</alps-button>
        `;return s`
            <li>
                <div class="row">
                    <div>
                        <h2 class="summary">${t.messageUid?s`<a href=${`#/mailbox/INBOX?${new URLSearchParams({uid:t.messageUid})}`}><bdi>${r}</bdi></a>`:s`<bdi>${r}</bdi>`}</h2>
                        <p class="meta">${n(`invitations.kinds.${i}`)}${t.person?s` · ${u(t.person.name,t.person.email)}`:``}</p>
                        ${t.source===`server`?s`<p class="meta">${n(`invitations.inboxServerItem`)}</p>`:``}
                        ${t.state===`unsupported`?s`<p class="meta">${n(`invitations.states.unsupported`)}</p>`:``}
                    </div>
                    ${t.source===`server`&&t.canRespond&&t.copy?s`<div class="actions">
                        ${a(`accepted`,`invitations.accept`)}
                        ${a(`tentative`,`invitations.maybe`)}
                        ${a(`declined`,`invitations.decline`)}
                    </div>`:``}
                </div>
                ${t.source===`email`&&t.method===`request`&&t.messageUid?this.renderEmailReview(t.messageUid):e}
            </li>
        `}render(){let e=(e,t)=>this.i18nStore?.t(e,t),t=this.view?.mailFailed||this.view?.serverFailed||this.view?.calendarError,n=h(this.view?.items??[]),r=this.loading?`messageList.loading`:this.loadError||(t?`invitations.inboxPartial`:this.view?.items.length?``:`invitations.inboxEmpty`);return s`<section aria-labelledby="inbox-title">
            <header>
                <a href="#/calendar">${e(`navigation.calendar`)}</a>
                <alps-button ?disabled=${this.loading||this.responding} @click=${()=>this.load()}>${e(`mailboxPage.refresh`)}</alps-button>
            </header>
            <h1 id="inbox-title" tabindex="-1">${e(`invitations.inboxTitle`)}</h1>
            <div role="status">
                ${this.answerNotice?s`<p>${e(this.answerNotice)}</p>`:``}
                ${this.view?.items.length?s`<p>${e(`invitations.inboxPending`,{count:n})}</p>`:``}
                ${r?s`<p>${e(r)}</p>`:``}
                ${this.view?.mailLimited?s`<p>${e(`invitations.inboxMailLimited`)}</p>`:``}
            </div>
            ${this.view?.items.length?s`<ul>${this.view.items.map(e=>this.renderItem(e))}</ul>`:``}
        </section>`}};l([n({context:c,subscribe:!0})],v.prototype,`i18nStore`,void 0),l([i()],v.prototype,`view`,void 0),l([i()],v.prototype,`loading`,void 0),l([i()],v.prototype,`responding`,void 0),l([i()],v.prototype,`loadError`,void 0),l([i()],v.prototype,`answerNotice`,void 0),l([i()],v.prototype,`reviewedMessages`,void 0),v=l([t(`calendar-invitations-page`)],v);export{v as CalendarInvitationsPage};