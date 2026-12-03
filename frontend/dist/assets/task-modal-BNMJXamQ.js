import{S as e,_ as t,b as n,d as r,f as i,p as a,u as o,v as s}from"./lit-C1JpwTAY.js";import{a as c,n as l,t as u}from"./alps-button-DZn6ztNz.js";import{c as d,i as f,o as p}from"./fetch-utils-CBY_Uiag.js";import{S as m,v as h}from"./settings-store-DhXy6v5C.js";import{t as g}from"./ui-confirm-BV7KfxWH.js";import"./alps-input-HnyLDCkd.js";import"./alps-icon-btn-BRoqcl8U.js";import{Dt as _,Kt as v,Rt as y,St as b,bt as x,jt as S,lt as C}from"./index-DosT68pr.js";import"./alps-address-input-CSbfDUaQ.js";var w=`https://bitfire.at/webdav-push`,T=6e4,E=new Set;function D(e){try{return localStorage.getItem(`alps.calendarPush.${e}`)===`enabled`}catch{return E.has(e)}}function O(e,t){t?E.add(e):E.delete(e);try{t?localStorage.setItem(`alps.calendarPush.${e}`,`enabled`):localStorage.removeItem(`alps.calendarPush.${e}`)}catch{}}function k(e){return`/calendar-push/${e}/`}function A(e){if(e.active?.state===`activated`)return Promise.resolve();let t=e.installing??e.waiting??e.active;return new Promise((e,n)=>{if(!t)return n(Error(`The calendar push worker did not install`));let r=setTimeout(()=>i(Error(`The calendar push worker did not activate`)),8e3),i=i=>{clearTimeout(r),t.removeEventListener(`statechange`,a),i?n(i):e()},a=()=>{t.state===`activated`&&i(),t.state===`redundant`&&i(Error(`The calendar push worker failed to activate`))};t.addEventListener(`statechange`,a),a()})}function j(e){let t=new DOMParser().parseFromString(e,`application/xml`).documentElement;if(t.localName!==`push-message`||t.namespaceURI!==w)return;let n=[...t.children].filter(e=>e.namespaceURI===w);if(!n.some(e=>e.localName===`content-update`))return;let r=n.filter(e=>e.localName===`topic`);if(r.length===1)return r[0].textContent?.trim()}var M=class{constructor(e,t,n){this.supported=!1,this.generation=0,this.changing=!1,this.refreshPaths=new Set,this.registrations=new Map,this.onOnline=()=>{this.sync()},this.onVisibility=()=>{document.visibilityState===`visible`&&this.sync()},this.onStorage=e=>{let t=this.discovery?.scope;t&&e.key===`alps.calendarPush.${t}`&&(D(t)||(this.registrations.clear(),this.clearRefresh()),this.host.requestUpdate(),D(t)&&this.sync())},this.onMessage=e=>{let t=e.data,n=this.registrations.get(t?.scope);if(!n||!this.discovery||!D(this.discovery.scope)||Notification.permission!==`granted`)return;if(t.type===`alps-calendar-push-renew`){this.sync();return}if(t.type!==`alps-calendar-push`||typeof t.payload!=`string`||t.payload.length>65536||Date.now()>=n.expires)return;let r=j(t.payload);if(!r||!n.topics.has(r))return;let i=this.discovery.collections.filter(e=>e.topic===r&&e.vapidKey===n.key);if(!i.length)return;for(let e of i)this.refreshPaths.add(e.path);if(this.refreshTimer!==void 0)return;let a=this.discovery.scope;this.refreshTimer=setTimeout(()=>{let e=this.refreshPaths;this.clearRefresh(),this.discovery?.scope===a&&D(a)&&this.refresh(e)},100)},this.toggle=async()=>{let e=this.discovery?.scope;if(!e||this.changing)return;let t=this.generation;this.changing=!0,this.host.requestUpdate();try{if(D(e)&&Notification.permission===`granted`){O(e,!1),this.registrations.clear(),clearTimeout(this.renewalTimer),this.clearRefresh(),await this.pending;let t=new URL(k(e),location.origin).href,n=await navigator.serviceWorker.getRegistrations();await Promise.all(n.filter(e=>e.scope.startsWith(t)).map(async e=>{try{await(await e.pushManager.getSubscription())?.unsubscribe()}finally{await e.unregister()}}))}else{let n=Notification.permission===`granted`?`granted`:await Notification.requestPermission();if(!this.current(t,e)||n!==`granted`)return;O(e,!0),await this.pending,await this.sync(),this.current(t,e)&&!this.registrations.size&&this.showFailure()}}catch{t===this.generation&&this.showFailure()}finally{t===this.generation&&(this.changing=!1,this.host.requestUpdate())}},this.host=e,this.refresh=t,this.t=n,e.addController(this)}hostConnected(){this.supported=window.isSecureContext&&`Notification`in window&&`PushManager`in window&&`serviceWorker`in navigator&&!!globalThis.crypto?.subtle,this.supported&&(navigator.serviceWorker.addEventListener(`message`,this.onMessage),window.addEventListener(`online`,this.onOnline),window.addEventListener(`storage`,this.onStorage),document.addEventListener(`visibilitychange`,this.onVisibility),this.sync())}hostDisconnected(){this.supported&&(this.generation++,this.discovery=void 0,this.pending=void 0,this.changing=!1,this.registrations.clear(),clearTimeout(this.renewalTimer),this.clearRefresh(),navigator.serviceWorker.removeEventListener(`message`,this.onMessage),window.removeEventListener(`online`,this.onOnline),window.removeEventListener(`storage`,this.onStorage),document.removeEventListener(`visibilitychange`,this.onVisibility))}render(){let e=this.discovery?.scope;if(!e||!this.discovery?.collections.length||Notification.permission===`denied`)return s;let t=D(e)&&Notification.permission===`granted`;return n`<alps-icon-btn class="calendar-push" icon="arrowsLeftRight"
            title=${this.t(t?`calendar.push.disable`:`calendar.push.enable`)??``}
            .active=${t} .disabled=${this.changing} @click=${this.toggle}></alps-icon-btn>`}clearRefresh(){clearTimeout(this.refreshTimer),this.refreshTimer=void 0,this.refreshPaths=new Set}showFailure(){window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{i18nKey:`calendar.push.failed`,type:`error`,duration:5e3}}))}current(e,t){return e===this.generation&&t===this.discovery?.scope}sync(){if(this.pending)return this.pending;let e=this.generation,t=this.discoverAndRenew(e).catch(()=>{e===this.generation&&this.discovery&&D(this.discovery.scope)&&this.schedule(T)}).finally(()=>{this.pending===t&&(this.pending=void 0),e===this.generation&&this.host.requestUpdate()});return this.pending=t,t}async discoverAndRenew(e){let t=await f(`/calendar/push`,{cache:`no-store`},void 0,{background:!0});if(!t.ok)throw Error(`Calendar push discovery failed`);let n=await t.json();if(e!==this.generation||!/^[\w-]+$/.test(n.scope)||(this.discovery?.scope!==n.scope&&(this.registrations.clear(),this.clearRefresh()),this.discovery=n,!n.collections.length||!D(n.scope)||Notification.permission!==`granted`))return;let r=new Set(n.collections.map(e=>e.vapidKey)),i=await Promise.allSettled([...r].map(t=>this.register(n,t,e)));if(!this.current(e,n.scope)||!D(n.scope))return;let a=1/0;for(let e of i)if(e.status===`rejected`)a=Math.min(a,T);else if(e.value){let{scope:t,registration:n}=e.value;this.registrations.set(t,n);let r=n.expires-Date.now();a=Math.min(a,Math.max(1e3,r-Math.min(6e4,r/4)))}Number.isFinite(a)&&this.schedule(a)}schedule(e){clearTimeout(this.renewalTimer),this.renewalTimer=setTimeout(()=>void this.sync(),e)}async register(e,t,n){let r=e.scope,i=()=>this.current(n,r)&&D(r),a=await crypto.subtle.digest(`SHA-256`,new TextEncoder().encode(t)),o=[...new Uint8Array(a)].map(e=>e.toString(16).padStart(2,`0`)).join(``);if(!i())return;let s=this.t(`calendar.push.updated`);if(!s)throw Error(`The calendar push notification title is unavailable`);let c=new URL(`/calendar-push-worker.js`,location.origin);c.searchParams.set(`title`,s);let l=await navigator.serviceWorker.register(c,{scope:`${k(r)}${o}/`});if(await A(l),!i())return;let u=await l.pushManager.getSubscription();if(u?.expirationTime!=null&&u.expirationTime<=Date.now()&&(await u.unsubscribe(),u=null),!i())return;u??=await l.pushManager.subscribe({userVisibleOnly:!0,applicationServerKey:t});let{p256dh:d,auth:p}=u.toJSON().keys??{};if(!d||!p)throw Error(`The browser did not supply Web Push keys`);if(!i())return;let m=await f(`/calendar/push`,{method:`POST`,headers:{"Content-Type":`application/json`},body:JSON.stringify({scope:r,endpoint:u.endpoint,p256dh:d,auth:p,vapidKey:t})},void 0,{background:!0});if(!m.ok)throw Error(`The calendar server did not register Web Push`);let h=await m.json(),g=new Set(e.collections.filter(e=>e.vapidKey===t).map(e=>e.topic)),_=new Set(h.topics.filter(e=>g.has(e))),v=Math.min(Date.parse(h.expires),u.expirationTime??1/0);if(!_.size||!(v>Date.now()))throw Error(`The calendar Web Push registration is unavailable`);return{scope:l.scope,registration:{key:t,topics:_,expires:v}}}},N=[{amount:0,unit:`minute`,when:`before-start`},{amount:5,unit:`minute`,when:`before-start`},{amount:15,unit:`minute`,when:`before-start`},{amount:30,unit:`minute`,when:`before-start`},{amount:1,unit:`hour`,when:`before-start`},{amount:1,unit:`day`,when:`before-start`}],P={amount:10,unit:`minute`,when:`before-start`},F=[`before-start`,`after-start`,`before-end`,`after-end`],I={minute:60,hour:3600,day:86400,week:604800},L=9223372036,R={"before-start":`calendar.reminders.presetBeforeStart`,"after-start":`calendar.reminders.offsetAfterStart`,"before-end":`calendar.reminders.offsetBeforeEnd`,"after-end":`calendar.reminders.offsetAfterEnd`};function z({amount:e,unit:t,when:n},r){let i=(e,t)=>r?.t(e,t)??e;if(e===0)return i(n.endsWith(`-end`)?`calendar.reminders.atEnd`:`calendar.reminders.atStart`);let a=new Intl.NumberFormat(r?.getIntlLanguage?.(),{style:`unit`,unit:t,unitDisplay:`long`}).format(e);return i(R[n],{duration:a})}var B=class extends t{constructor(...e){super(...e),this.reminders=[],this.otherReminders=!1,this.taskMode=!1,this.canAdd=!0,this.disabled=!1}static{this.styles=e`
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
    `}t(e,t){return this.i18nStore?.t(`calendar.reminders.${e}`,t)??`calendar.reminders.${e}`}reportValidity(){return[...this.shadowRoot?.querySelectorAll(`input`)??[]].every(e=>e.reportValidity())}change(e){this.dispatchEvent(new CustomEvent(`reminders-changed`,{detail:e}))}edit(e,t){this.change(this.reminders.map((n,r)=>r===e?{...n,...t}:n))}add(e){let t=e.currentTarget,n=t.value===`custom`?P:N.find(({amount:e,unit:n})=>`${e}-${n}`===t.value);n&&!this.disabled&&this.canAdd&&this.change([...this.reminders,{...n,when:this.taskMode?`before-end`:n.when}]),t.value=``}render(){let e=this.disabled||!this.canAdd,t=this.i18nStore?.getIntlLanguage?.(),r=Object.keys(I).map(e=>({value:e,label:this.t(`units.${e}`)})),i=(this.taskMode?F.slice(2):F).map(e=>({value:e,label:this.t(this.taskMode?e===`before-end`?`beforeDue`:`afterDue`:`when.${e}`)})),a=N.map(e=>({value:`${e.amount}-${e.unit}`,label:this.taskMode?e.amount===0?this.t(`atDue`):this.t(`presetBeforeDue`,{duration:new Intl.NumberFormat(t,{style:`unit`,unit:e.unit,unitDisplay:`long`}).format(e.amount)}):z(e,this.i18nStore)}));return n`
            <fieldset>
                <legend>${this.t(`title`)}</legend>
                ${this.reminders.map((t,a)=>n`
                    <div class="reminder-row">
                        <div class="quantity">
                            <label for="reminder-amount-${a}">${this.t(`amount`)}</label>
                            <input id="reminder-amount-${a}" type="number" dir="ltr" min="0" step="1" required
                                ?disabled=${e}
                                max=${Math.floor(L/I[t.unit])}
                                .value=${Number.isNaN(t.amount)?``:String(t.amount)}
                                @input=${e=>this.edit(a,{amount:e.target.valueAsNumber})}
                            />
                        </div>
                        <div class="unit">
                            <label for="reminder-unit-${a}">${this.t(`unit`)}</label>
                            <alps-select id="reminder-unit-${a}" class="reminder-unit" label=${this.t(`unit`)}
                                .options=${r} .value=${t.unit} ?disabled=${e}
                                @change=${e=>this.edit(a,{unit:e.currentTarget.value})}
                            ></alps-select>
                        </div>
                        <div class="when">
                            <label for="reminder-when-${a}">${this.t(`relationship`)}</label>
                            <alps-select id="reminder-when-${a}" class="reminder-when" label=${this.t(`relationship`)}
                                .options=${i} .value=${t.when} ?disabled=${e}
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
                    .options=${[{value:``,label:this.t(`add`),disabled:!0},...a,{value:`custom`,label:this.t(`custom`)}]}
                    @change=${this.add}
                ></alps-select>
            </fieldset>
        `}};u([r({attribute:!1})],B.prototype,`reminders`,void 0),u([r({attribute:!1})],B.prototype,`i18nStore`,void 0),u([r({type:Boolean})],B.prototype,`otherReminders`,void 0),u([r({type:Boolean})],B.prototype,`taskMode`,void 0),u([r({type:Boolean})],B.prototype,`canAdd`,void 0),u([r({type:Boolean})],B.prototype,`disabled`,void 0),B=u([i(`calendar-reminder-editor`)],B);var V=[`DAILY`,`WEEKLY`,`MONTHLY`,`YEARLY`];function H(e){return e?V.find(t=>e===`FREQ=${t}`)??`CUSTOM`:``}var U=e=>String(e).padStart(2,`0`),W=class extends t{constructor(...e){super(...e),this.open=!1,this.lists=[],this.defaultList=``,this.scheduling=`email`,this.title=``,this.description=``,this.dueDate=``,this.dueTime=``,this.allDay=!0,this.status=`needs-action`,this.priority=0,this.percent=0,this.repeat=``,this.calendarPath=``,this.saving=!1,this.attendees=[],this.askNotify=!1,this.reminders=[],this.remindersChanged=!1,this.originalRRule=``,this.openedDue={date:``,time:``,allDay:!0}}static{this.styles=[l,g,e`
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
                gap: 8px;
                width: 100%;
            }
            .actions .delete {
                margin-inline-end: auto;
            }
        `]}willUpdate(e){e.has(`open`)&&this.open?this.reset():this.open&&!this.task&&e.has(`lists`)&&!this.canSaveToList&&(this.calendarPath=this.newTaskList())}newTaskList(){let e=_(this.lists);return(e.find(e=>e.path===this.defaultList)??e[0])?.path??``}get readOnly(){let e=this.task;return!!e&&(e.readOnly===!0||this.lists.some(t=>t.path===e.calendarPath&&t.readOnly))}get canSaveToList(){return this.task?!this.readOnly:this.lists.some(e=>e.path===this.calendarPath&&!e.readOnly)}reset(){let e=this.task;this.title=e?.title??``,this.description=e?.description??``,this.status=e?.status??`needs-action`,this.priority=e?.priority??0,this.percent=e?.percentComplete??0,this.calendarPath=e?.calendarPath||this.newTaskList(),this.originalRRule=e?.rrule??``,this.repeat=H(this.originalRRule),this.dueDate=``,this.dueTime=``,this.allDay=!e?.due||e.allDay;let t=e?S(e):null;t&&(this.dueDate=`${t.getFullYear()}-${U(t.getMonth()+1)}-${U(t.getDate())}`,this.allDay||(this.dueTime=`${U(t.getHours())}:${U(t.getMinutes())}`)),this.openedDue={date:this.dueDate,time:this.dueTime,allDay:this.allDay},this.attendees=(e?.attendees??[]).map(C),this.askNotify=!1,this.reminders=e?.reminders??[],this.remindersChanged=!1}get remindersNeedDue(){return!!this.task?.otherDueReminders||this.reminders.length>0&&(!!this.openedDue.date||this.remindersChanged)}get assignedToUser(){return this.task?.role===`attendee`}input(){let e=``,t=this.dueDate===this.openedDue.date&&this.dueTime===this.openedDue.time&&this.allDay===this.openedDue.allDay;this.task&&t?e=this.task.due??``:this.dueDate&&(e=this.allDay?`${this.dueDate}T00:00:00Z`:new Date(`${this.dueDate}T${this.dueTime||`09:00`}`).toISOString());let n=e?this.repeat===`CUSTOM`?this.originalRRule:this.repeat?`FREQ=${this.repeat}`:``:``;return{title:this.title.trim(),description:this.description,due:e,allDay:this.allDay,status:this.status,percentComplete:this.status===`completed`?100:this.percent,priority:this.priority,rrule:n,calendarPath:this.calendarPath,etag:this.task?.etag,reminders:this.remindersChanged?this.reminders:void 0}}setStatus(e){this.status===`completed`&&e!==`completed`&&this.percent>=100&&(this.percent=0),this.status=e}close(){this.open=!1,this.dispatchEvent(new CustomEvent(`close`))}requestDelete(){this.readOnly||this.dispatchEvent(new CustomEvent(`delete`,{detail:{task:this.task}}))}async handleSave(){if(this.shadowRoot?.querySelector(`alps-address-input.assignees`)?.commitPending(),this.saving||!this.title.trim()||!this.calendarPath||!this.canSaveToList)return;if(this.remindersNeedDue&&!this.dueDate){this.shadowRoot?.querySelector(`#task-due`)?.reportValidity();return}let e=this.shadowRoot?.querySelector(`calendar-reminder-editor`);(!e||e.reportValidity())&&(this.task?.role===`organizer`&&b(this.task,this.scheduling)?this.askNotify=!0:await this.save())}async save(e){if(this.askNotify=!1,this.canSaveToList){this.saving=!0;try{let t=!this.task,n={...this.input(),attendees:this.assignedToUser?void 0:this.attendees.map(x).filter(e=>e!==null),notify:e,lang:this.i18nStore?.getLanguage?.()},r=this.task?await y.updateTask(this.task.path,n):await y.createTask(n);r?.sendFailed&&window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(`invitations.notTold`),type:`error`,duration:8e3}})),this.open=!1,this.dispatchEvent(new CustomEvent(`saved`,{detail:{task:r,created:t}}))}catch(e){let t=p(e),n=t||d(e);t||console.error(`Failed to save task`,e),n&&this.dispatchEvent(new CustomEvent(`conflict`));let r=t?`tasks.deletedElsewhere`:n?`tasks.saveConflict`:`tasks.saveFailed`;window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(r),type:`error`,duration:8e3}}))}finally{this.saving=!1}}}priorityOptions(){let e=e=>this.i18nStore?.t(e)??e,t=[{value:`0`,label:e(`tasks.priorities.none`)},{value:`1`,label:e(`tasks.priorities.high`)},{value:`5`,label:e(`tasks.priorities.medium`)},{value:`9`,label:e(`tasks.priorities.low`)}];if(!t.some(e=>e.value===String(this.priority))){let n=this.priority<=4?`tasks.priorities.high`:this.priority===5?`tasks.priorities.medium`:`tasks.priorities.low`;t.push({value:String(this.priority),label:e(n)})}return t}render(){if(!this.open)return n``;let e=e=>this.i18nStore?.t(e)??e,t=!!this.dueDate,r=this.task,i=this.readOnly,a=_(this.lists);return n`
            <ui-modal
                heading=${e(i?`calendar.readOnly`:r?`tasks.editTask`:`tasks.newTask`)}
                width="460px"
                ?dismissible=${!this.saving}
                @cancel=${this.close}
            >
                <div class="form-group">
                    <!-- Each label names its field: a bare one was tied to nothing. -->
                    <label for="task-title">${e(`tasks.titleField`)}</label>
                    <alps-input
                        id="task-title"
                        label=${e(`tasks.titleField`)}
                        class="title-input"
                        ?disabled=${i}
                        .value=${this.title}
                        placeholder=${e(`tasks.titlePlaceholder`)}
                        @input=${e=>{this.title=e.target.value}}
                    ></alps-input>
                </div>

                ${!r&&a.length>1?n`
                    <div class="form-group">
                        <label for="task-list">${e(`tasks.list`)}</label>
                        <alps-select
                            id="task-list"
                            class="list-select"
                            label=${e(`tasks.list`)}
                            .value=${this.calendarPath}
                            .options=${a.map(e=>({value:e.path,label:e.name}))}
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
                            ?disabled=${i}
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
                                ?disabled=${i}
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
                            ?disabled=${i}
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
                                ?disabled=${i}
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
                            ?disabled=${i}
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
                                ?disabled=${i||this.status===`completed`}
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
                                ?disabled=${i}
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
                        ?readonly=${i}
                        .value=${this.description}
                        placeholder=${e(`tasks.addNotes`)}
                        @input=${e=>{this.description=e.target.value}}
                    ></textarea>
                </div>

                <calendar-reminder-editor .taskMode=${!0}
                    .i18nStore=${this.i18nStore}
                    .canAdd=${t}
                    ?disabled=${i}
                    .reminders=${this.reminders}
                    .otherReminders=${r?.otherReminders??!1}
                    @reminders-changed=${e=>{this.reminders=e.detail,this.remindersChanged=!0}}
                ></calendar-reminder-editor>

                ${this.assignedToUser?n`
                    <div class="assigned">
                        <div><span class="label">${e(`tasks.assignedBy`)}</span> ${r?.organizer?h(r.organizer.name,r.organizer.email):``}</div>
                    </div>
                `:n`
                    <div class="form-group">
                        <label for="task-assignees">${e(`tasks.assignTo`)}</label>
                        <alps-address-input
                            id="task-assignees"
                            class="assignees"
                            ?disabled=${i}
                            label=${e(`tasks.assignTo`)}
                            .addresses=${this.attendees}
                            @addresses-changed=${e=>{this.attendees=e.detail.addresses}}
                        ></alps-address-input>
                    </div>
                    ${r?.role===`organizer`&&r.attendees?.length?n`
                        <div class="assigned answers">
                            ${r.attendees.map(t=>n`<div>${m(this.i18nStore,`tasks.assigneeAnswer`,{name:h(t.name,t.email),status:e(`invitations.statuses.${v(t.status)}`)})}</div>`)}
                        </div>
                    `:``}
                `}

                <div slot="actions" class="actions">
                    ${r&&!i?n`
                        <alps-button class="delete" variant="danger" ?disabled=${this.saving} @click=${this.requestDelete}>
                            ${e(`tasks.delete`)}
                        </alps-button>
                    `:``}
                    <alps-button variant="text" ?disabled=${this.saving} @click=${this.close}>${e(i?`general.close`:`general.cancel`)}</alps-button>
                    ${i?``:n`<alps-button
                        class="save"
                        variant="primary"
                        ?disabled=${this.saving||!this.title.trim()||!this.calendarPath||!this.canSaveToList}
                        ?spinning=${this.saving}
                        @click=${this.handleSave}
                    >${e(`general.save`)}</alps-button>`}
                </div>
            </ui-modal>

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
        `}};u([a({context:c})],W.prototype,`i18nStore`,void 0),u([r({type:Boolean})],W.prototype,`open`,void 0),u([r({attribute:!1})],W.prototype,`task`,void 0),u([r({type:Array})],W.prototype,`lists`,void 0),u([r({type:String})],W.prototype,`defaultList`,void 0),u([r({type:String})],W.prototype,`scheduling`,void 0),u([o()],W.prototype,`title`,void 0),u([o()],W.prototype,`description`,void 0),u([o()],W.prototype,`dueDate`,void 0),u([o()],W.prototype,`dueTime`,void 0),u([o()],W.prototype,`allDay`,void 0),u([o()],W.prototype,`status`,void 0),u([o()],W.prototype,`priority`,void 0),u([o()],W.prototype,`percent`,void 0),u([o()],W.prototype,`repeat`,void 0),u([o()],W.prototype,`calendarPath`,void 0),u([o()],W.prototype,`saving`,void 0),u([o()],W.prototype,`attendees`,void 0),u([o()],W.prototype,`askNotify`,void 0),u([o()],W.prototype,`reminders`,void 0),W=u([i(`task-modal`)],W);export{M as n,z as t};