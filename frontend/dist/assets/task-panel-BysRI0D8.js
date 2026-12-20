import{C as e,d as t,l as n,m as r,u as i,v as a,x as o,y as s}from"./lit-L0IAGrW1.js";import{a as c,n as l,t as u,x as d}from"./alps-button-BP36vnst.js";import{E as f,S as p}from"./settings-store-BTZRmOsy.js";import{c as m,i as h,o as g}from"./fetch-utils-DFBfP4ho.js";import{i as _,r as v}from"./alps-input-C5qIR77u.js";import"./alps-textarea-jXlrwmPv.js";import{At as y,Ft as b,Gt as x,Ot as S,Vt as C,ht as ee,qt as w,rn as T,t as E,tn as D,w as O,zt as k}from"./index-B68py8p8.js";import"./alps-address-input-V0mUQD68.js";import"./alps-detail-panel-B_g-WusV.js";var A=`https://bitfire.at/webdav-push`,j=6e4,M=new Set;function N(e){try{return localStorage.getItem(`alps.calendarPush.${e}`)===`enabled`}catch{return M.has(e)}}function P(e,t){t?M.add(e):M.delete(e);try{t?localStorage.setItem(`alps.calendarPush.${e}`,`enabled`):localStorage.removeItem(`alps.calendarPush.${e}`)}catch{}}function F(e){return`/calendar-push/${e}/`}function I(e){if(e.active?.state===`activated`)return Promise.resolve();let t=e.installing??e.waiting??e.active;return new Promise((e,n)=>{if(!t)return n(Error(`The calendar push worker did not install`));let r=setTimeout(()=>i(Error(`The calendar push worker did not activate`)),8e3),i=i=>{clearTimeout(r),t.removeEventListener(`statechange`,a),i?n(i):e()},a=()=>{t.state===`activated`&&i(),t.state===`redundant`&&i(Error(`The calendar push worker failed to activate`))};t.addEventListener(`statechange`,a),a()})}function L(e){let t=new DOMParser().parseFromString(e,`application/xml`).documentElement;if(t.localName!==`push-message`||t.namespaceURI!==A)return;let n=[...t.children].filter(e=>e.namespaceURI===A);if(!n.some(e=>e.localName===`content-update`))return;let r=n.filter(e=>e.localName===`topic`);if(r.length===1)return r[0].textContent?.trim()}var R=class{constructor(e,t,n){this.supported=!1,this.generation=0,this.changing=!1,this.refreshPaths=new Set,this.registrations=new Map,this.onOnline=()=>{this.sync()},this.onVisibility=()=>{document.visibilityState===`visible`&&this.sync()},this.onStorage=e=>{let t=this.discovery?.scope;t&&e.key===`alps.calendarPush.${t}`&&(N(t)||(this.registrations.clear(),this.clearRefresh()),this.host.requestUpdate(),N(t)&&this.sync())},this.onMessage=e=>{let t=e.data,n=this.registrations.get(t?.scope);if(!n||!this.discovery||!N(this.discovery.scope)||Notification.permission!==`granted`)return;if(t.type===`alps-calendar-push-renew`){this.sync();return}if(t.type!==`alps-calendar-push`||typeof t.payload!=`string`||t.payload.length>65536||Date.now()>=n.expires)return;let r=L(t.payload);if(!r||!n.topics.has(r))return;let i=this.discovery.collections.filter(e=>e.topic===r&&e.vapidKey===n.key);if(!i.length)return;for(let e of i)this.refreshPaths.add(e.path);if(this.refreshTimer!==void 0)return;let a=this.discovery.scope;this.refreshTimer=setTimeout(()=>{let e=this.refreshPaths;this.clearRefresh(),this.discovery?.scope===a&&N(a)&&this.refresh(e)},100)},this.toggle=async()=>{let e=this.discovery?.scope;if(!e||this.changing)return;let t=this.generation;this.changing=!0,this.host.requestUpdate();try{if(N(e)&&Notification.permission===`granted`){P(e,!1),this.registrations.clear(),clearTimeout(this.renewalTimer),this.clearRefresh(),await this.pending;let t=new URL(F(e),location.origin).href,n=await navigator.serviceWorker.getRegistrations();await Promise.all(n.filter(e=>e.scope.startsWith(t)).map(async e=>{try{await(await e.pushManager.getSubscription())?.unsubscribe()}finally{await e.unregister()}}))}else{let n=Notification.permission===`granted`?`granted`:await Notification.requestPermission();if(!this.current(t,e)||n!==`granted`)return;P(e,!0),await this.pending,await this.sync(),this.current(t,e)&&!this.registrations.size&&this.showFailure()}}catch{t===this.generation&&this.showFailure()}finally{t===this.generation&&(this.changing=!1,this.host.requestUpdate())}},this.host=e,this.refresh=t,this.t=n,e.addController(this)}hostConnected(){this.supported=window.isSecureContext&&`Notification`in window&&`PushManager`in window&&`serviceWorker`in navigator&&!!globalThis.crypto?.subtle,this.supported&&(navigator.serviceWorker.addEventListener(`message`,this.onMessage),window.addEventListener(`online`,this.onOnline),window.addEventListener(`storage`,this.onStorage),document.addEventListener(`visibilitychange`,this.onVisibility),this.sync())}hostDisconnected(){this.supported&&(this.generation++,this.discovery=void 0,this.pending=void 0,this.changing=!1,this.registrations.clear(),clearTimeout(this.renewalTimer),this.clearRefresh(),navigator.serviceWorker.removeEventListener(`message`,this.onMessage),window.removeEventListener(`online`,this.onOnline),window.removeEventListener(`storage`,this.onStorage),document.removeEventListener(`visibilitychange`,this.onVisibility))}render(){let e=this.enabled();return e===void 0?s:o`<alps-icon-btn class="calendar-push" icon="arrowsLeftRight"
            title=${this.t(e?`calendar.push.disable`:`calendar.push.enable`)??``}
            .active=${e} .disabled=${this.changing} @click=${this.toggle}></alps-icon-btn>`}renderMenuItem(){let e=this.enabled();return e===void 0?s:o`<button type="button" class="dropdown-item calendar-push" aria-pressed=${e}
            aria-disabled=${this.changing?`true`:s}
            @click=${async e=>{let t=e.currentTarget.closest(`alps-popup`);await this.toggle(),await this.host.updateComplete,t&&!t.querySelector(`.calendar-push`)&&t.querySelector(`.dropdown-item`)?.focus()}}>${d(`arrowsLeftRight`)}<span class="item-text">${this.t(`calendar.menuLiveUpdates`)}</span><span
                class="item-end item-detail" aria-hidden="true">${this.t(e?`calendar.menuOn`:`calendar.menuOff`)}</span></button>`}enabled(){let e=this.discovery?.scope;if(e&&this.discovery?.collections.length&&Notification.permission!==`denied`)return N(e)&&Notification.permission===`granted`}clearRefresh(){clearTimeout(this.refreshTimer),this.refreshTimer=void 0,this.refreshPaths=new Set}showFailure(){window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{i18nKey:`calendar.push.failed`,type:`error`,duration:5e3}}))}current(e,t){return e===this.generation&&t===this.discovery?.scope}sync(){if(this.pending)return this.pending;let e=this.generation,t=this.discoverAndRenew(e).catch(()=>{e===this.generation&&this.discovery&&N(this.discovery.scope)&&this.schedule(j)}).finally(()=>{this.pending===t&&(this.pending=void 0),e===this.generation&&this.host.requestUpdate()});return this.pending=t,t}async discoverAndRenew(e){let t=await h(`/calendar/push`,{cache:`no-store`},void 0,{background:!0});if(!t.ok)throw Error(`Calendar push discovery failed`);let n=await t.json();if(e!==this.generation||!/^[\w-]+$/.test(n.scope)||(this.discovery?.scope!==n.scope&&(this.registrations.clear(),this.clearRefresh()),this.discovery=n,!n.collections.length||!N(n.scope)||Notification.permission!==`granted`))return;let r=new Set(n.collections.map(e=>e.vapidKey)),i=await Promise.allSettled([...r].map(t=>this.register(n,t,e)));if(!this.current(e,n.scope)||!N(n.scope))return;let a=1/0;for(let e of i)if(e.status===`rejected`)a=Math.min(a,j);else if(e.value){let{scope:t,registration:n}=e.value;this.registrations.set(t,n);let r=n.expires-Date.now();a=Math.min(a,Math.max(1e3,r-Math.min(6e4,r/4)))}Number.isFinite(a)&&this.schedule(a)}schedule(e){clearTimeout(this.renewalTimer),this.renewalTimer=setTimeout(()=>void this.sync(),e)}async register(e,t,n){let r=e.scope,i=()=>this.current(n,r)&&N(r),a=await crypto.subtle.digest(`SHA-256`,new TextEncoder().encode(t)),o=[...new Uint8Array(a)].map(e=>e.toString(16).padStart(2,`0`)).join(``);if(!i())return;let s=this.t(`calendar.push.updated`);if(!s)throw Error(`The calendar push notification title is unavailable`);let c=new URL(`/calendar-push-worker.js`,location.origin);c.searchParams.set(`title`,s);let l=await navigator.serviceWorker.register(c,{scope:`${F(r)}${o}/`});if(await I(l),!i())return;let u=await l.pushManager.getSubscription();if(u?.expirationTime!=null&&u.expirationTime<=Date.now()&&(await u.unsubscribe(),u=null),!i())return;u??=await l.pushManager.subscribe({userVisibleOnly:!0,applicationServerKey:t});let{p256dh:d,auth:f}=u.toJSON().keys??{};if(!d||!f)throw Error(`The browser did not supply Web Push keys`);if(!i())return;let p=await h(`/calendar/push`,{method:`POST`,headers:{"Content-Type":`application/json`},body:JSON.stringify({scope:r,endpoint:u.endpoint,p256dh:d,auth:f,vapidKey:t})},void 0,{background:!0});if(!p.ok)throw Error(`The calendar server did not register Web Push`);let m=await p.json(),g=new Set(e.collections.filter(e=>e.vapidKey===t).map(e=>e.topic)),_=new Set(m.topics.filter(e=>g.has(e))),v=Math.min(Date.parse(m.expires),u.expirationTime??1/0);if(!_.size||!(v>Date.now()))throw Error(`The calendar Web Push registration is unavailable`);return{scope:l.scope,registration:{key:t,topics:_,expires:v}}}},z=[{amount:0,unit:`minute`,when:`before-start`},{amount:5,unit:`minute`,when:`before-start`},{amount:15,unit:`minute`,when:`before-start`},{amount:30,unit:`minute`,when:`before-start`},{amount:1,unit:`hour`,when:`before-start`},{amount:1,unit:`day`,when:`before-start`}],B={amount:10,unit:`minute`,when:`before-start`},V=[`before-start`,`after-start`,`before-end`,`after-end`],H={minute:60,hour:3600,day:86400,week:604800},U=9223372036,W={"before-start":`calendar.reminders.presetBeforeStart`,"after-start":`calendar.reminders.offsetAfterStart`,"before-end":`calendar.reminders.offsetBeforeEnd`,"after-end":`calendar.reminders.offsetAfterEnd`};function G({amount:e,unit:t,when:n},r){let i=(e,t)=>r?.t(e,t)??e;if(e===0)return i(n.endsWith(`-end`)?`calendar.reminders.atEnd`:`calendar.reminders.atStart`);let a=new Intl.NumberFormat(r?.getIntlLanguage?.(),{style:`unit`,unit:t,unitDisplay:`long`}).format(e);return i(W[n],{duration:a})}function K(e,t){let{amount:n,unit:r,when:i}=e;if(!i.endsWith(`-end`))return G(e,t);let a=(e,n)=>t?.t(e,n)??e;if(n===0)return a(`calendar.reminders.atDue`);let o=new Intl.NumberFormat(t?.getIntlLanguage?.(),{style:`unit`,unit:r,unitDisplay:`long`}).format(n);return a(i===`after-end`?`calendar.reminders.offsetAfterDue`:`calendar.reminders.presetBeforeDue`,{duration:o})}var q=class extends a{constructor(...e){super(...e),this.reminders=[],this.otherReminders=!1,this.taskMode=!1,this.canAdd=!0,this.disabled=!1}static{this.styles=e`
        fieldset { border: 0; padding: 0; margin: 0 0 16px; min-inline-size: 0; }
        legend, label { color: var(--text-primary); font-weight: 500; }
        legend { padding: 0; margin-block-end: 6px; font-size: 14px; }
        label { display: block; margin-block-end: 4px; font-size: 13px; }
        .reminder-row { display: flex; flex-wrap: wrap; align-items: end; gap: 8px; margin-block-end: 8px; }
        .quantity, .unit { flex: 1 1 80px; min-inline-size: 0; }
        .when { flex: 2 1 110px; min-inline-size: 0; }
        .other-reminders { margin-block: 6px; color: var(--text-secondary); font-size: 13px; }
    `}t(e,t){return this.i18nStore?.t(`calendar.reminders.${e}`,t)??`calendar.reminders.${e}`}reportValidity(){return[...this.shadowRoot?.querySelectorAll(`alps-input`)??[]].every(e=>e.reportValidity())}change(e){this.dispatchEvent(new CustomEvent(`reminders-changed`,{detail:e}))}edit(e,t){this.change(this.reminders.map((n,r)=>r===e?{...n,...t}:n))}add(e){let t=e.currentTarget,n=t.value===`custom`?B:z.find(({amount:e,unit:n})=>`${e}-${n}`===t.value);n&&!this.disabled&&this.canAdd&&this.change([...this.reminders,{...n,when:this.taskMode?`before-end`:n.when}]),t.value=``}render(){let e=this.disabled||!this.canAdd,t=Object.keys(H).map(e=>({value:e,label:this.t(`units.${e}`)})),n=(this.taskMode?V.slice(2):V).map(e=>({value:e,label:this.t(this.taskMode?e===`before-end`?`beforeDue`:`afterDue`:`when.${e}`)})),r=z.map(e=>({value:`${e.amount}-${e.unit}`,label:this.taskMode?K({...e,when:`before-end`},this.i18nStore):G(e,this.i18nStore)}));return o`
            <fieldset>
                <legend>${this.t(`title`)}</legend>
                ${this.reminders.map((r,i)=>o`
                    <div class="reminder-row">
                        <div class="quantity">
                            <label for="reminder-amount-${i}">${this.t(`amount`)}</label>
                            <alps-input id="reminder-amount-${i}" class="reminder-amount" type="number" min="0" step="1" required
                                label=${this.t(`amount`)} ?disabled=${e}
                                max=${Math.floor(U/H[r.unit])}
                                .value=${Number.isNaN(r.amount)?``:String(r.amount)}
                                @input=${e=>this.edit(i,{amount:e.currentTarget.valueAsNumber})}
                            ></alps-input>
                        </div>
                        <div class="unit">
                            <label for="reminder-unit-${i}">${this.t(`unit`)}</label>
                            <alps-select id="reminder-unit-${i}" class="reminder-unit" label=${this.t(`unit`)}
                                .options=${t} .value=${r.unit} ?disabled=${e}
                                @change=${e=>this.edit(i,{unit:e.currentTarget.value})}
                            ></alps-select>
                        </div>
                        <div class="when">
                            <label for="reminder-when-${i}">${this.t(`relationship`)}</label>
                            <alps-select id="reminder-when-${i}" class="reminder-when" label=${this.t(`relationship`)}
                                .options=${n} .value=${r.when} ?disabled=${e}
                                @change=${e=>this.edit(i,{when:e.currentTarget.value})}
                            ></alps-select>
                        </div>
                        ${this.disabled?``:o`
                            <alps-icon-btn icon="trash" title=${this.t(`remove`)}
                                @click=${()=>this.change(this.reminders.filter((e,t)=>t!==i))}
                            ></alps-icon-btn>
                        `}
                    </div>
                `)}
                ${this.otherReminders?o`<p class="other-reminders">${this.t(this.taskMode?`otherTaskKept`:`otherKept`)}</p>`:``}
                ${!this.disabled&&!this.canAdd?o`<p class="other-reminders">${this.t(`taskNeedsDue`)}</p>`:``}
                <alps-select class="add-reminder" label=${this.t(`add`)} ?disabled=${e}
                    .options=${[{value:``,label:this.t(`add`),disabled:!0},...r,{value:`custom`,label:this.t(`custom`)}]}
                    @change=${this.add}
                ></alps-select>
            </fieldset>
        `}};u([i({attribute:!1})],q.prototype,`reminders`,void 0),u([i({attribute:!1})],q.prototype,`i18nStore`,void 0),u([i({type:Boolean})],q.prototype,`otherReminders`,void 0),u([i({type:Boolean})],q.prototype,`taskMode`,void 0),u([i({type:Boolean})],q.prototype,`canAdd`,void 0),u([i({type:Boolean})],q.prototype,`disabled`,void 0),q=u([t(`calendar-reminder-editor`)],q);var J=class extends a{constructor(){super(),this.checked=!1,this.disabled=!1,this.pending=!1,this.label=``,this.refuse=e=>{(this.disabled||this.pending)&&(e.preventDefault(),e.stopImmediatePropagation())},this.addEventListener(`click`,this.refuse)}focus(e){this.renderRoot.querySelector(`button`)?.focus(e)}static{this.styles=e`
    :host {
      display: inline-flex;
      flex: none;
    }

    button {
      display: flex;
      align-items: center;
      justify-content: center;
      box-sizing: border-box;
      inline-size: var(--round-checkbox-size, 24px);
      block-size: var(--round-checkbox-size, 24px);
      padding: 0;
      border: 2px solid var(--text-muted, #9ca3af);
      border-radius: var(--round-radius, 50%);
      background: transparent;
      color: #fff;
      cursor: pointer;
    }

    button:hover:not(:disabled) {
      border-color: var(--accent-color, #2563eb);
    }

    button:focus-visible {
      outline: 2px solid var(--accent-color, #005a9e);
      outline-offset: 2px;
    }

    :host([checked]) button {
      background: var(--accent-fill, #2563eb);
      border-color: var(--accent-fill, #2563eb);
    }

    button:disabled {
      opacity: 0.5;
      cursor: default;
    }

    :host([pending]) button {
      cursor: progress;
    }

    svg {
      width: 12px;
      height: 12px;
      fill: currentColor;
    }
  `}render(){return o`<button type="button" role="checkbox" part="box"
      aria-checked=${this.checked?`true`:`false`}
      aria-label=${this.label||s}
      ?disabled=${this.disabled||this.pending}
    >${this.checked?d(`check`):s}</button>`}};u([i({type:Boolean,reflect:!0})],J.prototype,`checked`,void 0),u([i({type:Boolean,reflect:!0})],J.prototype,`disabled`,void 0),u([i({type:Boolean,reflect:!0})],J.prototype,`pending`,void 0),u([i({type:String})],J.prototype,`label`,void 0),J=u([t(`alps-round-checkbox`)],J);var Y={"needs-action":`tasks.statuses.needsAction`,"in-process":`tasks.statuses.inProcess`,completed:`tasks.statuses.completed`,cancelled:`tasks.statuses.cancelled`},X={"FREQ=DAILY":`calendar.repeatDaily`,"FREQ=WEEKLY":`calendar.repeatWeekly`,"FREQ=MONTHLY":`calendar.repeatMonthly`,"FREQ=YEARLY":`calendar.repeatYearly`},Z=class extends a{constructor(...e){super(...e),this.clock=new T(this),this.lists=[],this.readOnly=!1,this.pending=!1}static{this.styles=e`
        :host {
            display: block;
            color: var(--text-primary, #111827);
        }
        .header {
            display: flex;
            align-items: flex-start;
            gap: 12px;
        }
        /* The shared tick box, beside the title and the size of its line. */
        .check {
            --round-checkbox-size: 26px;
            margin-top: 3px;
        }
        h2 {
            flex: 1;
            min-width: 0;
            margin: 0;
            font-size: 20px;
            font-weight: 600;
            line-height: 1.4;
            overflow-wrap: anywhere;
        }
        .done h2,
        .cancelled h2 {
            text-decoration: line-through;
            color: var(--text-muted, #6b7280);
        }
        .list {
            display: flex;
            align-items: center;
            gap: 8px;
            margin: 6px 0 0;
            padding-inline-start: 34px;
            font-size: 13px;
            color: var(--text-secondary, #4b5563);
        }
        /* The list's colour, as the rows draw it: by its background alone,
           which forced colors repaint as the page. Kept. */
        .dot {
            --color-dot-size: 8px;
        }
        .read-only {
            display: flex;
            align-items: center;
            gap: 6px;
            margin-top: 16px;
            font-size: 13px;
            color: var(--text-secondary, #4b5563);
        }
        .read-only svg {
            width: 14px;
            height: 14px;
            fill: currentColor;
        }
        .details {
            display: flex;
            flex-direction: column;
            gap: 16px;
            margin-top: 24px;
        }
        .detail-group {
            display: flex;
            flex-direction: column;
            gap: 4px;
        }
        .detail-group:not(:last-child) {
            padding-bottom: 16px;
            border-bottom: 1px solid var(--border-color, #e5e7eb);
        }
        .group-label {
            font-size: 11px;
            color: var(--text-muted, #9ca3af);
            text-transform: uppercase;
            letter-spacing: 0.05em;
        }
        .group-value {
            font-size: 14px;
            overflow-wrap: anywhere;
        }
        .group-value.overdue {
            color: var(--error, #ef4444);
            font-weight: 500;
        }
        .notes {
            white-space: pre-wrap;
        }
        .priority.high {
            color: var(--error, #ef4444);
        }
        .priority.medium {
            color: #d97706;
        }
        .assigned .label {
            font-weight: 500;
        }
    `}t(e,t){return this.i18nStore?.t(e,t)??e}toggle(){let e=this.task;!e||this.readOnly||this.pending||this.dispatchEvent(new CustomEvent(`toggle-complete`,{detail:{task:e,done:e.status!==`completed`}}))}formatDue(e,t){let n=this.i18nStore?.getIntlLanguage?.();return t?e.toLocaleDateString(n,{dateStyle:`full`}):e.toLocaleString(n,{dateStyle:`full`,timeStyle:`short`,hour12:this.clock.hour12})}group(e,t,n=``){return o`
            <div class="detail-group">
                <div class="group-label">${e}</div>
                <div class="group-value ${n}">${t}</div>
            </div>
        `}renderStatus(e){let t=e.percentComplete??0,n=e.status!==`completed`&&e.status!==`cancelled`&&t>0;if(e.status===`needs-action`&&!n)return s;let r=this.i18nStore?.getIntlLanguage?.(),i=this.t(Y[e.status]??Y[`needs-action`]),a=new Intl.NumberFormat(r,{style:`percent`}).format(t/100);return this.group(this.t(`tasks.status`),n?`${i} · ${a}`:i)}renderAssignment(e){return e.role===`attendee`&&e.organizer?o`
                <div class="detail-group assigned">
                    <div class="group-value"><span class="label">${this.t(`tasks.assignedBy`)}</span> ${p(e.organizer.name,e.organizer.email)}</div>
                </div>
            `:e.attendees?.length?o`
            <div class="detail-group assigned">
                <div class="group-value label">${this.t(`tasks.assignedTo`)}</div>
                <div class="group-value answers">
                    ${e.attendees.map(t=>o`<div>${e.role===`organizer`?f(this.i18nStore,`tasks.assigneeAnswer`,{name:p(t.name,t.email),status:this.t(`invitations.statuses.${D(t.status)}`)}):p(t.name,t.email)}</div>`)}
                </div>
            </div>
        `:s}render(){let e=this.task;if(!e)return s;let t=e.status===`completed`,n=k(e),r=!!n&&C(e,this.now??new Date)===`overdue`,i=x(e.priority),a=this.lists.find(t=>t.path===e.calendarPath),c=e.rrule?X[e.rrule]??`calendar.repeatCustom`:``,l=n?e.reminders??[]:[];return o`
            <div class="header ${t?`done`:``} ${e.status===`cancelled`?`cancelled`:``}">
                <alps-round-checkbox
                    class="check"
                    ?checked=${t}
                    label=${this.t(t?`tasks.markNotDone`:`tasks.markDone`)}
                    ?disabled=${this.readOnly||this.pending}
                    ?pending=${this.pending}
                    @click=${this.toggle}
                ></alps-round-checkbox>
                <h2><bdi>${e.title||this.t(`tasks.untitled`)}</bdi></h2>
            </div>
            ${a?o`
                <div class="list">
                    <alps-color-dot class="dot" color=${e.color??a.color??``}></alps-color-dot>
                    <bdi>${a.name}</bdi>
                </div>
            `:s}
            ${this.readOnly?o`<div class="read-only">${d(`lock`)}<span>${this.t(`calendar.readOnly`)}</span></div>`:s}

            <div class="details">
                ${n?this.group(this.t(`tasks.due`),this.formatDue(n,e.allDay),r?`overdue`:``):s}
                ${c?this.group(this.t(`tasks.repeat`),this.t(c)):s}
                ${i?this.group(this.t(`tasks.priority`),o`<span class="priority ${i}">${this.t(`tasks.priorities.${i}`)}</span>`):s}
                ${this.renderStatus(e)}
                ${l.length?this.group(this.t(`calendar.reminders.title`),l.map(e=>o`<div>${K(e,this.i18nStore)}</div>`)):s}
                ${this.renderAssignment(e)}
                ${e.description?this.group(this.t(`tasks.notes`),o`<div class="notes" dir="auto">${e.description}</div>`):s}
            </div>
        `}};u([i({attribute:!1})],Z.prototype,`i18nStore`,void 0),u([i({attribute:!1})],Z.prototype,`task`,void 0),u([i({attribute:!1})],Z.prototype,`lists`,void 0),u([i({type:Boolean})],Z.prototype,`readOnly`,void 0),u([i({type:Boolean})],Z.prototype,`pending`,void 0),u([i({attribute:!1})],Z.prototype,`now`,void 0),Z=u([t(`task-details`)],Z);var te=[`DAILY`,`WEEKLY`,`MONTHLY`,`YEARLY`];function ne(e){return e?te.find(t=>e===`FREQ=${t}`)??`CUSTOM`:``}var Q=e=>String(e).padStart(2,`0`),$=class extends a{constructor(...e){super(...e),this.editing=!1,this.back=!1,this.pending=!1,this.lists=[],this.initialFocus=`title`,this.defaultList=``,this.scheduling=`email`,this.hasCreation=!1,this.title=``,this.description=``,this.dueDate=``,this.dueTime=``,this.allDay=!0,this.status=`needs-action`,this.priority=0,this.percent=0,this.repeat=``,this.calendarPath=``,this.saving=!1,this.attendees=[],this.askNotify=!1,this.askDiscard=!1,this.titleMissing=!1,this.unsavedEdit=new E(this,()=>this.dirty),this.formWasShown=!1,this.focusToPen=!1,this.opened=``,this.reminders=[],this.remindersChanged=!1,this.originalRRule=``,this.openedDue={date:``,time:``,allDay:!0},this.handleCreationChange=e=>{this.hasCreation=e.target.assignedElements({flatten:!0}).length>0}}static{this.styles=[l,O,e`
            :host {
                display: block;
                height: 100%;
                min-height: 0;
            }
            alps-detail-panel {
                --detail-panel-padding: 20px 16px;
            }
            .heading {
                margin: 0;
                overflow: hidden;
                font-size: 16px;
                font-weight: 600;
                text-overflow: ellipsis;
                white-space: nowrap;
            }
            .visually-hidden {
                position: absolute;
                inline-size: 1px;
                block-size: 1px;
                padding: 0;
                margin: -1px;
                overflow: hidden;
                clip-path: inset(50%);
                white-space: nowrap;
                border: 0;
            }
            .form-group {
                margin-bottom: 16px;
                flex: 1;
            }
            .form-group label {
                display: block;
                margin-bottom: 6px;
                font-size: 14px;
                font-weight: 500;
                color: var(--text-primary, #111827);
            }
            .form-row {
                display: flex;
                gap: 12px;
            }
            alps-input,
            alps-select {
                width: 100%;
            }
            .checkbox {
                display: flex;
                align-items: center;
                gap: 8px;
                margin: -8px 0 16px;
                font-size: 14px;
                cursor: pointer;
            }
            .hint {
                font-size: 13px;
                color: var(--text-muted, #6b7280);
            }
            .assigned {
                margin-bottom: 16px;
                font-size: 13px;
                color: var(--text-secondary, #4b5563);
                overflow-wrap: anywhere;
            }
            .assigned .label {
                font-weight: 500;
            }
            .actions {
                display: flex;
                justify-content: flex-end;
                gap: 8px;
                width: 100%;
            }
        `]}willUpdate(e){this.hasUpdated||(this.hasCreation=[...this.children].some(e=>e.getAttribute(`slot`)===`creation`)),this.formWasShown&&!this.formShown&&(this.focusToPen=_(this)||v());let t=e.has(`task`)&&e.get(`task`)?.path!==this.task?.path;this.editing&&(e.has(`editing`)||t||e.has(`initialDue`))?this.reset():this.editing&&!this.task&&e.has(`lists`)&&!this.canSaveToList&&(this.calendarPath=this.newTaskList())}updated(e){let t=this.task?this.task.title||this.t(`tasks.untitled`):this.t(`tasks.newTask`);if(this.getAttribute(`aria-label`)!==t&&this.setAttribute(`aria-label`,t),e.has(`editing`)&&this.editing&&this.formShown){if(this.initialFocus===`creation`)this.focusCreation();else{let e=this.shadowRoot?.querySelector(`#task-title`);e&&e.updateComplete.then(()=>e.focus())}}if(this.formWasShown=this.formShown,this.focusToPen){this.focusToPen=!1;let e=this.shadowRoot?.querySelector(`.edit-btn, .close-btn`);e&&e.updateComplete.then(()=>e.focus())}}connectedCallback(){super.connectedCallback(),this.hasAttribute(`role`)||this.setAttribute(`role`,`region`)}async focusCreation(){let e=this.renderRoot.querySelector(`alps-detail-panel`),t=this.renderRoot.querySelector(`slot[name="creation"]`)?.assignedElements()[0];t&&(await e?.updateComplete,await t.updateComplete,this.isConnected&&t.isConnected&&t.focus())}t(e){return this.i18nStore?.t(e)??e}newTaskList(){let e=b(this.lists);return(e.find(e=>e.path===this.defaultList)??e[0])?.path??``}get readOnly(){let e=this.task;return!!e&&(e.readOnly===!0||this.lists.some(t=>t.path===e.calendarPath&&t.readOnly))}get formShown(){return this.editing&&!this.readOnly}get canSaveToList(){return this.task?!this.readOnly:this.lists.some(e=>e.path===this.calendarPath&&!e.readOnly)}reset(){let e=this.task;this.title=e?.title??``,this.titleMissing=!1,this.description=e?.description??``,this.status=e?.status??`needs-action`,this.priority=e?.priority??0,this.percent=e?.percentComplete??0,this.calendarPath=e?.calendarPath||this.newTaskList(),this.originalRRule=e?.rrule??``,this.repeat=ne(this.originalRRule),this.dueDate=``,this.dueTime=``;let t=e??this.initialDue;this.allDay=!t?.due||t.allDay;let n=t?k(t):null;n&&(this.dueDate=`${n.getFullYear()}-${Q(n.getMonth()+1)}-${Q(n.getDate())}`,this.allDay||(this.dueTime=`${Q(n.getHours())}:${Q(n.getMinutes())}`)),this.openedDue={date:this.dueDate,time:this.dueTime,allDay:this.allDay},this.attendees=(e?.attendees??[]).map(ee),this.askNotify=!1,this.reminders=e?.reminders??[],this.remindersChanged=!1,this.opened=this.formState()}formState(){return JSON.stringify([this.title,this.description,this.dueDate,this.dueTime,this.allDay,this.status,this.priority,this.percent,this.repeat,this.calendarPath,this.attendees,this.reminders])}get dirty(){return this.formShown?(this.shadowRoot?.querySelector(`alps-address-input.assignees`)?.hasPendingAddress??!1)||this.formState()!==this.opened:!1}confirmLeave(){return this.saving?Promise.resolve(!1):this.dirty?(this.answerDiscard?.(!1),this.askDiscard=!0,new Promise(e=>{this.answerDiscard=e})):Promise.resolve(!0)}settleDiscard(e){this.askDiscard=!1;let t=this.answerDiscard;this.answerDiscard=void 0,t?.(e)}get remindersNeedDue(){return!!this.task?.otherDueReminders||this.reminders.length>0&&(!!this.openedDue.date||this.remindersChanged)}get assignedToUser(){return this.task?.role===`attendee`}input(){let e=``,t=this.dueDate===this.openedDue.date&&this.dueTime===this.openedDue.time&&this.allDay===this.openedDue.allDay,n=this.task??this.initialDue;n&&t?e=n.due??``:this.dueDate&&(e=this.allDay?`${this.dueDate}T00:00:00Z`:new Date(`${this.dueDate}T${this.dueTime||`09:00`}`).toISOString());let r=e?this.repeat===`CUSTOM`?this.originalRRule:this.repeat?`FREQ=${this.repeat}`:``:``;return{title:this.title.trim(),description:this.description,due:e,allDay:this.allDay,status:this.status,percentComplete:this.status===`completed`?100:this.percent,priority:this.priority,rrule:r,calendarPath:this.calendarPath,etag:this.task?.etag,reminders:this.remindersChanged?this.reminders:void 0}}setStatus(e){this.status===`completed`&&e!==`completed`&&this.percent>=100&&(this.percent=0),this.status=e}async close(){await this.confirmLeave()&&this.dispatchEvent(new CustomEvent(`close`))}async cancelEdit(){await this.confirmLeave()&&this.dispatchEvent(new CustomEvent(`cancel-edit`))}handleBack(){this.formShown?this.cancelEdit():this.close()}requestDelete(){this.readOnly||this.dispatchEvent(new CustomEvent(`delete`,{detail:{task:this.task}}))}async handleSave(){if(this.shadowRoot?.querySelector(`alps-address-input.assignees`)?.commitPending(),this.saving||!this.calendarPath||!this.canSaveToList)return;if(!this.title.trim()){this.titleMissing=!0,this.shadowRoot?.querySelector(`#task-title`)?.focus();return}if(this.remindersNeedDue&&!this.dueDate){this.shadowRoot?.querySelector(`#task-due`)?.reportValidity();return}let e=this.shadowRoot?.querySelector(`calendar-reminder-editor`);(!e||e.reportValidity())&&(this.task?.role===`organizer`&&y(this.task,this.scheduling)?this.askNotify=!0:await this.save())}async save(e){if(this.askNotify=!1,this.canSaveToList){this.saving=!0;try{let t=!this.task,n={...this.input(),attendees:this.assignedToUser?void 0:this.attendees.map(S).filter(e=>e!==null),notify:e,lang:this.i18nStore?.getLanguage?.()},r=this.task?await w.updateTask(this.task.path,n):await w.createTask(n);r?.sendFailed&&window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(`invitations.notTold`),type:`error`,duration:8e3}})),this.dispatchEvent(new CustomEvent(`saved`,{detail:{task:r,created:t}}))}catch(e){let t=g(e),n=t||m(e);t||console.error(`Failed to save task`,e),n&&this.dispatchEvent(new CustomEvent(`conflict`));let r=t?`tasks.deletedElsewhere`:n?`tasks.saveConflict`:`tasks.saveFailed`;window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(r),type:`error`,duration:8e3}}))}finally{this.saving=!1}}}priorityOptions(){let e=e=>this.i18nStore?.t(e)??e,t=[{value:`0`,label:e(`tasks.priorities.none`)},{value:`1`,label:e(`tasks.priorities.high`)},{value:`5`,label:e(`tasks.priorities.medium`)},{value:`9`,label:e(`tasks.priorities.low`)}];if(!t.some(e=>e.value===String(this.priority))){let n=this.priority<=4?`tasks.priorities.high`:this.priority===5?`tasks.priorities.medium`:`tasks.priorities.low`;t.push({value:String(this.priority),label:e(n)})}return t}render(){let e=e=>this.t(e),t=this.task,n=this.readOnly,r=this.formShown;return o`
            <alps-detail-panel ?back=${this.back} backLabel=${e(`tasks.back`)}
                .returnFocusTo=${this.returnFocusTo}
                @panel-back=${this.handleBack} @panel-escape=${this.handleBack}>
                ${r?o`
                    <h2 slot="actions" class=${!t&&this.hasCreation?`heading visually-hidden`:`heading`}>${e(t?`tasks.editTask`:`tasks.newTask`)}</h2>
                    ${t?s:o`<slot name="creation" slot="center" @slotchange=${this.handleCreationChange}></slot>`}
                `:t&&!n?o`
                    <alps-icon-btn slot="actions" class="delete-btn" icon="trash" title=${e(`tasks.deleteTask`)} @click=${this.requestDelete}></alps-icon-btn>
                `:s}
                ${!r&&t&&!n?o`
                    <alps-icon-btn slot="end" class="edit-btn" icon="pen" title=${e(`tasks.editTask`)}
                        @click=${()=>this.dispatchEvent(new CustomEvent(`edit`))}></alps-icon-btn>
                `:s}
                ${this.back||r?s:o`
                    <alps-icon-btn slot="end" class="close-btn" icon="x" title=${e(`general.close`)}
                        @click=${this.close}></alps-icon-btn>
                `}
                ${r?this.renderForm():o`
                    <task-details
                        .i18nStore=${this.i18nStore}
                        .task=${t}
                        .lists=${this.lists}
                        ?readOnly=${n}
                        ?pending=${this.pending}
                        @toggle-complete=${e=>this.dispatchEvent(new CustomEvent(`toggle-complete`,{detail:e.detail}))}
                    ></task-details>
                `}
            </alps-detail-panel>

            ${this.askNotify?o`
                <ui-confirm
                    heading=${e(`invitations.notifyTitle`)}
                    message=${e(`tasks.notifyChanges`)}
                    confirmText=${e(`invitations.send`)}
                    secondaryText=${e(`invitations.dontSend`)}
                    @confirm=${()=>this.save(!0)}
                    @secondary=${()=>this.save(!1)}
                    @cancel=${()=>{this.askNotify=!1}}
                ></ui-confirm>
            `:``}

            ${this.askDiscard?o`
                <ui-confirm
                    class="discard"
                    heading=${e(`tasks.discardTitle`)}
                    message=${e(`tasks.discardMessage`)}
                    confirmText=${e(`tasks.discard`)}
                    cancelText=${e(`tasks.keepEditing`)}
                    isDanger
                    @confirm=${()=>this.settleDiscard(!0)}
                    @cancel=${()=>this.settleDiscard(!1)}
                ></ui-confirm>
            `:``}
        `}renderForm(){let e=e=>this.t(e),t=!!this.dueDate,n=this.task,r=b(this.lists);return o`
                <div class="form-group">
                    <!-- Each label names its field: a bare one was tied to nothing. -->
                    <label for="task-title">${e(`tasks.titleField`)}</label>
                    <alps-input
                        id="task-title"
                        label=${e(`tasks.titleField`)}
                        class="title-input"
                        required
                        .value=${this.title}
                        .errorMessage=${this.titleMissing?e(`tasks.titleRequired`):void 0}
                        placeholder=${e(`tasks.titlePlaceholder`)}
                        @input=${e=>{this.title=e.target.value,this.title.trim()&&(this.titleMissing=!1)}}
                    ></alps-input>
                </div>

                ${!n&&r.length>1?o`
                    <div class="form-group">
                        <label for="task-list">${e(`tasks.list`)}</label>
                        <alps-select
                            id="task-list"
                            class="list-select"
                            label=${e(`tasks.list`)}
                            .value=${this.calendarPath}
                            .options=${r.map(e=>({value:e.path,label:e.name}))}
                            @change=${e=>{this.calendarPath=e.target.value}}
                        ></alps-select>
                    </div>
                `:``}

                <div class="form-row">
                    <div class="form-group">
                        <label for="task-due">${e(`tasks.due`)}</label>
                        <alps-input
                            id="task-due"
                            label=${e(`tasks.due`)}
                            class="due-date"
                            type="date"
                            ?required=${this.remindersNeedDue}
                            .value=${this.dueDate}
                            @input=${e=>{this.dueDate=e.target.value}}
                        ></alps-input>
                    </div>
                    ${t&&!this.allDay?o`
                        <div class="form-group">
                            <label for="task-time">${e(`tasks.time`)}</label>
                            <alps-input
                                id="task-time"
                                label=${e(`tasks.time`)}
                                class="due-time"
                                type="time"
                                .value=${this.dueTime}
                                @input=${e=>{this.dueTime=e.target.value}}
                            ></alps-input>
                        </div>
                    `:``}
                </div>
                ${t?o`
                    <label class="checkbox">
                        <input
                            class="all-day"
                            type="checkbox"
                            .checked=${this.allDay}
                            @change=${e=>{this.allDay=e.target.checked,!this.allDay&&!this.dueTime&&(this.dueTime=`09:00`)}}
                        />
                        ${e(`tasks.allDay`)}
                    </label>
                `:``}

                <div class="form-row">
                    ${n?o`
                        <div class="form-group">
                            <label for="task-status">${e(`tasks.status`)}</label>
                            <alps-select
                                id="task-status"
                                class="status-select"
                                label=${e(`tasks.status`)}
                                .value=${this.status}
                                .options=${[{value:`needs-action`,label:e(`tasks.statuses.needsAction`)},{value:`in-process`,label:e(`tasks.statuses.inProcess`)},{value:`completed`,label:e(`tasks.statuses.completed`)},{value:`cancelled`,label:e(`tasks.statuses.cancelled`)}]}
                                @change=${e=>this.setStatus(e.target.value)}
                            ></alps-select>
                        </div>
                    `:``}
                    <div class="form-group">
                        <label for="task-priority">${e(`tasks.priority`)}</label>
                        <alps-select
                            id="task-priority"
                            class="priority-select"
                            label=${e(`tasks.priority`)}
                            .value=${String(this.priority)}
                            .options=${this.priorityOptions()}
                            @change=${e=>{this.priority=Number(e.target.value)}}
                        ></alps-select>
                    </div>
                </div>

                <div class="form-row">
                    ${n?o`
                        <div class="form-group">
                            <label for="task-percent">${e(`tasks.percentComplete`)}</label>
                            <alps-input
                                id="task-percent"
                                type="number"
                                min="0"
                                max="100"
                                step="1"
                                label=${e(`tasks.percentComplete`)}
                                .value=${String(this.status===`completed`?100:this.percent)}
                                ?disabled=${this.status===`completed`}
                                @change=${e=>{let t=Number(e.target.value);this.percent=Math.max(0,Math.min(100,Math.round(t||0)))}}
                            ></alps-input>
                        </div>
                    `:``}
                    <div class="form-group">
                        <label for="task-repeat">${e(`tasks.repeat`)}</label>
                        ${t?o`
                            <alps-select
                                id="task-repeat"
                                class="repeat-select"
                                label=${e(`tasks.repeat`)}
                                .value=${this.repeat}
                                .options=${[{value:``,label:e(`calendar.repeatNone`)},{value:`DAILY`,label:e(`calendar.repeatDaily`)},{value:`WEEKLY`,label:e(`calendar.repeatWeekly`)},{value:`MONTHLY`,label:e(`calendar.repeatMonthly`)},{value:`YEARLY`,label:e(`calendar.repeatYearly`)},...this.repeat===`CUSTOM`?[{value:`CUSTOM`,label:e(`calendar.repeatCustom`)}]:[]]}
                                @change=${e=>{this.repeat=e.target.value}}
                            ></alps-select>
                        `:o`<div class="hint">${e(`tasks.repeatNeedsDue`)}</div>`}
                    </div>
                </div>

                <div class="form-group">
                    <label for="task-notes">${e(`tasks.notes`)}</label>
                    <alps-textarea
                        id="task-notes"
                        label=${e(`tasks.notes`)}
                        .value=${this.description}
                        placeholder=${e(`tasks.addNotes`)}
                        @input=${e=>{this.description=e.target.value}}
                    ></alps-textarea>
                </div>

                <calendar-reminder-editor .taskMode=${!0}
                    .i18nStore=${this.i18nStore}
                    .canAdd=${t}
                    .reminders=${this.reminders}
                    .otherReminders=${n?.otherReminders??!1}
                    @reminders-changed=${e=>{this.reminders=e.detail,this.remindersChanged=!0}}
                ></calendar-reminder-editor>

                ${this.assignedToUser?o`
                    <div class="assigned">
                        <div><span class="label">${e(`tasks.assignedBy`)}</span> ${n?.organizer?p(n.organizer.name,n.organizer.email):``}</div>
                    </div>
                `:o`
                    <div class="form-group">
                        <label for="task-assignees">${e(`tasks.assignTo`)}</label>
                        <alps-address-input
                            id="task-assignees"
                            class="assignees"
                            outlined
                            label=${e(`tasks.assignTo`)}
                            .addresses=${this.attendees}
                            @addresses-changed=${e=>{this.attendees=e.detail.addresses}}
                        ></alps-address-input>
                    </div>
                    ${n?.role===`organizer`&&n.attendees?.length?o`
                        <div class="assigned answers">
                            ${n.attendees.map(t=>o`<div>${f(this.i18nStore,`tasks.assigneeAnswer`,{name:p(t.name,t.email),status:e(`invitations.statuses.${D(t.status)}`)})}</div>`)}
                        </div>
                    `:``}
                `}

                <div slot="footer" class="actions">
                    <alps-button class="cancel" variant="text" ?disabled=${this.saving} @click=${this.cancelEdit}>${e(`general.cancel`)}</alps-button>
                    <alps-button
                        class="save"
                        variant="primary"
                        ?disabled=${!this.calendarPath||!this.canSaveToList}
                        ?busy=${this.saving}
                        @click=${this.handleSave}
                    >${e(`general.save`)}</alps-button>
                </div>
        `}};u([r({context:c})],$.prototype,`i18nStore`,void 0),u([i({attribute:!1})],$.prototype,`task`,void 0),u([i({type:Boolean})],$.prototype,`editing`,void 0),u([i({type:Boolean})],$.prototype,`back`,void 0),u([i({type:Boolean})],$.prototype,`pending`,void 0),u([i({type:Array})],$.prototype,`lists`,void 0),u([i({attribute:!1})],$.prototype,`initialDue`,void 0),u([i({attribute:!1})],$.prototype,`initialFocus`,void 0),u([i({attribute:!1})],$.prototype,`returnFocusTo`,void 0),u([i({type:String})],$.prototype,`defaultList`,void 0),u([i({type:String})],$.prototype,`scheduling`,void 0),u([n()],$.prototype,`hasCreation`,void 0),u([n()],$.prototype,`title`,void 0),u([n()],$.prototype,`description`,void 0),u([n()],$.prototype,`dueDate`,void 0),u([n()],$.prototype,`dueTime`,void 0),u([n()],$.prototype,`allDay`,void 0),u([n()],$.prototype,`status`,void 0),u([n()],$.prototype,`priority`,void 0),u([n()],$.prototype,`percent`,void 0),u([n()],$.prototype,`repeat`,void 0),u([n()],$.prototype,`calendarPath`,void 0),u([n()],$.prototype,`saving`,void 0),u([n()],$.prototype,`attendees`,void 0),u([n()],$.prototype,`askNotify`,void 0),u([n()],$.prototype,`askDiscard`,void 0),u([n()],$.prototype,`titleMissing`,void 0),u([n()],$.prototype,`reminders`,void 0),$=u([t(`task-panel`)],$);export{R as n,G as t};