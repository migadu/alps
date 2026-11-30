import{S as e,_ as t,b as n,f as r,p as i,u as a}from"./lit-C1JpwTAY.js";import{a as o,t as s}from"./alps-button-DWh_eY-6.js";import{t as c}from"./bidi-kRh30ZYW.js";import{c as l,o as u,s as d}from"./fetch-utils-C2T3affl.js";import{Ht as f,Wt as p,ut as m}from"./index-DqalVKJW.js";var h=class extends t{constructor(...e){super(...e),this.loading=!0,this.responding=!1,this.loadError=``,this.answerNotice=``,this.generation=0}static{this.styles=e`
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
        .row {
            border-block-start: 1px solid var(--border-color);
            padding-block: .75rem;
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
    `}connectedCallback(){super.connectedCallback(),this.view=void 0,this.answerNotice=``,this.responding=!1,this.load()}disconnectedCallback(){super.disconnectedCallback(),this.generation++}async load(){let e=++this.generation;this.loading=!0,this.loadError=``;try{let t=await f.fetchInbox();e===this.generation&&(this.view=t)}catch(t){e===this.generation&&!d(t)&&(this.loadError=p(t)?`calendar.notConfigured`:`invitations.inboxFailed`)}finally{e===this.generation&&(this.loading=!1)}}async respond(e,t){if(!e.copy||this.responding||this.loading)return;let n=this.generation;this.responding=!0,this.answerNotice=``;try{let r=e.copy;if(await m.respondToEvent({...r,task:e.kind===`task`?r:void 0},t,this.i18nStore?.getLanguage()),n!==this.generation)return;this.answerNotice=`invitations.saved`,this.renderRoot.querySelector(`h1`)?.focus({preventScroll:!0})}catch(e){if(n!==this.generation||d(e))return;this.answerNotice=u(e)?`calendar.deletedElsewhere`:l(e)?`invitations.inboxChanged`:`invitations.answerFailed`}finally{n===this.generation&&(this.responding=!1,this.load())}}renderItem(e){let t=e=>this.i18nStore?.t(e),r=e.summary||t(`calendar.noTitle`),i=e.method===`cancel`?`cancelled`:e.method===`reply`?`reply`:e.state===`update`?`updated`:`invitation`,a=(r,i)=>n`
            <alps-button ?disabled=${this.responding||this.loading}
                @click=${()=>this.respond(e,r)}>${t(i)}</alps-button>
        `;return n`<li class="row">
            <div>
                <h2 class="summary">${e.messageUid?n`<a href=${`#/mailbox/INBOX?${new URLSearchParams({uid:e.messageUid})}`}><bdi>${r}</bdi></a>`:n`<bdi>${r}</bdi>`}</h2>
                <p class="meta">${t(`invitations.kinds.${i}`)}${e.person?n` · ${c(e.person.name,e.person.email)}`:``}</p>
                ${e.source===`server`?n`<p class="meta">${t(`invitations.inboxServerItem`)}</p>`:``}
            </div>
            ${e.canRespond&&e.copy?n`<div class="actions">
                ${a(`accepted`,`invitations.accept`)}
                ${a(`tentative`,`invitations.maybe`)}
                ${a(`declined`,`invitations.decline`)}
            </div>`:``}
        </li>`}render(){let e=e=>this.i18nStore?.t(e),t=this.view?.mailFailed||this.view?.serverFailed||this.view?.calendarError,r=this.loading?`messageList.loading`:this.loadError||(t?`invitations.inboxPartial`:this.view?.items.length?``:`invitations.inboxEmpty`);return n`<section aria-labelledby="inbox-title">
            <header>
                <a href="#/calendar">${e(`navigation.calendar`)}</a>
                <alps-button ?disabled=${this.loading||this.responding} @click=${()=>this.load()}>${e(`mailboxPage.refresh`)}</alps-button>
            </header>
            <h1 id="inbox-title" tabindex="-1">${e(`invitations.inboxTitle`)}</h1>
            <div role="status">
                ${this.answerNotice?n`<p>${e(this.answerNotice)}</p>`:``}
                ${r?n`<p>${e(r)}</p>`:``}
                ${this.view?.mailLimited?n`<p>${e(`invitations.inboxMailLimited`)}</p>`:``}
            </div>
            ${this.view?.items.length?n`<ul>${this.view.items.map(e=>this.renderItem(e))}</ul>`:``}
        </section>`}};s([i({context:o,subscribe:!0})],h.prototype,`i18nStore`,void 0),s([a()],h.prototype,`view`,void 0),s([a()],h.prototype,`loading`,void 0),s([a()],h.prototype,`responding`,void 0),s([a()],h.prototype,`loadError`,void 0),s([a()],h.prototype,`answerNotice`,void 0),h=s([r(`calendar-invitations-page`)],h);export{h as CalendarInvitationsPage};