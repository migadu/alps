import{S as e,_ as t,b as n,d as r,f as i,p as a,u as o,v as s}from"./lit-C1JpwTAY.js";import{a as c,n as l,t as u,x as d}from"./alps-button-B7XT2bdk.js";import{b as f,w as p}from"./settings-store-DO6PZQ0h.js";import{c as m,i as h,o as g}from"./fetch-utils-CZOsLJgw.js";import"./ui-confirm-BA0wEd0n.js";import{i as _,r as v}from"./alps-input-YS7jLCve.js";import"./alps-icon-btn-R9ymA8yM.js";import{Bt as y,Ft as b,Jt as x,Nt as S,Rt as ee,St as C,Xt as w,kt as T,t as E,ut as D,wt as O}from"./index-ZgVuVQKf.js";import"./alps-address-input-Ch8SX40Z.js";import"./alps-detail-panel-DeJH32jg.js";var k=`https://bitfire.at/webdav-push`,A=6e4,j=new Set;function M(e){try{return localStorage.getItem(`alps.calendarPush.${e}`)===`enabled`}catch{return j.has(e)}}function N(e,t){t?j.add(e):j.delete(e);try{t?localStorage.setItem(`alps.calendarPush.${e}`,`enabled`):localStorage.removeItem(`alps.calendarPush.${e}`)}catch{}}function P(e){return`/calendar-push/${e}/`}function F(e){if(e.active?.state===`activated`)return Promise.resolve();let t=e.installing??e.waiting??e.active;return new Promise((e,n)=>{if(!t)return n(Error(`The calendar push worker did not install`));let r=setTimeout(()=>i(Error(`The calendar push worker did not activate`)),8e3),i=i=>{clearTimeout(r),t.removeEventListener(`statechange`,a),i?n(i):e()},a=()=>{t.state===`activated`&&i(),t.state===`redundant`&&i(Error(`The calendar push worker failed to activate`))};t.addEventListener(`statechange`,a),a()})}function I(e){let t=new DOMParser().parseFromString(e,`application/xml`).documentElement;if(t.localName!==`push-message`||t.namespaceURI!==k)return;let n=[...t.children].filter(e=>e.namespaceURI===k);if(!n.some(e=>e.localName===`content-update`))return;let r=n.filter(e=>e.localName===`topic`);if(r.length===1)return r[0].textContent?.trim()}var L=class{constructor(e,t,n){this.supported=!1,this.generation=0,this.changing=!1,this.refreshPaths=new Set,this.registrations=new Map,this.onOnline=()=>{this.sync()},this.onVisibility=()=>{document.visibilityState===`visible`&&this.sync()},this.onStorage=e=>{let t=this.discovery?.scope;t&&e.key===`alps.calendarPush.${t}`&&(M(t)||(this.registrations.clear(),this.clearRefresh()),this.host.requestUpdate(),M(t)&&this.sync())},this.onMessage=e=>{let t=e.data,n=this.registrations.get(t?.scope);if(!n||!this.discovery||!M(this.discovery.scope)||Notification.permission!==`granted`)return;if(t.type===`alps-calendar-push-renew`){this.sync();return}if(t.type!==`alps-calendar-push`||typeof t.payload!=`string`||t.payload.length>65536||Date.now()>=n.expires)return;let r=I(t.payload);if(!r||!n.topics.has(r))return;let i=this.discovery.collections.filter(e=>e.topic===r&&e.vapidKey===n.key);if(!i.length)return;for(let e of i)this.refreshPaths.add(e.path);if(this.refreshTimer!==void 0)return;let a=this.discovery.scope;this.refreshTimer=setTimeout(()=>{let e=this.refreshPaths;this.clearRefresh(),this.discovery?.scope===a&&M(a)&&this.refresh(e)},100)},this.toggle=async()=>{let e=this.discovery?.scope;if(!e||this.changing)return;let t=this.generation;this.changing=!0,this.host.requestUpdate();try{if(M(e)&&Notification.permission===`granted`){N(e,!1),this.registrations.clear(),clearTimeout(this.renewalTimer),this.clearRefresh(),await this.pending;let t=new URL(P(e),location.origin).href,n=await navigator.serviceWorker.getRegistrations();await Promise.all(n.filter(e=>e.scope.startsWith(t)).map(async e=>{try{await(await e.pushManager.getSubscription())?.unsubscribe()}finally{await e.unregister()}}))}else{let n=Notification.permission===`granted`?`granted`:await Notification.requestPermission();if(!this.current(t,e)||n!==`granted`)return;N(e,!0),await this.pending,await this.sync(),this.current(t,e)&&!this.registrations.size&&this.showFailure()}}catch{t===this.generation&&this.showFailure()}finally{t===this.generation&&(this.changing=!1,this.host.requestUpdate())}},this.host=e,this.refresh=t,this.t=n,e.addController(this)}hostConnected(){this.supported=window.isSecureContext&&`Notification`in window&&`PushManager`in window&&`serviceWorker`in navigator&&!!globalThis.crypto?.subtle,this.supported&&(navigator.serviceWorker.addEventListener(`message`,this.onMessage),window.addEventListener(`online`,this.onOnline),window.addEventListener(`storage`,this.onStorage),document.addEventListener(`visibilitychange`,this.onVisibility),this.sync())}hostDisconnected(){this.supported&&(this.generation++,this.discovery=void 0,this.pending=void 0,this.changing=!1,this.registrations.clear(),clearTimeout(this.renewalTimer),this.clearRefresh(),navigator.serviceWorker.removeEventListener(`message`,this.onMessage),window.removeEventListener(`online`,this.onOnline),window.removeEventListener(`storage`,this.onStorage),document.removeEventListener(`visibilitychange`,this.onVisibility))}render(){let e=this.enabled();return e===void 0?s:n`<alps-icon-btn class="calendar-push" icon="arrowsLeftRight"
            title=${this.t(e?`calendar.push.disable`:`calendar.push.enable`)??``}
            .active=${e} .disabled=${this.changing} @click=${this.toggle}></alps-icon-btn>`}renderMenuItem(){let e=this.enabled();return e===void 0?s:n`<button type="button" class="dropdown-item calendar-push" aria-pressed=${e}
            aria-disabled=${this.changing?`true`:s}
            @click=${async e=>{let t=e.currentTarget.closest(`alps-popup`);await this.toggle(),await this.host.updateComplete,t&&!t.querySelector(`.calendar-push`)&&t.querySelector(`.dropdown-item`)?.focus()}}>${d(`arrowsLeftRight`)}<span class="item-text">${this.t(`calendar.menuLiveUpdates`)}</span><span
                class="item-end item-detail" aria-hidden="true">${this.t(e?`calendar.menuOn`:`calendar.menuOff`)}</span></button>`}enabled(){let e=this.discovery?.scope;if(e&&this.discovery?.collections.length&&Notification.permission!==`denied`)return M(e)&&Notification.permission===`granted`}clearRefresh(){clearTimeout(this.refreshTimer),this.refreshTimer=void 0,this.refreshPaths=new Set}showFailure(){window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{i18nKey:`calendar.push.failed`,type:`error`,duration:5e3}}))}current(e,t){return e===this.generation&&t===this.discovery?.scope}sync(){if(this.pending)return this.pending;let e=this.generation,t=this.discoverAndRenew(e).catch(()=>{e===this.generation&&this.discovery&&M(this.discovery.scope)&&this.schedule(A)}).finally(()=>{this.pending===t&&(this.pending=void 0),e===this.generation&&this.host.requestUpdate()});return this.pending=t,t}async discoverAndRenew(e){let t=await h(`/calendar/push`,{cache:`no-store`},void 0,{background:!0});if(!t.ok)throw Error(`Calendar push discovery failed`);let n=await t.json();if(e!==this.generation||!/^[\w-]+$/.test(n.scope)||(this.discovery?.scope!==n.scope&&(this.registrations.clear(),this.clearRefresh()),this.discovery=n,!n.collections.length||!M(n.scope)||Notification.permission!==`granted`))return;let r=new Set(n.collections.map(e=>e.vapidKey)),i=await Promise.allSettled([...r].map(t=>this.register(n,t,e)));if(!this.current(e,n.scope)||!M(n.scope))return;let a=1/0;for(let e of i)if(e.status===`rejected`)a=Math.min(a,A);else if(e.value){let{scope:t,registration:n}=e.value;this.registrations.set(t,n);let r=n.expires-Date.now();a=Math.min(a,Math.max(1e3,r-Math.min(6e4,r/4)))}Number.isFinite(a)&&this.schedule(a)}schedule(e){clearTimeout(this.renewalTimer),this.renewalTimer=setTimeout(()=>void this.sync(),e)}async register(e,t,n){let r=e.scope,i=()=>this.current(n,r)&&M(r),a=await crypto.subtle.digest(`SHA-256`,new TextEncoder().encode(t)),o=[...new Uint8Array(a)].map(e=>e.toString(16).padStart(2,`0`)).join(``);if(!i())return;let s=this.t(`calendar.push.updated`);if(!s)throw Error(`The calendar push notification title is unavailable`);let c=new URL(`/calendar-push-worker.js`,location.origin);c.searchParams.set(`title`,s);let l=await navigator.serviceWorker.register(c,{scope:`${P(r)}${o}/`});if(await F(l),!i())return;let u=await l.pushManager.getSubscription();if(u?.expirationTime!=null&&u.expirationTime<=Date.now()&&(await u.unsubscribe(),u=null),!i())return;u??=await l.pushManager.subscribe({userVisibleOnly:!0,applicationServerKey:t});let{p256dh:d,auth:f}=u.toJSON().keys??{};if(!d||!f)throw Error(`The browser did not supply Web Push keys`);if(!i())return;let p=await h(`/calendar/push`,{method:`POST`,headers:{"Content-Type":`application/json`},body:JSON.stringify({scope:r,endpoint:u.endpoint,p256dh:d,auth:f,vapidKey:t})},void 0,{background:!0});if(!p.ok)throw Error(`The calendar server did not register Web Push`);let m=await p.json(),g=new Set(e.collections.filter(e=>e.vapidKey===t).map(e=>e.topic)),_=new Set(m.topics.filter(e=>g.has(e))),v=Math.min(Date.parse(m.expires),u.expirationTime??1/0);if(!_.size||!(v>Date.now()))throw Error(`The calendar Web Push registration is unavailable`);return{scope:l.scope,registration:{key:t,topics:_,expires:v}}}},R=[{amount:0,unit:`minute`,when:`before-start`},{amount:5,unit:`minute`,when:`before-start`},{amount:15,unit:`minute`,when:`before-start`},{amount:30,unit:`minute`,when:`before-start`},{amount:1,unit:`hour`,when:`before-start`},{amount:1,unit:`day`,when:`before-start`}],te={amount:10,unit:`minute`,when:`before-start`},z=[`before-start`,`after-start`,`before-end`,`after-end`],B={minute:60,hour:3600,day:86400,week:604800},V=9223372036,H={"before-start":`calendar.reminders.presetBeforeStart`,"after-start":`calendar.reminders.offsetAfterStart`,"before-end":`calendar.reminders.offsetBeforeEnd`,"after-end":`calendar.reminders.offsetAfterEnd`};function U({amount:e,unit:t,when:n},r){let i=(e,t)=>r?.t(e,t)??e;if(e===0)return i(n.endsWith(`-end`)?`calendar.reminders.atEnd`:`calendar.reminders.atStart`);let a=new Intl.NumberFormat(r?.getIntlLanguage?.(),{style:`unit`,unit:t,unitDisplay:`long`}).format(e);return i(H[n],{duration:a})}function W(e,t){let{amount:n,unit:r,when:i}=e;if(!i.endsWith(`-end`))return U(e,t);let a=(e,n)=>t?.t(e,n)??e;if(n===0)return a(`calendar.reminders.atDue`);let o=new Intl.NumberFormat(t?.getIntlLanguage?.(),{style:`unit`,unit:r,unitDisplay:`long`}).format(n);return a(i===`after-end`?`calendar.reminders.offsetAfterDue`:`calendar.reminders.presetBeforeDue`,{duration:o})}var G=class extends t{constructor(...e){super(...e),this.reminders=[],this.otherReminders=!1,this.taskMode=!1,this.canAdd=!0,this.disabled=!1}static{this.styles=e`
        fieldset { border: 0; padding: 0; margin: 0 0 16px; min-inline-size: 0; }
        legend, label { color: var(--text-primary); font-weight: 500; }
        legend { padding: 0; margin-block-end: 6px; font-size: 14px; }
        label { display: block; margin-block-end: 4px; font-size: 13px; }
        .reminder-row { display: flex; flex-wrap: wrap; align-items: end; gap: 8px; margin-block-end: 8px; }
        .quantity, .unit { flex: 1 1 80px; min-inline-size: 0; }
        .when { flex: 2 1 110px; min-inline-size: 0; }
        .quantity input {
            box-sizing: border-box;
            inline-size: 100%;
            block-size: 36px;
            border: 1px solid var(--border-color);
            border-radius: var(--input-radius, 6px);
            padding-inline: 8px;
            background: var(--bg-primary);
            color: var(--text-primary);
            font: inherit;
        }
        .other-reminders { margin-block: 6px; color: var(--text-secondary); font-size: 13px; }
        .quantity input:disabled { opacity: 0.7; }
    `}t(e,t){return this.i18nStore?.t(`calendar.reminders.${e}`,t)??`calendar.reminders.${e}`}reportValidity(){return[...this.shadowRoot?.querySelectorAll(`input`)??[]].every(e=>e.reportValidity())}change(e){this.dispatchEvent(new CustomEvent(`reminders-changed`,{detail:e}))}edit(e,t){this.change(this.reminders.map((n,r)=>r===e?{...n,...t}:n))}add(e){let t=e.currentTarget,n=t.value===`custom`?te:R.find(({amount:e,unit:n})=>`${e}-${n}`===t.value);n&&!this.disabled&&this.canAdd&&this.change([...this.reminders,{...n,when:this.taskMode?`before-end`:n.when}]),t.value=``}render(){let e=this.disabled||!this.canAdd,t=Object.keys(B).map(e=>({value:e,label:this.t(`units.${e}`)})),r=(this.taskMode?z.slice(2):z).map(e=>({value:e,label:this.t(this.taskMode?e===`before-end`?`beforeDue`:`afterDue`:`when.${e}`)})),i=R.map(e=>({value:`${e.amount}-${e.unit}`,label:this.taskMode?W({...e,when:`before-end`},this.i18nStore):U(e,this.i18nStore)}));return n`
            <fieldset>
                <legend>${this.t(`title`)}</legend>
                ${this.reminders.map((i,a)=>n`
                    <div class="reminder-row">
                        <div class="quantity">
                            <label for="reminder-amount-${a}">${this.t(`amount`)}</label>
                            <input id="reminder-amount-${a}" type="number" dir="ltr" min="0" step="1" required
                                ?disabled=${e}
                                max=${Math.floor(V/B[i.unit])}
                                .value=${Number.isNaN(i.amount)?``:String(i.amount)}
                                @input=${e=>this.edit(a,{amount:e.target.valueAsNumber})}
                            />
                        </div>
                        <div class="unit">
                            <label for="reminder-unit-${a}">${this.t(`unit`)}</label>
                            <alps-select id="reminder-unit-${a}" class="reminder-unit" label=${this.t(`unit`)}
                                .options=${t} .value=${i.unit} ?disabled=${e}
                                @change=${e=>this.edit(a,{unit:e.currentTarget.value})}
                            ></alps-select>
                        </div>
                        <div class="when">
                            <label for="reminder-when-${a}">${this.t(`relationship`)}</label>
                            <alps-select id="reminder-when-${a}" class="reminder-when" label=${this.t(`relationship`)}
                                .options=${r} .value=${i.when} ?disabled=${e}
                                @change=${e=>this.edit(a,{when:e.currentTarget.value})}
                            ></alps-select>
                        </div>
                        ${this.disabled?``:n`
                            <alps-icon-btn icon="trash" title=${this.t(`remove`)}
                                @click=${()=>this.change(this.reminders.filter((e,t)=>t!==a))}
                            ></alps-icon-btn>
                        `}
                    </div>
                `)}
                ${this.otherReminders?n`<p class="other-reminders">${this.t(this.taskMode?`otherTaskKept`:`otherKept`)}</p>`:``}
                ${!this.disabled&&!this.canAdd?n`<p class="other-reminders">${this.t(`taskNeedsDue`)}</p>`:``}
                <alps-select class="add-reminder" label=${this.t(`add`)} ?disabled=${e}
                    .options=${[{value:``,label:this.t(`add`),disabled:!0},...i,{value:`custom`,label:this.t(`custom`)}]}
                    @change=${this.add}
                ></alps-select>
            </fieldset>
        `}};u([r({attribute:!1})],G.prototype,`reminders`,void 0),u([r({attribute:!1})],G.prototype,`i18nStore`,void 0),u([r({type:Boolean})],G.prototype,`otherReminders`,void 0),u([r({type:Boolean})],G.prototype,`taskMode`,void 0),u([r({type:Boolean})],G.prototype,`canAdd`,void 0),u([r({type:Boolean})],G.prototype,`disabled`,void 0),G=u([i(`calendar-reminder-editor`)],G);var K=class extends t{constructor(...e){super(...e),this.color=``}static{this.styles=e`
    :host {
      display: inline-block;
      flex: none;
      inline-size: var(--color-dot-size, 10px);
      block-size: var(--color-dot-size, 10px);
      border-radius: 50%;
      background: var(--color-dot-color, transparent);
      forced-color-adjust: none;
    }
  `}willUpdate(e){e.has(`color`)&&this.style.setProperty(`--color-dot-color`,this.color||`transparent`)}render(){return s}};u([r({type:String})],K.prototype,`color`,void 0),K=u([i(`alps-color-dot`)],K);var q=class extends t{constructor(){super(),this.checked=!1,this.disabled=!1,this.pending=!1,this.label=``,this.refuse=e=>{(this.disabled||this.pending)&&(e.preventDefault(),e.stopImmediatePropagation())},this.addEventListener(`click`,this.refuse)}focus(e){this.renderRoot.querySelector(`button`)?.focus(e)}static{this.styles=e`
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
      border-radius: 50%;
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
  `}render(){return n`<button type="button" role="checkbox" part="box"
      aria-checked=${this.checked?`true`:`false`}
      aria-label=${this.label||s}
      ?disabled=${this.disabled||this.pending}
    >${this.checked?d(`check`):s}</button>`}};u([r({type:Boolean,reflect:!0})],q.prototype,`checked`,void 0),u([r({type:Boolean,reflect:!0})],q.prototype,`disabled`,void 0),u([r({type:Boolean,reflect:!0})],q.prototype,`pending`,void 0),u([r({type:String})],q.prototype,`label`,void 0),q=u([i(`alps-round-checkbox`)],q);var J={"needs-action":`tasks.statuses.needsAction`,"in-process":`tasks.statuses.inProcess`,completed:`tasks.statuses.completed`,cancelled:`tasks.statuses.cancelled`},Y={"FREQ=DAILY":`calendar.repeatDaily`,"FREQ=WEEKLY":`calendar.repeatWeekly`,"FREQ=MONTHLY":`calendar.repeatMonthly`,"FREQ=YEARLY":`calendar.repeatYearly`},X=class extends t{constructor(...e){super(...e),this.clock=new w(this),this.lists=[],this.readOnly=!1,this.pending=!1}static{this.styles=e`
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
    `}t(e,t){return this.i18nStore?.t(e,t)??e}toggle(){let e=this.task;!e||this.readOnly||this.pending||this.dispatchEvent(new CustomEvent(`toggle-complete`,{detail:{task:e,done:e.status!==`completed`}}))}formatDue(e,t){let n=this.i18nStore?.getIntlLanguage?.();return t?e.toLocaleDateString(n,{dateStyle:`full`}):e.toLocaleString(n,{dateStyle:`full`,timeStyle:`short`,hour12:this.clock.hour12})}group(e,t,r=``){return n`
            <div class="detail-group">
                <div class="group-label">${e}</div>
                <div class="group-value ${r}">${t}</div>
            </div>
        `}renderStatus(e){let t=e.percentComplete??0,n=e.status!==`completed`&&e.status!==`cancelled`&&t>0;if(e.status===`needs-action`&&!n)return s;let r=this.i18nStore?.getIntlLanguage?.(),i=this.t(J[e.status]??J[`needs-action`]),a=new Intl.NumberFormat(r,{style:`percent`}).format(t/100);return this.group(this.t(`tasks.status`),n?`${i} · ${a}`:i)}renderAssignment(e){return e.role===`attendee`&&e.organizer?n`
                <div class="detail-group assigned">
                    <div class="group-value"><span class="label">${this.t(`tasks.assignedBy`)}</span> ${f(e.organizer.name,e.organizer.email)}</div>
                </div>
            `:e.attendees?.length?n`
            <div class="detail-group assigned">
                <div class="group-value label">${this.t(`tasks.assignedTo`)}</div>
                <div class="group-value answers">
                    ${e.attendees.map(t=>n`<div>${e.role===`organizer`?p(this.i18nStore,`tasks.assigneeAnswer`,{name:f(t.name,t.email),status:this.t(`invitations.statuses.${x(t.status)}`)}):f(t.name,t.email)}</div>`)}
                </div>
            </div>
        `:s}render(){let e=this.task;if(!e)return s;let t=e.status===`completed`,r=S(e),i=!!r&&b(e,this.now??new Date)===`overdue`,a=ee(e.priority),o=this.lists.find(t=>t.path===e.calendarPath),c=e.rrule?Y[e.rrule]??`calendar.repeatCustom`:``,l=r?e.reminders??[]:[];return n`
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
            ${o?n`
                <div class="list">
                    <alps-color-dot class="dot" color=${e.color??o.color??``}></alps-color-dot>
                    <bdi>${o.name}</bdi>
                </div>
            `:s}
            ${this.readOnly?n`<div class="read-only">${d(`lock`)}<span>${this.t(`calendar.readOnly`)}</span></div>`:s}

            <div class="details">
                ${r?this.group(this.t(`tasks.due`),this.formatDue(r,e.allDay),i?`overdue`:``):s}
                ${c?this.group(this.t(`tasks.repeat`),this.t(c)):s}
                ${a?this.group(this.t(`tasks.priority`),n`<span class="priority ${a}">${this.t(`tasks.priorities.${a}`)}</span>`):s}
                ${this.renderStatus(e)}
                ${l.length?this.group(this.t(`calendar.reminders.title`),l.map(e=>n`<div>${W(e,this.i18nStore)}</div>`)):s}
                ${this.renderAssignment(e)}
                ${e.description?this.group(this.t(`tasks.notes`),n`<div class="notes" dir="auto">${e.description}</div>`):s}
            </div>
        `}};u([r({attribute:!1})],X.prototype,`i18nStore`,void 0),u([r({attribute:!1})],X.prototype,`task`,void 0),u([r({attribute:!1})],X.prototype,`lists`,void 0),u([r({type:Boolean})],X.prototype,`readOnly`,void 0),u([r({type:Boolean})],X.prototype,`pending`,void 0),u([r({attribute:!1})],X.prototype,`now`,void 0),X=u([i(`task-details`)],X);var Z=[`DAILY`,`WEEKLY`,`MONTHLY`,`YEARLY`];function ne(e){return e?Z.find(t=>e===`FREQ=${t}`)??`CUSTOM`:``}var Q=e=>String(e).padStart(2,`0`),$=class extends t{constructor(...e){super(...e),this.editing=!1,this.back=!1,this.pending=!1,this.lists=[],this.defaultList=``,this.scheduling=`email`,this.title=``,this.description=``,this.dueDate=``,this.dueTime=``,this.allDay=!0,this.status=`needs-action`,this.priority=0,this.percent=0,this.repeat=``,this.calendarPath=``,this.saving=!1,this.attendees=[],this.askNotify=!1,this.askDiscard=!1,this.titleMissing=!1,this.unsavedEdit=new E(this,()=>this.dirty),this.formWasShown=!1,this.focusToPen=!1,this.opened=``,this.reminders=[],this.remindersChanged=!1,this.originalRRule=``,this.openedDue={date:``,time:``,allDay:!0}}static{this.styles=[l,e`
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
            input.number,
            textarea {
                width: 100%;
                box-sizing: border-box;
                padding: 8px 12px;
                border: 1px solid var(--border-color, #e5e7eb);
                border-radius: 4px;
                background: var(--bg-primary, #ffffff);
                color: var(--text-primary, #111827);
                font-family: inherit;
                font-size: 14px;
            }
            textarea {
                min-height: 80px;
                resize: vertical;
            }
            /* The transparent outline paints nothing here; forced colors,
               which drop the border colour and the shadow, give it a system
               colour. */
            input.number:focus,
            textarea:focus {
                outline: 2px solid transparent;
                border-color: var(--accent-color, #2563eb);
                box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.2);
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
        `]}willUpdate(e){this.formWasShown&&!this.formShown&&(this.focusToPen=_(this)||v());let t=e.has(`task`)&&e.get(`task`)?.path!==this.task?.path;this.editing&&(e.has(`editing`)||t)?this.reset():this.editing&&!this.task&&e.has(`lists`)&&!this.canSaveToList&&(this.calendarPath=this.newTaskList())}updated(e){let t=this.task?this.task.title||this.t(`tasks.untitled`):this.t(`tasks.newTask`);if(this.getAttribute(`aria-label`)!==t&&this.setAttribute(`aria-label`,t),e.has(`editing`)&&this.editing&&this.formShown){let e=this.shadowRoot?.querySelector(`#task-title`);e&&e.updateComplete.then(()=>e.focus())}if(this.formWasShown=this.formShown,this.focusToPen){this.focusToPen=!1;let e=this.shadowRoot?.querySelector(`.edit-btn, .close-btn`);e&&e.updateComplete.then(()=>e.focus())}}connectedCallback(){super.connectedCallback(),this.hasAttribute(`role`)||this.setAttribute(`role`,`region`)}t(e){return this.i18nStore?.t(e)??e}newTaskList(){let e=T(this.lists);return(e.find(e=>e.path===this.defaultList)??e[0])?.path??``}get readOnly(){let e=this.task;return!!e&&(e.readOnly===!0||this.lists.some(t=>t.path===e.calendarPath&&t.readOnly))}get formShown(){return this.editing&&!this.readOnly}get canSaveToList(){return this.task?!this.readOnly:this.lists.some(e=>e.path===this.calendarPath&&!e.readOnly)}reset(){let e=this.task;this.title=e?.title??``,this.titleMissing=!1,this.description=e?.description??``,this.status=e?.status??`needs-action`,this.priority=e?.priority??0,this.percent=e?.percentComplete??0,this.calendarPath=e?.calendarPath||this.newTaskList(),this.originalRRule=e?.rrule??``,this.repeat=ne(this.originalRRule),this.dueDate=``,this.dueTime=``,this.allDay=!e?.due||e.allDay;let t=e?S(e):null;t&&(this.dueDate=`${t.getFullYear()}-${Q(t.getMonth()+1)}-${Q(t.getDate())}`,this.allDay||(this.dueTime=`${Q(t.getHours())}:${Q(t.getMinutes())}`)),this.openedDue={date:this.dueDate,time:this.dueTime,allDay:this.allDay},this.attendees=(e?.attendees??[]).map(D),this.askNotify=!1,this.reminders=e?.reminders??[],this.remindersChanged=!1,this.opened=this.formState()}formState(){return JSON.stringify([this.title,this.description,this.dueDate,this.dueTime,this.allDay,this.status,this.priority,this.percent,this.repeat,this.calendarPath,this.attendees,this.reminders])}get dirty(){return this.formShown?(this.shadowRoot?.querySelector(`alps-address-input.assignees`)?.hasPendingAddress??!1)||this.formState()!==this.opened:!1}confirmLeave(){return this.saving?Promise.resolve(!1):this.dirty?(this.answerDiscard?.(!1),this.askDiscard=!0,new Promise(e=>{this.answerDiscard=e})):Promise.resolve(!0)}settleDiscard(e){this.askDiscard=!1;let t=this.answerDiscard;this.answerDiscard=void 0,t?.(e)}get remindersNeedDue(){return!!this.task?.otherDueReminders||this.reminders.length>0&&(!!this.openedDue.date||this.remindersChanged)}get assignedToUser(){return this.task?.role===`attendee`}input(){let e=``,t=this.dueDate===this.openedDue.date&&this.dueTime===this.openedDue.time&&this.allDay===this.openedDue.allDay;this.task&&t?e=this.task.due??``:this.dueDate&&(e=this.allDay?`${this.dueDate}T00:00:00Z`:new Date(`${this.dueDate}T${this.dueTime||`09:00`}`).toISOString());let n=e?this.repeat===`CUSTOM`?this.originalRRule:this.repeat?`FREQ=${this.repeat}`:``:``;return{title:this.title.trim(),description:this.description,due:e,allDay:this.allDay,status:this.status,percentComplete:this.status===`completed`?100:this.percent,priority:this.priority,rrule:n,calendarPath:this.calendarPath,etag:this.task?.etag,reminders:this.remindersChanged?this.reminders:void 0}}setStatus(e){this.status===`completed`&&e!==`completed`&&this.percent>=100&&(this.percent=0),this.status=e}async close(){await this.confirmLeave()&&this.dispatchEvent(new CustomEvent(`close`))}async cancelEdit(){await this.confirmLeave()&&this.dispatchEvent(new CustomEvent(`cancel-edit`))}handleBack(){this.formShown?this.cancelEdit():this.close()}requestDelete(){this.readOnly||this.dispatchEvent(new CustomEvent(`delete`,{detail:{task:this.task}}))}async handleSave(){if(this.shadowRoot?.querySelector(`alps-address-input.assignees`)?.commitPending(),this.saving||!this.calendarPath||!this.canSaveToList)return;if(!this.title.trim()){this.titleMissing=!0,this.shadowRoot?.querySelector(`#task-title`)?.focus();return}if(this.remindersNeedDue&&!this.dueDate){this.shadowRoot?.querySelector(`#task-due`)?.reportValidity();return}let e=this.shadowRoot?.querySelector(`calendar-reminder-editor`);(!e||e.reportValidity())&&(this.task?.role===`organizer`&&O(this.task,this.scheduling)?this.askNotify=!0:await this.save())}async save(e){if(this.askNotify=!1,this.canSaveToList){this.saving=!0;try{let t=!this.task,n={...this.input(),attendees:this.assignedToUser?void 0:this.attendees.map(C).filter(e=>e!==null),notify:e,lang:this.i18nStore?.getLanguage?.()},r=this.task?await y.updateTask(this.task.path,n):await y.createTask(n);r?.sendFailed&&window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(`invitations.notTold`),type:`error`,duration:8e3}})),this.dispatchEvent(new CustomEvent(`saved`,{detail:{task:r,created:t}}))}catch(e){let t=g(e),n=t||m(e);t||console.error(`Failed to save task`,e),n&&this.dispatchEvent(new CustomEvent(`conflict`));let r=t?`tasks.deletedElsewhere`:n?`tasks.saveConflict`:`tasks.saveFailed`;window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(r),type:`error`,duration:8e3}}))}finally{this.saving=!1}}}priorityOptions(){let e=e=>this.i18nStore?.t(e)??e,t=[{value:`0`,label:e(`tasks.priorities.none`)},{value:`1`,label:e(`tasks.priorities.high`)},{value:`5`,label:e(`tasks.priorities.medium`)},{value:`9`,label:e(`tasks.priorities.low`)}];if(!t.some(e=>e.value===String(this.priority))){let n=this.priority<=4?`tasks.priorities.high`:this.priority===5?`tasks.priorities.medium`:`tasks.priorities.low`;t.push({value:String(this.priority),label:e(n)})}return t}render(){let e=e=>this.t(e),t=this.task,r=this.readOnly,i=this.formShown;return n`
            <alps-detail-panel ?back=${this.back} backLabel=${e(`tasks.back`)} @panel-back=${this.handleBack} @panel-escape=${this.handleBack}>
                ${i?n`
                    <h2 slot="actions" class="heading">${e(t?`tasks.editTask`:`tasks.newTask`)}</h2>
                `:t&&!r?n`
                    <alps-icon-btn slot="actions" class="delete-btn" icon="trash" title=${e(`tasks.deleteTask`)} @click=${this.requestDelete}></alps-icon-btn>
                `:s}
                ${!i&&t&&!r?n`
                    <alps-icon-btn slot="end" class="edit-btn" icon="pen" title=${e(`tasks.editTask`)}
                        @click=${()=>this.dispatchEvent(new CustomEvent(`edit`))}></alps-icon-btn>
                `:s}
                ${this.back||i?s:n`
                    <alps-icon-btn slot="end" class="close-btn" icon="x" title=${e(`general.close`)}
                        @click=${this.close}></alps-icon-btn>
                `}
                ${i?this.renderForm():n`
                    <task-details
                        .i18nStore=${this.i18nStore}
                        .task=${t}
                        .lists=${this.lists}
                        ?readOnly=${r}
                        ?pending=${this.pending}
                        @toggle-complete=${e=>this.dispatchEvent(new CustomEvent(`toggle-complete`,{detail:e.detail}))}
                    ></task-details>
                `}
            </alps-detail-panel>

            ${this.askNotify?n`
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

            ${this.askDiscard?n`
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
        `}renderForm(){let e=e=>this.t(e),t=!!this.dueDate,r=this.task,i=T(this.lists);return n`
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

                ${!r&&i.length>1?n`
                    <div class="form-group">
                        <label for="task-list">${e(`tasks.list`)}</label>
                        <alps-select
                            id="task-list"
                            class="list-select"
                            label=${e(`tasks.list`)}
                            .value=${this.calendarPath}
                            .options=${i.map(e=>({value:e.path,label:e.name}))}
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
                    ${t&&!this.allDay?n`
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
                ${t?n`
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
                    ${r?n`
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
                    ${r?n`
                        <div class="form-group">
                            <label for="task-percent">${e(`tasks.percentComplete`)}</label>
                            <input
                                id="task-percent"
                                class="number"
                                type="number"
                                min="0"
                                max="100"
                                step="1"
                                .value=${String(this.status===`completed`?100:this.percent)}
                                ?disabled=${this.status===`completed`}
                                @change=${e=>{let t=Number(e.target.value);this.percent=Math.max(0,Math.min(100,Math.round(t||0)))}}
                            />
                        </div>
                    `:``}
                    <div class="form-group">
                        <label for="task-repeat">${e(`tasks.repeat`)}</label>
                        ${t?n`
                            <alps-select
                                id="task-repeat"
                                class="repeat-select"
                                label=${e(`tasks.repeat`)}
                                .value=${this.repeat}
                                .options=${[{value:``,label:e(`calendar.repeatNone`)},{value:`DAILY`,label:e(`calendar.repeatDaily`)},{value:`WEEKLY`,label:e(`calendar.repeatWeekly`)},{value:`MONTHLY`,label:e(`calendar.repeatMonthly`)},{value:`YEARLY`,label:e(`calendar.repeatYearly`)},...this.repeat===`CUSTOM`?[{value:`CUSTOM`,label:e(`calendar.repeatCustom`)}]:[]]}
                                @change=${e=>{this.repeat=e.target.value}}
                            ></alps-select>
                        `:n`<div class="hint">${e(`tasks.repeatNeedsDue`)}</div>`}
                    </div>
                </div>

                <div class="form-group">
                    <label for="task-notes">${e(`tasks.notes`)}</label>
                    <textarea dir="auto"
                        id="task-notes"
                        .value=${this.description}
                        placeholder=${e(`tasks.addNotes`)}
                        @input=${e=>{this.description=e.target.value}}
                    ></textarea>
                </div>

                <calendar-reminder-editor .taskMode=${!0}
                    .i18nStore=${this.i18nStore}
                    .canAdd=${t}
                    .reminders=${this.reminders}
                    .otherReminders=${r?.otherReminders??!1}
                    @reminders-changed=${e=>{this.reminders=e.detail,this.remindersChanged=!0}}
                ></calendar-reminder-editor>

                ${this.assignedToUser?n`
                    <div class="assigned">
                        <div><span class="label">${e(`tasks.assignedBy`)}</span> ${r?.organizer?f(r.organizer.name,r.organizer.email):``}</div>
                    </div>
                `:n`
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
                    ${r?.role===`organizer`&&r.attendees?.length?n`
                        <div class="assigned answers">
                            ${r.attendees.map(t=>n`<div>${p(this.i18nStore,`tasks.assigneeAnswer`,{name:f(t.name,t.email),status:e(`invitations.statuses.${x(t.status)}`)})}</div>`)}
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
        `}};u([a({context:c})],$.prototype,`i18nStore`,void 0),u([r({attribute:!1})],$.prototype,`task`,void 0),u([r({type:Boolean})],$.prototype,`editing`,void 0),u([r({type:Boolean})],$.prototype,`back`,void 0),u([r({type:Boolean})],$.prototype,`pending`,void 0),u([r({type:Array})],$.prototype,`lists`,void 0),u([r({type:String})],$.prototype,`defaultList`,void 0),u([r({type:String})],$.prototype,`scheduling`,void 0),u([o()],$.prototype,`title`,void 0),u([o()],$.prototype,`description`,void 0),u([o()],$.prototype,`dueDate`,void 0),u([o()],$.prototype,`dueTime`,void 0),u([o()],$.prototype,`allDay`,void 0),u([o()],$.prototype,`status`,void 0),u([o()],$.prototype,`priority`,void 0),u([o()],$.prototype,`percent`,void 0),u([o()],$.prototype,`repeat`,void 0),u([o()],$.prototype,`calendarPath`,void 0),u([o()],$.prototype,`saving`,void 0),u([o()],$.prototype,`attendees`,void 0),u([o()],$.prototype,`askNotify`,void 0),u([o()],$.prototype,`askDiscard`,void 0),u([o()],$.prototype,`titleMissing`,void 0),u([o()],$.prototype,`reminders`,void 0),$=u([i(`task-panel`)],$);export{L as n,U as t};