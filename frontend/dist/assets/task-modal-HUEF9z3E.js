import{S as e,_ as t,b as n,d as r,f as i,p as a,u as o}from"./lit-C1JpwTAY.js";import{a as s,n as c,t as l}from"./alps-button-B-Mhda3w.js";import{c as u,o as d}from"./fetch-utils-B1p1nsKt.js";import{t as f}from"./ui-confirm-CFxhoSX-.js";import"./alps-input-DEMaRtch.js";import{Ft as p,Ot as m,Vt as h,_t as g,ot as _,wt as v,yt as y}from"./index-D0e_89Gi.js";import"./alps-address-input-BwLArily.js";import"./alps-icon-btn-D-k81BvM.js";import{_ as b,x}from"./settings-store-BKNM1smm.js";var S=[{amount:0,unit:`minute`,when:`before-start`},{amount:5,unit:`minute`,when:`before-start`},{amount:15,unit:`minute`,when:`before-start`},{amount:30,unit:`minute`,when:`before-start`},{amount:1,unit:`hour`,when:`before-start`},{amount:1,unit:`day`,when:`before-start`}],C={amount:10,unit:`minute`,when:`before-start`},w=[`before-start`,`after-start`,`before-end`,`after-end`],T={minute:60,hour:3600,day:86400,week:604800},E=9223372036,D=class extends t{constructor(...e){super(...e),this.reminders=[],this.otherReminders=!1,this.taskMode=!1,this.canAdd=!0,this.disabled=!1}static{this.styles=e`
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
    `}t(e,t){return this.i18nStore?.t(`calendar.reminders.${e}`,t)??`calendar.reminders.${e}`}reportValidity(){return[...this.shadowRoot?.querySelectorAll(`input`)??[]].every(e=>e.reportValidity())}change(e){this.dispatchEvent(new CustomEvent(`reminders-changed`,{detail:e}))}edit(e,t){this.change(this.reminders.map((n,r)=>r===e?{...n,...t}:n))}add(e){let t=e.currentTarget,n=t.value===`custom`?C:S.find(({amount:e,unit:n})=>`${e}-${n}`===t.value);n&&!this.disabled&&this.canAdd&&this.change([...this.reminders,{...n,when:this.taskMode?`before-end`:n.when}]),t.value=``}render(){let e=this.disabled||!this.canAdd,t=this.i18nStore?.getIntlLanguage?.(),r=Object.keys(T).map(e=>({value:e,label:this.t(`units.${e}`)})),i=(this.taskMode?w.slice(2):w).map(e=>({value:e,label:this.t(this.taskMode?e===`before-end`?`beforeDue`:`afterDue`:`when.${e}`)})),a=S.map(({amount:e,unit:n})=>({value:`${e}-${n}`,label:e===0?this.t(this.taskMode?`atDue`:`atStart`):this.t(this.taskMode?`presetBeforeDue`:`presetBeforeStart`,{duration:new Intl.NumberFormat(t,{style:`unit`,unit:n,unitDisplay:`long`}).format(e)})}));return n`
            <fieldset>
                <legend>${this.t(`title`)}</legend>
                ${this.reminders.map((t,a)=>n`
                    <div class="reminder-row">
                        <div class="quantity">
                            <label for="reminder-amount-${a}">${this.t(`amount`)}</label>
                            <input id="reminder-amount-${a}" type="number" dir="ltr" min="0" step="1" required
                                ?disabled=${e}
                                max=${Math.floor(E/T[t.unit])}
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
        `}};l([r({attribute:!1})],D.prototype,`reminders`,void 0),l([r({attribute:!1})],D.prototype,`i18nStore`,void 0),l([r({type:Boolean})],D.prototype,`otherReminders`,void 0),l([r({type:Boolean})],D.prototype,`taskMode`,void 0),l([r({type:Boolean})],D.prototype,`canAdd`,void 0),l([r({type:Boolean})],D.prototype,`disabled`,void 0),D=l([i(`calendar-reminder-editor`)],D);var O=[`DAILY`,`WEEKLY`,`MONTHLY`,`YEARLY`];function k(e){return e?O.find(t=>e===`FREQ=${t}`)??`CUSTOM`:``}var A=e=>String(e).padStart(2,`0`),j=class extends t{constructor(...e){super(...e),this.open=!1,this.lists=[],this.defaultList=``,this.scheduling=`email`,this.title=``,this.description=``,this.dueDate=``,this.dueTime=``,this.allDay=!0,this.status=`needs-action`,this.priority=0,this.percent=0,this.repeat=``,this.calendarPath=``,this.saving=!1,this.attendees=[],this.askNotify=!1,this.reminders=[],this.remindersChanged=!1,this.originalRRule=``,this.openedDue={date:``,time:``,allDay:!0}}static{this.styles=[c,f,e`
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
        `]}willUpdate(e){e.has(`open`)&&this.open?this.reset():this.open&&!this.task&&e.has(`lists`)&&!this.canSaveToList&&(this.calendarPath=this.newTaskList())}newTaskList(){let e=v(this.lists);return(e.find(e=>e.path===this.defaultList)??e[0])?.path??``}get readOnly(){let e=this.task;return!!e&&(e.readOnly===!0||this.lists.some(t=>t.path===e.calendarPath&&t.readOnly))}get canSaveToList(){return this.task?!this.readOnly:this.lists.some(e=>e.path===this.calendarPath&&!e.readOnly)}reset(){let e=this.task;this.title=e?.title??``,this.description=e?.description??``,this.status=e?.status??`needs-action`,this.priority=e?.priority??0,this.percent=e?.percentComplete??0,this.calendarPath=e?.calendarPath||this.newTaskList(),this.originalRRule=e?.rrule??``,this.repeat=k(this.originalRRule),this.dueDate=``,this.dueTime=``,this.allDay=!e?.due||e.allDay;let t=e?m(e):null;t&&(this.dueDate=`${t.getFullYear()}-${A(t.getMonth()+1)}-${A(t.getDate())}`,this.allDay||(this.dueTime=`${A(t.getHours())}:${A(t.getMinutes())}`)),this.openedDue={date:this.dueDate,time:this.dueTime,allDay:this.allDay},this.attendees=(e?.attendees??[]).map(_),this.askNotify=!1,this.reminders=e?.reminders??[],this.remindersChanged=!1}get remindersNeedDue(){return!!this.task?.otherDueReminders||this.reminders.length>0&&(!!this.openedDue.date||this.remindersChanged)}get assignedToUser(){return this.task?.role===`attendee`}input(){let e=``,t=this.dueDate===this.openedDue.date&&this.dueTime===this.openedDue.time&&this.allDay===this.openedDue.allDay;this.task&&t?e=this.task.due??``:this.dueDate&&(e=this.allDay?`${this.dueDate}T00:00:00Z`:new Date(`${this.dueDate}T${this.dueTime||`09:00`}`).toISOString());let n=e?this.repeat===`CUSTOM`?this.originalRRule:this.repeat?`FREQ=${this.repeat}`:``:``;return{title:this.title.trim(),description:this.description,due:e,allDay:this.allDay,status:this.status,percentComplete:this.status===`completed`?100:this.percent,priority:this.priority,rrule:n,calendarPath:this.calendarPath,etag:this.task?.etag,reminders:this.remindersChanged?this.reminders:void 0}}setStatus(e){this.status===`completed`&&e!==`completed`&&this.percent>=100&&(this.percent=0),this.status=e}close(){this.open=!1,this.dispatchEvent(new CustomEvent(`close`))}requestDelete(){this.readOnly||this.dispatchEvent(new CustomEvent(`delete`,{detail:{task:this.task}}))}async handleSave(){if(this.shadowRoot?.querySelector(`alps-address-input.assignees`)?.commitPending(),this.saving||!this.title.trim()||!this.calendarPath||!this.canSaveToList)return;if(this.remindersNeedDue&&!this.dueDate){this.shadowRoot?.querySelector(`#task-due`)?.reportValidity();return}let e=this.shadowRoot?.querySelector(`calendar-reminder-editor`);(!e||e.reportValidity())&&(this.task?.role===`organizer`&&y(this.task,this.scheduling)?this.askNotify=!0:await this.save())}async save(e){if(this.askNotify=!1,this.canSaveToList){this.saving=!0;try{let t=!this.task,n={...this.input(),attendees:this.assignedToUser?void 0:this.attendees.map(g).filter(e=>e!==null),notify:e,lang:this.i18nStore?.getLanguage?.()},r=this.task?await p.updateTask(this.task.path,n):await p.createTask(n);r?.sendFailed&&window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(`invitations.notTold`),type:`error`,duration:8e3}})),this.open=!1,this.dispatchEvent(new CustomEvent(`saved`,{detail:{task:r,created:t}}))}catch(e){let t=d(e),n=t||u(e);t||console.error(`Failed to save task`,e),n&&this.dispatchEvent(new CustomEvent(`conflict`));let r=t?`tasks.deletedElsewhere`:n?`tasks.saveConflict`:`tasks.saveFailed`;window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(r),type:`error`,duration:8e3}}))}finally{this.saving=!1}}}priorityOptions(){let e=e=>this.i18nStore?.t(e)??e,t=[{value:`0`,label:e(`tasks.priorities.none`)},{value:`1`,label:e(`tasks.priorities.high`)},{value:`5`,label:e(`tasks.priorities.medium`)},{value:`9`,label:e(`tasks.priorities.low`)}];if(!t.some(e=>e.value===String(this.priority))){let n=this.priority<=4?`tasks.priorities.high`:this.priority===5?`tasks.priorities.medium`:`tasks.priorities.low`;t.push({value:String(this.priority),label:e(n)})}return t}render(){if(!this.open)return n``;let e=e=>this.i18nStore?.t(e)??e,t=!!this.dueDate,r=this.task,i=this.readOnly,a=v(this.lists);return n`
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
                        <div><span class="label">${e(`tasks.assignedBy`)}</span> ${r?.organizer?b(r.organizer.name,r.organizer.email):``}</div>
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
                            ${r.attendees.map(t=>n`<div>${x(this.i18nStore,`tasks.assigneeAnswer`,{name:b(t.name,t.email),status:e(`invitations.statuses.${h(t.status)}`)})}</div>`)}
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
        `}};l([a({context:s})],j.prototype,`i18nStore`,void 0),l([r({type:Boolean})],j.prototype,`open`,void 0),l([r({attribute:!1})],j.prototype,`task`,void 0),l([r({type:Array})],j.prototype,`lists`,void 0),l([r({type:String})],j.prototype,`defaultList`,void 0),l([r({type:String})],j.prototype,`scheduling`,void 0),l([o()],j.prototype,`title`,void 0),l([o()],j.prototype,`description`,void 0),l([o()],j.prototype,`dueDate`,void 0),l([o()],j.prototype,`dueTime`,void 0),l([o()],j.prototype,`allDay`,void 0),l([o()],j.prototype,`status`,void 0),l([o()],j.prototype,`priority`,void 0),l([o()],j.prototype,`percent`,void 0),l([o()],j.prototype,`repeat`,void 0),l([o()],j.prototype,`calendarPath`,void 0),l([o()],j.prototype,`saving`,void 0),l([o()],j.prototype,`attendees`,void 0),l([o()],j.prototype,`askNotify`,void 0),l([o()],j.prototype,`reminders`,void 0),j=l([i(`task-modal`)],j);