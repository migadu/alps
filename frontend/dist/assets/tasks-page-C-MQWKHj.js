import{n as e}from"./task-panel-DGlcAX5H.js";import{At as t,Bt as n,Ft as r,It as i,Lt as a,Mt as o,Pt as s,Rt as c,Xt as l,Yt as u,b as d,c as f,dt as p,gt as m,jt as h,l as g,pt as _,u as v,v as y,vt as b,wt as x,x as S,y as C,zt as w}from"./index-Bxt9lmLK.js";import{S as T,_ as E,b as D,d as O,f as k,p as A,s as j,u as M,v as N}from"./lit-C1JpwTAY.js";import{a as P,n as F,t as I,x as L}from"./alps-button-BupimuPW.js";import{b as R,p as z,w as B}from"./settings-store-CHUFzp1F.js";import"./alps-icon-btn-KlIl7DjX.js";import"./ui-confirm-D93mbt1F.js";import{o as V,s as H}from"./fetch-utils-B24hy36E.js";var U={overdue:`tasks.groups.overdue`,today:`tasks.groups.today`,week:`tasks.groups.week`,undated:`tasks.groups.undated`,later:`tasks.groups.later`,completed:`tasks.groups.completed`},W={high:`tasks.priorities.high`,medium:`tasks.priorities.medium`,low:`tasks.priorities.low`},G={high:`!!!`,medium:`!!`,low:`!`},K=class extends E{constructor(...e){super(...e),this.clock=new l(this),this.tasks=[],this.pendingPaths=new Set,this.settling=new Set,this.openPath=``,this.searching=!1,this.loading=!1,this.focusedIndex=-1}static{this.styles=T`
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
        .row.open {
            background: var(--bg-selected, #eff6ff);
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
    `}groups(){let e=this.now??new Date,n=new Map;for(let t of this.tasks){let i=this.settling.has(t.path)?r({...t,status:`needs-action`},e):r(t,e),a=n.get(i);a?a.push(t):n.set(i,[t])}for(let[e,t]of n)t.sort(e===`completed`?h:o);return t.filter(e=>n.has(e)).map(e=>[e,n.get(e)])}toggle(e){e.readOnly||this.pendingPaths.has(e.path)||this.dispatchEvent(new CustomEvent(`toggle-complete`,{detail:{task:e,done:e.status!==`completed`}}))}open(e){this.dispatchEvent(new CustomEvent(`open-task`,{detail:{task:e}}))}handleFocus(){let e=this.groups().reduce((e,[,t])=>e+t.length,0);e&&(this.focusedIndex=Math.min(Math.max(this.focusedIndex,0),e-1))}handleKeyDown(e){if(e.target!==e.currentTarget)return;let t=this.groups().flatMap(([,e])=>e);if(t.length===0)return;let n=Math.min(this.focusedIndex,t.length-1);switch(e.key){case`ArrowDown`:this.focusedIndex=Math.min(t.length-1,n+1);break;case`ArrowUp`:this.focusedIndex=Math.max(0,n-1);break;case`Home`:this.focusedIndex=0;break;case`End`:this.focusedIndex=t.length-1;break;case`Enter`:if(n<0)return;e.preventDefault(),this.open(t[n]);return;case` `:if(n<0)return;e.preventDefault(),this.toggle(t[n]);return;default:return}e.preventDefault(),this.updateComplete.then(()=>{this.renderRoot.querySelector(`.row.focused`)?.scrollIntoView?.({block:`nearest`})})}renderRow(e,t,n){let r=e=>this.i18nStore?.t(e)??e,i=e.status===`completed`,a=e.status===`cancelled`,o=c(e.priority),l=this.now??new Date;return D`
            <div
                class="row ${i?`done`:``} ${a?`cancelled`:``} ${this.focusedIndex===t?`focused`:``} ${e.path===this.openPath?`open`:``}"
                @click=${()=>{this.focusedIndex=t,this.open(e)}}
            >
                <button
                    class="check"
                    role="checkbox"
                    aria-checked=${i?`true`:`false`}
                    aria-label=${r(i?`tasks.markNotDone`:`tasks.markDone`)}
                    ?disabled=${e.readOnly||this.pendingPaths.has(e.path)}
                    @click=${t=>{t.stopPropagation(),this.toggle(e)}}
                >
                    ${i?L(`check`):``}
                </button>
                <div class="body">
                    <div class="title"><bdi>${e.title||r(`tasks.untitled`)}</bdi></div>
                    <div class="meta">
                        ${e.color?D`<span class="dot" style="background: ${e.color}"></span>`:``}
                        ${a?D`<span class="chip">${r(`tasks.statuses.cancelled`)}</span>`:``}
                        ${e.due?D`<span class="due ${n===`overdue`?`overdue`:``}">${s(e,l,r(`tasks.today`),this.i18nStore?.getIntlLanguage?.(),this.clock.hour12?`12`:`24`)}</span>`:``}
                        ${e.rrule?D`<span class="repeats" role="img" aria-label=${r(`tasks.repeats`)} title=${r(`tasks.repeats`)}>${L(`arrowsClockwise`)}</span>`:``}
                        ${e.role===`attendee`&&e.organizer?D`<span class="assigned">${r(`tasks.assignedBy`)} ${R(e.organizer.name,e.organizer.email)}</span>`:e.role===`organizer`&&e.attendees?.length?D`<span class="assigned">${r(`tasks.assignedTo`)} ${e.attendees.map((e,t)=>D`${t?`, `:``}${R(e.name,e.email)}`)}</span>`:``}
                        ${o?D`<span class="priority ${o}" role="img" aria-label=${r(W[o])} title=${r(W[o])}>${G[o]}</span>`:``}
                    </div>
                </div>
            </div>
        `}render(){if(this.loading&&this.tasks.length===0)return D`<div class="empty"><alps-loader></alps-loader></div>`;let e=this.groups();if(e.length===0)return D`<div class="empty">${this.i18nStore?.t(this.searching?`tasks.noResults`:`tasks.noTasks`)}</div>`;let t=-1;return D`
            <div class="scroll" tabindex="0" @focus=${this.handleFocus} @keydown=${this.handleKeyDown}>
                ${e.map(([e,n])=>D`
                        <div class="group ${e}">${this.i18nStore?.t(U[e])}</div>
                        ${j(n,e=>e.path,n=>this.renderRow(n,++t,e))}
                    `)}
            </div>
        `}};I([A({context:P})],K.prototype,`i18nStore`,void 0),I([O({type:Array})],K.prototype,`tasks`,void 0),I([O({attribute:!1})],K.prototype,`pendingPaths`,void 0),I([O({attribute:!1})],K.prototype,`settling`,void 0),I([O({type:String})],K.prototype,`openPath`,void 0),I([O({type:Boolean})],K.prototype,`searching`,void 0),I([O({type:Boolean})],K.prototype,`loading`,void 0),I([O({attribute:!1})],K.prototype,`now`,void 0),I([M()],K.prototype,`focusedIndex`,void 0),K=I([k(`tasks-list`)],K);var q=250,J=500,Y=120,X=[{id:`all`,icon:`listBullets`,label:`tasks.allTasks`},{id:`today`,icon:`calendarBlank`,label:`tasks.today`},{id:`upcoming`,icon:`calendar`,label:`tasks.upcoming`},{id:`undated`,icon:`tray`,label:`tasks.undated`},{id:`completed`,icon:`checkCircle`,label:`tasks.completed`}],Z=class extends E{constructor(...t){super(...t),this.push=new e(this,()=>void this.fetchTasks(),e=>this.i18nStore?.t(e)),this.tasks=[],this.lists=[],this.selectedList=`all`,this.selectedCalendar=``,this.searchQuery=``,this.loading=!0,this.loadedScope=``,this.pendingPaths=new Set,this.settling=new Set,this.panelOpen=!1,this.panelEditing=!1,this.addressTask=``,this.taskEntry=!1,this.taskEntryHash=``,this.taskToDelete=null,this.scheduling=`email`,this.isSpinning=!1,this.listPromptOpen=!1,this.listPromptBusy=!1,this.listPromptErrors={},this.listToRename=null,this.listToDelete=null,this.sidebarWidth=q,this.sidebarCollapsed=!1,this.isSidebarDragging=!1,this.isMobile=window.innerWidth<=768,this.mobileSidebarOpen=!1,this.syncTimer=null,this.colorOf=p([]),this.readEpoch=0,this.mutationEpoch=0,this.handleSettingsChange=()=>{if(!this.settingsStore)return;let e=this.settingsStore.getState();this.sidebarCollapsed=e.sidebarCollapsed,this.syncTimer&&=(clearInterval(this.syncTimer),null),e.checkMailInterval&&e.checkMailInterval>0&&(this.syncTimer=setInterval(()=>void this.fetchTasks(),e.checkMailInterval*60*1e3))},this.handleResize=()=>{this.isMobile=window.innerWidth<=768},this.handleHashChange=()=>{window.location.hash!==this.taskEntryHash&&(this.taskEntry=!1),this.parseHash()&&this.fetchTasks(),window.location.hash.startsWith(`#/tasks`)&&this.followAddress()},this.notConfigured=!1}static{this.styles=[F,d,y,S,T`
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
            .toolbar-actions {
                display: flex;
                align-items: center;
                gap: 8px;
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
            task-panel {
                flex: 0 0 var(--task-panel-width, 340px);
                min-width: 0;
                border-inline-start: 1px solid var(--border-color, #e5e7eb);
            }
            /* On a phone the open task takes the list's place, as a contact does. */
            .layout.mobile task-panel {
                flex: 1;
                border-inline-start: none;
            }
            .layout.mobile.panel-open .main-content {
                display: none;
            }
            @media (max-width: 768px) {
                .toolbar {
                    padding: 0 12px;
                }
                .toolbar h2 {
                    font-size: 18px;
                }
            }
        `]}connectedCallback(){super.connectedCallback(),window.addEventListener(`resize`,this.handleResize),window.addEventListener(`hashchange`,this.handleHashChange),this.settingsStore&&(this.settingsStore.addEventListener(`change`,this.handleSettingsChange),this.handleSettingsChange()),this.parseHash(f()??``),this.fetchTasks()}disconnectedCallback(){super.disconnectedCallback(),window.removeEventListener(`resize`,this.handleResize),window.removeEventListener(`hashchange`,this.handleHashChange),this.taskEntry=!1,this.settingsStore?.removeEventListener(`change`,this.handleSettingsChange),this.syncTimer&&=(clearInterval(this.syncTimer),null)}get wantedScope(){return this.searchQuery?`all`:w(this.selectedList)}parseHash(e=window.location.hash){if(!e.startsWith(`#/tasks`))return!1;let[t,n=``]=e.slice(1).split(`?`),r=t.split(`/`)[2]??``,i=new URLSearchParams(n),a=i.get(`list`)??``,o=i.get(`q`)??``;this.addressTask=i.get(`task`)??``;let s=r;return X.some(e=>e.id===r)||(s=`all`,this.addressTask||=this.openTaskPath,v(window.location.hash)||history.replaceState(history.state,``,this.hashFor(s,a,o,this.addressTask))),(s!==this.selectedList||a!==this.selectedCalendar||o!==this.searchQuery)&&(this.settling=new Set),this.selectedList=s,this.selectedCalendar=a,this.searchQuery=o,this.wantedScope!==this.loadedScope}hashFor(e,t,n,r=``){let i=new URLSearchParams;t&&i.set(`list`,t),n&&i.set(`q`,n),r&&i.set(`task`,r);let a=i.toString();return`#/tasks/${e}${a?`?${a}`:``}`}navigate(e,t=this.selectedCalendar,n=this.searchQuery){this.writeHash(this.hashFor(e,t,n,this.openTaskPath),`push`)}get openTaskPath(){return this.panelOpen&&this.openTask?this.openTask.path:``}writeHash(e,t){g(e)?this.parseHash(e)&&this.fetchTasks():window.location.hash!==e&&(t===`push`?window.location.hash=e:(history.replaceState(history.state,``,e),this.parseHash(e)&&this.fetchTasks()))}showTaskInAddress(e){this.addressTask=e;let t=this.hashFor(this.selectedList,this.selectedCalendar,this.searchQuery,e);this.taskEntry?(this.writeHash(t,`replace`),this.taskEntryHash=t):(this.writeHash(t,`push`),this.taskEntry=window.location.hash===t,this.taskEntryHash=t)}async followAddress(){let e=this.addressTask,t=this.openTaskPath;if(e===t||!e&&!t)return;let n=e?this.tasks.find(t=>t.path===e):void 0;e&&!n?this.loading||this.writeHash(this.hashFor(this.selectedList,this.selectedCalendar,this.searchQuery,t),`replace`):await this.leavePanel()?this.addressTask===e&&(n?(this.openTask=n,this.panelEditing=!1,this.panelOpen=!0):this.closePanel(`none`)):this.writeHash(this.hashFor(this.selectedList,this.selectedCalendar,this.searchQuery,t),`replace`)}async fetchTasks(){let e=++this.readEpoch;this.notConfigured=!1;let t=this.mutationEpoch,r=this.wantedScope;this.loading=!0,this.isSpinning=!0;try{let i=await n.fetchTasks(r===`all`?void 0:r);if(e!==this.readEpoch)return;if(t!==this.mutationEpoch){this.fetchTasks();return}this.colorOf=p(i.calendars),this.lists=i.calendars.map(e=>({...e,color:this.colorOf(e.path)})),this.tasks=i.tasks.map(e=>({...e,color:this.colorOf(e.calendarPath)})),this.followOpenTask(),this.loadedScope=r,this.scheduling=i.scheduling===`server`?`server`:`email`,this.settling=new Set,i.failedCalendars>0&&this.toast(`tasks.someListsFailed`,void 0,`error`),this.loading=!1,this.followAddress()}catch(t){if(e!==this.readEpoch)return;if(u(t)){this.notConfigured=!0,this.tasks=[],this.lists=[];return}console.error(`Failed to load tasks`,t),this.failed(`tasks.loadFailed`,t)}finally{e===this.readEpoch&&(this.loading=!1)}}shows(e,t=new Date){if(this.selectedCalendar&&e.calendarPath!==this.selectedCalendar)return!1;let n=this.searchQuery.trim().toLowerCase();return n?e.title.toLowerCase().includes(n)||(e.description??``).toLowerCase().includes(n):i(e,this.selectedList,t)}get visibleTasks(){let e=new Date;return this.tasks.filter(t=>this.shows(t,e)||this.settling.has(t.path))}countFor(e){if(this.loadedScope!==`all`&&this.loadedScope!==w(e))return null;let t=new Date;return this.tasks.filter(n=>(!this.selectedCalendar||n.calendarPath===this.selectedCalendar)&&i(n,e,t)).length}replaceTask(e,t){this.mutationEpoch++;let n={...t,color:this.colorOf(t.calendarPath)};this.tasks=this.tasks.map(t=>t.path===e?n:t),this.followOpenTask()}followOpenTask(){let e=this.openTask;e&&!this.panelEditing&&(this.openTask=this.tasks.find(t=>t.path===e.path)??e)}async handleToggleComplete(e,t){if(!(e.readOnly||this.pendingPaths.has(e.path))){this.pendingPaths=new Set(this.pendingPaths).add(e.path),this.settling=new Set(this.settling).add(e.path),this.replaceTask(e.path,{...e,status:t?`completed`:`needs-action`});try{let r=await n.completeTask(e.path,t,this.i18nStore?.getLanguage?.());this.replaceTask(e.path,r),r.sendFailed&&this.toast(`invitations.notTold`,void 0,`error`),t&&!a(r)&&this.toast(`tasks.movedToNext`,{date:this.formatDue(r)})}catch(t){this.replaceTask(e.path,e),V(t)?(this.failed(`tasks.deletedElsewhere`,t),this.fetchTasks()):(console.error(`Failed to update task`,t),this.failed(`tasks.completeFailed`,t))}finally{let t=new Set(this.pendingPaths);t.delete(e.path),this.pendingPaths=t}}}handleSaved(e){let{task:t,created:n}=e.detail;this.mutationEpoch++;let r={...t,color:this.colorOf(t.calendarPath)};if(this.tasks=n?[r,...this.tasks]:this.tasks.map(e=>e.path===r.path?r:e),this.openTask=r,this.panelEditing=!1,this.shows(r))n&&this.showTaskInAddress(r.path);else if(n){let e=this.selectedCalendar===r.calendarPath?this.selectedCalendar:``;this.navigate(a(r)?`completed`:`all`,e,``)}else this.settling=new Set(this.settling).add(r.path)}async confirmDelete(e=!0){let t=this.taskToDelete;if(t&&!t.readOnly){this.taskToDelete=null;try{(await n.deleteTask(t.path,{notify:e,lang:this.i18nStore?.getLanguage?.()}))?.sendFailed&&this.toast(`invitations.notTold`,void 0,`error`),this.mutationEpoch++,this.tasks=this.tasks.filter(e=>e.path!==t.path),this.openTask?.path===t.path&&this.closePanel()}catch(e){console.error(`Failed to delete task`,e),this.failed(`tasks.deleteFailed`,e)}}}openListPrompt(e=null){this.listToRename=e,this.listPromptErrors={},this.listPromptOpen=!0}async handleListPromptSubmit(e){let t=String(e.detail?.name??``).trim(),n=this.listToRename;if(!t||t===n?.name)this.listPromptOpen=!1;else{this.listPromptBusy=!0;try{n?(await _.renameCalendar(n.path,t),this.mutationEpoch++,this.lists=this.lists.map(e=>e.path===n.path?{...e,name:t}:e)):await _.createCalendar(t,[`VTODO`]),this.listPromptOpen=!1,await this.fetchTasks()}catch(e){if(!H(e)){let e=n?`tasks.renameListFailed`:`tasks.createListFailed`;this.listPromptErrors={name:this.i18nStore?.t(e)??e}}}finally{this.listPromptBusy=!1}}}closeListMenu(e){e.currentTarget.closest(`alps-popup`)?.close()}async confirmDeleteList(){let e=this.listToDelete;if(!e)return;this.listToDelete=null;let t=this.username;try{if(await _.deleteCalendar(e.path),this.username!==t||(this.mutationEpoch++,this.lists=this.lists.filter(t=>t.path!==e.path),this.tasks=this.tasks.filter(t=>t.calendarPath!==e.path),this.openTask?.calendarPath===e.path&&this.closePanel(),!this.isConnected))return;if(this.selectedCalendar===e.path&&f()?.startsWith(`#/tasks`)){let e=this.hashFor(this.selectedList,``,this.searchQuery);g(e)||history.replaceState(history.state,``,e),this.parseHash(e)}await this.fetchTasks()}catch(e){this.failed(`tasks.deleteListFailed`,e)}}get canCreateTask(){return this.lists.some(e=>!e.readOnly)}async leavePanel(){let e=this.renderRoot?.querySelector(`task-panel`);return!e||e.confirmLeave()}async openCreate(){this.canCreateTask&&(this.mobileSidebarOpen=!1,await this.leavePanel()&&(this.panelOpen&&this.panelEditing&&!this.openTask&&(this.panelOpen=!1,await this.updateComplete),this.openTask=void 0,this.panelEditing=!0,this.panelOpen=!0))}async openPanel(e){this.panelOpen&&this.openTask?.path===e.path||await this.leavePanel()&&(this.openTask=e,this.panelEditing=!1,this.panelOpen=!0,this.showTaskInAddress(e.path))}closePanel(e=`replace`){let t=this.openTaskPath!==``&&this.addressTask===this.openTaskPath;this.panelOpen=!1,this.panelEditing=!1,this.openTask=void 0,t&&e!==`none`&&(this.addressTask=``,e===`back`&&this.taskEntry?(this.taskEntry=!1,history.back()):(this.taskEntry=!1,this.writeHash(this.hashFor(this.selectedList,this.selectedCalendar,this.searchQuery),`replace`)))}cancelEdit(){this.openTask?(this.panelEditing=!1,this.followOpenTask()):this.closePanel()}selectList(e){this.mobileSidebarOpen=!1,C(this.renderRoot),this.navigate(e,this.selectedCalendar,``)}selectCalendar(e){this.mobileSidebarOpen=!1,C(this.renderRoot),this.navigate(this.selectedList,this.selectedCalendar===e?``:e,this.searchQuery)}formatDue(e){return s(e,new Date,this.i18nStore?.t(`tasks.today`)??`Today`,this.i18nStore?.getIntlLanguage?.(),this.settingsStore?.getState().hourFormat)}failed(e,t){H(t)||this.toast(e,void 0,`error`)}toast(e,t,n){window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(e,t),type:n,duration:5e3}}))}handleSidebarResize(e){let t=e.detail.newWidth,n=t<Y;n!==this.sidebarCollapsed&&(this.sidebarCollapsed=n,this.settingsStore?.updateSettings({sidebarCollapsed:n})),this.sidebarWidth=n?q:Math.min(Math.max(t,180),J)}get username(){return this.settingsStore?.getState().loginUsername||``}render(){let e=e=>this.i18nStore?.t(e)??e,t=X.find(e=>e.id===this.selectedList)??X[0],n=this.lists.find(e=>e.path===this.selectedCalendar)?.name??``,r=this.selectedCalendar||this.lists[0]?.path||``;return D`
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
                <div class="layout ${this.isMobile?`mobile`:``} ${this.panelOpen?`panel-open`:``}">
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
                                        ${X.map(t=>{let n=this.countFor(t.id),r=t.id===this.selectedList&&!this.searchQuery;return D`
                                                <button
                                                    class="nav-item smart-list ${r?`active`:``}"
                                                    data-list=${t.id}
                                                    aria-current=${r?`page`:N}
                                                    title=${e(t.label)}
                                                    @click=${()=>this.selectList(t.id)}
                                                >
                                                    ${L(t.icon)}
                                                    <span class="label">${e(t.label)}</span>
                                                    ${n?D`<span class="count">${n}</span>`:``}
                                                </button>
                                            `})}
                                    </div>
                                    ${this.lists.length>0?D`
                                        <div class="calendar-lists">
                                            <alps-sidebar-heading heading=${e(`tasks.lists`)}></alps-sidebar-heading>
                                            ${this.lists.map(t=>D`
                                                <div class="task-list-row">
                                                    <button
                                                        type="button"
                                                        class="nav-item task-list ${t.path===this.selectedCalendar?`active`:``}"
                                                        data-path=${t.path}
                                                        aria-current=${t.path===this.selectedCalendar?`true`:N}
                                                        @click=${()=>this.selectCalendar(t.path)}
                                                    >
                                                        <span class="list-dot" style="background: ${t.color}"></span>
                                                        <span class="label">
                                                            <bdi>${t.name}</bdi>
                                                            ${t.delegated?D`<span class="list-delegation">${e(`calendar.delegated`)}</span>`:N}
                                                        </span>
                                                        ${t.readOnly?D`
                                                            <span role="img" aria-label=${e(`calendar.readOnly`)} title=${e(`calendar.readOnly`)}>${L(`lock`)}</span>
                                                        `:N}
                                                    </button>
                                                    ${t.readOnly||t.delegated?N:D`
                                                        <alps-popup align="end" position="bottom">
                                                            <alps-icon-btn slot="trigger" icon="dotsThreeCircleVertical" title=${e(`general.moreOptions`)}></alps-icon-btn>
                                                            <button type="button" class="dropdown-item" @click=${e=>{this.closeListMenu(e),this.openListPrompt(t)}}>
                                                                ${L(`pen`)} <span>${e(`calendar.rename`)}</span>
                                                            </button>
                                                            ${b(t.path)?N:D`
                                                                <button type="button" class="dropdown-item delete-list" @click=${e=>{this.closeListMenu(e),this.listToDelete=t}}>
                                                                    ${L(`trash`)} <span>${e(`tasks.delete`)}</span>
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
                        ${this.notConfigured?D`<alps-banner role="status">${e(`calendar.notConfigured`)}</alps-banner>`:``}
                        <div class="toolbar">
                            <h2>
                                ${this.searchQuery?e(`tasks.searchResults`):e(t.label)}
                                ${n?D`<span class="sub-title"><bdi>${n}</bdi></span>`:``}
                            </h2>
                            <div class="toolbar-actions">
                                ${this.push.render()}
                                <alps-icon-btn
                                    icon="arrowsClockwise"
                                    title=${e(`mailboxPage.refresh`)}
                                    ?spinning=${this.isSpinning}
                                    @animationiteration=${()=>{this.loading||(this.isSpinning=!1)}}
                                    @click=${()=>void this.fetchTasks()}
                                ></alps-icon-btn>
                            </div>
                        </div>
                        <tasks-list
                            .tasks=${this.visibleTasks}
                            .pendingPaths=${this.pendingPaths}
                            .settling=${this.settling}
                            openPath=${this.panelOpen?this.openTask?.path??``:``}
                            ?searching=${!!this.searchQuery}
                            ?loading=${this.loading}
                            @toggle-complete=${e=>void this.handleToggleComplete(e.detail.task,e.detail.done)}
                            @open-task=${e=>void this.openPanel(e.detail.task)}
                        ></tasks-list>
                    </div>

                    ${this.panelOpen?D`
                        <task-panel
                            .task=${this.openTask}
                            ?editing=${this.panelEditing}
                            ?back=${this.isMobile}
                            ?pending=${!!this.openTask&&this.pendingPaths.has(this.openTask.path)}
                            .lists=${this.lists}
                            .defaultList=${r}
                            .scheduling=${this.scheduling}
                            @edit=${()=>{this.panelEditing=!0}}
                            @cancel-edit=${()=>this.cancelEdit()}
                            @close=${()=>this.closePanel(`back`)}
                            @saved=${this.handleSaved}
                            @conflict=${()=>void this.fetchTasks()}
                            @toggle-complete=${e=>void this.handleToggleComplete(e.detail.task,e.detail.done)}
                            @delete=${e=>{this.taskToDelete=e.detail.task}}
                        ></task-panel>
                    `:N}
                </div>
            </div>

            ${this.listPromptOpen?D`
                <ui-prompt
                    heading=${e(this.listToRename?`tasks.renameList`:`tasks.newList`)}
                    .fields=${[{id:`name`,label:e(`tasks.listName`),value:this.listToRename?.name,autofocus:!0}]}
                    .busy=${this.listPromptBusy}
                    .errors=${this.listPromptErrors}
                    @submit=${this.handleListPromptSubmit}
                    @cancel=${()=>{this.listPromptOpen=!1}}
                ></ui-prompt>
            `:``}

            ${this.listToDelete?D`
                <ui-confirm
                    heading=${e(`tasks.deleteList`)}
                    confirmText=${e(`tasks.delete`)}
                    isDanger
                    @confirm=${()=>void this.confirmDeleteList()}
                    @cancel=${()=>{this.listToDelete=null}}
                >${B(this.i18nStore,m(this.listToDelete)?`tasks.deleteMixedListConfirm`:`tasks.deleteListConfirm`,{name:D`<bdi>${this.listToDelete.name}</bdi>`})}</ui-confirm>
            `:``}

            ${this.taskToDelete&&x(this.taskToDelete,this.scheduling)?D`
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
            `:this.taskToDelete?D`
                <ui-confirm
                    heading=${e(`tasks.deleteTask`)}
                    message=${e(`tasks.deleteTaskConfirm`)}
                    confirmText=${e(`tasks.delete`)}
                    isDanger
                    @confirm=${()=>void this.confirmDelete()}
                    @cancel=${()=>{this.taskToDelete=null}}
                ></ui-confirm>
            `:``}
        `}};I([A({context:P})],Z.prototype,`i18nStore`,void 0),I([A({context:z})],Z.prototype,`settingsStore`,void 0),I([M()],Z.prototype,`tasks`,void 0),I([M()],Z.prototype,`lists`,void 0),I([M()],Z.prototype,`selectedList`,void 0),I([M()],Z.prototype,`selectedCalendar`,void 0),I([M()],Z.prototype,`searchQuery`,void 0),I([M()],Z.prototype,`loading`,void 0),I([M()],Z.prototype,`loadedScope`,void 0),I([M()],Z.prototype,`pendingPaths`,void 0),I([M()],Z.prototype,`settling`,void 0),I([M()],Z.prototype,`panelOpen`,void 0),I([M()],Z.prototype,`openTask`,void 0),I([M()],Z.prototype,`panelEditing`,void 0),I([M()],Z.prototype,`taskToDelete`,void 0),I([M()],Z.prototype,`scheduling`,void 0),I([M()],Z.prototype,`isSpinning`,void 0),I([M()],Z.prototype,`listPromptOpen`,void 0),I([M()],Z.prototype,`listPromptBusy`,void 0),I([M()],Z.prototype,`listPromptErrors`,void 0),I([M()],Z.prototype,`listToRename`,void 0),I([M()],Z.prototype,`listToDelete`,void 0),I([M()],Z.prototype,`sidebarWidth`,void 0),I([M()],Z.prototype,`sidebarCollapsed`,void 0),I([M()],Z.prototype,`isSidebarDragging`,void 0),I([M()],Z.prototype,`isMobile`,void 0),I([M()],Z.prototype,`mobileSidebarOpen`,void 0),I([M()],Z.prototype,`notConfigured`,void 0),Z=I([k(`tasks-page`)],Z);export{Z as TasksPage};