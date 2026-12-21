import{S as e,b as t,f as n,h as r,o as i,u as a,w as o,y as s}from"./lit-DtMl9kg-.js";import{a as c,t as l}from"./alps-button-D6J2zPls.js";import{S as u}from"./settings-store-DSmgVqpK.js";import{c as d,o as f,s as p}from"./fetch-utils-DsI6faeG.js";import{Kt as m,Yt as h,dt as g,qt as _}from"./index-DRuRaapj.js";var v=class extends s{constructor(...e){super(...e),this.loading=!0,this.responding=!1,this.loadError=``,this.answerNotice=``,this.reviewedMessages=new Set,this.generation=0}static{this.styles=o`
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
    `}connectedCallback(){super.connectedCallback(),this.view=void 0,this.answerNotice=``,this.responding=!1,this.reviewedMessages=new Set,this.load()}disconnectedCallback(){super.disconnectedCallback(),this.generation++}async load(){let e=++this.generation;this.loading=!0,this.loadError=``;try{let t=await m.fetchInbox();e===this.generation&&(this.view=t)}catch(t){e===this.generation&&!p(t)&&(this.loadError=h(t)?`calendar.notConfigured`:`invitations.inboxFailed`)}finally{e===this.generation&&(this.loading=!1)}}refresh(){this.load()}async respond(e,t){if(!e.copy||this.responding||this.loading)return;let n=this.generation;this.responding=!0,this.answerNotice=``;try{let r=e.copy;if(await g.respondToEvent({...r,task:e.kind===`task`?r:void 0},t,this.i18nStore?.getLanguage()),n!==this.generation)return;this.answerNotice=`invitations.saved`,this.renderRoot.querySelector(`h1`)?.focus({preventScroll:!0}),this.dispatchEvent(new Event(`invitations-updated`,{bubbles:!0,composed:!0}))}catch(e){if(n!==this.generation||p(e))return;this.answerNotice=f(e)?`calendar.deletedElsewhere`:d(e)?`invitations.inboxChanged`:`invitations.answerFailed`}finally{n===this.generation&&(this.responding=!1,this.load())}}renderEmailReview(n){return i(n,e`
            <details @toggle=${e=>{e.currentTarget.open&&!this.reviewedMessages.has(n)&&(this.reviewedMessages=new Set(this.reviewedMessages).add(n))}}>
                <summary>${this.i18nStore?.t(`invitations.inboxReview`)}</summary>
                ${this.reviewedMessages.has(n)?e`
                    <calendar-invitation-banner inbox mailbox="INBOX" .uid=${n}
                        @invitation-saved=${e=>{this.answerNotice=e.detail,this.renderRoot.querySelector(`h1`)?.focus({preventScroll:!0}),this.dispatchEvent(new Event(`invitations-updated`,{bubbles:!0,composed:!0})),this.load()}}
                    ></calendar-invitation-banner>
                `:t}
            </details>
        `)}renderItem(n){let r=e=>this.i18nStore?.t(e),i=n.summary||r(`calendar.noTitle`),a=n.method===`cancel`?`cancelled`:n.method===`reply`?`reply`:n.state===`update`?`updated`:`invitation`,o=(t,i)=>e`
            <alps-button ?disabled=${this.responding||this.loading}
                @click=${()=>this.respond(n,t)}>${r(i)}</alps-button>
        `;return e`
            <li>
                <div class="row">
                    <div>
                        <h2 class="summary">${n.messageUid?e`<a href=${`#/mailbox/INBOX?${new URLSearchParams({uid:n.messageUid})}`}><bdi>${i}</bdi></a>`:e`<bdi>${i}</bdi>`}</h2>
                        <p class="meta">${r(`invitations.kinds.${a}`)}${n.person?e` · ${u(n.person.name,n.person.email)}`:``}</p>
                        ${n.source===`server`?e`<p class="meta">${r(`invitations.inboxServerItem`)}</p>`:``}
                        ${n.state===`unsupported`?e`<p class="meta">${r(`invitations.states.unsupported`)}</p>`:``}
                    </div>
                    ${n.source===`server`&&n.canRespond&&n.copy?e`<div class="actions">
                        ${o(`accepted`,`invitations.accept`)}
                        ${o(`tentative`,`invitations.maybe`)}
                        ${o(`declined`,`invitations.decline`)}
                    </div>`:``}
                </div>
                ${n.source===`email`&&n.method===`request`&&n.messageUid?this.renderEmailReview(n.messageUid):t}
            </li>
        `}render(){let t=(e,t)=>this.i18nStore?.t(e,t),n=this.view?.mailFailed||this.view?.serverFailed||this.view?.calendarError,r=_(this.view?.items??[]),i=this.loading?`messageList.loading`:this.loadError||(n?`invitations.inboxPartial`:this.view?.items.length?``:`invitations.inboxEmpty`);return e`<section aria-labelledby="inbox-title">
            <header>
                <a href="#/calendar">${t(`navigation.calendar`)}</a>
                <alps-button ?disabled=${this.loading||this.responding} @click=${()=>this.load()}>${t(`mailboxPage.refresh`)}</alps-button>
            </header>
            <h1 id="inbox-title" tabindex="-1">${t(`invitations.inboxTitle`)}</h1>
            <div role="status">
                ${this.answerNotice?e`<p>${t(this.answerNotice)}</p>`:``}
                ${this.view?.items.length?e`<p>${t(`invitations.inboxPending`,{count:r})}</p>`:``}
                ${i?e`<p>${t(i)}</p>`:``}
                ${this.view?.mailLimited?e`<p>${t(`invitations.inboxMailLimited`)}</p>`:``}
            </div>
            ${this.view?.items.length?e`<ul>${this.view.items.map(e=>this.renderItem(e))}</ul>`:``}
        </section>`}};l([r({context:c,subscribe:!0})],v.prototype,`i18nStore`,void 0),l([a()],v.prototype,`view`,void 0),l([a()],v.prototype,`loading`,void 0),l([a()],v.prototype,`responding`,void 0),l([a()],v.prototype,`loadError`,void 0),l([a()],v.prototype,`answerNotice`,void 0),l([a()],v.prototype,`reviewedMessages`,void 0),v=l([n(`calendar-invitations-page`)],v);export{v as CalendarInvitationsPage};