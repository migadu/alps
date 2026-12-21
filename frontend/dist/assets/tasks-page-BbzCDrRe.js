import{n as e}from"./task-panel-DTlCcBWe.js";import{Bt as t,C as n,Ct as r,Ft as i,It as a,Mt as o,Pt as s,Rt as c,S as l,Vt as u,Xt as d,Zt as f,_t as p,c as m,d as h,dt as g,f as _,jt as v,kt as y,l as b,lt as x,mt as S,r as C,u as w,w as T,x as E,zt as D}from"./index-DZgZ7iex.js";import{S as O,T as k,b as A,d as j,f as M,h as N,s as ee,u as P,y as F}from"./lit-B0-dox5c.js";import{a as I,n as L,t as R,x as z}from"./alps-button-BVXYMCVt.js";import{E as B,S as V,p as H}from"./settings-store-pg1EpAZC.js";import"./ui-confirm-Du2MutJh.js";import{o as U,s as W}from"./fetch-utils-BFjfnCTl.js";var G={overdue:`tasks.groups.overdue`,today:`tasks.groups.today`,week:`tasks.groups.week`,undated:`tasks.groups.undated`,later:`tasks.groups.later`,completed:`tasks.groups.completed`},K={high:`tasks.priorities.high`,medium:`tasks.priorities.medium`,low:`tasks.priorities.low`},q={high:`!!!`,medium:`!!`,low:`!`},J=class extends F{constructor(...e){super(...e),this.clock=new f(this),this.tasks=[],this.pendingPaths=new Set,this.settling=new Set,this.openPath=``,this.searching=!1,this.loading=!1,this.focusedIndex=-1}static{this.styles=k`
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
            border-radius: var(--radius-md, 6px);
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
        /* The shared tick box, its top on the title's first line. */
        .check {
            margin-top: 1px;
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
        /* Which list a task is in: its colour is the only mark of it in the row. */
        .dot {
            --color-dot-size: 8px;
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
            border-radius: var(--radius-sm, 4px);
            background: var(--bg-tertiary, #f3f4f6);
        }
        @media (max-width: 768px) {
            .scroll {
                padding: 4px 12px 16px;
            }
        }
    `}groups(){let e=this.now??new Date,t=new Map;for(let n of this.tasks){let r=this.settling.has(n.path)?i({...n,status:`needs-action`},e):i(n,e),a=t.get(r);a?a.push(n):t.set(r,[n])}for(let[e,n]of t)n.sort(e===`completed`?v:o);return y.filter(e=>t.has(e)).map(e=>[e,t.get(e)])}toggle(e){e.readOnly||this.pendingPaths.has(e.path)||this.dispatchEvent(new CustomEvent(`toggle-complete`,{detail:{task:e,done:e.status!==`completed`}}))}open(e){this.dispatchEvent(new CustomEvent(`open-task`,{detail:{task:e}}))}handleFocus(){let e=this.groups().reduce((e,[,t])=>e+t.length,0);e&&(this.focusedIndex=Math.min(Math.max(this.focusedIndex,0),e-1))}handleKeyDown(e){if(e.target!==e.currentTarget)return;let t=this.groups().flatMap(([,e])=>e);if(t.length===0)return;let n=Math.min(this.focusedIndex,t.length-1);switch(e.key){case`ArrowDown`:this.focusedIndex=Math.min(t.length-1,n+1);break;case`ArrowUp`:this.focusedIndex=Math.max(0,n-1);break;case`Home`:this.focusedIndex=0;break;case`End`:this.focusedIndex=t.length-1;break;case`Enter`:if(n<0)return;e.preventDefault(),this.open(t[n]);return;case` `:if(n<0)return;e.preventDefault(),this.toggle(t[n]);return;default:return}e.preventDefault(),this.updateComplete.then(()=>{this.renderRoot.querySelector(`.row.focused`)?.scrollIntoView?.({block:`nearest`})})}renderRow(e,t,n){let r=e=>this.i18nStore?.t(e)??e,i=e.status===`completed`,a=e.status===`cancelled`,o=D(e.priority),c=this.now??new Date;return O`
            <div
                class="row ${i?`done`:``} ${a?`cancelled`:``} ${this.focusedIndex===t?`focused`:``} ${e.path===this.openPath?`open`:``}"
                @click=${()=>{this.focusedIndex=t,this.open(e)}}
            >
                <alps-round-checkbox
                    class="check"
                    ?checked=${i}
                    label=${r(i?`tasks.markNotDone`:`tasks.markDone`)}
                    ?disabled=${e.readOnly||this.pendingPaths.has(e.path)}
                    ?pending=${this.pendingPaths.has(e.path)}
                    @click=${t=>{t.stopPropagation(),this.toggle(e)}}
                ></alps-round-checkbox>
                <div class="body">
                    <div class="title"><bdi>${e.title||r(`tasks.untitled`)}</bdi></div>
                    <div class="meta">
                        ${e.color?O`<alps-color-dot class="dot" color=${e.color}></alps-color-dot>`:``}
                        ${a?O`<span class="chip">${r(`tasks.statuses.cancelled`)}</span>`:``}
                        ${e.due?O`<span class="due ${n===`overdue`?`overdue`:``}">${s(e,c,r(`tasks.today`),this.i18nStore?.getIntlLanguage?.(),this.clock.hour12?`12`:`24`)}</span>`:``}
                        ${e.rrule?O`<span class="repeats" role="img" aria-label=${r(`tasks.repeats`)} title=${r(`tasks.repeats`)}>${z(`arrowsClockwise`)}</span>`:``}
                        ${e.role===`attendee`&&e.organizer?O`<span class="assigned">${r(`tasks.assignedBy`)} ${V(e.organizer.name,e.organizer.email)}</span>`:e.role===`organizer`&&e.attendees?.length?O`<span class="assigned">${r(`tasks.assignedTo`)} ${e.attendees.map((e,t)=>O`${t?`, `:``}${V(e.name,e.email)}`)}</span>`:``}
                        ${o?O`<span class="priority ${o}" role="img" aria-label=${r(K[o])} title=${r(K[o])}>${q[o]}</span>`:``}
                    </div>
                </div>
            </div>
        `}render(){if(this.loading&&this.tasks.length===0)return O`<div class="empty"><alps-loader></alps-loader></div>`;let e=this.groups();if(e.length===0)return O`<div class="empty">${this.i18nStore?.t(this.searching?`tasks.noResults`:`tasks.noTasks`)}</div>`;let t=-1;return O`
            <div class="scroll" tabindex="0" @focus=${this.handleFocus} @keydown=${this.handleKeyDown}>
                ${e.map(([e,n])=>O`
                        <div class="group ${e}">${this.i18nStore?.t(G[e])}</div>
                        ${ee(n,e=>e.path,n=>this.renderRow(n,++t,e))}
                    `)}
            </div>
        `}};R([N({context:I})],J.prototype,`i18nStore`,void 0),R([j({type:Array})],J.prototype,`tasks`,void 0),R([j({attribute:!1})],J.prototype,`pendingPaths`,void 0),R([j({attribute:!1})],J.prototype,`settling`,void 0),R([j({type:String})],J.prototype,`openPath`,void 0),R([j({type:Boolean})],J.prototype,`searching`,void 0),R([j({type:Boolean})],J.prototype,`loading`,void 0),R([j({attribute:!1})],J.prototype,`now`,void 0),R([P()],J.prototype,`focusedIndex`,void 0),J=R([M(`tasks-list`)],J);var Y=250,X=500,Z=120,Q=[{id:`all`,icon:`listBullets`,label:`tasks.allTasks`},{id:`today`,icon:`calendarBlank`,label:`tasks.today`},{id:`upcoming`,icon:`calendar`,label:`tasks.upcoming`},{id:`undated`,icon:`tray`,label:`tasks.undated`},{id:`completed`,icon:`checkCircle`,label:`tasks.completed`}],$=class extends F{constructor(...t){super(...t),this.push=new e(this,()=>void this.fetchTasks(),e=>this.i18nStore?.t(e)),this.tasks=[],this.lists=[],this.selectedList=`all`,this.selectedCalendar=``,this.searchQuery=``,this.loading=!0,this.pageReady=!1,this.showInitialLoader=!1,this.loadedScope=``,this.pendingPaths=new Set,this.settling=new Set,this.panelOpen=!1,this.panelEditing=!1,this.addressTask=``,this.taskEntry=!1,this.taskEntryHash=``,this.taskToDelete=null,this.scheduling=`email`,this.isSpinning=!1,this.listPromptOpen=!1,this.listPromptBusy=!1,this.listPromptErrors={},this.listToRename=null,this.listToDelete=null,this.sidebarWidth=Y,this.sidebarCollapsed=!1,this.isSidebarDragging=!1,this.isMobile=window.innerWidth<=768,this.mobileSidebarOpen=!1,this.syncTimer=null,this.colorOf=x([]),this.readEpoch=0,this.mutationEpoch=0,this.handleSettingsChange=()=>{if(!this.settingsStore)return;let e=this.settingsStore.getState();this.sidebarCollapsed=e.sidebarCollapsed,this.syncTimer&&=(clearInterval(this.syncTimer),null),e.checkMailInterval&&e.checkMailInterval>0&&(this.syncTimer=setInterval(()=>void this.fetchTasks(),e.checkMailInterval*60*1e3))},this.handleResize=()=>{this.isMobile=window.innerWidth<=768},this.handleHashChange=()=>{window.location.hash!==this.taskEntryHash&&(this.taskEntry=!1),this.parseHash()&&this.fetchTasks(),window.location.hash.startsWith(`#/tasks`)&&this.followAddress()},this.notConfigured=!1}static{this.styles=[L,n,E,T,k`
            :host {
                display: flex;
                flex-direction: column;
                width: 100%;
                height: 100%;
            }
            .app-container.collapsed .main-content {
                position: relative;
                z-index: 25;
                border-inline-start: var(--pane-border-width, 1px) solid var(--border-color, #e5e7eb);
                box-shadow: var(--edge-shadow-color, rgba(95, 95, 95, 0.1)) calc(-4px * var(--ui-inline-direction, 1)) 0 var(--edge-shadow-blur, 4px) -2px;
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
            alps-sidebar-content[strip] .sidebar-scroll-content {
                padding-inline: 8px;
                overflow: hidden;
            }
            alps-sidebar-content[strip] .nav-item {
                justify-content: flex-start;
                padding-inline: 15px;
            }
            alps-sidebar-content[strip] .nav-item > span,
            alps-sidebar-content[strip] .task-list-row > alps-popup:not([open]) {
                display: none;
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
                border-radius: var(--radius-md, 6px);
                background: transparent;
                color: var(--text-primary, #111827);
                font-family: inherit;
                font-size: 14px;
                text-align: start;
                cursor: pointer;
                user-select: none;
            }
            /* Marked as a folder in the mail sidebar is, on any ground. */
            .nav-item:hover {
                background: var(--hover-color, rgba(0, 0, 0, 0.05));
            }
            .nav-item.active {
                background: var(--bg-selected, #eff6ff);
                color: var(--accent-hover, #1d4ed8);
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
                border-radius: var(--radius-md, 6px);
                margin-block-end: 2px;
            }
            .task-list-row:has(.active) {
                background: var(--bg-selected, #eff6ff);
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
            /* A list's colour, the one its tasks' dots wear. */
            .list-dot {
                --color-dot-size: 10px;
                margin: 0 4px;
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
                border-inline-start: var(--pane-border-width, 1px) solid var(--border-color, #e5e7eb);
                /* A pane beside the list, in the tone a theme gives one. */
                --detail-bg: var(--pane-bg, var(--bg-primary, #ffffff));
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
        `]}connectedCallback(){super.connectedCallback(),this.showInitialLoader=b(),window.addEventListener(`resize`,this.handleResize),window.addEventListener(`hashchange`,this.handleHashChange),this.settingsStore&&(this.settingsStore.addEventListener(`change`,this.handleSettingsChange),this.handleSettingsChange()),this.parseHash(w()??``),this.fetchTasks()}disconnectedCallback(){super.disconnectedCallback(),window.removeEventListener(`resize`,this.handleResize),window.removeEventListener(`hashchange`,this.handleHashChange),this.taskEntry=!1,this.settingsStore?.removeEventListener(`change`,this.handleSettingsChange),this.syncTimer&&=(clearInterval(this.syncTimer),null)}get wantedScope(){return this.searchQuery?`all`:t(this.selectedList)}parseHash(e=window.location.hash){if(!e.startsWith(`#/tasks`))return!1;let[t,n=``]=e.slice(1).split(`?`),r=t.split(`/`)[2]??``,i=new URLSearchParams(n),a=i.get(`list`)??``,o=i.get(`q`)??``;this.addressTask=i.get(`task`)??``;let s=r;return Q.some(e=>e.id===r)||(s=`all`,this.addressTask||=this.openTaskPath,_(window.location.hash)||history.replaceState(history.state,``,this.hashFor(s,a,o,this.addressTask))),(s!==this.selectedList||a!==this.selectedCalendar||o!==this.searchQuery)&&(this.settling=new Set),this.selectedList=s,this.selectedCalendar=a,this.searchQuery=o,this.wantedScope!==this.loadedScope}hashFor(e,t,n,r=``){let i=new URLSearchParams;t&&i.set(`list`,t),n&&i.set(`q`,n),r&&i.set(`task`,r);let a=i.toString();return`#/tasks/${e}${a?`?${a}`:``}`}navigate(e,t=this.selectedCalendar,n=this.searchQuery){this.writeHash(this.hashFor(e,t,n,this.openTaskPath),`push`)}get openTaskPath(){return this.panelOpen&&this.openTask?this.openTask.path:``}writeHash(e,t){h(e)?this.parseHash(e)&&this.fetchTasks():window.location.hash!==e&&(t===`push`?window.location.hash=e:(history.replaceState(history.state,``,e),this.parseHash(e)&&this.fetchTasks()))}showTaskInAddress(e){this.addressTask=e;let t=this.hashFor(this.selectedList,this.selectedCalendar,this.searchQuery,e);this.taskEntry?(this.writeHash(t,`replace`),this.taskEntryHash=t):(this.writeHash(t,`push`),this.taskEntry=window.location.hash===t,this.taskEntryHash=t)}async followAddress(){let e=this.addressTask,t=this.openTaskPath;if(e===t||!e&&!t)return;let n=e?this.tasks.find(t=>t.path===e):void 0;e&&!n?this.loading||this.writeHash(this.hashFor(this.selectedList,this.selectedCalendar,this.searchQuery,t),`replace`):await this.leavePanel()?this.addressTask===e&&(n?(this.openTask=n,this.panelEditing=!1,this.panelOpen=!0):this.closePanel(`none`)):this.writeHash(this.hashFor(this.selectedList,this.selectedCalendar,this.searchQuery,t),`replace`)}async fetchTasks(){let e=++this.readEpoch;this.notConfigured=!1;let t=this.mutationEpoch,n=this.wantedScope;this.loading=!0,this.isSpinning=!0;try{let r=await u.fetchTasks(n===`all`?void 0:n);if(e!==this.readEpoch)return;if(t!==this.mutationEpoch){this.fetchTasks();return}this.colorOf=x(r.calendars),this.lists=r.calendars.map(e=>({...e,color:this.colorOf(e.path)})),this.tasks=r.tasks.map(e=>({...e,color:this.colorOf(e.calendarPath)})),this.followOpenTask(),this.loadedScope=n,this.scheduling=r.scheduling===`server`?`server`:`email`,this.settling=new Set,r.failedCalendars>0&&this.toast(`tasks.someListsFailed`,void 0,`error`),this.loading=!1,this.followAddress()}catch(t){if(e!==this.readEpoch)return;if(d(t)){this.notConfigured=!0,this.tasks=[],this.lists=[];return}console.error(`Failed to load tasks`,t),this.failed(`tasks.loadFailed`,t)}finally{e===this.readEpoch&&(this.loading=!1,this.firstListLanded())}}firstListLanded(){this.pageReady||(this.pageReady=!0,C(this),this.showInitialLoader&&(this.showInitialLoader=!1,m()))}shows(e,t=new Date){if(this.selectedCalendar&&e.calendarPath!==this.selectedCalendar)return!1;let n=this.searchQuery.trim().toLowerCase();return n?e.title.toLowerCase().includes(n)||(e.description??``).toLowerCase().includes(n):a(e,this.selectedList,t)}get visibleTasks(){let e=new Date;return this.tasks.filter(t=>this.shows(t,e)||this.settling.has(t.path))}countFor(e){if(this.loadedScope!==`all`&&this.loadedScope!==t(e))return null;let n=new Date;return this.tasks.filter(t=>(!this.selectedCalendar||t.calendarPath===this.selectedCalendar)&&a(t,e,n)).length}replaceTask(e,t){this.mutationEpoch++;let n={...t,color:this.colorOf(t.calendarPath)};this.tasks=this.tasks.map(t=>t.path===e?n:t),this.followOpenTask()}followOpenTask(){let e=this.openTask;e&&!this.panelEditing&&(this.openTask=this.tasks.find(t=>t.path===e.path)??e)}async handleToggleComplete(e,t){if(!(e.readOnly||this.pendingPaths.has(e.path))){this.pendingPaths=new Set(this.pendingPaths).add(e.path),this.settling=new Set(this.settling).add(e.path),this.replaceTask(e.path,{...e,status:t?`completed`:`needs-action`});try{let n=await u.completeTask(e.path,t,this.i18nStore?.getLanguage?.());this.replaceTask(e.path,n),n.sendFailed&&this.toast(`invitations.notTold`,void 0,`error`),t&&!c(n)&&this.toast(`tasks.movedToNext`,{date:this.formatDue(n)})}catch(t){this.replaceTask(e.path,e),U(t)?(this.failed(`tasks.deletedElsewhere`,t),this.fetchTasks()):(console.error(`Failed to update task`,t),this.failed(`tasks.completeFailed`,t))}finally{let t=new Set(this.pendingPaths);t.delete(e.path),this.pendingPaths=t}}}handleSaved(e){let{task:t,created:n}=e.detail;this.mutationEpoch++;let r={...t,color:this.colorOf(t.calendarPath)};if(this.tasks=n?[r,...this.tasks]:this.tasks.map(e=>e.path===r.path?r:e),this.openTask=r,this.panelEditing=!1,this.shows(r))n&&this.showTaskInAddress(r.path);else if(n){let e=this.selectedCalendar===r.calendarPath?this.selectedCalendar:``;this.navigate(c(r)?`completed`:`all`,e,``)}else this.settling=new Set(this.settling).add(r.path)}async confirmDelete(e=!0){let t=this.taskToDelete;if(t&&!t.readOnly){this.taskToDelete=null;try{(await u.deleteTask(t.path,{notify:e,lang:this.i18nStore?.getLanguage?.()}))?.sendFailed&&this.toast(`invitations.notTold`,void 0,`error`),this.mutationEpoch++,this.tasks=this.tasks.filter(e=>e.path!==t.path),this.openTask?.path===t.path&&this.closePanel()}catch(e){console.error(`Failed to delete task`,e),this.failed(`tasks.deleteFailed`,e)}}}openListPrompt(e=null){this.listToRename=e,this.listPromptErrors={},this.listPromptOpen=!0}async handleListPromptSubmit(e){let t=String(e.detail?.name??``).trim(),n=this.listToRename;if(!t||t===n?.name)this.listPromptOpen=!1;else{this.listPromptBusy=!0;try{n?(await g.renameCalendar(n.path,t),this.mutationEpoch++,this.lists=this.lists.map(e=>e.path===n.path?{...e,name:t}:e)):await g.createCalendar(t,[`VTODO`]),this.listPromptOpen=!1,await this.fetchTasks()}catch(e){if(!W(e)){let e=n?`tasks.renameListFailed`:`tasks.createListFailed`;this.listPromptErrors={name:this.i18nStore?.t(e)??e}}}finally{this.listPromptBusy=!1}}}closeListMenu(e){e.currentTarget.closest(`alps-popup`)?.close()}async confirmDeleteList(){let e=this.listToDelete;if(!e)return;this.listToDelete=null;let t=this.username;try{if(await g.deleteCalendar(e.path),this.username!==t||(this.mutationEpoch++,this.lists=this.lists.filter(t=>t.path!==e.path),this.tasks=this.tasks.filter(t=>t.calendarPath!==e.path),this.openTask?.calendarPath===e.path&&this.closePanel(),!this.isConnected))return;if(this.selectedCalendar===e.path&&w()?.startsWith(`#/tasks`)){let e=this.hashFor(this.selectedList,``,this.searchQuery);h(e)||history.replaceState(history.state,``,e),this.parseHash(e)}await this.fetchTasks()}catch(e){this.failed(`tasks.deleteListFailed`,e)}}get canCreateTask(){return this.lists.some(e=>!e.readOnly)}async leavePanel(){let e=this.renderRoot?.querySelector(`task-panel`);return!e||e.confirmLeave()}leaveNewItem(){if(this.panelOpen&&this.panelEditing&&!this.openTask)return this.leavePanel().then(e=>(e&&this.closePanel(`none`),e))}async openCreate(){this.canCreateTask&&(this.mobileSidebarOpen=!1,await this.leavePanel()&&(this.panelOpen&&this.panelEditing&&!this.openTask&&(this.panelOpen=!1,await this.updateComplete),this.openTask=void 0,this.panelEditing=!0,this.panelOpen=!0))}async openPanel(e){this.panelOpen&&this.openTask?.path===e.path||await this.leavePanel()&&(this.openTask=e,this.panelEditing=!1,this.panelOpen=!0,this.showTaskInAddress(e.path))}closePanel(e=`replace`){let t=this.openTaskPath!==``&&this.addressTask===this.openTaskPath;this.panelOpen=!1,this.panelEditing=!1,this.openTask=void 0,t&&e!==`none`&&(this.addressTask=``,e===`back`&&this.taskEntry?(this.taskEntry=!1,history.back()):(this.taskEntry=!1,this.writeHash(this.hashFor(this.selectedList,this.selectedCalendar,this.searchQuery),`replace`)))}cancelEdit(){this.openTask?(this.panelEditing=!1,this.followOpenTask()):this.closePanel()}selectList(e){this.mobileSidebarOpen=!1,l(this.renderRoot),this.navigate(e,this.selectedCalendar,``)}selectCalendar(e){this.mobileSidebarOpen=!1,l(this.renderRoot),this.navigate(this.selectedList,this.selectedCalendar===e?``:e,this.searchQuery)}formatDue(e){return s(e,new Date,this.i18nStore?.t(`tasks.today`)??`Today`,this.i18nStore?.getIntlLanguage?.(),this.settingsStore?.getState().hourFormat)}failed(e,t){W(t)||this.toast(e,void 0,`error`)}toast(e,t,n){window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(e,t),type:n,duration:5e3}}))}handleSidebarResize(e){let t=e.detail.newWidth,n=t<Z;n!==this.sidebarCollapsed&&(this.sidebarCollapsed=n,this.settingsStore?.updateSettings({sidebarCollapsed:n})),this.sidebarWidth=n?Y:Math.min(Math.max(t,180),X)}get username(){return this.settingsStore?.getState().loginUsername||``}render(){let e=e=>this.i18nStore?.t(e)??e,t=Q.find(e=>e.id===this.selectedList)??Q[0],n=this.lists.find(e=>e.path===this.selectedCalendar)?.name??``,i=this.selectedCalendar||this.lists[0]?.path||``;return O`
            <alps-initial-loader ?hidden=${!this.showInitialLoader}></alps-initial-loader>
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
                                        ${Q.map(t=>{let n=this.countFor(t.id),r=t.id===this.selectedList&&!this.searchQuery;return O`
                                                <button
                                                    class="nav-item smart-list ${r?`active`:``}"
                                                    data-list=${t.id}
                                                    aria-current=${r?`page`:A}
                                                    title=${e(t.label)}
                                                    @click=${()=>this.selectList(t.id)}
                                                >
                                                    ${z(t.icon)}
                                                    <span class="label">${e(t.label)}</span>
                                                    ${n?O`<span class="count">${n}</span>`:``}
                                                </button>
                                            `})}
                                    </div>
                                    ${this.lists.length>0?O`
                                        <div class="calendar-lists">
                                            <alps-sidebar-heading heading=${e(`tasks.lists`)}></alps-sidebar-heading>
                                            ${this.lists.map(t=>O`
                                                <div class="task-list-row">
                                                    <button
                                                        type="button"
                                                        class="nav-item task-list ${t.path===this.selectedCalendar?`active`:``}"
                                                        data-path=${t.path}
                                                        aria-current=${t.path===this.selectedCalendar?`true`:A}
                                                        @click=${()=>this.selectCalendar(t.path)}
                                                    >
                                                        <alps-color-dot class="list-dot" color=${t.color}></alps-color-dot>
                                                        <span class="label">
                                                            <bdi>${t.name}</bdi>
                                                            ${t.delegated?O`<span class="list-delegation">${e(`calendar.delegated`)}</span>`:A}
                                                        </span>
                                                        ${t.readOnly?O`
                                                            <span role="img" aria-label=${e(`calendar.readOnly`)} title=${e(`calendar.readOnly`)}>${z(`lock`)}</span>
                                                        `:A}
                                                    </button>
                                                    ${t.readOnly||t.delegated?A:O`
                                                        <alps-popup align="end" position="bottom">
                                                            <alps-icon-btn slot="trigger" icon="dotsThreeCircleVertical" title=${e(`general.moreOptions`)}></alps-icon-btn>
                                                            <button type="button" class="dropdown-item" @click=${e=>{this.closeListMenu(e),this.openListPrompt(t)}}>
                                                                ${z(`pen`)} <span>${e(`calendar.rename`)}</span>
                                                            </button>
                                                            ${p(t.path)?A:O`
                                                                <button type="button" class="dropdown-item delete-list" @click=${e=>{this.closeListMenu(e),this.listToDelete=t}}>
                                                                    ${z(`trash`)} <span>${e(`tasks.delete`)}</span>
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
                        ${this.notConfigured?O`<alps-banner role="status">${e(`calendar.notConfigured`)}</alps-banner>`:``}
                        <div class="toolbar">
                            <h2>
                                ${this.searchQuery?e(`tasks.searchResults`):e(t.label)}
                                ${n?O`<span class="sub-title"><bdi>${n}</bdi></span>`:``}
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

                    ${this.panelOpen?O`
                        <task-panel
                            .task=${this.openTask}
                            ?editing=${this.panelEditing}
                            ?back=${this.isMobile}
                            ?pending=${!!this.openTask&&this.pendingPaths.has(this.openTask.path)}
                            .lists=${this.lists}
                            .defaultList=${i}
                            .scheduling=${this.scheduling}
                            @edit=${()=>{this.panelEditing=!0}}
                            @cancel-edit=${()=>this.cancelEdit()}
                            @close=${()=>this.closePanel(`back`)}
                            @saved=${this.handleSaved}
                            @conflict=${()=>void this.fetchTasks()}
                            @toggle-complete=${e=>void this.handleToggleComplete(e.detail.task,e.detail.done)}
                            @delete=${e=>{this.taskToDelete=e.detail.task}}
                        ></task-panel>
                    `:A}
                </div>
            </div>

            ${this.listPromptOpen?O`
                <ui-prompt
                    heading=${e(this.listToRename?`tasks.renameList`:`tasks.newList`)}
                    .fields=${[{id:`name`,label:e(`tasks.listName`),value:this.listToRename?.name,autofocus:!0}]}
                    .busy=${this.listPromptBusy}
                    .errors=${this.listPromptErrors}
                    @submit=${this.handleListPromptSubmit}
                    @cancel=${()=>{this.listPromptOpen=!1}}
                ></ui-prompt>
            `:``}

            ${this.listToDelete?O`
                <ui-confirm
                    heading=${e(`tasks.deleteList`)}
                    confirmText=${e(`tasks.delete`)}
                    isDanger
                    @confirm=${()=>void this.confirmDeleteList()}
                    @cancel=${()=>{this.listToDelete=null}}
                >${B(this.i18nStore,S(this.listToDelete)?`tasks.deleteMixedListConfirm`:`tasks.deleteListConfirm`,{name:O`<bdi>${this.listToDelete.name}</bdi>`})}</ui-confirm>
            `:``}

            ${this.taskToDelete&&r(this.taskToDelete,this.scheduling)?O`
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
            `:this.taskToDelete?O`
                <ui-confirm
                    heading=${e(`tasks.deleteTask`)}
                    message=${e(`tasks.deleteTaskConfirm`)}
                    confirmText=${e(`tasks.delete`)}
                    isDanger
                    @confirm=${()=>void this.confirmDelete()}
                    @cancel=${()=>{this.taskToDelete=null}}
                ></ui-confirm>
            `:``}
        `}};R([N({context:I})],$.prototype,`i18nStore`,void 0),R([N({context:H})],$.prototype,`settingsStore`,void 0),R([P()],$.prototype,`tasks`,void 0),R([P()],$.prototype,`lists`,void 0),R([P()],$.prototype,`selectedList`,void 0),R([P()],$.prototype,`selectedCalendar`,void 0),R([P()],$.prototype,`searchQuery`,void 0),R([P()],$.prototype,`loading`,void 0),R([P()],$.prototype,`showInitialLoader`,void 0),R([P()],$.prototype,`loadedScope`,void 0),R([P()],$.prototype,`pendingPaths`,void 0),R([P()],$.prototype,`settling`,void 0),R([P()],$.prototype,`panelOpen`,void 0),R([P()],$.prototype,`openTask`,void 0),R([P()],$.prototype,`panelEditing`,void 0),R([P()],$.prototype,`taskToDelete`,void 0),R([P()],$.prototype,`scheduling`,void 0),R([P()],$.prototype,`isSpinning`,void 0),R([P()],$.prototype,`listPromptOpen`,void 0),R([P()],$.prototype,`listPromptBusy`,void 0),R([P()],$.prototype,`listPromptErrors`,void 0),R([P()],$.prototype,`listToRename`,void 0),R([P()],$.prototype,`listToDelete`,void 0),R([P()],$.prototype,`sidebarWidth`,void 0),R([P()],$.prototype,`sidebarCollapsed`,void 0),R([P()],$.prototype,`isSidebarDragging`,void 0),R([P()],$.prototype,`isMobile`,void 0),R([P()],$.prototype,`mobileSidebarOpen`,void 0),R([P()],$.prototype,`notConfigured`,void 0),$=R([M(`tasks-page`)],$);export{$ as TasksPage};