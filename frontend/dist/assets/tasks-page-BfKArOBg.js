import{At as e,Dt as t,Et as n,Ft as r,Gt as i,It as a,Kt as o,Mt as s,Nt as c,Ot as l,Pt as u,_ as d,b as f,bt as p,c as m,ct as h,ht as g,jt as _,l as v,pt as y,s as b,ut as x,v as S,y as C}from"./index-zm2wyTpb.js";import{S as w,_ as T,b as E,d as D,f as O,p as k,s as A,u as j,v as M}from"./lit-C1JpwTAY.js";import{a as N,n as P,t as F,x as I}from"./alps-button-BPNu0JRY.js";import{_ as L,u as R,x as z}from"./settings-store-VYiiKj6R.js";import"./alps-icon-btn-czE3yOf7.js";import"./ui-confirm-CEbBrEsy.js";import{o as B,s as V}from"./fetch-utils-DLIwPW9X.js";import"./task-modal-BE8oVlU9.js";var H={overdue:`tasks.groups.overdue`,today:`tasks.groups.today`,week:`tasks.groups.week`,undated:`tasks.groups.undated`,later:`tasks.groups.later`,completed:`tasks.groups.completed`},U={high:`tasks.priorities.high`,medium:`tasks.priorities.medium`,low:`tasks.priorities.low`},W={high:`!!!`,medium:`!!`,low:`!`},G=class extends T{constructor(...e){super(...e),this.clock=new o(this),this.tasks=[],this.pendingPaths=new Set,this.settling=new Set,this.searching=!1,this.loading=!1,this.focusedIndex=-1}static{this.styles=w`
        :host {
            display: flex;
            flex-direction: column;
            flex: 1;
            min-height: 0;
        }
        .scroll {
            flex: 1;
            overflow-y: auto;
            padding: 8px 24px 24px;
            outline: none;
        }
        .empty {
            flex: 1;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 48px 16px;
            color: var(--text-muted, #6b7280);
            font-size: 14px;
        }
        .group {
            margin: 16px 0 4px;
            font-size: 12px;
            font-weight: 600;
            letter-spacing: 0.05em;
            text-transform: uppercase;
            color: var(--text-muted, #6b7280);
        }
        .group.overdue {
            color: var(--error, #ef4444);
        }
        .row {
            display: flex;
            align-items: flex-start;
            gap: 12px;
            padding: 10px 8px;
            border-bottom: 1px solid var(--border-color, #e5e7eb);
            border-radius: 6px;
            cursor: pointer;
        }
        .row:hover,
        .row.focused {
            background: var(--bg-tertiary, #f3f4f6);
        }
        /* The keyboard cursor, drawn as the mail list draws its own: an
           outline, which forced colors keep where they repaint the background. */
        .scroll:focus-within .row.focused {
            outline: 2px solid var(--accent-color);
            outline-offset: -2px;
        }
        .check {
            flex-shrink: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            width: 20px;
            height: 20px;
            margin-top: 1px;
            padding: 0;
            border: 2px solid var(--text-muted, #9ca3af);
            border-radius: 50%;
            background: transparent;
            color: #fff;
            cursor: pointer;
        }
        .check:hover {
            border-color: var(--accent-color, #2563eb);
        }
        .check:disabled {
            opacity: 0.5;
            cursor: progress;
        }
        .row.done .check {
            background: var(--accent-fill, #2563eb);
            border-color: var(--accent-fill, #2563eb);
        }
        .check svg {
            width: 12px;
            height: 12px;
            fill: currentColor;
        }
        .body {
            flex: 1;
            min-width: 0;
        }
        .title {
            font-size: 14px;
            color: var(--text-primary, #111827);
            overflow-wrap: anywhere;
        }
        .row.done .title,
        .row.cancelled .title {
            text-decoration: line-through;
            color: var(--text-muted, #6b7280);
        }
        .meta {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: 8px;
            margin-top: 2px;
            font-size: 12px;
            color: var(--text-secondary, #4b5563);
        }
        /* Which list a task is in: its colour is the only mark of it in the
           row. Drawn by its background alone, which forced colors repaint as
           the page: kept. */
        .dot {
            width: 8px;
            height: 8px;
            border-radius: 50%;
            forced-color-adjust: none;
        }
        .due.overdue {
            color: var(--error, #ef4444);
            font-weight: 500;
        }
        .repeats svg {
            display: block;
            width: 12px;
            height: 12px;
            fill: currentColor;
        }
        .priority {
            font-weight: 700;
            letter-spacing: -1px;
        }
        .priority.high {
            color: var(--error, #ef4444);
        }
        .priority.medium {
            color: #d97706;
        }
        .priority.low {
            color: var(--text-muted, #6b7280);
        }
        .chip {
            padding: 0 6px;
            border-radius: 4px;
            background: var(--bg-tertiary, #f3f4f6);
        }
        @media (max-width: 768px) {
            .scroll {
                padding: 4px 12px 16px;
            }
        }
    `}groups(){let e=this.now??new Date,r=new Map;for(let t of this.tasks){let n=this.settling.has(t.path)?_({...t,status:`needs-action`},e):_(t,e),i=r.get(n);i?i.push(t):r.set(n,[t])}for(let[e,n]of r)n.sort(e===`completed`?t:l);return n.filter(e=>r.has(e)).map(e=>[e,r.get(e)])}toggle(e){e.readOnly||this.pendingPaths.has(e.path)||this.dispatchEvent(new CustomEvent(`toggle-complete`,{detail:{task:e,done:e.status!==`completed`}}))}open(e){this.dispatchEvent(new CustomEvent(`open-task`,{detail:{task:e}}))}handleFocus(){let e=this.groups().reduce((e,[,t])=>e+t.length,0);e&&(this.focusedIndex=Math.min(Math.max(this.focusedIndex,0),e-1))}handleKeyDown(e){if(e.target!==e.currentTarget)return;let t=this.groups().flatMap(([,e])=>e);if(t.length===0)return;let n=Math.min(this.focusedIndex,t.length-1);switch(e.key){case`ArrowDown`:this.focusedIndex=Math.min(t.length-1,n+1);break;case`ArrowUp`:this.focusedIndex=Math.max(0,n-1);break;case`Home`:this.focusedIndex=0;break;case`End`:this.focusedIndex=t.length-1;break;case`Enter`:if(n<0)return;e.preventDefault(),this.open(t[n]);return;case` `:if(n<0)return;e.preventDefault(),this.toggle(t[n]);return;default:return}e.preventDefault(),this.updateComplete.then(()=>{this.renderRoot.querySelector(`.row.focused`)?.scrollIntoView?.({block:`nearest`})})}renderRow(t,n,r){let i=e=>this.i18nStore?.t(e)??e,a=t.status===`completed`,o=t.status===`cancelled`,s=u(t.priority),c=this.now??new Date;return E`
            <div
                class="row ${a?`done`:``} ${o?`cancelled`:``} ${this.focusedIndex===n?`focused`:``}"
                @click=${()=>{this.focusedIndex=n,this.open(t)}}
            >
                <button
                    class="check"
                    role="checkbox"
                    aria-checked=${a?`true`:`false`}
                    aria-label=${i(a?`tasks.markNotDone`:`tasks.markDone`)}
                    ?disabled=${t.readOnly||this.pendingPaths.has(t.path)}
                    @click=${e=>{e.stopPropagation(),this.toggle(t)}}
                >
                    ${a?I(`check`):``}
                </button>
                <div class="body">
                    <div class="title"><bdi>${t.title||i(`tasks.untitled`)}</bdi></div>
                    <div class="meta">
                        ${t.color?E`<span class="dot" style="background: ${t.color}"></span>`:``}
                        ${o?E`<span class="chip">${i(`tasks.statuses.cancelled`)}</span>`:``}
                        ${t.due?E`<span class="due ${r===`overdue`?`overdue`:``}">${e(t,c,i(`tasks.today`),this.i18nStore?.getIntlLanguage?.(),this.clock.hour12?`12`:`24`)}</span>`:``}
                        ${t.rrule?E`<span class="repeats" role="img" aria-label=${i(`tasks.repeats`)} title=${i(`tasks.repeats`)}>${I(`arrowsClockwise`)}</span>`:``}
                        ${t.role===`attendee`&&t.organizer?E`<span class="assigned">${i(`tasks.assignedBy`)} ${L(t.organizer.name,t.organizer.email)}</span>`:t.role===`organizer`&&t.attendees?.length?E`<span class="assigned">${i(`tasks.assignedTo`)} ${t.attendees.map((e,t)=>E`${t?`, `:``}${L(e.name,e.email)}`)}</span>`:``}
                        ${s?E`<span class="priority ${s}" role="img" aria-label=${i(U[s])} title=${i(U[s])}>${W[s]}</span>`:``}
                    </div>
                </div>
            </div>
        `}render(){if(this.loading&&this.tasks.length===0)return E`<div class="empty"><alps-loader></alps-loader></div>`;let e=this.groups();if(e.length===0)return E`<div class="empty">${this.i18nStore?.t(this.searching?`tasks.noResults`:`tasks.noTasks`)}</div>`;let t=-1;return E`
            <div class="scroll" tabindex="0" @focus=${this.handleFocus} @keydown=${this.handleKeyDown}>
                ${e.map(([e,n])=>E`
                        <div class="group ${e}">${this.i18nStore?.t(H[e])}</div>
                        ${A(n,e=>e.path,n=>this.renderRow(n,++t,e))}
                    `)}
            </div>
        `}};F([k({context:N})],G.prototype,`i18nStore`,void 0),F([D({type:Array})],G.prototype,`tasks`,void 0),F([D({attribute:!1})],G.prototype,`pendingPaths`,void 0),F([D({attribute:!1})],G.prototype,`settling`,void 0),F([D({type:Boolean})],G.prototype,`searching`,void 0),F([D({type:Boolean})],G.prototype,`loading`,void 0),F([D({attribute:!1})],G.prototype,`now`,void 0),F([j()],G.prototype,`focusedIndex`,void 0),G=F([O(`tasks-list`)],G);var K=250,q=500,J=120,Y=[{id:`all`,icon:`listBullets`,label:`tasks.allTasks`},{id:`today`,icon:`calendarBlank`,label:`tasks.today`},{id:`upcoming`,icon:`calendar`,label:`tasks.upcoming`},{id:`undated`,icon:`tray`,label:`tasks.undated`},{id:`completed`,icon:`checkCircle`,label:`tasks.completed`}],X=class extends T{constructor(...e){super(...e),this.tasks=[],this.lists=[],this.selectedList=`all`,this.selectedCalendar=``,this.searchQuery=``,this.loading=!0,this.loadedScope=``,this.pendingPaths=new Set,this.settling=new Set,this.modalOpen=!1,this.taskToDelete=null,this.scheduling=`email`,this.isSpinning=!1,this.listPromptOpen=!1,this.listPromptBusy=!1,this.listPromptErrors={},this.listToRename=null,this.listToDelete=null,this.sidebarWidth=K,this.sidebarCollapsed=!1,this.isSidebarDragging=!1,this.isMobile=window.innerWidth<=768,this.mobileSidebarOpen=!1,this.syncTimer=null,this.colorOf=h([]),this.readEpoch=0,this.mutationEpoch=0,this.handleSettingsChange=()=>{if(!this.settingsStore)return;let e=this.settingsStore.getState();this.sidebarCollapsed=e.sidebarCollapsed,this.syncTimer&&=(clearInterval(this.syncTimer),null),e.checkMailInterval&&e.checkMailInterval>0&&(this.syncTimer=setInterval(()=>void this.fetchTasks(),e.checkMailInterval*60*1e3))},this.handleResize=()=>{this.isMobile=window.innerWidth<=768},this.handleHashChange=()=>{this.parseHash()&&this.fetchTasks()},this.notConfigured=!1}static{this.styles=[P,C,d,f,w`
            :host {
                display: flex;
                flex-direction: column;
                width: 100%;
                height: 100%;
            }
            .app-container.collapsed .main-content {
                position: relative;
                z-index: 25;
                border-inline-start: 1px solid var(--border-color, #e5e7eb);
                box-shadow: rgba(95, 95, 95, 0.1) calc(-4px * var(--ui-inline-direction, 1)) 0 4px -2px;
            }
            .layout {
                display: flex;
                width: 100%;
                height: 100%;
                overflow: hidden;
                background-color: var(--bg-primary, #ffffff);
            }
            .sidebar-content {
                flex: 1;
                display: flex;
                flex-direction: column;
                overflow: hidden;
            }
            .sidebar-scroll-content {
                display: flex;
                flex-direction: column;
                gap: 24px;
                height: 100%;
                padding: 16px;
                box-sizing: border-box;
                overflow-y: auto;
            }
            .nav-item {
                display: flex;
                align-items: center;
                gap: 10px;
                width: 100%;
                height: 36px;
                margin-bottom: 2px;
                padding: 0 8px;
                box-sizing: border-box;
                border: none;
                border-radius: 6px;
                background: transparent;
                color: var(--text-primary, #111827);
                font-family: inherit;
                font-size: 14px;
                text-align: start;
                cursor: pointer;
                user-select: none;
            }
            .nav-item:hover {
                background: var(--bg-tertiary, #f3f4f6);
            }
            .nav-item.active {
                background: var(--bg-tertiary, #f3f4f6);
                font-weight: 600;
            }
            .nav-item svg {
                flex-shrink: 0;
                width: 18px;
                height: 18px;
                fill: currentColor;
                color: var(--text-secondary, #4b5563);
            }
            .nav-item .label {
                flex: 1;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
            }
            .nav-item .count {
                font-size: 12px;
                color: var(--text-muted, #6b7280);
            }
            .task-list .list-delegation {
                display: block;
                overflow: hidden;
                text-overflow: ellipsis;
                font-size: 12px;
                color: var(--text-secondary, #4b5563);
            }
            .task-list-row {
                display: flex;
                align-items: center;
                border-radius: 6px;
                margin-block-end: 2px;
            }
            .task-list-row:has(.active) {
                background: var(--bg-tertiary, #f3f4f6);
            }
            .task-list-row .task-list {
                flex: 1;
                min-inline-size: 0;
                margin-block-end: 0;
            }
            .task-list-row .delete-list,
            .task-list-row .delete-list svg {
                color: var(--error, #ef4444);
            }
            /* A list's colour, the one its tasks' dots wear. Drawn by its
               background alone, which forced colors repaint as the page:
               kept. */
            .list-dot {
                flex-shrink: 0;
                width: 10px;
                height: 10px;
                margin: 0 4px;
                border-radius: 50%;
                forced-color-adjust: none;
            }
            .main-content {
                flex: 1;
                display: flex;
                flex-direction: column;
                overflow: hidden;
                background-color: var(--bg-primary, #ffffff);
            }
            .toolbar {
                display: flex;
                flex-shrink: 0;
                align-items: center;
                justify-content: space-between;
                gap: 12px;
                height: 57px;
                padding: 0 24px;
                box-sizing: border-box;
                border-bottom: 1px solid var(--border-color, #e5e7eb);
            }
            .toolbar h2 {
                margin: 0;
                overflow: hidden;
                font-size: 24px;
                font-weight: 600;
                text-overflow: ellipsis;
                white-space: nowrap;
            }
            .toolbar .sub-title {
                font-weight: 300;
                color: var(--text-secondary, #4b5563);
            }
            @media (max-width: 768px) {
                .toolbar {
                    padding: 0 12px;
                }
                .toolbar h2 {
                    font-size: 18px;
                }
            }
        `]}connectedCallback(){super.connectedCallback(),window.addEventListener(`resize`,this.handleResize),window.addEventListener(`hashchange`,this.handleHashChange),this.settingsStore&&(this.settingsStore.addEventListener(`change`,this.handleSettingsChange),this.handleSettingsChange()),this.parseHash(b()??``),this.fetchTasks()}disconnectedCallback(){super.disconnectedCallback(),window.removeEventListener(`resize`,this.handleResize),window.removeEventListener(`hashchange`,this.handleHashChange),this.settingsStore?.removeEventListener(`change`,this.handleSettingsChange),this.syncTimer&&=(clearInterval(this.syncTimer),null)}get wantedScope(){return this.searchQuery?`all`:r(this.selectedList)}parseHash(e=window.location.hash){if(!e.startsWith(`#/tasks`))return!1;let[t,n=``]=e.slice(1).split(`?`),r=t.split(`/`)[2]??``,i=new URLSearchParams(n),a=i.get(`list`)??``,o=i.get(`q`)??``,s=r;return Y.some(e=>e.id===r)||(s=`all`,v(window.location.hash)||history.replaceState(history.state,``,this.hashFor(s,a,o))),(s!==this.selectedList||a!==this.selectedCalendar||o!==this.searchQuery)&&(this.settling=new Set),this.selectedList=s,this.selectedCalendar=a,this.searchQuery=o,this.wantedScope!==this.loadedScope}hashFor(e,t,n){let r=new URLSearchParams;t&&r.set(`list`,t),n&&r.set(`q`,n);let i=r.toString();return`#/tasks/${e}${i?`?${i}`:``}`}navigate(e,t=this.selectedCalendar,n=this.searchQuery){let r=this.hashFor(e,t,n);m(r)?this.parseHash(r)&&this.fetchTasks():window.location.hash!==r&&(window.location.hash=r)}async fetchTasks(){let e=++this.readEpoch;this.notConfigured=!1;let t=this.mutationEpoch,n=this.wantedScope;this.loading=!0,this.isSpinning=!0;try{let r=await a.fetchTasks(n===`all`?void 0:n);if(e!==this.readEpoch)return;if(t!==this.mutationEpoch){this.fetchTasks();return}this.colorOf=h(r.calendars),this.lists=r.calendars.map(e=>({...e,color:this.colorOf(e.path)})),this.tasks=r.tasks.map(e=>({...e,color:this.colorOf(e.calendarPath)})),this.loadedScope=n,this.scheduling=r.scheduling===`server`?`server`:`email`,this.settling=new Set,r.failedCalendars>0&&this.toast(`tasks.someListsFailed`,void 0,`error`)}catch(t){if(e!==this.readEpoch)return;if(i(t)){this.notConfigured=!0,this.tasks=[],this.lists=[];return}console.error(`Failed to load tasks`,t),this.failed(`tasks.loadFailed`,t)}finally{e===this.readEpoch&&(this.loading=!1)}}shows(e,t=new Date){if(this.selectedCalendar&&e.calendarPath!==this.selectedCalendar)return!1;let n=this.searchQuery.trim().toLowerCase();return n?e.title.toLowerCase().includes(n)||(e.description??``).toLowerCase().includes(n):s(e,this.selectedList,t)}get visibleTasks(){let e=new Date;return this.tasks.filter(t=>this.shows(t,e)||this.settling.has(t.path))}countFor(e){if(this.loadedScope!==`all`&&this.loadedScope!==r(e))return null;let t=new Date;return this.tasks.filter(n=>(!this.selectedCalendar||n.calendarPath===this.selectedCalendar)&&s(n,e,t)).length}replaceTask(e,t){this.mutationEpoch++;let n={...t,color:this.colorOf(t.calendarPath)};this.tasks=this.tasks.map(t=>t.path===e?n:t)}async handleToggleComplete(e,t){if(!(e.readOnly||this.pendingPaths.has(e.path))){this.pendingPaths=new Set(this.pendingPaths).add(e.path),this.settling=new Set(this.settling).add(e.path),this.replaceTask(e.path,{...e,status:t?`completed`:`needs-action`});try{let n=await a.completeTask(e.path,t,this.i18nStore?.getLanguage?.());this.replaceTask(e.path,n),n.sendFailed&&this.toast(`invitations.notTold`,void 0,`error`),t&&!c(n)&&this.toast(`tasks.movedToNext`,{date:this.formatDue(n)})}catch(t){this.replaceTask(e.path,e),B(t)?(this.failed(`tasks.deletedElsewhere`,t),this.fetchTasks()):(console.error(`Failed to update task`,t),this.failed(`tasks.completeFailed`,t))}finally{let t=new Set(this.pendingPaths);t.delete(e.path),this.pendingPaths=t}}}handleSaved(e){let{task:t,created:n}=e.detail;this.closeModal(),this.mutationEpoch++;let r={...t,color:this.colorOf(t.calendarPath)};if(this.tasks=n?[r,...this.tasks]:this.tasks.map(e=>e.path===r.path?r:e),!this.shows(r)){if(n){let e=this.selectedCalendar===r.calendarPath?this.selectedCalendar:``;this.navigate(c(r)?`completed`:`all`,e,``)}else this.settling=new Set(this.settling).add(r.path)}}async confirmDelete(e=!0){let t=this.taskToDelete;if(t&&!t.readOnly){this.taskToDelete=null;try{(await a.deleteTask(t.path,{notify:e,lang:this.i18nStore?.getLanguage?.()}))?.sendFailed&&this.toast(`invitations.notTold`,void 0,`error`),this.mutationEpoch++,this.tasks=this.tasks.filter(e=>e.path!==t.path)}catch(e){console.error(`Failed to delete task`,e),this.failed(`tasks.deleteFailed`,e)}}}openListPrompt(e=null){this.listToRename=e,this.listPromptErrors={},this.listPromptOpen=!0}async handleListPromptSubmit(e){let t=String(e.detail?.name??``).trim(),n=this.listToRename;if(!t||t===n?.name)this.listPromptOpen=!1;else{this.listPromptBusy=!0;try{n?(await x.renameCalendar(n.path,t),this.mutationEpoch++,this.lists=this.lists.map(e=>e.path===n.path?{...e,name:t}:e)):await x.createCalendar(t,[`VTODO`]),this.listPromptOpen=!1,await this.fetchTasks()}catch(e){if(!V(e)){let e=n?`tasks.renameListFailed`:`tasks.createListFailed`;this.listPromptErrors={name:this.i18nStore?.t(e)??e}}}finally{this.listPromptBusy=!1}}}closeListMenu(e){e.currentTarget.closest(`alps-popup`)?.close()}async confirmDeleteList(){let e=this.listToDelete;if(!e)return;this.listToDelete=null;let t=this.username;try{if(await x.deleteCalendar(e.path),this.username!==t||(this.mutationEpoch++,this.lists=this.lists.filter(t=>t.path!==e.path),this.tasks=this.tasks.filter(t=>t.calendarPath!==e.path),!this.isConnected))return;if(this.selectedCalendar===e.path&&b()?.startsWith(`#/tasks`)){let e=this.hashFor(this.selectedList,``,this.searchQuery);m(e)||history.replaceState(history.state,``,e),this.parseHash(e)}await this.fetchTasks()}catch(e){this.failed(`tasks.deleteListFailed`,e)}}get canCreateTask(){return this.lists.some(e=>!e.readOnly)}openCreate(){this.canCreateTask&&(this.editingTask=void 0,this.modalOpen=!0,this.mobileSidebarOpen=!1)}openEdit(e){this.editingTask=e,this.modalOpen=!0}closeModal(){this.modalOpen=!1,this.editingTask=void 0}selectList(e){this.mobileSidebarOpen=!1,S(this.renderRoot),this.navigate(e,this.selectedCalendar,``)}selectCalendar(e){this.mobileSidebarOpen=!1,S(this.renderRoot),this.navigate(this.selectedList,this.selectedCalendar===e?``:e,this.searchQuery)}formatDue(t){return e(t,new Date,this.i18nStore?.t(`tasks.today`)??`Today`,this.i18nStore?.getIntlLanguage?.(),this.settingsStore?.getState().hourFormat)}failed(e,t){V(t)||this.toast(e,void 0,`error`)}toast(e,t,n){window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(e,t),type:n,duration:5e3}}))}handleSidebarResize(e){let t=e.detail.newWidth,n=t<J;n!==this.sidebarCollapsed&&(this.sidebarCollapsed=n,this.settingsStore?.updateSettings({sidebarCollapsed:n})),this.sidebarWidth=n?K:Math.min(Math.max(t,180),q)}get username(){return this.settingsStore?.getState().loginUsername||``}render(){let e=e=>this.i18nStore?.t(e)??e,t=Y.find(e=>e.id===this.selectedList)??Y[0],n=this.lists.find(e=>e.path===this.selectedCalendar)?.name??``,r=this.selectedCalendar||this.lists[0]?.path||``;return E`
            <app-header
                currentTab="tasks"
                .username=${this.username}
                .isMobile=${this.isMobile}
                .searchQuery=${this.searchQuery}
                @toggle-sidebar=${()=>{this.mobileSidebarOpen=!this.mobileSidebarOpen}}
                @search-submit=${e=>this.navigate(this.selectedList,this.selectedCalendar,e.detail.value)}
            ></app-header>
            <div
                class="app-container ${this.sidebarCollapsed&&!this.isMobile?`collapsed`:``} ${this.isSidebarDragging?`dragging`:``}"
                style="${!this.sidebarCollapsed&&!this.isMobile?`--sidebar-width: ${this.sidebarWidth}px;`:``}"
            >
                <div class="layout">
                    <alps-sidebar
                        class="${this.isMobile?`mobile-sidebar`:`desktop-sidebar`} ${this.mobileSidebarOpen?`open`:``}"
                        .isMobile=${this.isMobile}
                        .isOpen=${this.mobileSidebarOpen}
                        .collapsed=${this.sidebarCollapsed&&!this.isMobile}
                        .width=${this.sidebarWidth}
                        @toggle-collapse=${()=>{this.sidebarCollapsed=!this.sidebarCollapsed,this.settingsStore?.updateSettings({sidebarCollapsed:this.sidebarCollapsed})}}
                        @sidebar-resize=${this.handleSidebarResize}
                        @drag-start=${()=>{this.isSidebarDragging=!0}}
                        @drag-end=${()=>{this.isSidebarDragging=!1}}
                        @close-sidebar=${()=>{this.mobileSidebarOpen=!1}}
                    >
                        <!-- Frame and content follow the strip state
                             alps-sidebar provides: collapsed, they keep the
                             smart lists and the lists, dimmed, inert and
                             behind the main view. -->
                        <alps-sidebar-frame class="sidebar-wrapper">
                            <alps-toolbar class="sidebar-header">
                                <alps-create-button
                                    icon="plusBold"
                                    ?disabled=${!this.canCreateTask}
                                    @click=${()=>this.openCreate()}
                                >${e(`tasks.addTask`)}</alps-create-button>
                            </alps-toolbar>
                            <!-- A navigation landmark named for the tab. The
                                 smart lists inside are a plain group: an
                                 unnamed navigation of their own, nested in it,
                                 left the task lists outside. -->
                            <alps-sidebar-content class="sidebar-content" role="navigation" aria-label=${e(`navigation.tasks`)}>
                                <div class="sidebar-scroll-content">
                                    <div class="smart-lists">
                                        ${Y.map(t=>{let n=this.countFor(t.id),r=t.id===this.selectedList&&!this.searchQuery;return E`
                                                <button
                                                    class="nav-item smart-list ${r?`active`:``}"
                                                    data-list=${t.id}
                                                    aria-current=${r?`page`:M}
                                                    title=${e(t.label)}
                                                    @click=${()=>this.selectList(t.id)}
                                                >
                                                    ${I(t.icon)}
                                                    <span class="label">${e(t.label)}</span>
                                                    ${n?E`<span class="count">${n}</span>`:``}
                                                </button>
                                            `})}
                                    </div>
                                    ${this.lists.length>0?E`
                                        <div class="calendar-lists">
                                            <alps-sidebar-heading heading=${e(`tasks.lists`)}></alps-sidebar-heading>
                                            ${this.lists.map(t=>E`
                                                <div class="task-list-row">
                                                    <button
                                                        type="button"
                                                        class="nav-item task-list ${t.path===this.selectedCalendar?`active`:``}"
                                                        data-path=${t.path}
                                                        aria-current=${t.path===this.selectedCalendar?`true`:M}
                                                        @click=${()=>this.selectCalendar(t.path)}
                                                    >
                                                        <span class="list-dot" style="background: ${t.color}"></span>
                                                        <span class="label">
                                                            <bdi>${t.name}</bdi>
                                                            ${t.delegated?E`<span class="list-delegation">${e(`calendar.delegated`)}</span>`:M}
                                                        </span>
                                                        ${t.readOnly?E`
                                                            <span role="img" aria-label=${e(`calendar.readOnly`)} title=${e(`calendar.readOnly`)}>${I(`lock`)}</span>
                                                        `:M}
                                                    </button>
                                                    ${t.readOnly||t.delegated?M:E`
                                                        <alps-popup align="end" position="bottom">
                                                            <alps-icon-btn slot="trigger" icon="dotsThreeCircleVertical" title=${e(`general.moreOptions`)}></alps-icon-btn>
                                                            <button type="button" class="dropdown-item" @click=${e=>{this.closeListMenu(e),this.openListPrompt(t)}}>
                                                                ${I(`pen`)} <span>${e(`calendar.rename`)}</span>
                                                            </button>
                                                            ${g(t.path)?M:E`
                                                                <button type="button" class="dropdown-item delete-list" @click=${e=>{this.closeListMenu(e),this.listToDelete=t}}>
                                                                    ${I(`trash`)} <span>${e(`tasks.delete`)}</span>
                                                                </button>
                                                            `}
                                                        </alps-popup>
                                                    `}
                                                </div>
                                            `)}
                                        </div>
                                    `:``}
                                </div>
                            </alps-sidebar-content>
                        </alps-sidebar-frame>
                        <alps-icon-btn
                            slot="footer-actions"
                            icon="folderPlus"
                            title=${e(`tasks.newList`)}
                            @click=${()=>this.openListPrompt()}
                        ></alps-icon-btn>
                    </alps-sidebar>

                    <div class="main-content">
                        ${this.notConfigured?E`<alps-banner role="status">${e(`calendar.notConfigured`)}</alps-banner>`:``}
                        <div class="toolbar">
                            <h2>
                                ${this.searchQuery?e(`tasks.searchResults`):e(t.label)}
                                ${n?E`<span class="sub-title"><bdi>${n}</bdi></span>`:``}
                            </h2>
                            <alps-icon-btn
                                icon="arrowsClockwise"
                                title=${e(`mailboxPage.refresh`)}
                                ?spinning=${this.isSpinning}
                                @animationiteration=${()=>{this.loading||(this.isSpinning=!1)}}
                                @click=${()=>void this.fetchTasks()}
                            ></alps-icon-btn>
                        </div>
                        <tasks-list
                            .tasks=${this.visibleTasks}
                            .pendingPaths=${this.pendingPaths}
                            .settling=${this.settling}
                            ?searching=${!!this.searchQuery}
                            ?loading=${this.loading}
                            @toggle-complete=${e=>void this.handleToggleComplete(e.detail.task,e.detail.done)}
                            @open-task=${e=>this.openEdit(e.detail.task)}
                        ></tasks-list>
                    </div>
                </div>
            </div>

            <task-modal
                .open=${this.modalOpen}
                .task=${this.editingTask}
                .lists=${this.lists}
                .defaultList=${r}
                .scheduling=${this.scheduling}
                @close=${()=>this.closeModal()}
                @saved=${this.handleSaved}
                @conflict=${()=>void this.fetchTasks()}
                @delete=${e=>{this.closeModal(),this.taskToDelete=e.detail.task}}
            ></task-modal>

            ${this.listPromptOpen?E`
                <ui-prompt
                    heading=${e(this.listToRename?`tasks.renameList`:`tasks.newList`)}
                    .fields=${[{id:`name`,label:e(`tasks.listName`),value:this.listToRename?.name,autofocus:!0}]}
                    .busy=${this.listPromptBusy}
                    .errors=${this.listPromptErrors}
                    @submit=${this.handleListPromptSubmit}
                    @cancel=${()=>{this.listPromptOpen=!1}}
                ></ui-prompt>
            `:``}

            ${this.listToDelete?E`
                <ui-confirm
                    heading=${e(`tasks.deleteList`)}
                    confirmText=${e(`tasks.delete`)}
                    isDanger
                    @confirm=${()=>void this.confirmDeleteList()}
                    @cancel=${()=>{this.listToDelete=null}}
                >${z(this.i18nStore,y(this.listToDelete)?`tasks.deleteMixedListConfirm`:`tasks.deleteListConfirm`,{name:E`<bdi>${this.listToDelete.name}</bdi>`})}</ui-confirm>
            `:``}

            ${this.taskToDelete&&p(this.taskToDelete,this.scheduling)?E`
                <ui-confirm
                    class="delete-assigned"
                    heading=${e(`tasks.deleteTask`)}
                    message=${e(this.taskToDelete.role===`organizer`?`tasks.deleteTellAssignees`:`tasks.deleteTellAssigner`)}
                    confirmText=${e(`invitations.deleteAndTell`)}
                    secondaryText=${e(`invitations.deleteOnly`)}
                    isDanger
                    @confirm=${()=>void this.confirmDelete(!0)}
                    @secondary=${()=>void this.confirmDelete(!1)}
                    @cancel=${()=>{this.taskToDelete=null}}
                ></ui-confirm>
            `:this.taskToDelete?E`
                <ui-confirm
                    heading=${e(`tasks.deleteTask`)}
                    message=${e(`tasks.deleteTaskConfirm`)}
                    confirmText=${e(`tasks.delete`)}
                    isDanger
                    @confirm=${()=>void this.confirmDelete()}
                    @cancel=${()=>{this.taskToDelete=null}}
                ></ui-confirm>
            `:``}
        `}};F([k({context:N})],X.prototype,`i18nStore`,void 0),F([k({context:R})],X.prototype,`settingsStore`,void 0),F([j()],X.prototype,`tasks`,void 0),F([j()],X.prototype,`lists`,void 0),F([j()],X.prototype,`selectedList`,void 0),F([j()],X.prototype,`selectedCalendar`,void 0),F([j()],X.prototype,`searchQuery`,void 0),F([j()],X.prototype,`loading`,void 0),F([j()],X.prototype,`loadedScope`,void 0),F([j()],X.prototype,`pendingPaths`,void 0),F([j()],X.prototype,`settling`,void 0),F([j()],X.prototype,`modalOpen`,void 0),F([j()],X.prototype,`editingTask`,void 0),F([j()],X.prototype,`taskToDelete`,void 0),F([j()],X.prototype,`scheduling`,void 0),F([j()],X.prototype,`isSpinning`,void 0),F([j()],X.prototype,`listPromptOpen`,void 0),F([j()],X.prototype,`listPromptBusy`,void 0),F([j()],X.prototype,`listPromptErrors`,void 0),F([j()],X.prototype,`listToRename`,void 0),F([j()],X.prototype,`listToDelete`,void 0),F([j()],X.prototype,`sidebarWidth`,void 0),F([j()],X.prototype,`sidebarCollapsed`,void 0),F([j()],X.prototype,`isSidebarDragging`,void 0),F([j()],X.prototype,`isMobile`,void 0),F([j()],X.prototype,`mobileSidebarOpen`,void 0),F([j()],X.prototype,`notConfigured`,void 0),X=F([O(`tasks-page`)],X);export{X as TasksPage};