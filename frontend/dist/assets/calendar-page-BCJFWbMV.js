import{C as e,a as t,c as n,d as r,h as i,l as a,m as o,o as s,s as c,t as l,u,v as d,x as f,y as p}from"./lit-L0IAGrW1.js";import{$t as ee,At as m,C as h,Ct as g,Dt as _,Et as v,Ft as te,Jt as y,Mt as ne,Nt as re,Ot as b,Pt as ie,Qt as ae,S as oe,St as se,Tt as x,Ut as ce,Xt as le,Yt as S,Zt as C,_t as ue,b as w,bt as T,c as de,d as fe,dt as E,en as pe,f as D,gt as me,ht as he,i as O,jt as ge,kt as _e,l as ve,mt as ye,nn as be,o as xe,p as Se,qt as Ce,r as we,rn as Te,s as Ee,t as De,tn as Oe,u as ke,ut as Ae,vt as k,w as je,wt as Me,x as Ne,xt as Pe,yt as Fe,zt as Ie}from"./index-tQJfIXqu.js";import{n as Le,t as Re}from"./task-panel-C-4zTtmB.js";import{a as A,h as ze,n as j,t as M,x as N}from"./alps-button-BP36vnst.js";import{C as Be,D as Ve,E as He,S as Ue,c as We,i as Ge,l as Ke,n as qe,o as Je,p as Ye,s as Xe}from"./settings-store-BTZRmOsy.js";import{a as Ze,i as Qe,n as $e,r as et,s as tt}from"./alps-input-C5qIR77u.js";import{c as P,l as nt,n as F,o as I}from"./fetch-utils-DFBfP4ho.js";import"./alps-detail-panel-CXxsXUVM.js";import"./alps-textarea-jXlrwmPv.js";import"./alps-address-input-BQuDZxIQ.js";var rt=`application/x-alps-calendar-event`,L,R,it=3,at=e`
    button[draggable="true"] {
        cursor: grab;
        -webkit-user-select: none;
        user-select: none;
    }
    [data-event-drop] {
        outline: 2px solid var(--accent-color, #2563eb);
        outline-offset: -2px;
    }
    /* The chip in hand leaves a faded copy where it was. */
    [draggable="true"][data-event-dragged] {
        opacity: 0.4;
    }
    .event-drag-image {
        position: fixed;
        inset-block-start: -10000px;
        inset-inline-start: 0;
        padding: 12px;
        pointer-events: none;
    }
    @media (forced-colors: active) {
        [data-event-drop] { outline-color: Highlight; }
    }
`;function ot(e){let{path:t,etag:n,readOnly:r,role:i,organizer:a}=e.task??e;return!!t&&!!n&&!n.startsWith(`W/`)&&!r&&i!==`attendee`&&(!a||i===`organizer`)}function st(e,t,n,r=0){if(!e.dataTransfer||!ot(t)){e.preventDefault();return}let i=e.currentTarget instanceof HTMLElement?e.currentTarget:void 0;L={event:t,day:n,minuteOffset:r,source:i},e.dataTransfer.setData(rt,`1`),e.dataTransfer.effectAllowed=`move`,i&&(ct(e,i),i.setAttribute(`data-event-dragged`,``))}function ct(e,t){let n=t.getRootNode();if(typeof e.dataTransfer?.setDragImage!=`function`||!(n instanceof ShadowRoot||n instanceof Document))return;let r=t.getBoundingClientRect();if(!r.width||!r.height)return;let i=document.createElement(`div`);i.className=`event-drag-image`,i.setAttribute(`aria-hidden`,`true`);let a=t.cloneNode(!0);a.removeAttribute(`id`),a.style.inlineSize=`${r.width}px`,a.style.blockSize=`${r.height}px`;let o=getComputedStyle(t).direction===`rtl`;a.style.transform=`rotate(${o?-3:it}deg)`,a.style.margin=`0`,a.style.boxShadow=`0 6px 16px rgba(0, 0, 0, 0.25)`,i.append(a),(n instanceof Document?n.body:n).append(i),e.dataTransfer.setDragImage(i,e.clientX-r.left+12,e.clientY-r.top+12),setTimeout(()=>i.remove())}function lt(e){R!==e&&(R?.removeAttribute(`data-event-drop`),R=e,R?.setAttribute(`data-event-drop`,``))}function ut(){L?.source?.removeAttribute(`data-event-dragged`),L=void 0,lt(void 0)}function dt(e,t){return L&&e.dataTransfer?.types.includes(rt)&&(t===`day`||t===`all-day`===g(L.event))}function ft(e,t){dt(e,t)&&(e.preventDefault(),e.dataTransfer.dropEffect=`move`,lt(e.currentTarget))}function pt(e){e.currentTarget===R&&(e.relatedTarget instanceof Node&&R?.contains(e.relatedTarget)||lt(void 0))}function mt(e,t,n,r){if(!L||!dt(e,n)||e.dataTransfer?.getData(rt)!==`1`)return;e.preventDefault(),e.stopPropagation();let{event:i,day:a,minuteOffset:o}=L,s=r===void 0?void 0:Math.max(0,Math.min(1425,Math.round((r-o)/15)*15)),c=e.currentTarget;ut(),c.dispatchEvent(new CustomEvent(`reschedule-event`,{detail:{event:i,move:{date:t,minutes:s,from:a}},bubbles:!0,composed:!0}))}function ht(e){return Date.parse(`${x(e)}T00:00:00Z`)}function gt(e){let t=e.slice(0,19);return Date.parse(`${t}Z`)}function _t(e,t,n){let r=n?ht(n):e;return r>e?{day:r,clock:0}:{day:e,clock:t}}function vt(e,t,n,r){let i=ht(n.date);if(e.floating&&!g(e)){let r=gt(t.start),a=gt(e.start),o=gt(e.end);if(![r,a,o].every(Number.isFinite)||o<a)return;let s=Date.parse(`${t.start.slice(0,10)}T00:00:00Z`),c=_t(s,r-s,n.from),l=i-c.day,u=n.minutes===void 0?0:n.minutes*6e4-c.clock;if(l===0&&u===0)return;let d=a+l+u;return d===a?void 0:{start:new Date(d).toISOString().slice(0,19),end:new Date(d+(o-a)).toISOString().slice(0,19)}}let a=new Date(t.start),o=new Date(e.start),s=new Date(e.end);if(![a,o,s].every(e=>Number.isFinite(+e))||s<o)return;let c;if(g(e))c=new Date(+o+i-_t(+a,0,n.from).day);else{let e=_t(ht(r.date(a)),r.clockMilliseconds(a),n.from),t=i-e.day,s=n.minutes===void 0?0:n.minutes*6e4-e.clock;if(t===0&&s===0)return;let l=new Date(ht(r.date(o))+t+r.clockMilliseconds(o)+s),u=new Date(`${l.toISOString().slice(0,10)}T00:00:00`);c=r.atTime(u,l.getUTCHours(),l.getUTCMinutes(),l.getUTCSeconds(),l.getUTCMilliseconds())}if(+c!=+o)return{start:c.toISOString(),end:new Date(+c+(+s-o)).toISOString()}}function yt(e,t,n){let r=Ie(e);if(!r)return;let i=e.allDay?r:n.date(r);if(x(i)===x(t.date))return;if(e.allDay)return`${x(t.date)}T00:00:00Z`;let a=n.minutes(r);return n.atTime(t.date,Math.floor(a/60),a%60,r.getSeconds(),r.getMilliseconds()).toISOString()}var bt=e`
    [data-push-updated] {
        box-shadow: inset 0 0 0 2px currentColor;
    }
    @media (forced-colors: active) {
        [data-push-updated]:not(:focus-visible) {
            outline: 2px solid Highlight;
            outline-offset: -2px;
        }
    }
`;function xt(e){return`${e.path}\0${e.recurrenceId??``}`}function St(e){return JSON.stringify([e.summary,e.start,e.end,e.allDay,e.eventState,e.status,e.location,e.description,e.conferenceLink,e.eventUrl,e.classification,e.organizer,e.attendees,e.reminders,e.otherReminders])}function Ct(e,t,n){let r=new Map(e.filter(e=>!e.task&&n.has(e.calendarPath)).map(e=>[xt(e),St(e)])),i=new Set;for(let e of t){if(e.task||!n.has(e.calendarPath))continue;let t=xt(e);r.get(t)!==St(e)&&i.add(t)}return i}function wt(e){let t=e.get(`eventPath`),n=e.get(`eventUID`);if(t&&n)return{path:t,uid:n,occurrence:e.get(`occurrence`)||void 0,edit:e.get(`edit`)===`1`}}function Tt(e,t){let[n,r]=e.split(`?`),i=new URLSearchParams(r);return i.set(`eventPath`,t.path),i.set(`eventUID`,t.uid),t.occurrence?i.set(`occurrence`,t.occurrence):i.delete(`occurrence`),t.edit?i.set(`edit`,`1`):i.delete(`edit`),`${n}?${i}`}function z(e,t){if(!t)return e;if(`event`in t)return Tt(e,t.event);let[n,r]=e.split(`?`),i=new URLSearchParams(r);return i.set(`task`,t.task),`${n}?${i}`}function Et(e,t=!1){return{path:e.path,uid:e.uid,occurrence:e.recurrenceId||void 0,edit:t}}function Dt(e,t){return!t.task&&t.path===e.path&&t.uid===e.uid&&(t.recurrenceId||void 0)===e.occurrence}var Ot=0,kt=class extends d{constructor(...e){super(...e),this.options=[],this.value=``,this.label=``,this.name=`alps-toggle-${++Ot}`}static{this.styles=[j,e`
    :host {
      display: inline-flex;
    }

    .group {
      display: flex;
      flex: 1;
      box-sizing: border-box;
      background-color: var(--bg-secondary, #f3f4f6);
      border-radius: var(--radius-md, 6px);
      padding: 2px;
      border: 1px solid var(--border-color, #e5e7eb);
    }

    label {
      position: relative;
      padding: 4px var(--toggle-padding-inline, 16px);
      border-radius: var(--radius-sm, 4px);
      cursor: pointer;
      font-family: inherit;
      font-size: 13px;
      font-weight: 500;
      line-height: normal;
      text-align: center;
      color: var(--text-secondary, #4b5563);
      transition: background-color 0.2s, color 0.2s, box-shadow 0.2s;
    }

    @media (pointer: coarse) {
      label {
        box-sizing: border-box;
        min-block-size: 44px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
    }

    label:has(:checked) {
      background-color: var(--bg-primary, #ffffff);
      color: var(--text-primary, #111827);
      box-shadow: var(--lift-shadow, 0 1px 3px rgba(0,0,0,0.1));
    }

    label:has(:focus-visible) {
      outline: 2px solid var(--accent-color, #005A9E);
      outline-offset: 2px;
    }

    /* Out of sight, not out of reach: the radio still takes the focus and
       the keys, and the label is what shows. */
    input {
      position: absolute;
      inset: 0;
      inline-size: 100%;
      block-size: 100%;
      margin: 0;
      opacity: 0;
      cursor: pointer;
    }

    @media (forced-colors: active) {
      label:has(:checked) {
        forced-color-adjust: none;
        background-color: Highlight;
        color: HighlightText;
      }
    }

    :host([full-width]) {
      display: flex;
      width: 100%;
    }

    :host([full-width]) label {
      flex: 1;
    }
  `]}render(){return f`
      <div class="group" role="radiogroup" aria-label=${this.label||p}>
        ${this.options.map(e=>f`
          <label>
            <input
              type="radio"
              name=${this.name}
              .value=${e.value}
              .checked=${t(this.value===e.value)}
              @change=${()=>this._select(e.value)}
            >${e.label}
          </label>
        `)}
      </div>
    `}focus(e){(this.renderRoot.querySelector(`input[type="radio"]:checked`)??this.renderRoot.querySelector(`input[type="radio"]`))?.focus(e)}_select(e){this.value!==e&&(this.value=e,this.dispatchEvent(new CustomEvent(`change`,{detail:{value:e}})))}};M([u({type:Array})],kt.prototype,`options`,void 0),M([u({type:String})],kt.prototype,`value`,void 0),M([u({type:String})],kt.prototype,`label`,void 0),kt=M([r(`alps-toggle`)],kt);var At={DAILY:`calendar.repeatDaily`,WEEKLY:`calendar.repeatWeekly`,MONTHLY:`calendar.repeatMonthly`,YEARLY:`calendar.repeatYearly`},jt={SU:0,MO:1,TU:2,WE:3,TH:4,FR:5,SA:6};function Mt(e,t,n,r){let i=g(e),a=new Intl.DateTimeFormat(r,i?{dateStyle:`medium`,timeZone:`UTC`}:{dateStyle:`medium`,timeStyle:`medium`,timeZone:n.name}),o=i?new Date(e.start):n.parseEventTime(e.start,t),s=i?new Date(e.end):n.parseEventTime(e.end,t);i&&s>o&&s.setUTCDate(s.getUTCDate()-1);let c=a.format(o),l=a.format(s);return c===l?c:`${c} – ${l}`}function Nt(e,t){return!!e&&!!t&&e.frequency===t.frequency&&e.interval===t.interval&&e.count===t.count&&e.untilDate===t.untilDate&&(e.weekdays??[]).join(`,`)===(t.weekdays??[]).join(`,`)}function Pt(e){return(e??[]).map(e=>`${e.amount} ${e.unit} (${e.when})`).join(`, `)}function Ft(e,t){let n=(e??[]).map(e=>Re(e,t.i18nStore));return new Intl.ListFormat(t.i18nStore?.getIntlLanguage?.(),{type:`unit`,style:`short`}).format(n)}function It(e,t,n){let r=n.i18nStore,i=(e,t)=>r?.t(e,t)??e,a=r?.getIntlLanguage?.(),o=Object.keys(At).find(e=>t===`FREQ=${e}`);if(e??=o&&{frequency:o,interval:1},!e)return t?void 0:i(`calendar.repeatNone`);let s=[e.interval>1?i(`calendar.repeatEvery.${e.frequency}`,{count:e.interval}):i(At[e.frequency])];if(e.weekdays?.length&&s.push(new Intl.ListFormat(a,{type:`conjunction`}).format(e.weekdays.map(e=>i(`calendar.days.${jt[e]}`)))),e.count&&s.push(i(`calendar.repeatEndsAfter`,{count:e.count})),e.untilDate){let t=new Intl.DateTimeFormat(a,{dateStyle:`medium`,timeZone:`UTC`}).format(new Date(`${e.untilDate}T00:00:00Z`));s.push(i(`calendar.repeatEndsOn`,{date:t}))}return s.join(` · `)}function Lt(e,t,n,r,i={}){let a=[],o=(e,t,n=``,r=``)=>{n!==r&&a.push({key:e,label:t,draft:n,latest:r})},s=t.role!==`attendee`&&(!t.organizer||t.role===`organizer`);if(o(`summary`,`calendar.summary`,e.summary,t.summary),Date.parse(e.start)!==Date.parse(t.start)||Date.parse(e.end)!==Date.parse(t.end)||g(e)!==g(t)){let o=e=>{let a=Mt(e,!!t.floating,i.zone??y,n);return g(e)&&r?`${r} · ${a}`:a},s=o(e),c=o(t);a.push({key:`time`,label:`calendar.conflict.dateTime`,draft:s===c?`${e.start} – ${e.end}`:s,latest:s===c?`${t.start} – ${t.end}`:c})}o(`location`,`calendar.location`,e.location,t.location),e.conferenceLink!==void 0&&s&&o(`conferenceLink`,`calendar.meetingLink`,e.conferenceLink,t.conferenceLink),e.classification!==void 0&&o(`classification`,`calendar.classification`,e.classification,t.classification),e.reminders!==void 0&&Pt(e.reminders)!==Pt(t.reminders)&&a.push({key:`reminders`,label:`calendar.reminders.title`,draft:Ft(e.reminders,i),latest:Ft(t.reminders,i)}),o(`description`,`calendar.description`,e.description,t.description);let c=(e,t,n)=>{let r=It(e,t,i),o=It(n.repeat,n.rrule,i),s=i.i18nStore?.t(`calendar.repeatCustom`)??`calendar.repeatCustom`;a.push(r===void 0&&o===void 0?{key:`rrule`,label:`calendar.repeat`,draft:t??``,latest:n.rrule??``}:{key:`rrule`,label:`calendar.repeat`,draft:r??s,latest:o??s})};if(e.replaceRepeat?c(e.repeatDraft,void 0,t.seriesMaster??t):e.recurrenceId||(e.repeatDraft?Nt(e.repeatDraft,t.repeat)||c(e.repeatDraft,void 0,t):(e.rrule??``)!==(t.rrule??``)&&c(e.rrule&&e.rrule===i.opened?.rrule?i.opened.repeat:void 0,e.rrule,t)),e.attendees&&s){let n=e=>(e??[]).map(he).sort().join(`, `);o(`attendees`,`invitations.guests`,n(e.attendees),n(t.attendees))}return a}function Rt(e,t,n){let r={etag:t,resolveFields:n,recurrenceId:e.recurrenceId,following:e.following,notify:e.notify,lang:e.lang};for(let t of n)switch(t){case`time`:Object.assign(r,{start:e.start,end:e.end,allDay:e.allDay,timeZone:e.timeZone});break;case`rrule`:Object.assign(r,{rrule:e.rrule,repeatDraft:e.repeatDraft,replaceRepeat:e.replaceRepeat});break;case`reminders`:r.reminders=e.reminders?.map(({amount:e,unit:t,when:n})=>({amount:e,unit:t,when:n}));break;case`attendees`:r.attendees=e.attendees;break;case`conferenceLink`:r.conferenceLink=e.conferenceLink;break;case`classification`:r.classification=e.classification;break;default:r[t]=e[t]}return r}function zt(e,t){let n=new Intl.DateTimeFormat(e,{hour:`numeric`,minute:`2-digit`,hourCycle:`h12`,timeZone:`UTC`}),r=t?n:new Intl.DateTimeFormat(e,{hour:`2-digit`,minute:`2-digit`,hourCycle:`h23`,timeZone:`UTC`}),i=(e,t=0)=>new Date(Date.UTC(2e3,0,1,e,t)),a=t=>t.normalize(`NFKC`).replace(/\p{Bidi_Control}/gu,``).replace(/\s+/g,` `).trim().toLocaleLowerCase(e),o=e=>a(n.formatToParts(i(e)).find(e=>e.type===`dayPeriod`)?.value??``),s=[{marker:o(1),offset:0},{marker:o(13),offset:12},...[`a.m.`,`a.m`,`am`,`a`].map(e=>({marker:e,offset:0})),...[`p.m.`,`p.m`,`pm`,`p`].map(e=>({marker:e,offset:12}))].filter(({marker:e})=>e).sort((e,t)=>t.marker.length-e.marker.length),c=new Intl.NumberFormat(e,{useGrouping:!1}),l=Array.from({length:10},(e,t)=>a(c.format(t))),u=e=>String(e).padStart(2,`0`);return{format(e){if(!e)return``;let[t,n]=e.split(`:`).map(Number);return r.format(i(t,n))},parse(e){let n=[...a(e)].map(e=>{let t=l.indexOf(e);return t<0?e:String(t)}).join(``),r;for(let e of s){if(n.startsWith(e.marker))n=n.slice(e.marker.length).trim();else if(n.endsWith(e.marker))n=n.slice(0,-e.marker.length).trim();else continue;r=e.offset;break}let i=/^(\d{1,2})[.:,](\d{2})$/.exec(n),o=/^(\d{1,2})(\d{2})?$/.exec(n),c=i??o;if(!c)return;let d=Number(c[1]),f=Number(c[2]??`0`);if(!(f>59||d>23)){if(r!==void 0){if(d<1||d>12)return;d=d%12+r}else if(t&&d>=1&&d<=12)return;return`${u(d)}:${u(f)}`}}}}var Bt=typeof Intl.supportedValuesOf==`function`?Intl.supportedValuesOf(`timeZone`):[],Vt=[`DAILY`,`WEEKLY`,`MONTHLY`,`YEARLY`],Ht=[`MO`,`TU`,`WE`,`TH`,`FR`,`SA`,`SU`],Ut=9999;function Wt(e,t){return e.frequency===t?.frequency&&e.interval===t.interval&&e.count===t.count&&e.untilDate===t.untilDate&&(e.weekdays??[]).join(`,`)===(t.weekdays??[]).join(`,`)}function Gt(e){let t=new Date(e);return Number.isNaN(+t)?e:t.toISOString()}function Kt(e){let t=e?.replace(/^"|"$/g,``);return!!t&&!t.startsWith(`W/`)}var B=class extends d{constructor(...e){super(...e),this.displayZone=y,this.initialFocus=`title`,this.hasCreation=!1,this.fieldZone=y,this.hasTimedFields=!1,this.editingSeries=!1,this.editingOccurrence=!1,this.editingFollowing=!1,this.calendars=[],this.defaultEventCalendar=``,this.back=!1,this.scheduling=`email`,this.summary=``,this.location=``,this.conferenceLink=``,this.classification=``,this.calendarPath=``,this.description=``,this.startDate=``,this.startTime=``,this.endDate=``,this.endTime=``,this.timeDrafts={},this.invalidTimes={},this.isAllDay=!1,this.isSaving=!1,this.rruleFreq=``,this.originalRRule=``,this.repeatInterval=`1`,this.repeatDays=[],this.repeatEnd=`never`,this.repeatCount=`1`,this.repeatUntil=``,this.creationZone=`UTC`,this.browserZone=`UTC`,this.creationZoneOptions=[],this.reminders=[],this.remindersChanged=!1,this.attendees=[],this.resourceTypes=new Map,this.askNotify=!1,this.calendarChosen=!1,this.clock=new Te(this),this.askDiscard=!1,this.finished=!1,this.opened=``,this.unsavedEdit=new De(this,()=>this.dirty),this.handleCreationChange=e=>{this.hasCreation=e.target.assignedElements({flatten:!0}).length>0},this.handleCancel=async()=>{await this.confirmLeave()&&this.dispatchEvent(new CustomEvent(`cancel-edit`))},this.suggestGuests=async e=>(await k.directorySuggestions(e)).map(e=>({...e,description:e.userType?this.resourceLabel(e.userType):void 0})),this.selectGuest=e=>{let{address:t,userType:n}=e.detail;n&&(this.resourceTypes=new Map(this.resourceTypes).set(t.toLowerCase(),n))}}static{this.availabilityDelay=600}static{this.styles=[j,je,e`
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
            .actions {
                display: flex;
                justify-content: flex-end;
                gap: 8px;
                width: 100%;
            }
            .form-group {
                margin-bottom: 16px;
            }
            .form-group label {
                display: block;
                font-size: 14px;
                font-weight: 500;
                margin-bottom: 6px;
                color: var(--text-primary, #111827);
            }
            .form-group.all-day {
                display: flex;
                align-items: center;
                gap: 8px;
            }
            .form-group.all-day label {
                margin-bottom: 0;
                cursor: pointer;
            }
            .form-row {
                display: flex;
                gap: 12px;
            }
            .form-row > div {
                flex: 1;
                min-inline-size: 0;
            }
            .time-announcement {
                position: absolute;
                inline-size: 1px;
                block-size: 1px;
                overflow: hidden;
                clip-path: inset(50%);
            }
            .repeat-options fieldset {
                border: 0;
                padding: 0;
                margin-inline: 0;
                min-inline-size: 0;
            }
            .repeat-options legend {
                font-size: 14px;
                font-weight: 500;
                margin-block-end: 6px;
            }
            .repeat-options .number {
                inline-size: 7rem;
                max-inline-size: 100%;
            }
            .repeat-days {
                display: flex;
                flex-wrap: wrap;
                gap: 0 12px;
            }
            .repeat-choice {
                display: flex;
                align-items: center;
                gap: 6px;
            }
            .repeat-choice label {
                display: inline-flex;
                align-items: center;
                margin-block-end: 0;
                min-block-size: 2rem;
            }
            .repeat-zone, .times-zone {
                font-size: 0.875rem;
                color: var(--text-secondary, #4b5563);
            }
            .times-zone {
                margin-block: 0 16px;
            }
            alps-input {
                width: 100%;
            }
            .conflict-review { margin-block-end: 12px; }
            .conflict-review h3 { font-size: 15px; margin-block: 0 8px; }
            .conflict-review .buttons { display: flex; flex-wrap: wrap; gap: 8px; }
            .conflict-field { margin-block: 12px; }
            .conflict-field label { font-weight: 600; }
            .conflict-field dl { margin-block: 4px 8px; }
            .conflict-field dt { color: var(--text-secondary); font-size: 13px; }
            .conflict-field dd {
                margin-inline-start: 0;
                margin-block-end: 4px;
                white-space: pre-wrap;
                overflow-wrap: anywhere;
            }
        `]}willUpdate(){if(!this.hasUpdated){this.hasCreation=[...this.children].some(e=>e.getAttribute(`slot`)===`creation`),this.start();return}if(this.fieldZone===this.displayZone||!this.event||this.event.floating||!this.startDate||!this.endDate)return;if(this.isAllDay){this.hasTimedFields||(this.fieldZone=this.displayZone);return}if(this.timeDrafts.start!==void 0||this.timeDrafts.end!==void 0)return;let e=this.formState()===this.opened,t=this.formTimes();this.fieldZone=this.displayZone,this.showTimes(t),this.drawn={fields:this.timeFields(),times:t},e&&(this.opened=this.formState())}start(){this.fieldZone=this.displayZone;let e=e=>e.toString().padStart(2,`0`);this.calendarChosen=!1,this.askNotify=!1,this.notifyRefused=void 0,this.conversion=void 0,this.conflict=void 0,this.timeDrafts={},this.invalidTimes={},this.announcedTimeError=void 0,this.browserZone=Intl.DateTimeFormat().resolvedOptions().timeZone||`UTC`,this.creationZone=Xe(this.settingsStore?.getState().calendarDisplayZone)||this.browserZone,this.creationZoneOptions=[...new Set([this.creationZone,this.browserZone,`UTC`,...Bt])].sort().map(e=>({value:e,label:e})),this.resetRepeat(),this.attendees=(this.event?.attendees??[]).map(he);let t=new Map;for(let e of this.event?.attendees??[])e.userType&&t.set(e.email.toLowerCase(),e.userType);if(this.resourceTypes=t,this.conferenceLink=this.event?.conferenceLink??``,this.classification=this.event?.classification??``,this.reminders=this.event?.reminders??[],this.remindersChanged=!1,this.event){let t=this.event;this.summary=this.event.summary||``,this.location=this.event.location||``,this.description=this.event.description||``,this.calendarPath=this.event.calendarPath||(this.calendars.length>0?this.calendars[0].path:``);let n=g(this.event);if(this.isAllDay=n,n){let n=new Date(t.start);this.startDate=`${n.getUTCFullYear()}-${e(n.getUTCMonth()+1)}-${e(n.getUTCDate())}`,this.startTime=`00:00`;let r=new Date(t.end);r.setUTCDate(r.getUTCDate()-1),this.endDate=`${r.getUTCFullYear()}-${e(r.getUTCMonth()+1)}-${e(r.getUTCDate())}`,this.endDate<this.startDate&&(this.endDate=this.startDate),this.endTime=`00:00`}else this.event.floating?(this.startDate=t.start.slice(0,10),this.startTime=t.start.slice(11,16),this.endDate=t.end.slice(0,10),this.endTime=t.end.slice(11,16)):this.showTimes(t)}else{this.summary=``,this.location=``,this.description=``,this.calendarPath=this.initialCalendarPath();let t=new Date,n=this.initialDate??this.displayZone.date(t);if(this.initialAllDay===void 0?this.initialDate&&this.initialHour===void 0&&n.getHours()===0&&n.getMinutes()===0:this.initialAllDay)this.isAllDay=!0,this.startDate=x(n),this.startTime=`00:00`,this.endDate=this.startDate,this.endTime=`00:00`;else{this.isAllDay=!1;let r=1440,i=t=>`${e(Math.floor(t/60)%24)}:${e(t%60)}`,a=this.initialDate?(this.initialHour??n.getHours())*60+(this.initialHour===void 0?n.getMinutes():0):(Math.floor(this.displayZone.minutes(t)/60)+1)*60;a>=r&&(n=C(n));let o=a%r+We(this.settingsStore?.getState().calendarEventDuration);this.startDate=x(n),this.startTime=i(a),this.endDate=x(o>=r?C(n):n),this.endTime=i(o)}}let n=this.event&&!this.isAllDay&&!this.event.floating?{start:Gt(this.event.start),end:Gt(this.event.end)}:void 0;this.drawn=n&&{fields:this.timeFields(),times:n},this.hasTimedFields=!this.isAllDay,this.opened=this.formState()}connectedCallback(){super.connectedCallback(),this.hasAttribute(`role`)||this.setAttribute(`role`,`region`)}firstUpdated(){if(this.initialFocus===`creation`){this.focusCreation();return}let e=this.renderRoot.querySelector(`#event-summary`);e&&e.updateComplete.then(()=>e.focus())}async focusCreation(){let e=this.renderRoot.querySelector(`alps-detail-panel`),t=this.renderRoot.querySelector(`slot[name="creation"]`)?.assignedElements()[0];t&&(await e?.updateComplete,await t.updateComplete,this.isConnected&&t.isConnected&&t.focus())}updated(e){let t=this.event?this.event.summary||this.i18nStore?.t(`calendar.noTitle`):this.i18nStore?.t(`calendar.newEvent`);if(t&&this.getAttribute(`aria-label`)!==t&&this.setAttribute(`aria-label`,t),this.event||!e.has(`calendars`)&&!e.has(`defaultEventCalendar`)||this.calendarChosen&&this.canSaveToCalendar||(this.calendarChosen=!1,this.calendarPath=this.initialCalendarPath()),e.has(`conflict`)){let t=e.get(`conflict`);this.conflict&&(!t||!!t.latest!=!!this.conflict.latest)&&this.renderRoot.querySelector(`#event-conflict-heading`)?.focus()}this.followAvailability()}disconnectedCallback(){super.disconnectedCallback(),clearTimeout(this.availabilityTimer),this.availabilityRead?.abort(),this.availabilityKey=void 0,this.availability=void 0}followAvailability(){let e=this.readsAvailability?this.availabilityInput():void 0,t=e&&JSON.stringify(e);t!==this.availabilityKey&&(this.availabilityKey=t,clearTimeout(this.availabilityTimer),this.availabilityRead?.abort(),this.availability&&=void 0,e&&t&&(this.availabilityTimer=setTimeout(()=>void this.readAvailability(e,t),this.constructor.availabilityDelay)))}get readsAvailability(){return this.canChangeGuests&&!(!this.editingOccurrence&&this.event?.seriesDetailsOnly)}async readAvailability(e,t){let n=new AbortController;this.availabilityRead=n;try{let r=await k.checkAvailability(e,n.signal);n.signal.aborted||(this.availability={key:t,result:r})}catch{}}availabilityNote(e){let t=this.availability?.key===this.availabilityKey?this.availability?.result:void 0;if(t?.status!==`ok`)return;let n=t.guests?.find(t=>t.email.toLowerCase()===e)?.status;return n===`free`||n===`busy`?this.i18nStore?.t(`calendar.availability.${n}`):void 0}formState(){return JSON.stringify([this.summary,this.location,this.conferenceLink,this.classification,this.description,this.calendarChosen&&this.calendarPath,this.startDate,this.startTime,this.endDate,this.endTime,this.timeDrafts,this.isAllDay,this.rruleFreq,this.repeatInterval,this.repeatDays,this.repeatEnd,this.repeatCount,this.repeatUntil,this.creationZone,this.reminders,this.attendees])}get dirty(){return!this.hasUpdated||this.finished?!1:(this.shadowRoot?.querySelector(`alps-address-input.guests`)?.hasPendingAddress??!1)||this.formState()!==this.opened}confirmLeave(){return this.isSaving?Promise.resolve(!1):this.dirty?(this.answerDiscard?.(!1),this.askDiscard=!0,new Promise(e=>{this.answerDiscard=e})):Promise.resolve(!0)}settleDiscard(e){this.askDiscard=!1;let t=this.answerDiscard;this.answerDiscard=void 0,t?.(e)}showTimes(e){let t=e=>e.toString().padStart(2,`0`),n=this.fieldZone,r=new Date(e.start),i=new Date(e.end);this.startDate=x(n.date(r)),this.endDate=x(n.date(i));let a=e=>{let r=n.minutes(e);return`${t(Math.floor(r/60))}:${t(r%60)}`};this.startTime=a(r),this.endTime=a(i)}timeFields(){return{...this.wallTimes(),allDay:this.isAllDay}}availabilityInput(){let e=this.attendees.map(e=>b(e)?.email.toLowerCase()).filter(e=>!!e);if(e.length===0||!this.startDate||!this.endDate)return;let t=[...new Set(e)].map(e=>({email:e}));if(this.creatingTimedEvent){let{start:e,end:n}=this.wallTimes();return e<n?{start:e,end:n,timeZone:this.creationZone,attendees:t}:void 0}let n,r;if(this.isAllDay)n=this.fieldZone.startOfDay(new Date(`${this.startDate}T00:00:00`)),r=this.fieldZone.startOfDay(C(new Date(`${this.endDate}T00:00:00`)));else{let e=this.formTimes();n=this.fieldZone.parseEventTime(e.start,this.event?.floating),r=this.fieldZone.parseEventTime(e.end,this.event?.floating)}if(n<r)return{start:n.toISOString(),end:r.toISOString(),attendees:t}}formTimes(){let{start:e,end:t}=this.wallTimes(),n=this.drawn?.fields.allDay===this.isAllDay?this.drawn:void 0;if(this.isAllDay){if(n&&n.fields.start===e&&n.fields.end===t)return{...n.times};let r=new Date(`${this.endDate}T00:00:00.000Z`);return r.setUTCDate(r.getUTCDate()+1),{start:`${this.startDate}T00:00:00.000Z`,end:r.toISOString()}}if(this.event?.floating){let{start:n,end:r}=this.event;return{start:n.slice(0,16)===e?n:`${e}:00`,end:r.slice(0,16)===t?r:`${t}:00`}}let r=(e,t)=>{let[n,r]=(t||`00:00`).split(`:`).map(Number);return this.fieldZone.atTime(new Date(`${e}T00:00:00`),n,r).toISOString()};return{start:n&&n.fields.start===e?n.times.start:r(this.startDate,this.startTime),end:n&&n.fields.end===t?n.times.end:r(this.endDate,this.endTime)}}setStart(e){Object.assign(this,e),e.isAllDay===!1&&(this.hasTimedFields=!0),this.startDate&&this.endDate<this.startDate&&(this.endDate=this.startDate),!this.isAllDay&&this.startDate&&this.endDate===this.startDate&&this.startTime&&this.endTime&&this.endTime<this.startTime&&(this.endTime=this.startTime,(this.timeDrafts.end!==void 0||this.invalidTimes.end)&&(this.timeDrafts={...this.timeDrafts,end:void 0},this.invalidTimes={...this.invalidTimes,end:!1},this.announcedTimeError===`end`&&(this.announcedTimeError=void 0)))}get timeEntry(){return zt(this.i18nStore?.getIntlLanguage?.(),this.clock.hour12)}updateTimeDraft(e,t){this.timeDrafts={...this.timeDrafts,[e]:t},this.invalidTimes[e]&&this.timeEntry.parse(t)&&(this.invalidTimes={...this.invalidTimes,[e]:!1},this.announcedTimeError===e&&(this.announcedTimeError=void 0))}commitTime(e){let t=this.timeDrafts[e];if(t===void 0)return!0;let n=this.timeEntry.parse(t);return this.invalidTimes={...this.invalidTimes,[e]:n===void 0},n!==void 0&&(this.timeDrafts={...this.timeDrafts,[e]:void 0},e===`start`?this.setStart({startTime:n}):this.endTime=n,!0)}timeLabel(e){return this.i18nStore?.t(e===`start`?`calendar.startTime`:`calendar.endTime`)}renderTimeField(e,t,n,r=!1){let i=`event-${e}-time`,a=n.format(`13:15`);return f`
            <div class="form-group">
                <label for=${i}>${this.i18nStore?.t(`calendar.time`)}</label>
                <alps-input
                    id=${i}
                    label=${this.timeLabel(e)}
                    input-dir="ltr"
                    input-mode=${this.clock.hour12?`text`:`decimal`}
                    placeholder=${a}
                    ?disabled=${r}
                    .errorMessage=${this.invalidTimes[e]?this.i18nStore?.t(`calendar.invalidTime`,{example:a}):``}
                    .value=${this.timeDrafts[e]??n.format(t)}
                    required
                    @input=${t=>this.updateTimeDraft(e,t.target.value)}
                    @change=${()=>{this.announcedTimeError=this.commitTime(e)?void 0:e}}
                ></alps-input>
            </div>
        `}endsBeforeStart(){if(this.isAllDay)return this.endDate<this.startDate;if(this.creatingTimedEvent||this.event?.floating){let{start:e,end:t}=this.wallTimes();return t<e}let{start:e,end:t}=this.formTimes();return new Date(t).getTime()<new Date(e).getTime()}get othersMeeting(){let e=this.event;return e?.role===`attendee`||!!e?.organizer&&e.role!==`organizer`}get canChangeGuests(){return!this.othersMeeting&&(!this.editingOccurrence||!this.editingFollowing&&this.event?.role===`organizer`)}writableEventCalendars(){return te(this.calendars.filter(Pe))}initialCalendarPath(){let e=this.writableEventCalendars();return e.find(e=>e.path===this.defaultEventCalendar)?.path??e[0]?.path??``}get canSaveToCalendar(){let e=this.calendars.find(e=>e.path===this.calendarPath);return this.event?!this.event.readOnly&&!e?.readOnly:!!e&&!e.readOnly&&Pe(e)}get followingRepeatSource(){if(this.editingFollowing&&this.event?.canMoveFollowing)return this.event.seriesMaster}resetRepeat(){let e=this.followingRepeatSource??this.event,t=Vt.find(t=>e?.rrule===`FREQ=${t}`);this.openedRepeat=e?.repeat??(t?{frequency:t,interval:1}:void 0);let n=this.openedRepeat;this.rruleFreq=n?.frequency??(e?.rrule?`CUSTOM`:``),this.repeatInterval=String(n?.interval??1),this.repeatDays=n?.weekdays??[],this.repeatEnd=n?.untilDate?`until`:n?.count?`count`:`never`,this.repeatCount=String(n?.count??1),this.repeatUntil=n?.untilDate??``}repeatDraft(){let e=Vt.find(e=>e===this.rruleFreq);if(!e||this.editingOccurrence&&!this.followingRepeatSource)return;let t={frequency:e,interval:Number(this.repeatInterval)},n=Ht.filter(e=>this.repeatDays.includes(e));return e===`WEEKLY`&&n.length&&(t.weekdays=n),this.repeatEnd===`count`&&(t.count=Number(this.repeatCount)),this.repeatEnd===`until`&&(t.untilDate=this.repeatUntil),t}replacesFollowingRepeat(e=this.repeatDraft()){return!!(this.followingRepeatSource&&this.rruleFreq!==`CUSTOM`&&(e?!Wt(e,this.openedRepeat):this.followingRepeatSource.rrule))}get creatingTimedEvent(){return!this.event&&!this.isAllDay}wallTimes(){return{start:`${this.startDate}T${this.startTime||`00:00`}`,end:`${this.endDate}T${this.endTime||`00:00`}`}}validRepeat(){for(let e of this.shadowRoot.querySelectorAll(`.repeat-options alps-input`))if(!e.reportValidity())return e.focus(),!1;return!0}resourceLabel(e){return this.i18nStore?.t(e===`ROOM`?`calendar.attendeeRoom`:`calendar.attendeeResource`)??``}setGuestAddresses(e){this.attendees=e;let t=new Set(e.map(e=>b(e)?.email.toLowerCase()));this.resourceTypes=new Map([...this.resourceTypes].filter(([e])=>t.has(e)))}guestPayload(){return this.attendees.flatMap(e=>{let t=b(e);return t?[{...t,userType:this.resourceTypes.get(t.email.toLowerCase())}]:[]})}async handleSave(){if(this.conflict||this.isSaving||this.finished||(this.shadowRoot?.querySelector(`alps-address-input.guests`)?.commitPending(),!this.summary.trim()||!this.startDate||!this.endDate))return;if(!this.isAllDay){let e=this.commitTime(`start`),t=this.commitTime(`end`);if(!e||!t){await this.updateComplete,this.renderRoot.querySelector(e?`#event-end-time`:`#event-start-time`)?.focus();return}}let e=this.conferenceLink.trim(),t=this.shadowRoot?.querySelector(`#event-conference-link`);if(t&&(t.setCustomValidity(e&&!v(e)?this.i18nStore.t(`calendar.invalidMeetingLink`,{http:`http://`,https:`https://`}):``),!t.reportValidity()))return;let n=this.shadowRoot?.querySelector(`calendar-reminder-editor`);if(n&&!n.reportValidity()||(!this.editingFollowing||this.replacesFollowingRepeat())&&!this.validRepeat())return;if(this.endsBeforeStart()){window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(`calendar.endBeforeStart`),type:`error`,duration:8e3}}));return}if(!this.canSaveToCalendar)return;let r=!!(this.editingFollowing?this.event?.seriesMaster?.ended:this.event?.ended)&&new Date(this.formTimes().end)<=new Date;this.event?.path&&!this.othersMeeting&&ge({...this.event,ended:r},this.scheduling)?this.askNotify=!0:await this.save()}draftInput(e){let t=!this.editingOccurrence&&this.event?.seriesDetailsOnly,n=t?this.event:void 0,r=t?void 0:this.repeatDraft(),i=this.creatingTimedEvent?this.creationZone:void 0,a=!r?.untilDate||this.isAllDay===(this.event?g(this.event):!1),o=t||!this.editingOccurrence&&(this.rruleFreq===`CUSTOM`||r&&a&&Wt(r,this.openedRepeat)),s=this.replacesFollowingRepeat(r),c=(this.editingFollowing?s:!o)?r:void 0,{start:l,end:u}=n??(i?this.wallTimes():this.formTimes()),d=this.conferenceLink.trim();return{summary:this.summary,location:this.location,conferenceLink:this.othersMeeting||d===(this.event?.conferenceLink??``)?void 0:d?v(d):``,classification:this.classification===(this.event?.classification??``)?void 0:this.classification,description:this.description,start:l,end:u,timeZone:i,allDay:n?g(n):this.isAllDay,calendarPath:this.calendarPath,rrule:o?this.event?.rrule:void 0,repeatDraft:c,recurrenceId:this.editingOccurrence?this.event?.recurrenceId:void 0,following:this.editingFollowing||void 0,replaceRepeat:s||void 0,reminders:this.remindersChanged?this.reminders:void 0,etag:this.event?.etag,attendees:this.canChangeGuests&&!t?this.guestPayload():void 0,notify:e,lang:this.i18nStore?.getLanguage?.()}}saveWithoutSending(){let e=this.notifyRefused?.resolution;this.notifyRefused=void 0,this.save(!1,e&&{...e,notify:!1})}finishSave(e){this.finished=!0,this.dispatchEvent(new CustomEvent(`saved`,{detail:{path:e}}))}async save(e,t){if(this.askNotify=!1,!this.canSaveToCalendar||this.finished)return;this.isSaving=!0;let n=this.conflict?.draft;try{n??=this.draftInput(e);let r=t??n,i=this.event&&this.event.path?await k.updateEvent(this.event.path,r):await k.createEvent(n);ae(i,e=>this.i18nStore?.t(e)),this.finishSave(i.path)}catch(e){if(this.event?.path&&n&&P(e)){this.conflict={draft:n,choices:{}},this.dispatchEvent(new CustomEvent(`conflict`));return}if(e instanceof F&&e.message===`calendar_series_notify_unavailable`){this.notifyRefused={resolution:t};return}let r=I(e),i=e instanceof E,a=e instanceof F&&e.message===`calendar_repeat_unconfirmed`,o=e instanceof F&&e.message===`calendar_split_copy_changed`,s=!!(t??n)?.repeatDraft&&e instanceof F&&e.status===400;r||i||s||a||o||console.error(`Failed to save event`,e),(r||a||o)&&(this.conflict=void 0,this.dispatchEvent(new CustomEvent(`conflict`)));let c=r?`calendar.deletedElsewhere`:i?`calendar.eventWallTimeInvalid`:a?`calendar.repeatChangeUnconfirmed`:o?`calendar.splitCopyChanged`:s?`calendar.repeatInvalid`:`calendar.saveEventFailed`;window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(c),type:`error`,duration:8e3}}))}finally{this.isSaving=!1}}openConversion(){this.conversion={timeZone:this.browserZone===`UTC`?``:this.browserZone,wallTime:this.browserZone===`UTC`?``:this.localClock(this.event.start,this.browserZone)}}localClock(e,t){return new Intl.DateTimeFormat(`en-GB`,{hour:`2-digit`,minute:`2-digit`,second:`2-digit`,hourCycle:`h23`,timeZone:t}).format(new Date(e))}async convertSeries(e){let t=this.event,n=this.conversion;if(!t?.etag||!n?.timeZone||e&&!n.preview||this.isSaving)return;this.isSaving=!0;let r={etag:t.etag,timeZone:n.timeZone,wallTime:n.wallTime,lang:this.i18nStore?.getLanguage?.()};try{if(e)(await k.convertSeriesZone(t.path,r,!0)).sendFailed&&window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(`invitations.notTold`),type:`error`,duration:8e3}})),this.finishSave(t.path);else{let e=await k.convertSeriesZone(t.path,r,!1);this.conversion={timeZone:e.timeZone,wallTime:e.wallTime,preview:e}}}catch(e){let t=I(e),r=t||P(e);r&&this.dispatchEvent(new CustomEvent(`conflict`));let i=t?`calendar.deletedElsewhere`:r?`calendar.saveConflict`:e instanceof ye?`calendar.seriesZoneUnsupported`:e instanceof E?`calendar.repeatWallTimeInvalid`:`calendar.saveEventFailed`;this.conversion={...n,preview:void 0,error:this.i18nStore?.t(i)}}finally{this.isSaving=!1}}renderConversion(e){let t=e=>this.i18nStore?.t(e),n=()=>{this.isSaving||(this.conversion=void 0)},r=(e,t)=>{let n;try{n=new Intl.DateTimeFormat(this.i18nStore?.getLanguage?.(),{dateStyle:`medium`,timeStyle:`short`,timeZone:t})}catch{}return f`<ul>${e.map(e=>f`
                <li><bdi>${n?.formatRange(new Date(e.start),new Date(e.end))??`${e.start} – ${e.end}`}</bdi></li>
            `)}</ul>`};return f`
            <ui-modal .heading=${t(`calendar.convertSeriesZone`)??``} .dismissible=${!this.isSaving} @cancel=${n}>
                <div class="zone-conversion">
                    <div class="form-group">
                        <label for="series-target-zone">${t(`calendar.repeatTimeZone`)}</label>
                        <alps-input id="series-target-zone" input-dir="ltr" label=${t(`calendar.repeatTimeZone`)??``}
                            .suggestions=${Bt} .value=${e.timeZone}
                            ?disabled=${this.isSaving} @input=${e=>{this.conversion={timeZone:e.target.value,wallTime:``}}}></alps-input>
                    </div>
                    <div class="form-group">
                        <label for="series-wall-time">${t(`calendar.startTime`)}</label>
                        <alps-input id="series-wall-time" type="time" step="1" label=${t(`calendar.startTime`)??``}
                            .value=${e.wallTime} ?disabled=${this.isSaving} @input=${t=>{this.conversion={timeZone:e.timeZone,wallTime:t.target.value}}}></alps-input>
                    </div>
                    ${e.error?f`<p role="alert">${e.error}</p>`:``}
                    ${e.preview?f`
                        <h3>${t(`calendar.seriesZoneBefore`)}</h3>
                        ${r(e.preview.before,e.preview.timeZone)}
                        <h3>${t(`calendar.seriesZoneAfter`)}</h3>
                        ${r(e.preview.after,e.preview.timeZone)}
                        ${this.event?.attendees?.length&&!this.event.ended?f`<p>${t(`calendar.seriesZoneNotify`)}</p>`:``}
                    `:``}
                </div>
                <alps-button slot="actions" variant="text" @click=${n} ?disabled=${this.isSaving}>
                    ${t(`general.cancel`)}
                </alps-button>
                ${e.preview?f`
                    <alps-button slot="actions" variant="primary" @click=${()=>this.convertSeries(!0)}
                        ?disabled=${this.isSaving} ?spinning=${this.isSaving}>${t(`calendar.confirmSeriesZone`)}</alps-button>
                `:f`
                    <alps-button slot="actions" variant="primary" @click=${()=>this.convertSeries(!1)}
                        ?disabled=${this.isSaving||!e.timeZone} ?spinning=${this.isSaving}>${t(`calendar.previewSeriesZone`)}</alps-button>
                `}
            </ui-modal>
        `}renderRepeatOptions(){return!this.rruleFreq||this.rruleFreq===`CUSTOM`?``:f`
            <div class="repeat-options">
                <div class="form-group">
                    <label for="event-repeat-interval">${this.i18nStore?.t(`calendar.repeatInterval`)}</label>
                    <alps-input id="event-repeat-interval" class="number" type="number" min="1" max=${Ut} required
                        label=${this.i18nStore?.t(`calendar.repeatInterval`)??``} .value=${this.repeatInterval}
                        @input=${e=>this.repeatInterval=e.target.value}></alps-input>
                </div>
                ${this.rruleFreq===`WEEKLY`?f`
                    <fieldset class="form-group">
                        <legend>${this.i18nStore?.t(`calendar.repeatOn`)}</legend>
                        <div class="repeat-days">
                            ${Ht.map((e,t)=>f`
                                <div class="repeat-choice">
                                    <input id="event-repeat-${e}" name="repeatWeekdays" value=${e} type="checkbox"
                                        .checked=${this.repeatDays.includes(e)} @change=${t=>{this.repeatDays=t.target.checked?[...this.repeatDays,e]:this.repeatDays.filter(t=>t!==e)}}>
                                    <label for="event-repeat-${e}">${this.i18nStore?.t(`calendar.daysShort.${(t+1)%7}`)}</label>
                                </div>
                            `)}
                        </div>
                    </fieldset>
                `:``}
                <fieldset class="form-group">
                    <legend>${this.i18nStore?.t(`calendar.repeatEnds`)}</legend>
                    ${[[`never`,`calendar.repeatForever`],[`count`,`calendar.repeatAfter`],[`until`,`calendar.repeatUntil`]].map(([e,t])=>f`
                        <div class="repeat-choice">
                            <input id="event-repeat-end-${e}" name="repeatEnd" value=${e} type="radio"
                                .checked=${this.repeatEnd===e} @change=${()=>this.repeatEnd=e}>
                            <label for="event-repeat-end-${e}">${this.i18nStore?.t(t)}</label>
                        </div>
                    `)}
                    ${this.repeatEnd===`count`?f`
                        <label for="event-repeat-count">${this.i18nStore?.t(`calendar.repeatCount`)}</label>
                        <alps-input id="event-repeat-count" class="number" type="number" min="1" max=${Ut} required
                            label=${this.i18nStore?.t(`calendar.repeatCount`)??``} .value=${this.repeatCount}
                            @input=${e=>this.repeatCount=e.target.value}></alps-input>
                    `:this.repeatEnd===`until`?f`
                        <label for="event-repeat-until">${this.i18nStore?.t(`calendar.repeatLastDate`)}</label>
                        <alps-input id="event-repeat-until" type="date" required min=${this.isAllDay?this.startDate:``}
                            label=${this.i18nStore?.t(`calendar.repeatLastDate`)??``} .value=${this.repeatUntil}
                            @input=${e=>this.repeatUntil=e.target.value}></alps-input>
                    `:``}
                </fieldset>
                ${!this.isAllDay&&!this.creatingTimedEvent&&!this.event?.floating&&(this.rruleFreq===`WEEKLY`||this.repeatEnd===`until`)?f`
                    <p class="repeat-zone">${He(this.i18nStore,`calendar.repeatZone`,{zone:f`<bdi>${(this.followingRepeatSource??this.event)?.repeatZone||`UTC`}</bdi>`})}</p>
                `:``}
            </div>
        `}async reviewLatest(){let e=this.event,t=this.conflict;if(!e?.path||!t||t.loading)return;let n={...t,loading:!0,error:void 0};this.conflict=n;try{let r=await k.fetchEvent(e.path,t.draft.recurrenceId);if(!this.isConnected||this.conflict!==n)return;this.conflict=r.uid===e.uid&&r.recurrenceId===t.draft.recurrenceId?{draft:t.draft,latest:r,choices:{}}:{draft:t.draft,choices:{},error:`calendar.deletedElsewhere`}}catch(e){if(!this.isConnected||this.conflict!==n)return;this.conflict={...t,loading:!1,error:I(e)?`calendar.deletedElsewhere`:`calendar.conflict.reviewFailed`}}}differences(e){return e.latest?Lt(e.draft,e.latest,this.i18nStore?.getIntlLanguage?.(),this.i18nStore?.t(`calendar.allDay`),{zone:this.fieldZone,i18nStore:this.i18nStore,opened:this.event}):[]}async saveResolution(){let e=this.conflict,t=e?.latest;if(!e||!t||this.isSaving)return;let n=this.differences(e);if(n.some(({key:t})=>!e.choices[t]))return;let r=n.filter(({key:t})=>e.choices[t]===`draft`).map(({key:e})=>e);r.length===0?this.finishSave():!t.readOnly&&Kt(t.etag)&&await this.save(void 0,Rt(e.draft,t.etag,r))}renderConflict(e){let t=e=>this.i18nStore?.t(e)??e,n=this.differences(e),r=!e.latest?.readOnly&&Kt(e.latest?.etag);return f`<section class="conflict-review" aria-labelledby="event-conflict-heading">
            <h3 id="event-conflict-heading" tabindex="-1">${t(`calendar.conflict.title`)}</h3>
            ${e.latest?f`
                ${n.map(n=>f`<div class="conflict-field">
                    <label for=${`event-resolution-${n.key}`}>${t(n.label)}</label>
                    <dl>
                        <dt>${t(`calendar.conflict.draft`)}</dt><dd dir="auto">${n.draft||t(`calendar.conflict.empty`)}</dd>
                        <dt>${t(`calendar.conflict.latest`)}</dt><dd dir="auto">${n.latest||t(`calendar.conflict.empty`)}</dd>
                    </dl>
                    <alps-select id=${`event-resolution-${n.key}`} data-conflict-field=${n.key}
                        label=${t(n.label)} .value=${e.choices[n.key]??``} ?disabled=${this.isSaving}
                        .options=${[{value:``,label:t(`calendar.conflict.choose`),disabled:!0},{value:`draft`,label:t(`calendar.conflict.keepDraft`),disabled:!r},{value:`latest`,label:t(`calendar.conflict.keepLatest`)}]}
                        @change=${t=>{let r=t.target.value;this.conflict={...e,choices:{...e.choices,[n.key]:r}}}}
                    ></alps-select>
                </div>`)}
                ${n.length?``:f`<p>${t(`calendar.conflict.same`)}</p>`}
                ${r?``:f`<p>${t(e.latest.readOnly?`calendar.readOnly`:`calendar.conflict.needsVersion`)}</p>`}
            `:f`
                <p role="alert">${t(e.error??`calendar.saveConflict`)}</p>
                <div class="buttons">
                    <alps-button class="review-latest" @click=${this.reviewLatest} ?disabled=${e.loading??!1}
                        ?spinning=${e.loading??!1}>${t(`calendar.conflict.reviewLatest`)}</alps-button>
                </div>
            `}
        </section>`}render(){let e=!this.editingOccurrence&&!!this.event?.seriesDetailsOnly,t=this.editingFollowing?`calendar.editFollowing`:this.editingOccurrence?`calendar.editOccurrence`:this.editingSeries?`calendar.editSeries`:this.event?`calendar.editEvent`:`calendar.newEvent`,n=this.event?this.calendars:this.writableEventCalendars(),r=this.timeEntry,i=this.announcedTimeError&&this.i18nStore?.t(`calendar.invalidTime`,{example:r.format(`13:15`)}),a=new Map(this.event?.attendees?.map(e=>[e.email.toLowerCase(),this.i18nStore?.t(`invitations.statuses.${Oe(e.status)}`)??``]));for(let[e,t]of this.resourceTypes){let n=this.resourceLabel(t),r=a.get(e);a.set(e,r?`${n} · ${r}`:n)}for(let e of this.attendees){let t=b(e)?.email.toLowerCase(),n=t&&this.availabilityNote(t);if(!t||!n)continue;let r=a.get(t);a.set(t,r?`${r} · ${n}`:n)}let o=Array.from(Ae,([e,t])=>({value:e,label:this.i18nStore?.t(t)??t})),s=this.event?.classification;return s&&!Ae.has(s)&&o.push({value:s,label:s}),f`
            <alps-detail-panel ?back=${this.back} backLabel=${this.i18nStore?.t(`general.cancel`)??``}
                .returnFocusTo=${this.returnFocusTo}
                @panel-back=${this.handleCancel} @panel-escape=${this.handleCancel}>
                <h2 slot="actions" class=${!this.event&&this.hasCreation?`heading visually-hidden`:`heading`}>${this.i18nStore?.t(t)}</h2>
                ${this.event?p:f`<slot name="creation" slot="center" @slotchange=${this.handleCreationChange}></slot>`}
                ${this.conflict?this.renderConflict(this.conflict):``}
                <div ?hidden=${!!this.conflict}>
                <div class="form-group">
                    <!-- Each label names its field: a bare one was tied to nothing. -->
                    <label for="event-summary">${this.i18nStore?.t(`calendar.summary`)}</label>
                    <alps-input 
                        id="event-summary"
                        label=${this.i18nStore?.t(`calendar.summary`)}
                        .value=${this.summary} 
                        @input=${e=>this.summary=e.target.value}
                        placeholder=${this.i18nStore?.t(`calendar.eventTitle`)}
                    ></alps-input>
                </div>

                ${n.length>1?f`
                    <div class="form-group">
                        <label for="event-calendar">${this.i18nStore?.t(`calendar.calendar`)}</label>
                        <alps-select
                            id="event-calendar"
                            label=${this.i18nStore?.t(`calendar.calendar`)}
                            .value=${this.calendarPath}
                            .options=${n.map(e=>({value:e.path,label:e.name}))}
                            @change=${e=>{this.calendarChosen=!0,this.calendarPath=e.target.value}}
                            ?disabled=${!!this.event}
                        ></alps-select>
                    </div>
                `:``}

                ${this.othersMeeting?f`
                    <div class="form-group organized-by">
                        ${He(this.i18nStore,`invitations.organizedBy`,{name:this.event?.organizer?Ue(this.event.organizer.name,this.event.organizer.email):``})}
                    </div>
                `:this.canChangeGuests?f`
                    <div class="form-group">
                        <label for="event-guests">${this.i18nStore?.t(`invitations.guests`)}</label>
                        <alps-address-input
                            id="event-guests"
                            class="guests"
                            outlined
                            contact-groups
                            .extraSuggestions=${this.suggestGuests}
                            label=${this.i18nStore?.t(`invitations.guests`)}
                            .addresses=${this.attendees}
                            .addressNotes=${a}
                            ?disabled=${e}
                            @addresses-changed=${e=>this.setGuestAddresses(e.detail.addresses)}
                            @suggestion-selected=${this.selectGuest}
                        ></alps-address-input>
                    </div>
                `:``}

                <div class="form-row">
                    <div class="form-group">
                        <label for="event-start-date">${this.i18nStore?.t(`calendar.startDate`)}</label>
                        <alps-input 
                            id="event-start-date"
                            label=${this.i18nStore?.t(`calendar.startDate`)}
                            type="date"
                            ?disabled=${e}
                            .value=${this.startDate} 
                            @input=${e=>this.setStart({startDate:e.target.value})}
                        ></alps-input>
                    </div>
                    ${this.isAllDay?``:this.renderTimeField(`start`,this.startTime,r,e)}
                </div>

                <div class="form-row">
                    <div class="form-group">
                        <label for="event-end-date">${this.i18nStore?.t(`calendar.endDate`)}</label>
                        <alps-input 
                            id="event-end-date"
                            label=${this.i18nStore?.t(`calendar.endDate`)}
                            type="date"
                            ?disabled=${e}
                            .value=${this.endDate} 
                            @input=${e=>this.endDate=e.target.value}
                        ></alps-input>
                    </div>
                    ${this.isAllDay?``:this.renderTimeField(`end`,this.endTime,r,e)}
                </div>
                <div role="status" class="time-announcement">
                    ${!this.isAllDay&&this.announcedTimeError&&i?f`<span>${this.timeLabel(this.announcedTimeError)}</span> ${i}`:``}
                </div>

                ${this.event&&!this.isAllDay&&!this.event.floating?f`
                    <!-- The zone the times are in, as a new event names its own; said again when it changes. -->
                    <p class="times-zone" aria-live="polite">${He(this.i18nStore,`calendar.timesZone`,{zone:f`<bdi>${this.fieldZone.name||this.browserZone}</bdi>`})}</p>
                `:``}

                ${this.creatingTimedEvent?f`
                    <div class="form-group">
                        <label for="event-time-zone">${this.i18nStore?.t(`calendar.eventTimeZone`)}</label>
                        <alps-select id="event-time-zone" label=${this.i18nStore?.t(`calendar.eventTimeZone`)??``}
                            .value=${this.creationZone}
                            .options=${this.creationZoneOptions}
                            @change=${e=>this.creationZone=e.target.value}></alps-select>
                    </div>
                `:``}

                <div class="form-group all-day">
                    <input type="checkbox" id="allday-checkbox" .checked=${this.isAllDay}
                        ?disabled=${e||this.editingFollowing||this.editingOccurrence&&this.event?.role===`organizer`}
                        @change=${e=>this.setStart({isAllDay:e.target.checked})}>
                    <label for="allday-checkbox">${this.i18nStore?.t(`calendar.allDay`)}</label>
                </div>

                ${!this.editingOccurrence||this.followingRepeatSource?f`<div class="form-group">
                    <label for="event-repeat">${this.i18nStore?.t(`calendar.repeat`)}</label>
                    <alps-select
                        id="event-repeat"
                        label=${this.i18nStore?.t(`calendar.repeat`)}
                        ?disabled=${e}
                        .value=${this.rruleFreq}
                        .options=${[{value:``,label:this.i18nStore?.t(`calendar.repeatNone`)},{value:`DAILY`,label:this.i18nStore?.t(`calendar.repeatDaily`)},{value:`WEEKLY`,label:this.i18nStore?.t(`calendar.repeatWeekly`)},{value:`MONTHLY`,label:this.i18nStore?.t(`calendar.repeatMonthly`)},{value:`YEARLY`,label:this.i18nStore?.t(`calendar.repeatYearly`)},...(this.followingRepeatSource??this.event)?.rrule&&!this.openedRepeat?[{value:`CUSTOM`,label:this.i18nStore?.t(`calendar.repeatCustom`)}]:[]]}
                        @change=${e=>this.rruleFreq=e.target.value}
                    ></alps-select>
                </div>
                ${e?``:this.renderRepeatOptions()}
                ${!e&&this.event?.utcRepeat&&this.event.etag&&this.canSaveToCalendar&&!this.othersMeeting?f`
                    <alps-button variant="text" @click=${this.openConversion} ?disabled=${this.isSaving}>
                        ${this.i18nStore?.t(`calendar.convertSeriesZone`)}
                    </alps-button>
                `:``}`:``}

                <div class="form-group">
                    <label for="event-location">${this.i18nStore?.t(`calendar.location`)}</label>
                    <alps-input 
                        id="event-location"
                        label=${this.i18nStore?.t(`calendar.location`)}
                        .value=${this.location} 
                        @input=${e=>this.location=e.target.value}
                        placeholder=${this.i18nStore?.t(`calendar.addLocation`)}
                    ></alps-input>
                </div>

                ${this.othersMeeting?``:f`
                    <div class="form-group">
                        <label for="event-conference-link">${this.i18nStore?.t(`calendar.meetingLink`)}</label>
                        <alps-input
                            id="event-conference-link"
                            type="url"
                            label=${this.i18nStore?.t(`calendar.meetingLink`)}
                            .value=${this.conferenceLink}
                            @input=${e=>{let t=e.currentTarget;t.setCustomValidity(``),this.conferenceLink=t.value}}
                        ></alps-input>
                    </div>
                `}

                <div class="form-group">
                    <label for="event-description">${this.i18nStore?.t(`calendar.description`)}</label>
                    <alps-textarea
                        id="event-description"
                        label=${this.i18nStore?.t(`calendar.description`)??``}
                        .value=${this.description}
                        @input=${e=>this.description=e.target.value}
                        placeholder=${this.i18nStore?.t(`calendar.addDescription`)??``}
                    ></alps-textarea>
                </div>

                <div class="form-group">
                    <label for="event-classification">${this.i18nStore?.t(`calendar.classification`)}</label>
                    <alps-select
                        id="event-classification"
                        label=${this.i18nStore?.t(`calendar.classification`)}
                        .value=${this.classification}
                        .options=${o}
                        @change=${e=>this.classification=e.target.value}
                    ></alps-select>
                </div>

                <calendar-reminder-editor
                    .i18nStore=${this.i18nStore}
                    .reminders=${this.reminders}
                    .otherReminders=${this.event?.otherReminders??!1}
                    @reminders-changed=${e=>{this.reminders=e.detail,this.remindersChanged=!0}}
                ></calendar-reminder-editor>
                </div>

                <div slot="footer" class="actions">
                    <alps-button class="cancel" variant="text" @click=${this.handleCancel} ?disabled=${this.isSaving||this.finished}>
                        ${this.i18nStore?.t(`general.cancel`)}
                    </alps-button>
                    ${this.conflict?f`
                        <alps-button variant="text" @click=${()=>{this.conflict=void 0}} ?disabled=${this.isSaving}>
                            ${this.i18nStore?.t(`calendar.conflict.back`)}
                        </alps-button>
                        ${this.conflict.latest?f`<alps-button class="conflict-save" variant="primary" @click=${this.saveResolution}
                            ?disabled=${this.isSaving||this.differences(this.conflict).some(({key:e})=>!this.conflict?.choices[e])}
                            ?spinning=${this.isSaving}>${this.i18nStore?.t(`calendar.conflict.save`)}</alps-button>`:``}
                    `:f`<alps-button class="save" variant="primary" @click=${this.handleSave} ?disabled=${this.isSaving||this.finished||!this.summary||!this.canSaveToCalendar} ?spinning=${this.isSaving}>
                        ${this.i18nStore?.t(`general.save`)}
                    </alps-button>`}
                </div>
            </alps-detail-panel>

            ${this.conversion?this.renderConversion(this.conversion):``}

            ${this.askNotify?f`
                <ui-confirm
                    heading=${this.i18nStore?.t(`invitations.notifyTitle`)}
                    message=${this.i18nStore?.t(`invitations.notifyChanges`)}
                    confirmText=${this.i18nStore?.t(`invitations.send`)}
                    secondaryText=${this.i18nStore?.t(`invitations.dontSend`)}
                    @confirm=${()=>this.save(!0)}
                    @secondary=${()=>this.save(!1)}
                    @cancel=${()=>{this.askNotify=!1}}
                ></ui-confirm>
            `:``}

            ${this.notifyRefused?f`
                <ui-confirm
                    heading=${this.i18nStore?.t(`invitations.notifyUnavailableTitle`)}
                    message=${this.i18nStore?.t(`invitations.notifyUnavailable`)}
                    confirmText=${this.i18nStore?.t(`invitations.saveWithoutSending`)}
                    @confirm=${this.saveWithoutSending}
                    @cancel=${()=>{this.notifyRefused=void 0}}
                ></ui-confirm>
            `:``}

            ${this.askDiscard?f`
                <!-- The title and buttons are the task panel's, which ask the same. -->
                <ui-confirm
                    class="discard"
                    heading=${this.i18nStore?.t(`tasks.discardTitle`)}
                    message=${this.i18nStore?.t(`calendar.discardMessage`)}
                    confirmText=${this.i18nStore?.t(`tasks.discard`)}
                    cancelText=${this.i18nStore?.t(`tasks.keepEditing`)}
                    isDanger
                    @confirm=${()=>this.settleDiscard(!0)}
                    @cancel=${()=>this.settleDiscard(!1)}
                ></ui-confirm>
            `:``}
        `}};M([o({context:S,subscribe:!0}),a()],B.prototype,`displayZone`,void 0),M([o({context:A})],B.prototype,`i18nStore`,void 0),M([o({context:Ye})],B.prototype,`settingsStore`,void 0),M([u({type:Object})],B.prototype,`event`,void 0),M([u({attribute:!1})],B.prototype,`initialFocus`,void 0),M([u({attribute:!1})],B.prototype,`returnFocusTo`,void 0),M([a()],B.prototype,`hasCreation`,void 0),M([u({type:Boolean})],B.prototype,`editingSeries`,void 0),M([u({type:Boolean})],B.prototype,`editingOccurrence`,void 0),M([u({type:Boolean})],B.prototype,`editingFollowing`,void 0),M([u({type:Object})],B.prototype,`initialDate`,void 0),M([u({attribute:!1})],B.prototype,`initialHour`,void 0),M([u({type:Boolean})],B.prototype,`initialAllDay`,void 0),M([u({type:Array})],B.prototype,`calendars`,void 0),M([u({type:String})],B.prototype,`defaultEventCalendar`,void 0),M([u({type:Boolean})],B.prototype,`back`,void 0),M([u({type:String})],B.prototype,`scheduling`,void 0),M([a()],B.prototype,`summary`,void 0),M([a()],B.prototype,`location`,void 0),M([a()],B.prototype,`conferenceLink`,void 0),M([a()],B.prototype,`classification`,void 0),M([a()],B.prototype,`calendarPath`,void 0),M([a()],B.prototype,`description`,void 0),M([a()],B.prototype,`startDate`,void 0),M([a()],B.prototype,`startTime`,void 0),M([a()],B.prototype,`endDate`,void 0),M([a()],B.prototype,`endTime`,void 0),M([a()],B.prototype,`timeDrafts`,void 0),M([a()],B.prototype,`invalidTimes`,void 0),M([a()],B.prototype,`announcedTimeError`,void 0),M([a()],B.prototype,`isAllDay`,void 0),M([a()],B.prototype,`isSaving`,void 0),M([a()],B.prototype,`rruleFreq`,void 0),M([a()],B.prototype,`originalRRule`,void 0),M([a()],B.prototype,`repeatInterval`,void 0),M([a()],B.prototype,`repeatDays`,void 0),M([a()],B.prototype,`repeatEnd`,void 0),M([a()],B.prototype,`repeatCount`,void 0),M([a()],B.prototype,`repeatUntil`,void 0),M([a()],B.prototype,`creationZone`,void 0),M([a()],B.prototype,`conversion`,void 0),M([a()],B.prototype,`reminders`,void 0),M([a()],B.prototype,`attendees`,void 0),M([a()],B.prototype,`resourceTypes`,void 0),M([a()],B.prototype,`askNotify`,void 0),M([a()],B.prototype,`notifyRefused`,void 0),M([a()],B.prototype,`conflict`,void 0),M([a()],B.prototype,`availability`,void 0),M([a()],B.prototype,`askDiscard`,void 0),M([a()],B.prototype,`finished`,void 0),B=M([r(`calendar-event-editor`)],B);function qt(e){if(e?.task?.status===`completed`)return{glyph:`✓`,label:`tasks.statuses.completed`};if(e&&!e.task){if(e.eventState===`cancelled`)return{glyph:`×`,label:`invitations.kinds.cancelled`};if(e.eventState===`tentative`||e.role===`attendee`&&e.status===`tentative`)return{glyph:`≈`,label:`invitations.statuses.tentative`};if(e.role===`attendee`&&(!e.status||e.status===`needs-action`))return{glyph:`?`,label:`invitations.statuses.needsAction`}}}var Jt=class extends d{constructor(...e){super(...e),this.showLabel=!1}static{this.styles=e`
        .badge {
            display: inline-flex;
            align-items: center;
            gap: .35em;
            margin-inline-end: .3em;
            white-space: nowrap;
        }

        .glyph.completed {
            background: var(--text-secondary, #4b5563);
            color: var(--bg-primary, #fff);
            border-color: transparent;
        }

        @media (forced-colors: active) {
            .glyph.completed {
                forced-color-adjust: none;
                background: CanvasText;
                color: Canvas;
                border-color: CanvasText;
            }
        }

        .glyph {
            display: inline-grid;
            place-items: center;
            inline-size: 1em;
            block-size: 1em;
            border: 1px solid currentColor;
            border-radius: var(--round-radius, 50%);
            font-weight: 600;
            line-height: 1;
        }
    `}render(){let e=qt(this.event);if(!e)return p;let t=this.i18nStore?.t(e.label);return f`
            <span class="badge" role="img" aria-label=${t??``} title=${t??``}>
                <span class="glyph ${this.event?.task?`completed`:``}" aria-hidden="true">${e.glyph}</span>
                ${this.showLabel?f`<span>${t}</span>`:p}
            </span>
        `}};M([u({attribute:!1})],Jt.prototype,`event`,void 0),M([u({attribute:!1})],Jt.prototype,`i18nStore`,void 0),M([u({type:Boolean,attribute:`show-label`})],Jt.prototype,`showLabel`,void 0),Jt=M([r(`calendar-event-state`)],Jt);function Yt(e){switch(e){case`1.0`:return`invitations.schedulePending`;case`1.1`:return`invitations.scheduleSent`;case`1.2`:return`invitations.scheduleDelivered`}if(e.startsWith(`2.`))return`invitations.scheduleProcessed`;if(/^[345]\./.test(e))return`invitations.scheduleError`}var Xt=class extends d{constructor(...e){super(...e),this.clock=new Te(this),this.displayZone=y}static{this.styles=e`
        :host {
            display: block;
            white-space: normal;
        }

        .header {
            display: flex;
            gap: 12px;
            align-items: flex-start;
            padding: 0 4px 12px;
        }

        /* The event's calendar, by its colour. Drawn by its background
           alone, which forced colors repaint as the page: kept. */
        .color-dot {
            --color-dot-size: 12px;
            margin-block-start: 8px;
        }

        .title {
            flex: 1;
            min-width: 0;
            margin: 0;
            font-size: 20px;
            font-weight: 600;
            color: var(--text-primary, #111827);
            overflow-wrap: anywhere;
            line-height: 1.4;
        }

        .card {
            background: var(--bg-secondary, #f3f4f6);
            border-radius: var(--radius-lg, 8px);
            padding: 12px;
            margin-bottom: 8px;
            display: flex;
            flex-direction: column;
            gap: 4px;
        }

        .card:last-child {
            margin-bottom: 0;
        }

        .card-row {
            display: flex;
            align-items: center;
            gap: 8px;
            font-size: 13px;
            font-weight: 500;
            color: var(--text-primary, #111827);
        }

        .card-row svg {
            width: 18px;
            height: 18px;
            fill: currentColor;
            color: var(--text-muted, #9ca3af);
        }

        .card-text {
            font-size: 13px;
            color: var(--text-secondary, #4b5563);
            margin-inline-start: 22px;
            line-height: 1.4;
        }

        .card-label {
            font-size: 11px;
            font-weight: 600;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            color: var(--text-muted, #9ca3af);
            margin-bottom: 2px;
        }

        .description-text {
            font-size: 13px;
            color: var(--text-primary, #111827);
            white-space: pre-wrap;
            line-height: 1.5;
        }

        .event-links a {
            color: var(--accent-color, #005a9e);
            align-self: flex-start;
            font-size: 13px;
        }

        .conference-link {
            font-weight: 600;
        }

        .date-primary {
            font-size: 14px;
            font-weight: 500;
            color: var(--text-primary, #111827);
        }

        .date-secondary {
            font-size: 13px;
            color: var(--text-secondary, #4b5563);
        }

        .people {
            list-style: none;
            margin: 0;
            padding: 0;
            font-size: 13px;
            color: var(--text-primary, #111827);
        }

        .people li {
            display: flex;
            justify-content: space-between;
            gap: 8px;
            line-height: 1.6;
        }

        .person {
            min-inline-size: 0;
            overflow-wrap: anywhere;
        }

        .scheduling-status {
            display: flex;
            flex-wrap: wrap;
            column-gap: 4px;
            margin-block-end: 4px;
            color: var(--text-secondary, #4b5563);
            font-size: 12px;
        }

        .people .status {
            color: var(--text-muted, #9ca3af);
            white-space: nowrap;
        }

        .guest-resend {
          margin-inline-start: -6px;
          --btn-padding: 2px 6px;
          --btn-font-size: 13px;
        }

        .answers {
            display: flex;
            gap: 6px;
            flex-wrap: wrap;
            margin-top: 4px;
        }

        .answers alps-button {
            --btn-padding: 4px 10px;
            --btn-font-size: 12px;
        }
    `}formatEventDate(e){let t=e.start,n=g(e),r;return r=n?new Date(t.split(`T`)[0]+`T00:00:00`):this.displayZone.date(this.displayZone.parseEventTime(t,e.floating)),`${this.i18nStore?.t(`calendar.days.${r.getDay()}`)}, ${this.i18nStore?.t(`calendar.monthsShort.${r.getMonth()}`)} ${r.getDate()}, ${r.getFullYear()}`}formatEventTimeRange(e){let t=this.displayZone.parseEventTime(e.start,e.floating),n=this.displayZone.parseEventTime(e.end,e.floating);if(g(e))return this.i18nStore?.t(`calendar.allDay`);let r={hour:`2-digit`,minute:`2-digit`,hour12:this.clock.hour12,timeZone:this.displayZone.name},i=this.displayZone.date(n);return this.displayZone.date(t).toDateString()===i.toDateString()?`${t.toLocaleTimeString(void 0,r)} - ${n.toLocaleTimeString(void 0,r)}`:`${t.toLocaleTimeString(void 0,r)} - ${this.i18nStore?.t(`calendar.monthsShort.${i.getMonth()}`)} ${i.getDate()} ${n.toLocaleTimeString(void 0,r)}`}handleRespond(e){this.dispatchEvent(new CustomEvent(`respond-event`,{detail:{event:this.event,status:e},bubbles:!0,composed:!0}))}handleResend(e){this.dispatchEvent(new CustomEvent(`resend-invitation`,{detail:{event:this.event,recipient:e},bubbles:!0,composed:!0}))}answerable(e){return!e.readOnly&&!e.ended&&new Date(e.end)>new Date}renderMeeting(e){if(!e.organizer&&!e.attendees?.length)return``;let t=e=>this.i18nStore?.t(e),n=e=>Ue(e.name,e.email),r=(n,r)=>f`
            <alps-button
                class="answer-${n}"
                variant=${e.status===n?`primary`:`normal`}
                aria-pressed=${e.status===n?`true`:`false`}
                @click=${()=>this.handleRespond(n)}
            >${t(r)}</alps-button>
        `;return f`
            <div class="card meeting">
                ${e.organizer?f`
                    <div class="card-label">${t(`invitations.organizer`)}</div>
                    <div class="description-text">${n(e.organizer)}</div>
                `:``}
                ${e.attendees?.length?f`
                    <div class="card-label">${t(`invitations.guests`)}</div>
                    <ul class="people">
                        ${e.attendees.map(r=>f`<li>
                            <div class="person">
                                <span>${n(r)}</span>
                                ${r.schedulingStatuses?.length?f`<div class="scheduling-status">
                                    <span>${t(`invitations.schedulingStatus`)}</span>
                                    ${r.schedulingStatuses.map(e=>{let n=Yt(e);return n?f`<span>${t(n)} <bdi>(${e})</bdi></span>`:f`<bdi>${e}</bdi>`})}
                                </div>`:``}
                                ${r.canResend&&e.role===`organizer`&&this.answerable(e)?f`
                                    <alps-button class="guest-resend" variant="text" label=${this.i18nStore?.t(`invitations.resendTo`,{recipient:Ve(r.email)})??``}
                                        @click=${()=>this.handleResend(r.email)}>${t(`invitations.resend`)}</alps-button>
                                `:``}
                            </div>
                            <span class="status">${t(`invitations.statuses.${Oe(r.status)}`)}</span>
                        </li>`)}
                    </ul>
                `:``}
                ${e.role===`attendee`?f`
                    <div class="card-label">${t(`invitations.yourAnswer`)}</div>
                    ${this.answerable(e)?f`
                        <div class="answers">
                            ${r(`accepted`,`invitations.accept`)}
                            ${r(`tentative`,`invitations.maybe`)}
                            ${r(`declined`,`invitations.decline`)}
                        </div>
                    `:f`<div class="description-text answer-status">${t(`invitations.statuses.${Oe(e.status)}`)}</div>`}
                `:``}
            </div>
        `}render(){if(!this.event)return f``;let e=this.event,t=v(e.conferenceLink),n=v(e.eventUrl),r=Ae.get(e.classification??``);return f`
            <div class="header">
                <alps-color-dot class="color-dot" color=${e.color||`var(--accent-color, #2563eb)`}></alps-color-dot>
                <h2 class="title"><bdi>${e.summary||this.i18nStore?.t(`calendar.noTitle`)}</bdi></h2>
            </div>

            <div class="card">
                <calendar-event-state .event=${e} .i18nStore=${this.i18nStore} show-label></calendar-event-state>
                <div class="date-primary">${this.formatEventDate(e)}</div>
                <div class="date-secondary">${this.formatEventTimeRange(e)}</div>
            </div>

            ${t||n?f`
                <div class="card event-links">
                    ${t?f`<a class="conference-link" href=${t} target="_blank" rel="noopener noreferrer">${this.i18nStore?.t(`calendar.joinMeeting`)}</a>`:``}
                    ${n&&n!==t?f`<a class="event-link" href=${n} target="_blank" rel="noopener noreferrer">${this.i18nStore?.t(`calendar.eventLink`)}</a>`:``}
                </div>
            `:``}

            ${this.renderMeeting(e)}

            ${e.location?f`
            <div class="card">
                <div class="card-label">${this.i18nStore?.t(`calendar.location`)}</div>
                <div class="description-text" dir="auto">${e.location}</div>
            </div>`:``}

            ${e.description?f`
            <div class="card">
                <div class="card-label">${this.i18nStore?.t(`calendar.notes`)}</div>
                <div class="description-text" dir="auto">${e.description}</div>
            </div>`:``}

            ${e.classification?f`
                <div class="card classification">
                    <div class="card-label">${this.i18nStore?.t(`calendar.classification`)}</div>
                    <div class="description-text"><bdi>${r?this.i18nStore?.t(r):e.classification}</bdi></div>
                </div>
            `:``}

        `}};M([o({context:S,subscribe:!0}),a()],Xt.prototype,`displayZone`,void 0),M([o({context:A})],Xt.prototype,`i18nStore`,void 0),M([u({type:Object})],Xt.prototype,`event`,void 0),Xt=M([r(`calendar-event-preview`)],Xt);var Zt={occurrence:`calendar.editOccurrence`,following:`calendar.editFollowing`,series:`calendar.editSeries`};function Qt(e){return!(e.canEditOccurrence||e.canEditFollowing)||!e.recurrenceId||!e.etag?[]:[...e.canEditOccurrence?[`occurrence`]:[],...e.canEditFollowing?[`following`]:[],`series`]}var V=class extends d{constructor(...e){super(...e),this.failed=!1,this.back=!1}static{this.styles=[j,h,e`
        :host {
            display: block;
            height: 100%;
            min-height: 0;
        }
        alps-detail-panel {
            --detail-panel-padding: 20px 16px;
        }
        .read-only {
            margin: 12px 4px 0;
            color: var(--text-secondary, #4b5563);
            font-size: 13px;
        }
    `]}connectedCallback(){super.connectedCallback(),this.hasAttribute(`role`)||this.setAttribute(`role`,`region`)}updated(){let e=this.event?this.event.summary||this.t(`calendar.noTitle`):this.t(`calendar.loadingEventLink`);this.getAttribute(`aria-label`)!==e&&this.setAttribute(`aria-label`,e)}t(e){return this.i18nStore?.t(e)??e}async focusPen(){await this.updateComplete;let e=this.renderRoot.querySelector(`.edit-btn, .close-btn`);e&&(await e.updateComplete,e.focus())}send(e){this.dispatchEvent(new CustomEvent(e,{detail:{event:this.event}}))}edit(e,t){e.currentTarget.closest(`alps-popup`)?.close(),this.dispatchEvent(new CustomEvent(`edit`,{detail:{event:this.event,scope:t}}))}renderActions(e){let t=e=>this.t(e),n=e.seriesMaster&&!e.canEditOccurrence&&!e.canEditFollowing,r=e.role===`organizer`?!!e.canCancelFollowing:!!(e.canEditOccurrence||e.canEditFollowing),i=e.seriesMaster&&!e.canEditOccurrence&&!e.canCancelOccurrence&&!r,a=Qt(e);return f`
            <alps-icon-btn slot="actions" class="delete-btn" icon="trash"
                title=${t(i?`calendar.deleteSeries`:`calendar.deleteEvent`)}
                @click=${()=>this.send(`delete`)}></alps-icon-btn>
            ${e.canMove?f`
                <alps-icon-btn slot="actions" class="move-btn" icon="folder"
                    title=${t(e.seriesMaster&&!e.canMoveFollowing?`calendar.moveSeries`:`calendar.moveEvent`)}
                    @click=${()=>this.send(`move`)}></alps-icon-btn>
            `:p}
            ${a.length?f`
                <!-- What to edit is asked here, by the pen: the panel keeps the edit beside the calendar. -->
                <alps-popup slot="end" class="edit-menu" align="end" position="bottom">
                    <alps-icon-btn slot="trigger" class="edit-btn" icon="pen" title=${t(`calendar.editEvent`)}></alps-icon-btn>
                    ${a.map(e=>f`
                        <button type="button" class="dropdown-item" data-scope=${e} @click=${t=>this.edit(t,e)}>
                            <span class="item-text">${t(Zt[e])}</span>
                        </button>
                    `)}
                </alps-popup>
            `:f`
                <alps-icon-btn slot="end" class="edit-btn" icon="pen"
                    title=${t(n?`calendar.editSeries`:`calendar.editEvent`)}
                    @click=${()=>this.send(`edit`)}></alps-icon-btn>
            `}
        `}render(){let e=e=>this.t(e),t=this.event;return f`
            <alps-detail-panel ?back=${this.back} backLabel=${e(`calendar.backToCalendar`)}
                @panel-back=${()=>this.send(`close`)} @panel-escape=${()=>this.send(`close`)}>
                ${t&&!t.readOnly?this.renderActions(t):p}
                ${this.back?p:f`
                    <alps-icon-btn slot="end" class="close-btn" icon="x" title=${e(`general.close`)}
                        @click=${()=>this.send(`close`)}></alps-icon-btn>
                `}
                ${t?f`
                    <calendar-event-preview .event=${t}></calendar-event-preview>
                    ${t.readOnly?f`<p class="read-only">${e(`calendar.readOnly`)}</p>`:p}
                `:this.failed?f`<p role="alert">${e(`calendar.eventLinkUnavailable`)}</p>`:f`<alps-loader .text=${e(`calendar.loadingEventLink`)}></alps-loader>`}
            </alps-detail-panel>
        `}};M([o({context:A})],V.prototype,`i18nStore`,void 0),M([u({attribute:!1})],V.prototype,`event`,void 0),M([u({type:Boolean})],V.prototype,`failed`,void 0),M([u({type:Boolean})],V.prototype,`back`,void 0),V=M([r(`event-panel`)],V);var $t={accepted:`invitations.statuses.accepted`,declined:`invitations.statuses.declined`,pending:`invitations.statuses.needsAction`,invalid:`calendar.sharing.invalid`},H=class extends d{constructor(...e){super(...e),this.sharees=[],this.busy=!1,this.errorKey=``,this.confirmed=!1,this.email=``,this.access=`read`}static{this.styles=[j,e`
        form {
            display: grid;
            gap: 8px;
        }

        form .grant {
            justify-self: start;
        }

        .access {
            margin-block-start: 16px;
        }

        ul {
            padding: 0;
            list-style: none;
            margin: 0;
        }

        li {
            display: flex;
            align-items: center;
            flex-wrap: wrap;
            gap: 8px;
            padding-block: 8px;
            border-block-end: 1px solid var(--border-color, #e5e7eb);
        }

        .sharee {
            flex: 1;
            overflow-wrap: anywhere;
        }

        li alps-select {
            flex: none;
        }

        .status, .error {
            margin-block: 8px 0;
        }

        .status:empty, .error:empty {
            margin: 0;
        }

        .status, .share-state {
            color: var(--text-secondary, #4b5563);
        }

        .error {
            color: var(--error, #c0392b);
        }
    `]}async firstUpdated(){let e=this.renderRoot.querySelector(`ui-modal`),t=this.renderRoot.querySelector(`#calendar-share-email`);await Promise.all([e?.updateComplete,t?.updateComplete]),this.isConnected&&t?.focus()}t(e,t){return this.i18nStore?.t(e,t)??``}nameOf(e){return e.name||e.href.replace(/^mailto:/i,``)}close(){this.busy||this.dispatchEvent(new CustomEvent(`close-calendar-sharing`,{bubbles:!0,composed:!0}))}async change(e){if(this.busy)return!1;this.busy=!0,this.errorKey=``,this.confirmed=!1;try{let t=await k.changeCalendarSharing(this.calendar.path,e);return this.sharees=t.sharees,this.confirmed=!0,!0}catch(e){let t=e instanceof F?e.status:0;return this.errorKey=t===400?`folderShare.errorInvalidAddress`:t===403?`calendar.sharing.refused`:t===502?`calendar.sharing.unconfirmed`:`folderShare.errorGeneric`,!1}finally{this.busy=!1}}async grant(e){e.preventDefault();let t=this.shadowRoot?.querySelector(`#calendar-share-email`);(!t||t.reportValidity())&&await this.change({email:this.email.trim(),access:this.access})&&(this.email=``,this.access=`read`)}revoke(){let e=this.revoking;this.revoking=void 0,e&&this.change({href:e.href,access:`no-access`})}accessOptions(){return[{value:`read`,label:this.t(`folderShare.levelRead`)},{value:`read-write`,label:this.t(`calendar.sharing.readWrite`)}]}render(){return f`
            <ui-modal
                heading=${this.t(`folderShare.title`,{folder:this.calendar.name})}
                width="520px"
                ?dismissible=${!this.busy}
                @cancel=${this.close}
            >
                <form @submit=${this.grant} aria-busy=${this.busy}>
                    <label for="calendar-share-email">${this.t(`folderShare.address`)}</label>
                    <alps-input type="email" id="calendar-share-email" autocomplete="email" required
                        label=${this.t(`folderShare.address`)} .value=${this.email} ?disabled=${this.busy}
                        @input=${e=>{this.email=e.target.value}}></alps-input>
                    <label for="calendar-share-access">${this.t(`folderShare.level`)}</label>
                    <alps-select id="calendar-share-access" label=${this.t(`folderShare.level`)}
                        .options=${this.accessOptions()} .value=${this.access} ?disabled=${this.busy}
                        @change=${e=>{this.access=e.target.value}}></alps-select>
                    <alps-button type="submit" class="grant" variant="primary" ?disabled=${this.busy}>${this.t(`folderShare.grant`)}</alps-button>
                </form>
                <div class="access">
                    <h4 id="calendar-share-heading">${this.t(`folderShare.currentAccess`)}</h4>
                    ${this.sharees.length?f`
                        <ul role="list" aria-labelledby="calendar-share-heading">
                            ${this.sharees.map(e=>f`
                                <li>
                                    <div class="sharee">
                                        <bdi>${this.nameOf(e)}</bdi>
                                        ${e.status?f`<div class="share-state">${this.t($t[e.status])}</div>`:p}
                                    </div>
                                    <alps-select label=${this.t(`folderShare.levelFor`,{who:this.nameOf(e)})}
                                        .options=${this.accessOptions()} .value=${t(e.access)} ?disabled=${this.busy}
                                        @change=${t=>void this.change({href:e.href,access:t.currentTarget.value})}></alps-select>
                                    <alps-icon-btn class="revoke" icon="trash" ?disabled=${this.busy}
                                        title=${this.t(`folderShare.revokeFor`,{who:this.nameOf(e)})}
                                        @click=${()=>{this.revoking=e}}></alps-icon-btn>
                                </li>
                            `)}
                        </ul>
                    `:f`<p>${this.t(`folderShare.noneYet`)}</p>`}
                </div>
                <p class="status" role="status">${this.confirmed?this.t(`calendar.sharing.updated`):p}</p>
                <p class="error" role="alert">${this.errorKey?this.t(this.errorKey):p}</p>
                <alps-button slot="actions" variant="normal" ?disabled=${this.busy}
                    @click=${this.close}>${this.t(`folderShare.done`)}</alps-button>
            </ui-modal>
            ${this.revoking?f`
                <ui-confirm
                    heading=${this.t(`folderShare.revokeTitle`)}
                    message=${this.t(`folderShare.revokeMessage`,{who:this.nameOf(this.revoking),folder:this.calendar.name})}
                    confirmText=${this.t(`folderShare.revoke`)}
                    ?isDanger=${!0}
                    @cancel=${()=>{this.revoking=void 0}}
                    @confirm=${this.revoke}
                ></ui-confirm>
            `:p}
        `}};M([o({context:A})],H.prototype,`i18nStore`,void 0),M([u({attribute:!1})],H.prototype,`calendar`,void 0),M([u({attribute:!1})],H.prototype,`sharees`,void 0),M([a()],H.prototype,`busy`,void 0),M([a()],H.prototype,`errorKey`,void 0),M([a()],H.prototype,`confirmed`,void 0),M([a()],H.prototype,`revoking`,void 0),M([a()],H.prototype,`email`,void 0),M([a()],H.prototype,`access`,void 0),H=M([r(`calendar-share-dialog`)],H);var U=class extends d{constructor(...e){super(...e),this.baseHash=`#/calendar`,this.failed=!1,this.closing=!1,this.handleEventLinkClick=e=>{e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||this.close()}}static{this.styles=[j,e`
        .storage-content {
            max-block-size: min(60vh, 480px);
            overflow-y: auto;
            overflow-wrap: anywhere;
        }

        .calendar-name {
            margin-block: 0 12px;
            color: var(--text-primary, #111827);
            font-weight: 500;
        }

        .storage-scopes,
        .storage-items {
            list-style: none;
            margin: 0;
            padding: 0;
        }

        .storage-scopes li + li {
            margin-block-start: 12px;
            padding-block-start: 12px;
            border-block-start: 1px solid var(--border-color, #e5e7eb);
        }

        .storage-scope-name {
            color: var(--text-primary, #111827);
            font-weight: 500;
        }

        .storage-scopes dl {
            margin-block: 4px 0;
        }

        .storage-scopes dl > div {
            display: flex;
            justify-content: space-between;
            column-gap: 12px;
        }

        .storage-scopes dd {
            margin: 0;
            white-space: nowrap;
            color: var(--text-primary, #111827);
        }

        .storage-section {
            margin-block-start: 16px;
        }

        .storage-section:first-child {
            margin-block-start: 0;
        }

        .storage-heading {
            margin-block: 0 8px;
            font-size: 0.875rem;
            font-weight: 600;
            color: var(--text-primary, #111827);
        }

        .status p {
            margin-block: 0 8px;
            color: var(--text-secondary, #4b5563);
        }

        .storage-items li {
            display: flex;
            align-items: baseline;
            justify-content: space-between;
            gap: 12px;
            padding-block: 6px;
            border-block-end: 1px solid var(--border-color, #e5e7eb);
        }

        .storage-items li:last-child {
            border-block-end: none;
        }

        .storage-items a {
            color: var(--text-primary, #111827);
            flex: 1;
            min-inline-size: 0;
            overflow-wrap: anywhere;
        }

        .storage-size {
            color: var(--text-secondary, #4b5563);
            white-space: nowrap;
            flex-shrink: 0;
            font-size: 0.8125rem;
        }
    `]}t(e){return this.i18nStore?.t(e)??``}disconnectedCallback(){this.read?.abort(),this.read=void 0,super.disconnectedCallback()}async firstUpdated(){let e=this.renderRoot.querySelector(`ui-modal`),t=this.renderRoot.querySelector(`alps-button[slot="actions"]`);await Promise.all([e?.updateComplete,t?.updateComplete]),this.isConnected&&!this.closing&&t?.shadowRoot?.querySelector(`button`)?.focus()}willUpdate(){this.calendar?.path&&this.calendar.path!==this.loadedPath&&this.loadItems()}async loadItems(){if(this.read?.abort(),this.loadedPath=this.calendar.path,this.items=void 0,this.failed=!1,!Pe(this.calendar)){this.read=void 0;return}let e=new AbortController;this.read=e;try{let t=await k.fetchStorageItems(e.signal,this.calendar.path);e.signal.aborted||(this.items=t)}catch{e.signal.aborted||(this.failed=!0)}finally{this.read===e&&(this.read=void 0)}}close(){this.closing||(this.closing=!0,this.renderRoot.querySelector(`ui-modal`)?.close(),this.dispatchEvent(new CustomEvent(`close-calendar-storage`,{bubbles:!0,composed:!0})))}renderScope(e,t){return f`
            <li>
                <div class="storage-scope-name"><bdi>${e}</bdi></div>
                <dl>
                    ${t.usedBytes===void 0?p:f`
                        <div>
                            <dt>${this.t(`calendar.storage.used`)}</dt>
                            <dd><bdi>${ze(t.usedBytes,this.i18nStore)}</bdi></dd>
                        </div>
                    `}
                    ${t.availableBytes===void 0?p:f`
                        <div>
                            <dt>${this.t(`calendar.storage.available`)}</dt>
                            <dd><bdi>${ze(t.availableBytes,this.i18nStore)}</bdi></dd>
                        </div>
                    `}
                </dl>
            </li>
        `}render(){let e=this.calendar;if(!e)return p;let t=!e.delegated&&this.homeQuota!==void 0,n=!!(e.quota||t),r=this.items,i=this.failed?`failed`:r?r.partial?`partial`:r.items.length?void 0:`unavailable`:`loading`;return f`
            <ui-modal
                heading=${this.t(`calendar.storage.title`)}
                width="480px"
                dismissible
                @cancel=${this.close}
            >
                <div class="storage-content">
                    ${e.quota?p:f`<p class="calendar-name"><bdi>${e.name}</bdi></p>`}
                    ${n?f`
                        <ul class="storage-scopes" role="list">
                            ${e.quota?this.renderScope(e.name,e.quota):p}
                            ${t?this.renderScope(this.t(`calendar.storage.home`),this.homeQuota):p}
                        </ul>
                    `:p}
                    ${Pe(e)?f`
                        <div class="storage-section">
                            <h4 class="storage-heading">${this.t(`calendar.storage.largest`)}</h4>
                            <div class="status" role="status">${i===`loading`?f`<alps-loader role="none" .text=${this.t(`calendar.storage.loading`)}></alps-loader>`:i?f`<p>${this.t(`calendar.storage.${i}`)}</p>`:p}</div>
                            ${r?.items.length?f`
                                <ol class="storage-items" role="list">
                                    ${r.items.map(e=>f`
                                        <li>
                                            <a href=${Tt(this.baseHash,{path:e.path,uid:e.uid,edit:!1})}
                                                @click=${this.handleEventLinkClick}>
                                                <bdi>${e.summary||this.t(`tasks.untitled`)}</bdi>
                                            </a>
                                            <span class="storage-size"><bdi>${ze(e.bytes,this.i18nStore)}</bdi></span>
                                        </li>
                                    `)}
                                </ol>
                            `:p}
                        </div>
                    `:p}
                </div>
                <alps-button slot="actions" variant="normal"
                    @click=${this.close}>${this.t(`general.close`)}</alps-button>
            </ui-modal>
        `}};M([o({context:A,subscribe:!0}),u({attribute:!1})],U.prototype,`i18nStore`,void 0),M([u({attribute:!1})],U.prototype,`calendar`,void 0),M([u({attribute:!1})],U.prototype,`homeQuota`,void 0),M([u({type:String})],U.prototype,`baseHash`,void 0),M([a()],U.prototype,`items`,void 0),M([a()],U.prototype,`failed`,void 0),U=M([r(`calendar-storage-dialog`)],U);function en(e,t){return t?f`${e?.t(`calendar.import.processing`)} <bdi>${t.processed} / ${t.total}</bdi>`:e?.t(`calendar.import.preparing`)}function tn(e,t){return f`
        ${e?.t(`calendar.import.count`,{count:t.imported})}
        · ${e?.t(`calendar.import.skippedLabel`)} <bdi>${t.skipped}</bdi>
        · ${e?.t(`calendar.import.failedLabel`)} <bdi>${t.failed}</bdi>
    `}var W=class extends d{constructor(...e){super(...e),this.importing=!1,this.errorKey=``}static{this.styles=[j,e`
        .destination {
            margin: 0 0 16px;
            overflow-wrap: anywhere;
        }

        label {
            display: block;
            margin-block-end: 6px;
            font-weight: 500;
        }

        input {
            max-inline-size: 100%;
            color: inherit;
            font: inherit;
        }

        progress {
            inline-size: 100%;
            accent-color: var(--accent-color);
        }

        .error {
            color: var(--error, #ef4444);
        }

        .error:empty {
            margin: 0;
        }

        .issues {
            padding-inline-start: 1.25em;
            overflow-wrap: anywhere;
        }

        .issues li + li {
            margin-block-start: 6px;
        }

        .actions {
            display: flex;
            gap: 8px;
        }
    `]}chooseFile(e){this.file=e.currentTarget.files?.[0]}close(){this.dispatchEvent(new CustomEvent(`close-import`,{bubbles:!0,composed:!0}))}submit(e){if(e.preventDefault(),!this.file||this.importing)return;let t=this.file;this.file=void 0,this.dispatchEvent(new CustomEvent(`start-import`,{detail:t,bubbles:!0,composed:!0}))}updated(e){e.has(`importing`)&&this.importing&&this.shadowRoot?.querySelector(`.close-import`)?.focus()}render(){let e=e=>this.i18nStore?.t(e);return f`
            <ui-modal heading=${e(`calendar.import.title`)??``} width="460px" @cancel=${this.close}>
                <p class="destination">
                    ${He(this.i18nStore,`calendar.import.destination`,{calendar:f`<bdi>${this.calendar.name}</bdi>`})}
                </p>
                <div role="status">${this.result?tn(this.i18nStore,this.result):p}</div>
                ${this.importing?f`
                    <progress aria-label=${e(`calendar.import.progressTitle`)??``}
                        max=${l(this.progress?.total||void 0)}
                        value=${l(this.progress?.processed)}></progress>
                    <p>${en(this.i18nStore,this.progress)}</p>
                `:this.result?f`
                    ${this.result.issues.length?f`
                        <ul class="issues">
                            ${this.result.issues.map(t=>f`
                                <li><bdi>${t.title||e(`tasks.untitled`)}</bdi> · ${e(`calendar.import.${t.reason}`)}</li>
                            `)}
                        </ul>
                    `:p}
                `:f`
                    ${this.errorKey&&this.progress?tn(this.i18nStore,this.progress):p}
                    <form id="calendar-import-form" @submit=${this.submit}>
                        <label for="calendar-import-file">${e(`calendar.import.file`)}</label>
                        <input id="calendar-import-file" type="file" accept=".ics,text/calendar" required @change=${this.chooseFile}>
                        <p class="error" role="alert">${this.errorKey?e(this.errorKey):p}</p>
                    </form>
                `}
                <div slot="actions" class="actions">
                    ${this.importing||this.result?f`
                        <alps-button class="close-import" variant="normal" @click=${this.close}>${e(`general.close`)}</alps-button>
                    `:f`
                        <alps-button variant="text" @click=${this.close}>${e(`general.cancel`)}</alps-button>
                        <alps-button type="submit" form="calendar-import-form" variant="normal"
                            ?disabled=${!this.file}>${e(`calendar.import.submit`)}</alps-button>
                    `}
                </div>
            </ui-modal>
        `}};M([o({context:A})],W.prototype,`i18nStore`,void 0),M([u({attribute:!1})],W.prototype,`calendar`,void 0),M([u({type:Boolean})],W.prototype,`importing`,void 0),M([u({attribute:!1})],W.prototype,`progress`,void 0),M([u({attribute:!1})],W.prototype,`result`,void 0),M([u({attribute:!1})],W.prototype,`errorKey`,void 0),M([a()],W.prototype,`file`,void 0),W=M([r(`calendar-import-modal`)],W);var nn=8,rn=e=>e.toLocaleLowerCase().replace(/_/g,` `),G=class extends d{constructor(...e){super(...e),this.value=``,this.choices=[],this.label=``,this.description=``,this.empty=``,this.inline=!1,this.open=!1,this.search=``,this.active=0,this.found=[],this.handleOpen=async()=>{this.open=!0,this.search=``,this.active=Math.max(0,this.choices.findIndex(e=>e.value===this.value)),this.reveal=`center`,await this.updateComplete,await this.popup?.updateComplete,this.input?.focus()},this.handleClose=()=>{this.open=!1},this.handleSearch=e=>{this.search=e.target.value,this.active=0,this.reveal=`nearest`},this.handleKeydown=e=>{if(Ze(e))return;let t=this.found.length-1,n;switch(e.key){case`ArrowDown`:n=this.active+1;break;case`ArrowUp`:n=this.active-1;break;case`PageDown`:n=this.active+nn;break;case`PageUp`:n=this.active-nn;break;case`Enter`:{e.preventDefault();let t=this.found[this.active];t&&this.choose(t);return}default:return}e.preventDefault(),t<0||(this.active=Math.max(0,Math.min(t,n)),this.reveal=`nearest`)}}static{this.styles=[j,tt,e`
        :host {
            display: inline-block;
            flex: none;
            min-inline-size: 0;
        }

        :host([inline]) {
            display: block;
        }

        /* A compact alps-button, the height of the toolbar's other controls. */
        /* The chip's zones, no wider than the window. */
        .zones-popup {
            --popup-width: min(18rem, calc(100vw - 24px));
            --popup-max-width: calc(100vw - 24px);
        }

        .chip {
            max-inline-size: 12rem;
            --btn-padding: 5px 10px;
            --btn-gap: 6px;
            --btn-font-size: 13px;
        }

        .chip bdi {
            display: block;
            overflow: hidden;
            white-space: nowrap;
            text-overflow: ellipsis;
        }

        /* Its own alignment: the menu's align="end" is also the legacy
           alignment attribute, which the browser hands down as text-align. */
        .picker {
            display: flex;
            flex-direction: column;
            min-inline-size: 0;
            color: var(--text-primary, #111827);
            text-align: start;
        }

        .title {
            padding: 8px 16px;
            font-size: 14px;
            font-weight: 500;
        }

        .search {
            position: relative;
            display: flex;
            align-items: center;
            padding: 0 16px 8px;
        }

        .search svg {
            position: absolute;
            inset-inline-start: 26px;
            inline-size: 16px;
            block-size: 16px;
            fill: currentColor;
            color: var(--text-muted, #9ca3af);
            pointer-events: none;
        }

        /* A combobox of its own, not an alps-input; drawn as one is, from
           fieldStyles, with room for the magnifying glass. */
        input {
            inline-size: 100%;
            block-size: 36px;
            padding-block: 0;
            padding-inline: 36px 12px;
        }

        .divider {
            block-size: 1px;
            margin: 0 8px;
            border: 0;
            background: var(--border-color, #e5e7eb);
        }

        .zones {
            max-block-size: min(16rem, 45vh);
            overflow-y: auto;
            padding: 4px 8px;
        }

        .zone {
            display: flex;
            align-items: center;
            gap: 12px;
            min-block-size: 32px;
            padding: 6px 12px;
            box-sizing: border-box;
            border-radius: var(--radius-md, 6px);
            font-size: 14px;
            cursor: pointer;
        }

        .zone:hover,
        .zone.active {
            background: var(--bg-tertiary, #f3f4f6);
        }

        /* Forced colors drop the background, and give this outline a system
           colour in its place. */
        .zone.active {
            outline: 2px solid transparent;
            outline-offset: -2px;
        }

        .check {
            display: flex;
            flex: none;
            inline-size: 16px;
            block-size: 16px;
            visibility: hidden;
        }

        .check svg {
            inline-size: 100%;
            block-size: 100%;
        }

        .zone[aria-selected="true"] .check {
            visibility: visible;
        }

        .zone[aria-selected="true"] .name {
            font-weight: 600;
        }

        .text {
            display: flex;
            flex-direction: column;
            min-inline-size: 0;
        }

        .name,
        .detail {
            overflow: hidden;
            white-space: nowrap;
            text-overflow: ellipsis;
        }

        .detail {
            font-size: 12px;
            font-weight: 500;
            color: var(--text-muted, #6b7280);
        }

        .zones[hidden] {
            display: none;
        }

        .empty {
            padding: 8px 16px 12px;
            font-size: 13px;
            color: var(--text-muted, #6b7280);
        }
    `]}willUpdate(e){if(!e.has(`open`)&&!e.has(`search`)&&!e.has(`choices`))return;if(!this.open){this.found=[];return}let t=rn(this.search.trim());this.found=t?this.choices.filter(e=>rn(`${e.label}\n${e.detail??``}\n${e.value}`).includes(t)):this.choices,this.active=Math.min(this.active,Math.max(0,this.found.length-1))}updated(){if(!this.reveal)return;let e=this.reveal;this.reveal=void 0,this.renderRoot.querySelector(`.zone.active`)?.scrollIntoView({block:e})}firstUpdated(){this.inline&&this.handleOpen()}focus(e){this.input?this.input.focus(e):super.focus(e)}choose(e){this.popup?.close(),this.dispatchEvent(new CustomEvent(`zone-change`,{detail:{zone:e.value},bubbles:!0,composed:!0}))}render(){if(this.inline)return this.renderPicker();let e=this.choices.find(e=>e.value===this.value),t=e?e.value?e.label:e.detail??e.label:this.value;return f`
            <alps-popup class="zones-popup" align="start" position="bottom"
                @popup-open=${this.handleOpen} @popup-close=${this.handleClose}>
                <alps-button slot="trigger" class="chip" icon="clock" label=${this.description} title=${this.description}><bdi
                    part="chip-name">${t}</bdi></alps-button>
                ${this.open?this.renderPicker():p}
            </alps-popup>
        `}renderPicker(){let e=this.choices.find(e=>e.value===this.value);return f`
            <div class="picker" role="dialog" aria-label=${this.label}>
                <label class="title" for="zone-search">${this.label}</label>
                <div class="search">
                    ${N(`magnifyingGlass`)}
                    <input id="zone-search" class="field" type="text" role="combobox" autocomplete="off" spellcheck="false"
                        aria-expanded="true" aria-controls="zones" aria-autocomplete="list"
                        aria-activedescendant=${this.found.length?`zone-${this.active}`:p}
                        placeholder=${e?.label??this.value}
                        .value=${this.search}
                        @input=${this.handleSearch}
                        @keydown=${this.handleKeydown}>
                </div>
                <hr class="divider">
                <div class="zones" id="zones" role="listbox" aria-label=${this.label} ?hidden=${!this.found.length}>
                    ${this.found.map((e,t)=>f`
                        <div class="zone ${t===this.active?`active`:``}" id="zone-${t}"
                            role="option" aria-selected=${String(e.value===this.value)}
                            @pointerdown=${e=>e.preventDefault()}
                            @click=${()=>this.choose(e)}>
                            <span class="check" aria-hidden="true">${N(`check`)}</span>
                            <span class="text">
                                <span class="name"><bdi>${e.label}</bdi></span>
                                ${e.detail?f`<span class="detail"><bdi>${e.detail}</bdi></span>`:p}
                            </span>
                        </div>
                    `)}
                </div>
                ${this.found.length?p:f`<div class="empty">${this.empty}</div>`}
            </div>
        `}};M([u()],G.prototype,`value`,void 0),M([u({attribute:!1})],G.prototype,`choices`,void 0),M([u()],G.prototype,`label`,void 0),M([u()],G.prototype,`description`,void 0),M([u()],G.prototype,`empty`,void 0),M([u({type:Boolean})],G.prototype,`inline`,void 0),M([a()],G.prototype,`open`,void 0),M([a()],G.prototype,`search`,void 0),M([a()],G.prototype,`active`,void 0),M([n(`alps-popup`)],G.prototype,`popup`,void 0),M([n(`input`)],G.prototype,`input`,void 0),G=M([r(`calendar-zone-picker`)],G);var K=class extends d{constructor(...e){super(...e),this.displayZone=y,this.events=[],this.showTitle=!1,this.weekStart=1,this.focusDay=null,this.dayHadFocus=!1}getFirstDayOfWeek(){return this.weekStart??1}static{this.styles=e`
        :host {
            display: flex;
            flex-direction: column;
            height: 100%;
        }

        .year-month-title {
            color: var(--error, #ef4444);
            font-size: var(--mini-month-title-size, 16px);
            font-weight: 500;
            margin-bottom: 12px;
        }

        /* Rows share the height the sidebar gives them; the year view sets
           them a size of their own. */
        .mini-grid {
            display: grid;
            grid-template-columns: repeat(7, 1fr);
            grid-template-rows: var(--mini-month-head-row, 1fr);
            grid-auto-rows: var(--mini-month-row, 1fr);
            gap: 2px;
            text-align: center;
            font-size: var(--mini-month-font-size, 12px);
            color: var(--text-secondary, #4b5563);
            flex: 1;
        }

        .mini-day-name {
            color: var(--text-muted, #6b7280);
            font-size: var(--mini-month-day-size, 11px);
            display: flex;
            align-items: center;
            justify-content: center;
        }

        .mini-day {
            border-radius: var(--radius-sm, 4px);
            cursor: pointer;
            position: relative;
            display: flex;
            align-items: center;
            justify-content: center;
        }

        .day-num {
            position: relative;
            line-height: 1;
        }

        .mini-day.weekend {
            opacity: 0.65;
        }
        /* After the weekend's, which it overrides: a day of another month is
           the faintest, whichever day of the week it is. */
        .mini-day.other-month {
            opacity: 0.3;
        }

        .mini-day:hover {
            background-color: var(--hover-color, rgba(0, 0, 0, 0.05));
        }

        .mini-day.today {
            background-color: var(--error, #ef4444);
            color: #ffffff;
        }

        .mini-day.has-event .day-num::after {
            content: '';
            position: absolute;
            bottom: -4px;
            left: 50%;
            transform: translateX(-50%);
            width: 4px;
            height: 4px;
            border-radius: var(--round-radius, 50%);
            background-color: var(--text-secondary, #4b5563);
        }
        .mini-day.today.has-event .day-num::after {
            background-color: #ffffff;
        }
        /* The mark that a day has events is drawn by its background alone,
           which forced colors repaint as the page: there it takes the text's
           system colour. */
        @media (forced-colors: active) {
            .mini-day.has-event .day-num::after,
            .mini-day.today.has-event .day-num::after {
                forced-color-adjust: none;
                background-color: CanvasText;
            }
            .mini-day.today {
                outline: 2px solid CanvasText;
                outline-offset: -2px;
            }
        }
    `}getMonthGrid(){let e=this.getFirstDayOfWeek(),t=(new Date(this.year,this.month,1).getDay()-e+7)%7,n=1-t,r=new Date(this.year,this.month+1,0).getDate(),i=Math.ceil((r+t)/7)*7,a=[];for(let e=0;e<i;e++)a.push(new Date(this.year,this.month,n+e));return a}hasEventsForDate(e){return this.events?.some(ue(e,C(e),this.displayZone))??!1}handleDateClick(e){this.focusDay=e,this.dispatchEvent(new CustomEvent(`date-selected`,{detail:{date:e},bubbles:!0,composed:!0}))}tabStop(e){if((t=>!!t&&e.some(e=>e.getTime()===t.getTime()))(this.focusDay))return this.focusDay;let t=this.displayZone.date(new Date);t.setHours(0,0,0,0);for(let e of[this.currentDate,t])if(e&&e.getFullYear()===this.year&&e.getMonth()===this.month)return new Date(this.year,this.month,e.getDate());return new Date(this.year,this.month,1)}handleDayKeyDown(e,t,n){if(e.key===`Enter`||e.key===` `){if(e.preventDefault(),e.key===` `&&e.repeat)return;this.handleDateClick(t);return}let r=getComputedStyle(this).direction===`rtl`?`ArrowLeft`:`ArrowRight`,i=r===`ArrowLeft`?`ArrowRight`:`ArrowLeft`,a=e.key===i?-1:e.key===r?1:e.key===`ArrowUp`?-7:e.key===`ArrowDown`?7:0;if(!a)return;e.preventDefault();let o=new Date(t.getFullYear(),t.getMonth(),t.getDate()+a);n.some(e=>e.getTime()===o.getTime())&&(this.focusDay=o,this.updateComplete.then(()=>this.renderRoot.querySelector(`.mini-day[tabindex="0"]`)?.focus()))}willUpdate(e){let t=e.get(`currentDate`);(e.has(`year`)||e.has(`month`)||e.has(`currentDate`)&&t?.getTime()!==this.currentDate?.getTime())&&(this.focusDay=null),this.dayHadFocus=!!this.renderRoot?.activeElement?.classList.contains(`mini-day`)}updated(e){this.dayHadFocus&&(e.has(`year`)||e.has(`month`))&&this.renderRoot.querySelector(`.mini-day[tabindex="0"]`)?.focus()}render(){let e=this.getMonthGrid(),t=this.getFirstDayOfWeek(),n=Array.from({length:7},(e,n)=>{let r=(t+n)%7;return this.i18nStore?.t(`calendar.daysNarrow.${r}`)}),r=this.displayZone.date(new Date);r.setHours(0,0,0,0);let i=this.tabStop(e).getTime(),a=new Intl.DateTimeFormat(this.i18nStore?.getIntlLanguage?.(),{dateStyle:`full`}),o=this.i18nStore?.t(`calendar.months.${this.month}`);return f`
            ${this.showTitle?f`<div class="year-month-title">${o}</div>`:``}
            <div class="mini-grid">
                ${n.map(e=>f`<div class="mini-day-name">${e}</div>`)}
                ${e.map(t=>{let n=t.getMonth()!==this.month,o=t.getTime()===r.getTime(),s=this.hasEventsForDate(t),c=t.getDay()===0||t.getDay()===6;return f`
                        <div 
                            class="mini-day ${o?`today`:``} ${s?`has-event`:``} ${c?`weekend`:``} ${n?`other-month`:``}"
                            role="button"
                            tabindex=${t.getTime()===i?`0`:`-1`}
                            aria-label=${a.format(t)}
                            aria-current=${o?`date`:p}
                            @click=${()=>this.handleDateClick(t)}
                            @keydown=${n=>this.handleDayKeyDown(n,t,e)}
                        >
                            <span class="day-num">${t.getDate()}</span>
                        </div>
                    `})}
            </div>
        `}};M([o({context:S,subscribe:!0}),a()],K.prototype,`displayZone`,void 0),M([o({context:A})],K.prototype,`i18nStore`,void 0),M([u({type:Number})],K.prototype,`year`,void 0),M([u({type:Number})],K.prototype,`month`,void 0),M([u({type:Array})],K.prototype,`events`,void 0),M([u({type:Boolean})],K.prototype,`showTitle`,void 0),M([u({type:Number})],K.prototype,`weekStart`,void 0),M([u({type:Object})],K.prototype,`currentDate`,void 0),M([a()],K.prototype,`focusDay`,void 0),K=M([r(`calendar-mini-month`)],K);var an=class extends d{constructor(...e){super(...e),this.value=0}static{this.styles=e`
        :host {
            display: block;
            color: var(--text-secondary, #4b5563);
            font-size: 11px;
            text-align: center;
        }

        .week-number-label {
            position: absolute;
            inline-size: 1px;
            block-size: 1px;
            overflow: hidden;
            clip-path: inset(50%);
            white-space: nowrap;
        }
    `}render(){let e=new Intl.NumberFormat(this.i18nStore?.getLanguage?.()).format(this.value),t=this.i18nStore?.t(`calendar.weekNumber`,{number:e});return f`
            <span class="week-number-label">${t}</span>
            <bdi class="week-number-value" aria-hidden="true" title=${t??``}>${e}</bdi>
        `}};M([u({attribute:!1})],an.prototype,`i18nStore`,void 0),M([u({type:Number})],an.prototype,`value`,void 0),an=M([r(`calendar-week-number`)],an);function on(e,t,n,r){let i=r.parseEventTime(e.start,e.floating),a=r.parseEventTime(e.end,e.floating),o=i<t?t:i,s=a>n?n:a,c=1152,l=e=>r.minutes(e)/60*48,u=i<=t?0:l(o),d=a>=n?c:l(s),f=d<=u&&s>o?(s.getTime()-o.getTime())/36e5*48:d-u;return{event:e,start:i,end:a,top:u,height:Math.min(Math.max(f,20),c-u)}}function sn(e,t,n,r){let i=[],a,o=e.map(e=>on(e,t,n,r)).sort((e,t)=>e.top-t.top||t.height-e.height);for(let e of o){(!a||e.top>=a.bottom)&&(a={bottom:0,columnEnds:[],events:[]},i.push(a));let t=a.columnEnds.findIndex(t=>t<=e.top),n=t===-1?a.columnEnds.length:t,r=e.top+e.height;a.columnEnds[n]=r,a.bottom=Math.max(a.bottom,r),a.events.push({...e,column:n})}return i.flatMap(({columnEnds:e,events:t})=>t.map(t=>({...t,columns:e.length})))}var q=class extends d{constructor(...e){super(...e),this.clock=new Te(this),this.displayZone=y,this.days=[],this.events=[],this.createAllowed=`event`,this.scrolled=!1,this.now=new Date}connectedCallback(){super.connectedCallback(),this.now=new Date,this.nowTimer=window.setInterval(()=>{this.now=new Date},6e4)}disconnectedCallback(){super.disconnectedCallback(),this.nowTimer!==void 0&&(clearInterval(this.nowTimer),this.nowTimer=void 0)}static{this.styles=[j,at,e`
        :host {
            display: flex;
            flex-direction: column;
            height: 100%;
            width: 100%;
            background-color: var(--bg-primary, #ffffff);
        }

        .time-grid-container {
            display: flex;
            flex-direction: column;
            height: 100%;
        }

        .header-wrapper {
            position: sticky;
            top: 0;
            z-index: 10;
            background: var(--bg-primary, #ffffff);
            transition: box-shadow 0.2s ease;
        }

        .header-wrapper.scrolled {
            box-shadow: var(--edge-shadow-color, rgba(95, 95, 95, 0.1)) 0 4px var(--edge-shadow-blur, 4px) -2px;
        }

        .time-grid-header {
            display: flex;
            border-bottom: 1px solid var(--border-color, #e5e7eb);
            background: var(--bg-primary, #ffffff);
        }

        .time-axis-spacer {
            display: flex;
            align-items: center;
            justify-content: center;
            width: 60px;
            flex-shrink: 0;
            box-sizing: border-box;
            border-inline-end: 1px solid var(--border-color, #e5e7eb);
        }

        .time-grid-days {
            flex: 1;
            display: grid;
            grid-auto-flow: column;
            grid-auto-columns: minmax(0, 1fr);
        }

        .time-grid-day-header {
            padding: 8px;
            text-align: center;
            box-sizing: border-box;
            border-inline-end: 1px solid var(--border-color, #e5e7eb);
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 4px;
        }
        .time-grid-day-header:last-child { border-inline-end: none; }

        .time-grid-day-name {
            font-size: 11px;
            font-weight: 500;
            color: var(--text-secondary, #4b5563);
            text-transform: uppercase;
        }
        .time-grid-day-number {
            font-size: 20px;
            font-weight: 400;
            width: 32px;
            height: 32px;
            display: flex;
            align-items: center;
            justify-content: center;
            border-radius: var(--round-radius, 50%);
            color: var(--text-primary, #111827);
        }
        .time-grid-day-number.today {
            background-color: var(--error, #ef4444);
            color: #ffffff;
        }
        @media (forced-colors: active) {
            .time-grid-day-number.today {
                outline: 2px solid CanvasText;
                outline-offset: -2px;
            }
        }

        .all-day-row {
            display: flex;
            border-bottom: 1px solid var(--border-color, #e5e7eb);
            min-height: 24px;
            background: var(--bg-primary, #ffffff);
        }

        .all-day-label {
            width: 60px;
            flex-shrink: 0;
            font-size: 11px;
            color: var(--text-muted, #6b7280);
            padding: 4px 8px;
            box-sizing: border-box;
            text-align: end;
            border-inline-end: 1px solid var(--border-color, #e5e7eb);
        }

        .all-day-content {
            flex: 1;
            display: grid;
            grid-auto-flow: column;
            grid-auto-columns: minmax(0, 1fr);
        }
        .all-day-cell {
            position: relative;
            border-inline-end: 1px solid var(--border-color, #e5e7eb);
            padding: 2px;
            box-sizing: border-box;
            display: flex;
            flex-direction: column;
            gap: 2px;
        }
        .all-day-cell:last-child { border-inline-end: none; }
        .all-day-cell.creatable, .time-column.creatable { cursor: pointer; }
        .all-day-create {
            position: absolute;
            inset: 0;
        }

        .time-grid-scroll {
            flex: 1;
            overflow-y: auto;
            overflow-x: hidden;
            position: relative;
        }

        .time-grid-body {
            display: flex;
            position: relative;
            min-height: 1152px; /* 24 hours * 48px */
            padding-top: 12px;
            padding-bottom: 24px;
        }

        .time-axis {
            width: 60px;
            flex-shrink: 0;
            box-sizing: border-box;
            border-inline-end: 1px solid var(--border-color, #e5e7eb);
            position: relative;
        }

        /* --hour is the label's hour of the day, 48px apart. */
        .time-label {
            position: absolute;
            top: calc(var(--hour) * 48px);
            inset-inline-end: 8px;
            font-size: 11px;
            color: var(--text-muted, #6b7280);
            transform: translateY(-50%);
        }

        .time-grid-columns {
            flex: 1;
            display: grid;
            grid-auto-flow: column;
            grid-auto-columns: minmax(0, 1fr);
            position: relative;
            background-image: linear-gradient(to bottom, var(--border-color, #e5e7eb) 1px, transparent 1px);
            background-size: 100% 48px; /* 48px per hour */
        }

        .time-column {
            border-inline-end: 1px solid var(--border-color, #e5e7eb);
            position: relative;
        }
        .time-column:last-child { border-inline-end: none; }

        /* The timed grid provides keyboard targets on the same hour lines.
           The pointer continues to hit the existing columns and event blocks. */
        .time-slot-grid {
            position: absolute;
            inset: 0;
            z-index: 4;
            pointer-events: none;
        }
        .time-slot-row {
            display: grid;
            grid-auto-flow: column;
            grid-auto-columns: minmax(0, 1fr);
            block-size: 48px;
        }
        .time-slot-button, .all-day-create {
            display: block;
            inline-size: 100%;
            block-size: 100%;
            background: transparent;
            border: 0;
            pointer-events: none;
        }
        .time-slot-button:focus-visible, .all-day-create:focus-visible {
            outline: 2px solid var(--text-primary, #111827);
            outline-offset: -2px;
        }

        /* Where an event sits in its day: its hours, and its share of the
           column beside the events it overlaps. */
        .time-event-place {
            position: absolute;
            top: var(--event-top);
            height: var(--event-height);
            inset-inline-start: var(--event-start);
            inline-size: var(--event-width);
            padding-inline: min(2px, calc(var(--event-width) / 4));
            box-sizing: border-box;
            display: block;
            z-index: 5;
        }
        .time-event, .event-chip {
            border: 0;
            font-family: inherit;
            text-align: start;
        }
        .event-chip {
            display: block;
        }
        .time-event:focus-visible, .event-chip:focus-visible {
            outline: 2px solid currentColor;
            outline-offset: -2px;
        }
        .time-event {
            position: relative;
            display: flex;
            align-items: baseline;
            gap: 4px;
            width: 100%;
            height: 100%;
            background-color: var(--event-color, rgba(37, 99, 235, 0.9));
            border-color: var(--event-color, currentColor);
            color: var(--event-text, #ffffff);
            border-radius: var(--radius-sm, 4px);
            padding: 4px 6px;
            font-size: 11px;
            overflow: hidden;
            box-shadow: var(--lift-shadow, 0 1px 3px rgba(0,0,0,0.1));
            cursor: pointer;
            box-sizing: border-box;
        }
        .time-event:hover {
            background-color: var(--event-color, var(--accent-fill, #2563eb));
        }
        .time-event-title {
            flex: 1;
            display: block;
            font-weight: 500;
            margin-bottom: 2px;
        }
        .time-event-hours {
            max-inline-size: 65%;
        }
        .time-event-title, .time-event-hours {
            min-inline-size: 0;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }

        /* --event-color and --event-text: the calendar's colour, and the text
           that reads on it. A task's chip takes only the outline. */
        .event-chip {
            inline-size: 100%;
            background-color: var(--event-color, #f59e0b);
            color: var(--event-text, #ffffff);
            font-size: 11px;
            padding: 2px 6px;
            border-radius: var(--radius-sm, 4px);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            cursor: pointer;
            box-shadow: var(--lift-shadow, 0 1px 2px rgba(0,0,0,0.1));
            opacity: 0.9;
        }
        .event-chip.completed bdi {
            color: var(--text-secondary, #4b5563);
            text-decoration: line-through;
        }

        /* An invitation the user declined stays in view, so it can be taken
           back, but reads as not happening. */
        .declined {
            opacity: 0.55;
            text-decoration: line-through;
        }

        .event-chip:hover {
            opacity: 1;
        }
        /* A task's chip: outlined in its calendar's colour, marked with a check,
           so it does not read as an all-day event. Doubled to outrank the
           all-day chip's own background. */
        .event-chip.event-chip.task {
            display: flex;
            align-items: center;
            gap: 4px;
            background-color: var(--bg-primary, #ffffff);
            color: var(--text-primary, #111827);
            border: 1px solid var(--event-color, currentColor);
            border-inline-start-width: 3px;
            box-shadow: none;
        }
        .event-chip.task svg {
            flex-shrink: 0;
            width: 12px;
            height: 12px;
            fill: currentColor;
        }

        .now-line {
            position: absolute;
            top: var(--now-top);
            left: 0;
            right: 0;
            border-top: 2px solid var(--error, #ef4444);
            /* Above the event popups (z-index 5), so an event cannot bury it. */
            z-index: 6;
            pointer-events: none;
        }
        .now-line::before {
            content: '';
            position: absolute;
            inset-inline-start: 0;
            /* The padding box starts below the 2px border, so -5px centers the
               8px dot on the line. */
            top: -5px;
            width: 8px;
            height: 8px;
            border-radius: var(--round-radius, 50%);
            background-color: var(--error, #ef4444);
        }
    `,bt]}getEventsForDate(e,t){let n=ue(e,C(e),this.displayZone);return this.events?.filter(e=>g(e)===t&&n(e))??[]}pointerMinutes(e){let t=e.currentTarget.getBoundingClientRect();return(e.clientY-t.top)*60/48}handleColumnClick(e,t){let n=e.currentTarget.getBoundingClientRect(),r=e.clientY-n.top;this.createTimedEvent(t,Math.floor(r/48))}createTimedEvent(e,t){this.dispatchEvent(new CustomEvent(`create-event`,{detail:{date:e,hour:Math.max(0,Math.min(23,t)),allDay:!1},bubbles:!0,composed:!0}))}handleAllDayCellClick(e){let t=new Date(e);t.setHours(0,0,0,0),this.dispatchEvent(new CustomEvent(`create-event`,{detail:{date:t,allDay:!0},bubbles:!0,composed:!0}))}handleSlotKey(e,t,n){if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;let r=getComputedStyle(this).direction===`rtl`?-1:1;switch(e.key){case`ArrowLeft`:t-=r;break;case`ArrowRight`:t+=r;break;case`ArrowUp`:n--;break;case`ArrowDown`:n++;break;default:return}let i=this.renderRoot.querySelector(`button[data-slot="${t}-${n}"]`);if(!i||i.getClientRects().length===0)return;e.preventDefault(),this.keyboardSlot={day:t,hour:n},i.focus({preventScroll:!0}),i.scrollIntoView({block:`nearest`,inline:`nearest`});let a=this.renderRoot.querySelector(`.time-grid-scroll`),o=this.renderRoot.querySelector(`.header-wrapper`).getBoundingClientRect().bottom-i.getBoundingClientRect().top;o>0&&(a.scrollTop-=o)}handleScroll(e){let t=e.target;this.scrolled=t.scrollTop>0}updated(e){if(!e.has(`days`)||!this.days.length)return;let t=e.get(`days`);if(t?.length===this.days.length&&this.days.every((e,n)=>e.toDateString()===t[n].toDateString()))return;let n=this.renderRoot.querySelector(`.time-grid-scroll`),r=this.renderRoot.querySelector(`.now-line`);n&&(n.scrollTop=r?Math.max(0,r.offsetTop-96):0)}render(){let e=Array.from({length:24},(e,t)=>t),t=this.i18nStore?.getIntlLanguage?.(),n=new Intl.DateTimeFormat(t,{dateStyle:`full`}),r={hour:`2-digit`,minute:`2-digit`,hour12:this.clock.hour12},i=new Intl.DateTimeFormat(t,{...r,timeZone:this.displayZone.name}),a=new Intl.DateTimeFormat(t,{...r,timeZone:`UTC`}),o=this.days.map(e=>n.format(e)),s=e.map(e=>a.format(new Date(Date.UTC(2e3,0,1,e)))),c=this.displayZone.date(new Date(this.now));c.setHours(0,0,0,0);let l=this.days.findIndex(e=>e.toDateString()===c.toDateString()),u=this.keyboardSlot??{day:Math.max(l,0),hour:l===-1?0:Math.floor(this.displayZone.minutes(this.now)/60)},d={day:Math.min(u.day,Math.max(this.days.length-1,0)),hour:u.hour};return f`
            <div class="time-grid-container">
                <div class="time-grid-scroll" @scroll=${this.handleScroll}>
                    <div class="header-wrapper ${this.scrolled?`scrolled`:``}">
                        <div class="time-grid-header">
                            <div class="time-axis-spacer">
                                ${this.weekNumber===void 0?p:f`
                                    <calendar-week-number .value=${this.weekNumber} .i18nStore=${this.i18nStore}></calendar-week-number>
                                `}
                            </div>
                            <div class="time-grid-days">
                                ${this.days.map(e=>{let t=e.getFullYear()===c.getFullYear()&&e.getMonth()===c.getMonth()&&e.getDate()===c.getDate();return f`
                                        <div class="time-grid-day-header">
                                            <span class="time-grid-day-name">${this.i18nStore?.t(`calendar.daysShort.${e.getDay()}`)}</span>
                                            <span class="time-grid-day-number ${t?`today`:``}">${e.getDate()}</span>
                                        </div>
                                    `})}
                            </div>
                        </div>

                        <div class="all-day-row">
                            <div class="all-day-label">${this.i18nStore?.t(`calendar.allDay`)?.toLowerCase()}</div>
                            <div class="all-day-content">
                                ${this.days.map((e,t)=>{let n=this.getEventsForDate(e,!0);return f`
                                        <div class="all-day-cell ${this.createAllowed?`creatable`:``}"
                                            @click=${this.createAllowed?()=>this.handleAllDayCellClick(e):p}
                                            @dragover=${e=>ft(e,`all-day`)}
                                            @dragleave=${pt}
                                            @drop=${t=>mt(t,e,`all-day`)}>
                                            ${this.createAllowed?f`
                                                <button type="button" class="all-day-create"
                                                    aria-description=${this.createAllowed===`both`?this.i18nStore?.t(`calendar.addEventOrTaskHint`):p}
                                                    aria-label=${this.i18nStore?.t(this.createAllowed===`task`?`tasks.addTaskOn`:`calendar.addEventOn`,{date:o[t]})}
                                                    @click=${t=>{t.stopPropagation(),this.handleAllDayCellClick(e)}}></button>
                                            `:p}
                                            ${n.map(t=>f`
                                                    <button type="button"
                                                        @click=${e=>_(this,t,e)}
                                                        class="event-chip ${t.task?`task`:``} ${t.status===`declined`?`declined`:``} ${t.task?.status===`completed`?`completed`:``}"
                                                        draggable=${ot(t)?`true`:`false`}
                                                        @dragstart=${n=>st(n,t,e)} @dragend=${ut}
                                                        ?data-push-updated=${t.pushUpdated}
                                                        style=${t.color?`--event-color: ${t.color}; --event-text: ${ne(t.color)}`:p}
                                                        title="${t.summary||this.i18nStore?.t(`calendar.noTitle`)}">
                                                        ${t.task&&t.task.status!==`completed`?N(`checkCircle`):f`
                                                            <calendar-event-state .event=${t} .i18nStore=${this.i18nStore}></calendar-event-state>
                                                        `}<bdi>${t.summary||this.i18nStore?.t(`calendar.noTitle`)}</bdi>
                                                    </button>
                                            `)}
                                        </div>
                                    `})}
                            </div>
                        </div>
                    </div>

                    <div class="time-grid-body">
                        <div class="time-axis">
                            ${e.map(e=>f`
                                <div class="time-label" style="--hour: ${e}">${s[e]}</div>
                            `)}
                        </div>
                        <div class="time-grid-columns">
                            ${this.createAllowed?f`<div class="time-slot-grid" role="grid" aria-label=${this.i18nStore?.t(this.createAllowed===`task`?`tasks.addTask`:`calendar.addEvent`)}>
                                ${e.map(e=>f`
                                    <div class="time-slot-row" role="row">
                                        ${this.days.map((t,n)=>f`
                                            <div role="gridcell">
                                                <button type="button" class="time-slot-button"
                                                    data-slot="${n}-${e}"
                                                    tabindex=${n===d.day&&e===d.hour?0:-1}
                                                    aria-description=${this.createAllowed===`both`?this.i18nStore?.t(`calendar.addEventOrTaskHint`):p}
                                                    aria-label=${this.i18nStore?.t(this.createAllowed===`task`?`tasks.addTaskAt`:`calendar.addEventAt`,{date:o[n],time:s[e]})}
                                                    @keydown=${t=>this.handleSlotKey(t,n,e)}
                                                    @click=${()=>this.createTimedEvent(t,e)}></button>
                                            </div>
                                        `)}
                                    </div>
                                `)}
                            </div>`:p}
                            ${this.days.map(e=>{let t=this.getEventsForDate(e,!1),n=this.displayZone.startOfDay(e),r=this.displayZone.startOfDay(C(e)),a=e.toDateString()===c.toDateString();return f`
                                    <div class="time-column ${this.createAllowed?`creatable`:``}"
                                        @click=${this.createAllowed?t=>this.handleColumnClick(t,e):p}
                                        @dragover=${e=>ft(e,`timed`)}
                                        @dragleave=${pt}
                                        @drop=${t=>mt(t,e,`timed`,this.pointerMinutes(t))}>
                                        ${a?f`
                                            <div class="now-line" style="--now-top: ${this.displayZone.minutes(this.now)/60*48}px"></div>
                                        `:``}
                                        ${sn(t,n,r,this.displayZone).map(({event:t,start:n,end:r,top:a,height:o,column:s,columns:c})=>f`
                                                <div class="time-event-place"
                                                    style="--event-top: ${a}px; --event-height: ${o}px; --event-start: ${s*100/c}%; --event-width: ${100/c}%;">
                                                    <button type="button"
                                                        class="time-event ${t.status===`declined`?`declined`:``}"
                                                        @click=${e=>_(this,t,e)}
                                                        draggable=${ot(t)?`true`:`false`}
                                                        @dragstart=${n=>st(n,t,e,this.pointerMinutes(n))}
                                                        @dragend=${ut}
                                                        ?data-push-updated=${t.pushUpdated}
                                                        style=${t.color?`--event-color: ${t.color}; --event-text: ${ne(t.color)}`:p}
                                                        title="${t.summary||this.i18nStore?.t(`calendar.noTitle`)}">
                                                        <span class="time-event-title">
                                                            <calendar-event-state .event=${t} .i18nStore=${this.i18nStore}></calendar-event-state>
                                                            <bdi>${t.summary||this.i18nStore?.t(`calendar.noTitle`)}</bdi>
                                                        </span>
                                                        <bdi class="time-event-hours">${r>=n?i.formatRange(n,r):i.format(n)}</bdi>
                                                    </button>
                                                </div>
                                            `)}
                                    </div>
                                `})}
                        </div>
                    </div>
                </div>
            </div>
        `}};M([o({context:S,subscribe:!0}),a()],q.prototype,`displayZone`,void 0),M([o({context:A})],q.prototype,`i18nStore`,void 0),M([u({type:Array})],q.prototype,`days`,void 0),M([u({type:Number})],q.prototype,`weekNumber`,void 0),M([u({type:Array})],q.prototype,`events`,void 0),M([u({attribute:!1})],q.prototype,`createAllowed`,void 0),M([a()],q.prototype,`scrolled`,void 0),M([a()],q.prototype,`keyboardSlot`,void 0),M([a()],q.prototype,`now`,void 0),q=M([r(`calendar-time-grid`)],q);var cn=class extends d{constructor(...e){super(...e),this.events=[],this.createAllowed=`event`}static{this.styles=e`
        :host {
            display: flex;
            height: 100%;
            width: 100%;
        }
    `}render(){return f`
            <calendar-time-grid 
                .days=${[this.date]} 
                .events=${this.events}
                .createAllowed=${this.createAllowed}
            ></calendar-time-grid>
        `}};M([u({type:Object})],cn.prototype,`date`,void 0),M([u({type:Array})],cn.prototype,`events`,void 0),M([u({attribute:!1})],cn.prototype,`createAllowed`,void 0),cn=M([r(`calendar-day-view`)],cn);var J=class extends d{constructor(...e){super(...e),this.events=[],this.createAllowed=`event`,this.weekStart=1}getFirstDayOfWeek(){return this.weekStart??1}static{this.styles=e`
        :host {
            display: flex;
            height: 100%;
            width: 100%;
        }
    `}getWeekDays(){let e=ie(this.date,this.getFirstDayOfWeek()),t=e.getFullYear(),n=e.getMonth(),r=e.getDate();return Array.from({length:7},(e,i)=>new Date(t,n,r+i))}render(){let e=this.getWeekDays();return f`
            <calendar-time-grid 
                .days=${e}
                .weekNumber=${re(e[0])}
                .events=${this.events}
                .createAllowed=${this.createAllowed}
                .i18nStore=${this.i18nStore}
            ></calendar-time-grid>
        `}};M([o({context:A}),u({attribute:!1})],J.prototype,`i18nStore`,void 0),M([u({type:Object})],J.prototype,`date`,void 0),M([u({type:Array})],J.prototype,`events`,void 0),M([u({attribute:!1})],J.prototype,`createAllowed`,void 0),M([u({type:Number})],J.prototype,`weekStart`,void 0),J=M([r(`calendar-week-view`)],J);var Y=class extends d{constructor(...e){super(...e),this.clock=new Te(this),this.displayZone=y,this.events=[],this.createAllowed=`event`,this.weekStart=1,this.compact=!1}getFirstDayOfWeek(){return this.weekStart??1}static{this.styles=[at,e`
        :host {
            display: flex;
            flex-direction: column;
            height: 100%;
            width: 100%;
            background-color: var(--bg-primary, #ffffff);
        }

        .month-view {
            display: flex;
            flex-direction: column;
            height: 100%;
        }

        .month-header, .month-grid {
            grid-template-columns: 2rem repeat(7, minmax(0, 1fr));
        }

        .month-header {
            display: grid;
            border-bottom: 1px solid var(--border-color, #e5e7eb);
            background: var(--bg-primary, #ffffff);
        }

        .month-header-cell {
            text-align: end;
            padding: 8px 12px;
            font-size: 13px;
            font-weight: 500;
            color: var(--text-secondary, #4b5563);
            border-inline-end: 1px solid var(--border-color, #e5e7eb);
        }
        .month-header-cell:last-child { border-inline-end: none; }
        .week-number-header {
            border-inline-end: 1px solid var(--border-color, #e5e7eb);
        }

        .month-grid {
            flex: 1;
            display: grid;
            grid-auto-rows: 1fr;
            background: var(--border-color, #e5e7eb);
            gap: 1px;
            border-bottom: 1px solid var(--border-color, #e5e7eb);
        }

        .month-grid calendar-week-number {
            background-color: var(--bg-primary, #ffffff);
            padding-block-start: 8px;
        }

        .month-cell {
            background-color: var(--bg-primary, #ffffff);
            padding: 4px;
            display: flex;
            flex-direction: column;
            gap: 2px;
            overflow: hidden;
        }
        .month-cell.other-month {
            background-color: var(--bg-secondary, #f9fafb);
            opacity: 0.7;
        }
        .month-cell.creatable {
            cursor: pointer;
        }

        .month-cell-header {
            display: flex;
            align-items: center;
            flex-shrink: 0;
            gap: 2px;
        }

        .more-events {
            min-inline-size: 0;
            min-block-size: 24px;
            padding-inline: 4px;
            border: 0;
            background: transparent;
            color: var(--text-secondary, #4b5563);
            font: inherit;
            font-size: 11px;
            text-align: start;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            cursor: pointer;
        }

        .more-events:is(:hover, :focus-visible) {
            text-decoration: underline;
        }

        :host([compact]) .month-header-cell {
            padding-block: 8px;
            padding-inline: 2px;
            text-align: center;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }

        :host([compact]) .month-cell {
            align-items: center;
            padding-inline: 2px;
        }

        :host([compact]) .date-number {
            margin-inline-start: 0;
            margin-block-end: 0;
        }

        .day-count {
            flex: 1;
            inline-size: 100%;
            min-block-size: 28px;
            padding: 0;
            border: 0;
            border-radius: var(--radius-sm, 4px);
            background: var(--bg-secondary, #f9fafb);
            color: var(--text-primary);
            font: inherit;
            font-weight: 600;
            cursor: pointer;
        }

        .day-count:is(:hover, :focus-visible) {
            outline: 2px solid var(--accent-color, #2563eb);
            outline-offset: -2px;
        }

        .date-number {
            margin-inline-start: auto;
            color: inherit;
            background: transparent;
            border: 0;
            font-family: inherit;
            font-size: 13px;
            font-weight: 500;
            margin-bottom: 4px;
            padding: 2px 6px;
            border-radius: var(--pill-radius, 12px);
            corner-shape: var(--pill-corner-shape, round);
        }
        button.date-number { cursor: pointer; }
        .date-number:focus-visible {
            outline: 2px solid currentColor;
            outline-offset: -2px;
        }
        .date-number.today {
            background-color: var(--error, #ef4444);
            color: #ffffff;
        }
        @media (forced-colors: active) {
            .date-number.today {
                outline: 2px solid CanvasText;
                outline-offset: -2px;
            }
        }

        /* --event-color and --event-text: the calendar's colour, and the text
           that reads on it. A task's chip takes only the outline. */
        .event-chip {
            display: flex;
            align-items: baseline;
            gap: 4px;
            inline-size: 100%;
            border: 0;
            font-family: inherit;
            text-align: start;
            background-color: var(--event-color, var(--accent-fill, #2563eb));
            color: var(--event-text, #ffffff);
            font-size: 11px;
            padding: 2px 6px;
            border-radius: var(--radius-sm, 4px);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            cursor: pointer;
            box-shadow: var(--lift-shadow, 0 1px 2px rgba(0,0,0,0.1));
            opacity: 0.9;
        }
        .event-chip-title {
            min-inline-size: 0;
            overflow: hidden;
            text-overflow: ellipsis;
        }
        .event-chip-time {
            flex: none;
            font-weight: 600;
        }
        .event-chip.completed bdi {
            color: var(--text-secondary, #4b5563);
            text-decoration: line-through;
        }

        /* An invitation the user declined stays in view, so it can be taken
           back, but reads as not happening. */
        .declined {
            opacity: 0.55;
            text-decoration: line-through;
        }

        .event-chip:hover {
            opacity: 1;
        }
        .event-chip:focus-visible {
            outline: 2px solid currentColor;
            outline-offset: -2px;
        }
        /* A task's chip: outlined in its calendar's colour, marked with a check,
           so it does not read as an all-day event. Doubled to outrank the
           all-day chip's own background. */
        .event-chip.event-chip.task {
            display: flex;
            align-items: center;
            gap: 4px;
            background-color: var(--bg-primary, #ffffff);
            color: var(--text-primary, #111827);
            border: 1px solid var(--event-color, currentColor);
            border-inline-start-width: 3px;
            box-shadow: none;
        }
        .event-chip.task svg {
            flex-shrink: 0;
            width: 12px;
            height: 12px;
            fill: currentColor;
        }
        .event-chip.all-day {
            background-color: var(--event-color, #f59e0b);
        }
    `,bt]}getMonthGrid(){let e=this.date.getFullYear(),t=this.date.getMonth(),n=this.getFirstDayOfWeek(),r=(new Date(e,t,1).getDay()-n+7)%7,i=1-r,a=new Date(e,t+1,0).getDate(),o=Math.ceil((a+r)/7)*7,s=[];for(let n=0;n<o;n++)s.push(new Date(e,t,i+n));return s}getEventsForDate(e,t){let n=ue(e,C(e),this.displayZone);return this.events?.filter(e=>g(e)===t&&n(e))??[]}handleCellClick(e){this.dispatchEvent(new CustomEvent(`create-event`,{detail:{date:e,allDay:!0},bubbles:!0,composed:!0}))}showDayEvents(e,t){e.stopPropagation(),this.dispatchEvent(new CustomEvent(`show-day-events`,{detail:{date:t},bubbles:!0,composed:!0}))}render(){let e=this.getMonthGrid(),t=this.i18nStore?.getIntlLanguage?.(),n=new Intl.DateTimeFormat(t,{hour:`2-digit`,minute:`2-digit`,hour12:this.clock.hour12,timeZone:this.displayZone.name}),r=new Intl.DateTimeFormat(t,{dateStyle:`full`}),i=new Intl.NumberFormat(t),a=this.getFirstDayOfWeek(),o=Array.from({length:7},(e,t)=>{let n=(a+t)%7;return this.i18nStore?.t(`calendar.daysShort.${n}`)}),s=this.displayZone.date(new Date);return s.setHours(0,0,0,0),f`
            <div class="month-view">
                <div class="month-header">
                    <div class="week-number-header" aria-hidden="true"></div>
                    ${o.map(e=>f`<div class="month-header-cell">${e}</div>`)}
                </div>
                <div class="month-grid">
                    ${e.map((e,t)=>{let a=e.getMonth()!==this.date.getMonth(),o=e.getTime()===s.getTime(),c=this.getEventsForDate(e,!0).concat(this.getEventsForDate(e,!1)),l=`day-count-${e.getTime()}`;return f`
                            ${t%7==0?f`
                                <calendar-week-number .value=${re(e)} .i18nStore=${this.i18nStore}></calendar-week-number>
                            `:p}
                            <div class="month-cell ${a?`other-month`:``} ${this.createAllowed?`creatable`:``}"
                                @click=${this.createAllowed?()=>this.handleCellClick(e):p}
                                @dragover=${e=>ft(e,`day`)}
                                @dragleave=${pt}
                                @drop=${t=>mt(t,e,`day`)}>
                                <div class="month-cell-header">
                                    ${!this.compact&&c.length>4?f`
                                        <button type="button" class="more-events" @click=${t=>this.showDayEvents(t,e)}>
                                            ${this.i18nStore?.t(`calendar.moreEvents`,{count:c.length-4})}
                                        </button>
                                    `:``}
                                    ${this.createAllowed?f`
                                        <button type="button" class="date-number ${o?`today`:``}"
                                            aria-description=${this.createAllowed===`both`?this.i18nStore?.t(`calendar.addEventOrTaskHint`):p}
                                            aria-label=${this.i18nStore?.t(this.createAllowed===`task`?`tasks.addTaskOn`:`calendar.addEventOn`,{date:r.format(e)})}
                                            @click=${t=>{t.stopPropagation(),this.handleCellClick(e)}}>
                                            ${e.getDate()}
                                        </button>
                                    `:f`<span class="date-number ${o?`today`:``}">${e.getDate()}</span>`}
                                </div>
                                ${this.compact&&c.length>0?f`
                                    <button type="button" class="day-count"
                                        aria-label=${this.i18nStore?.t(`calendar.showEventsForDay`,{date:r.format(e)})}
                                        aria-describedby=${l}
                                        @click=${t=>this.showDayEvents(t,e)}
                                    ><span id=${l}>${i.format(c.length)}</span></button>
                                `:``}
                                ${this.compact?``:c.slice(0,4).map(t=>f`
                                        <button type="button"
                                            @click=${e=>_(this,t,e)}
                                            class="event-chip ${g(t)?`all-day`:``} ${t.task?`task`:``} ${t.status===`declined`?`declined`:``} ${t.task?.status===`completed`?`completed`:``}"
                                            draggable=${ot(t)?`true`:`false`}
                                            @dragstart=${n=>st(n,t,e)} @dragend=${ut}
                                            ?data-push-updated=${t.pushUpdated}
                                            style=${t.color?`--event-color: ${t.color}; --event-text: ${ne(t.color)}`:p}
                                            title="${t.summary||this.i18nStore?.t(`calendar.noTitle`)}">
                                            ${t.task&&t.task.status!==`completed`?N(`checkCircle`):f`
                                                <calendar-event-state .event=${t} .i18nStore=${this.i18nStore}></calendar-event-state>
                                            `}<bdi class="event-chip-title">${t.summary||this.i18nStore?.t(`calendar.noTitle`)}</bdi>
                                            ${g(t)?``:f`
                                                <bdi class="event-chip-time">${n.formatRange(this.displayZone.parseEventTime(t.start,t.floating),this.displayZone.parseEventTime(t.end,t.floating))}</bdi>
                                            `}
                                        </button>
                                `)}
                            </div>
                        `})}
                </div>
            </div>
        `}};M([o({context:S,subscribe:!0}),a()],Y.prototype,`displayZone`,void 0),M([o({context:A})],Y.prototype,`i18nStore`,void 0),M([u({type:Object})],Y.prototype,`date`,void 0),M([u({type:Array})],Y.prototype,`events`,void 0),M([u({attribute:!1})],Y.prototype,`createAllowed`,void 0),M([u({type:Number})],Y.prototype,`weekStart`,void 0),M([u({type:Boolean,reflect:!0})],Y.prototype,`compact`,void 0),Y=M([r(`calendar-month-view`)],Y);var X=class extends d{constructor(...e){super(...e),this.events=[]}static{this.styles=e`
        :host {
            display: flex;
            height: 100%;
            width: 100%;
            background-color: var(--bg-primary, #ffffff);
            container: year-view / inline-size;
        }

        .year-view {
            display: grid;
            grid-template-columns: repeat(var(--year-columns, 1), minmax(0, 1fr));
            align-content: start;
            gap: 40px 32px;
            padding: 32px 40px;
            overflow-y: auto;
            height: 100%;
            width: 100%;
            box-sizing: border-box;

            --mini-month-title-size: 17px;
            --mini-month-font-size: 13px;
            --mini-month-day-size: 11px;
            --mini-month-head-row: 24px;
            --mini-month-row: 30px;
        }

        calendar-mini-month {
            justify-self: center;
            inline-size: 100%;
            max-inline-size: 17rem;
        }

        @container year-view (min-width: 480px) {
            .year-view { --year-columns: 2; }
        }

        @container year-view (min-width: 760px) {
            .year-view { --year-columns: 3; }
        }

        @container year-view (min-width: 1000px) {
            .year-view { --year-columns: 4; }
        }

        @container year-view (max-width: 600px) {
            .year-view { padding: 24px 16px; }
        }
    `}render(){let e=Array.from({length:12},(e,t)=>t);return f`
            <div class="year-view">
                ${e.map(e=>f`
                    <calendar-mini-month 
                        .year=${this.year} 
                        .month=${e} 
                        .events=${this.events}
                        .showTitle=${!0}
                        .weekStart=${this.weekStart}
                    ></calendar-mini-month>
                `)}
            </div>
        `}};M([u({type:Number})],X.prototype,`year`,void 0),M([u({type:Array})],X.prototype,`events`,void 0),M([u({type:Number})],X.prototype,`weekStart`,void 0),X=M([r(`calendar-year-view`)],X);var Z=class extends d{constructor(...e){super(...e),this.clock=new Te(this),this.displayZone=y,this.events=[]}static{this.styles=[j,e`
        :host {
            display: flex;
            flex-direction: column;
            width: 100%;
            height: 100%;
            overflow-y: auto;
            background-color: var(--bg-primary, #ffffff);
            padding: 16px;
            box-sizing: border-box;
        }

        .list-container {
            max-width: 800px;
            margin: 0 auto;
            width: 100%;
            padding: 0;
            list-style: none;
            container-type: inline-size;
        }

        .no-results {
            text-align: center;
            color: var(--text-muted, #6b7280);
            padding: 40px;
            font-size: 16px;
        }

        .event-item {
            display: flex;
            padding: 16px;
            border: 0;
            border-block-end: 1px solid var(--border-color, #e5e7eb);
            box-sizing: border-box;
            background: transparent;
            inline-size: 100%;
            color: inherit;
            font: inherit;
            text-align: start;
            cursor: pointer;
            transition: background-color 0.15s;
            align-items: flex-start;
            gap: 16px;
        }

        .event-item.completed .event-title bdi {
            color: var(--text-secondary, #4b5563);
            text-decoration: line-through;
        }

        /* An invitation the user declined stays in view, so it can be taken
           back, but reads as not happening. */
        .event-item.declined .event-title {
            opacity: 0.55;
            text-decoration: line-through;
        }

        .event-item:hover {
            background-color: var(--bg-tertiary, #f3f4f6);
        }

        .event-date {
            width: 100px;
            flex-shrink: 0;
            display: flex;
            flex-direction: column;
        }

        .date-day {
            font-size: 18px;
            font-weight: 600;
            color: var(--text-primary);
        }

        .date-month {
            font-size: 14px;
            color: var(--text-secondary);
        }

        .date-time {
            font-size: 12px;
            color: var(--text-muted);
            margin-top: 4px;
        }

        .event-details {
            flex: 1;
            min-width: 0;
        }

        .event-title {
            font-size: 16px;
            font-weight: 500;
            color: var(--text-primary);
            margin: 0 0 4px 0;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            display: flex;
            align-items: center;
            gap: 8px;
        }

        .event-location {
            font-size: 14px;
            color: var(--text-secondary);
            display: flex;
            align-items: center;
            gap: 4px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }

        @container (max-width: 380px) {
            .event-item {
                gap: 12px;
                padding-block: 12px;
                padding-inline: 4px;
            }

            .event-date { inline-size: 4.5rem; }
            .event-title bdi { white-space: normal; overflow-wrap: anywhere; }
        }
    `,bt]}render(){if(this.events.length===0)return f`
                <div class="list-container">
                    <div class="no-results">${this.emptyLabel??this.i18nStore?.t(`calendar.noResults`)}</div>
                </div>
            `;let e=this.events.map(e=>{let t=g(e),n=t?Fe(e.start,!0):this.displayZone.parseEventTime(e.start,e.floating);return{event:e,allDay:t,instant:n,date:t?n:this.displayZone.date(n)}}).sort((e,t)=>+e.date-t.date||+e.instant-t.instant);return f`
            <ol class="list-container" role="list">
                ${e.map(({event:e,allDay:t,instant:n,date:r})=>f`
                        <li>
                            <button type="button" class="event-item ${e.status===`declined`?`declined`:``} ${e.task?.status===`completed`?`completed`:``}"
                                @click=${t=>_(this,e,t)}
                                ?data-push-updated=${e.pushUpdated}>
                                <span class="event-date">
                                    <span class="date-day">${r.getDate()}</span>
                                    <span class="date-month">${this.i18nStore?.t(`calendar.monthsShort.${r.getMonth()}`)} ${r.getFullYear()}</span>
                                    <span class="date-time">
                                        ${t?this.i18nStore?.t(`calendar.allDay`):n.toLocaleTimeString([],{hour:`2-digit`,minute:`2-digit`,hour12:this.clock.hour12,timeZone:this.displayZone.name})}
                                    </span>
                                </span>
                                <span class="event-details">
                                    <span class="event-title">
                                        <alps-color-dot color=${e.color||`#2563eb`}></alps-color-dot>
                                        <calendar-event-state .event=${e} .i18nStore=${this.i18nStore}></calendar-event-state>
                                        <bdi>${e.summary||this.i18nStore?.t(`calendar.noTitle`)}</bdi>
                                    </span>
                                    ${e.location?f`
                                        <span class="event-location">
                                            📍 ${e.location}
                                        </span>
                                    `:``}
                                </span>
                            </button>
                        </li>
                `)}
            </ol>
        `}};M([o({context:S,subscribe:!0}),a()],Z.prototype,`displayZone`,void 0),M([o({context:A})],Z.prototype,`i18nStore`,void 0),M([u({type:Array})],Z.prototype,`events`,void 0),M([u({attribute:!1})],Z.prototype,`emptyLabel`,void 0),Z=M([r(`calendar-list-view`)],Z);var Q=class extends d{constructor(...e){super(...e),this.selectedDate=new Date,this.events=[],this.viewDate=new Date}static{this.styles=e`
        :host {
            display: flex;
            flex-direction: column;
            width: 100%;
        }

        .mini-calendar-wrapper {
            margin-top: auto;
            min-height: 220px;
            display: flex;
            flex-direction: column;
        }

        .mini-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 12px;
            font-weight: 500;
            font-size: 14px;
            gap: 4px;
        }

        .mini-header alps-icon-btn { flex-shrink: 0; }
        .month-caption {
            flex: 1;
            min-width: 0;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            text-align: center;
        }
    `}updated(e){e.has(`selectedDate`)&&this.selectedDate&&(this.viewDate=new Date(this.selectedDate))}changeMonth(e){this.viewDate=new Date(this.viewDate.getFullYear(),this.viewDate.getMonth()+e,1)}render(){let e=this.viewDate.getFullYear(),t=this.viewDate.getMonth(),n=this.i18nStore?.t(`calendar.months.${t}`);return f`
            <div class="mini-calendar-wrapper">
                <div class="mini-header">
                    <alps-icon-btn icon="caretLeft" title=${this.i18nStore?.t(`calendar.previousMonth`)} @click=${()=>this.changeMonth(-1)}></alps-icon-btn>
                    <span class="month-caption" title=${`${n} ${e}`}>${n} ${e}</span>
                    <alps-icon-btn icon="caretRight" title=${this.i18nStore?.t(`calendar.nextMonth`)} @click=${()=>this.changeMonth(1)}></alps-icon-btn>
                </div>
                <!-- The month's date-selected bubbles out of this shadow root
                     by itself, as it does out of the year view's. A second
                     one sent from here made the calendar page take every day
                     picked twice, and read the calendar twice for it. -->
                <calendar-mini-month
                    .year=${e}
                    .month=${t}
                    .events=${this.events}
                    .currentDate=${this.selectedDate}
                    .weekStart=${this.weekStart}
                ></calendar-mini-month>
            </div>
        `}};M([o({context:A})],Q.prototype,`i18nStore`,void 0),M([u({type:Object})],Q.prototype,`selectedDate`,void 0),M([u({type:Array})],Q.prototype,`events`,void 0),M([u({type:Number})],Q.prototype,`weekStart`,void 0),M([a()],Q.prototype,`viewDate`,void 0),Q=M([r(`alps-sidebar-calendar`)],Q);var ln=class extends d{constructor(...e){super(...e),this._handleI18nChange=()=>this.requestUpdate(),this.label=`Today`}static{this.styles=[j,e`
        :host {
            display: inline-flex;
        }

        .nav-buttons {
            display: flex;
            align-items: center;
        }

        .nav-buttons button {
            background: var(--bg-primary, #ffffff);
            border: 1px solid var(--border-color, #e5e7eb);
            padding: 6px 12px;
            cursor: pointer;
            font-family: inherit;
            font-size: 13px;
            font-weight: 500;
            color: var(--text-primary, #111827);
            display: inline-flex;
            align-items: center;
            justify-content: center;
            height: 30px;
            box-sizing: border-box;
            transition: background-color 0.2s;
        }

        .nav-buttons button svg {
            width: 16px;
            height: 16px;
            fill: currentColor;
        }

        .nav-buttons button:first-child {
            border-radius: 0;
            border-start-start-radius: var(--radius-md, 6px);
            border-end-start-radius: var(--radius-md, 6px);
        }
        
        .nav-buttons button:last-child {
            border-radius: 0;
            border-start-end-radius: var(--radius-md, 6px);
            border-end-end-radius: var(--radius-md, 6px);
            border-inline-start: none;
        }
        
        .nav-buttons button:nth-child(2) {
            border-inline-start: none;
            padding-inline-start: 16px;
            padding-inline-end: 16px;
        }

        @media (hover: hover) {
            .nav-buttons button:hover {
                background-color: var(--bg-secondary, #f3f4f6);
            }
        }
    `]}handlePrevious(){this.dispatchEvent(new CustomEvent(`previous`,{bubbles:!0,composed:!0}))}handleNext(){this.dispatchEvent(new CustomEvent(`next`,{bubbles:!0,composed:!0}))}handleCenter(){this.dispatchEvent(new CustomEvent(`center`,{bubbles:!0,composed:!0}))}connectedCallback(){super.connectedCallback(),this.i18nStore?.addEventListener(`change`,this._handleI18nChange)}disconnectedCallback(){super.disconnectedCallback(),this.i18nStore?.removeEventListener(`change`,this._handleI18nChange)}render(){return f`
            <div class="nav-buttons">
                <button @click=${this.handlePrevious} aria-label=${this.i18nStore?.t(`general.previous`)||`Previous`}>
                    ${N(`caretLeft`)}
                </button>
                <button @click=${this.handleCenter}>
                    ${this.label}
                </button>
                <button @click=${this.handleNext} aria-label=${this.i18nStore?.t(`general.next`)||`Next`}>
                    ${N(`caretRight`)}
                </button>
            </div>
        `}};M([o({context:A})],ln.prototype,`i18nStore`,void 0),M([u({type:String})],ln.prototype,`label`,void 0),ln=M([r(`alps-nav-buttons`)],ln);var un=[...qe,`agenda`],dn=7,fn=typeof Intl.supportedValuesOf==`function`?Intl.supportedValuesOf(`timeZone`):[];function pn(e){let t=e.getFullYear(),n=e.getMonth(),r=e.getDate();return{start:new Date(t,n,r),end:new Date(t,n,r+dn)}}function mn(){let e=new Date,t=e.getFullYear(),n=e.getMonth(),r=e.getDate();return{from:x(new Date(t,n-3,r)),to:x(new Date(t,n+3,r))}}function hn({from:e,to:t}){let n=/^\d{4}-\d{2}-\d{2}$/;if(!n.test(e)||!n.test(t))return;let r=Date.parse(`${t}T00:00:00Z`)-Date.parse(`${e}T00:00:00Z`);if(!Number.isFinite(r)||r<0||r>=316224e5)return;let i=new Date(`${e}T00:00:00`),a=new Date(`${t}T00:00:00`);if(i.getFullYear()<2||x(i)!==e||x(a)!==t)return;let o=new Date(a);if(o.setDate(a.getDate()+1),o.setHours(0,0,0,0),!(o.getUTCFullYear()>9999))return{start:i,last:a,end:o}}var gn={move:{heading:`calendar.editEvent`,occurrence:`calendar.editOccurrence`,following:`calendar.editFollowing`,series:`calendar.editSeries`},delete:{heading:`calendar.deleteEvent`,occurrence:`calendar.deleteOccurrence`,following:`calendar.deleteFollowing`,series:`calendar.deleteSeries`},respond:{heading:`invitations.yourAnswer`,occurrence:`calendar.answerOccurrence`,following:void 0,series:`calendar.answerSeries`}},_n=250,vn=500,yn=120,bn=`alps.calendar.showTasks`,xn=`alps.calendar.showCompletedTasks`,Sn=200,Cn=8192,wn=200,Tn=8192,En=new TextEncoder;function Dn(e){let t=[],n=0;for(let r=e.length-1;r>=0&&t.length<Sn;r--){let i=En.encode(e[r]).length;n+i>Cn||(n+=i,t.push(e[r]))}return t.reverse()}function On(e,t,n,r,i){let a=new Set(t),o=a.size,s=t.reduce((e,t)=>e+En.encode(t).length,0);if(o>wn||s>Tn)return;let c=new Set(e),l=[...e,...t.filter(e=>!c.has(e))].filter(e=>e!==n);return l.splice(l.indexOf(r)+ +(i>0),0,n),l.filter(e=>{if(a.has(e))return!0;let t=En.encode(e).length;return o>=wn||s+t>Tn?!1:(o++,s+=t,!0)})}function kn(e,t,n){let r=new Date(0);return r.setFullYear(e,t-1,n),r.setHours(0,0,0,0),r}function An(e){if(!/^\d{4}-\d{2}-\d{2}$/.test(e))return;let[t,n,r]=e.split(`-`).map(Number);if(!t)return;let i=kn(t,n,r);if(x(i)===e)return i}function jn(e,t){try{let n=localStorage.getItem(e);return n===null?t:n===`true`}catch{return t}}function Mn(e,t){try{localStorage.setItem(e,String(t))}catch{}}var $=class extends d{constructor(...e){super(...e),this.push=new Le(this,e=>void this.fetchData(e),e=>this.i18nStore?.t(e)),this.calendars=[],this.savingCalendarOrder=!1,this.savingCalendarFreeBusy=!1,this.calendarOrderAnnouncement=``,this.showImportJob=!1,this.events=[],this.displayZone=y,this.requestedDisplayZone=``,this.appliedDisplayZone=``,this.displayZoneLoad=0,this.initialBrowserDate=!1,this.pendingInvitations=[],this.invitationsUpdating=!1,this.invitationCountSeq=0,this.pushUpdatedEvents=new Set,this.currentDate=new Date,this.viewMode=`month`,this.loading=!0,this.isSpinning=!1,this.pageReady=!1,this.showInitialLoader=!1,this.moveCalendarPath=``,this.moveScope=``,this.moveError=``,this.moving=!1,this.eventLinkFailed=!1,this.invitationsOpen=!1,this.hiddenCalendarPaths=new Set,this.listedCalendarPaths=new Set,this.calendarListingPartial=!1,this.showTasks=jn(bn,!0),this.showCompletedTasks=jn(xn,!1),this.taskPanelEditing=!1,this.addressTask=``,this.itemEntry=!1,this.itemEntryHash=``,this.completingTask=``,this.taskLists=[],this.searchQuery=``,this.sidebarWidth=250,this.sidebarCollapsed=!1,this.isMobile=window.innerWidth<=768,this.mobileSidebarOpen=!1,this.shareInvitations=[],this.respondingToShare=!1,this.promptOpen=!1,this.promptFields=[],this.promptBusy=!1,this.promptErrors={},this.syncIntervalTimer=null,this.fetchSeq=0,this.awaitingDefaultView=!1,this.promptMode=null,this.promptTarget=null,this.calendarToDelete=null,this.scheduling=`email`,this.activeKebabMenu=null,this.sharingProbe=0,this.isSidebarDragging=!1,this._lastWeekStart=1,this.handleToolbarDisplayZoneChange=e=>{let t=e.detail.zone,n=this.getConfiguredDisplayZone();this.toolbarDisplayZoneOverride=t===n?void 0:t,this.applyDisplayZone(t)},this._handleSettingsChange=()=>{if(this.settingsStore){let e=this.settingsStore.getState();if(this.sidebarCollapsed=e.sidebarCollapsed,this.hiddenCalendarPaths=new Set(e.hiddenCalendars),this.settingsStore.recordRead){let t=Xe(e.calendarDisplayZone);this.savedDisplayZoneSeen!==void 0&&t!==this.savedDisplayZoneSeen&&(this.toolbarDisplayZoneOverride=void 0),this.savedDisplayZoneSeen=t,this.toolbarDisplayZoneOverride===t&&(this.toolbarDisplayZoneOverride=void 0);let n=this.toolbarDisplayZoneOverride??t;n||(this.initialBrowserDate=!1),this.applyDisplayZone(n)}let t=this.getFirstDayOfWeek(),n=t!==this._lastWeekStart;if(this._lastWeekStart=t,this.syncIntervalTimer&&=(clearInterval(this.syncIntervalTimer),null),e.checkMailInterval&&e.checkMailInterval>0){let t=e.checkMailInterval*60*1e3;this.syncIntervalTimer=setInterval(()=>{this.fetchData(),this.refreshInvitationCount()},t)}let r=!1;if(this.awaitingDefaultView&&this.settingsStore.recordRead){this.awaitingDefaultView=!1;let t=Je(e.calendarDefaultView),n=t===`last-used`?Ke(e.calendarLastUsedView):t;if(this.viewMode!==n){if(this.viewMode=n,!D(window.location.hash)){let e=this.hashFor(this.viewMode,this.currentDate,this.searchQuery,this.searchScope,this.linkedCalendar);history.replaceState(history.state,``,z(e,this.openItem))}r=!0}}(r||n&&this.viewMode===`week`)&&this.fetchData(),this.settingsStore.recordRead&&!this.awaitingDefaultView&&this.rememberCalendarView(),this.requestUpdate()}},this.handleHashChange=()=>{this.initialBrowserDate=!1,window.location.hash!==this.itemEntryHash&&(this.itemEntry=!1),this.parseHash()&&this.fetchData(),window.location.hash.startsWith(`#/calendar`)&&this.followAddress()},this.handleResize=()=>{this.isMobile=window.innerWidth<=768},this.notConfigured=!1,this.handleSpinIteration=()=>{this.loading||(this.isSpinning=!1)},this.handleShortcut=e=>{let t=window.location.hash;if(!Se(t,`calendar`)||!Ee(e)||e.composedPath().some(e=>e instanceof HTMLElement&&(e.localName===`calendar-event-editor`||e.localName===`task-panel`))||e.shiftKey&&e.key!==`/`)return;if(e.key===`ArrowLeft`||e.key===`ArrowRight`){if(e.composedPath().some(e=>e instanceof HTMLElement&&e.tabIndex>=0))return;let n=getComputedStyle(this).direction===`rtl`?`ArrowLeft`:`ArrowRight`;e.preventDefault(),this.parseHash(t),this.changeDate(e.key===n?1:-1);return}if(this.settingsStore?.getState().keyboardShortcuts===!1)return;let n=xe.find(([t])=>t===e.key)?.[1];if(n)this.parseHash(t),this.setViewMode(n);else if(e.key===`t`)this.goToToday();else if(e.key===`c`&&this.canCreateEvent)this.openNewItem();else if(e.key===`/`)this.renderRoot.querySelector(`app-header`)?.focusSearch();else return;e.preventDefault()},this.leaveEventEditor=()=>{let e=this.editorHasFocus();this.panelEdit=void 0,this.leaveEditLink(),this.followLinkedEvent(),e&&this.focusEventPen()},this.handleEventSaved=async e=>{let t=this.panelEdit;if(!t)return;let n=this.editorHasFocus(),r=e.detail?.path;if(!r||r===t.event?.path){this.panelEdit=void 0,this.leaveEditLink(),n&&this.focusEventPen(),await this.fetchData();return}await this.fetchData();let i=this.events.filter(e=>e.path===r&&!e.task).sort((e,t)=>new Date(e.start).getTime()-new Date(t.start).getTime())[0]??await k.fetchEvent(r).catch(()=>void 0);this.panelEdit===t&&(i?(this.showEvent(i),n&&this.focusEventPen()):this.closePanel())},this.openToolbarSubmenu=async e=>{let t=e.currentTarget,n=t.closest(`alps-popup.toolbar-submenu`);if(!n||n.openState||(e.stopPropagation(),t.getAttribute(`aria-disabled`)===`true`))return;let r=n.dataset.submenu,i=t.getBoundingClientRect(),a=(getComputedStyle(t).direction===`rtl`?window.innerWidth-i.right:i.left)>=parseFloat(getComputedStyle(n).getPropertyValue(`--popup-size`))*parseFloat(getComputedStyle(document.documentElement).fontSize)+12;n.position=a?`inline-start`:`bottom`,n.align=a?`top`:`end`,this.toolbarSubmenu=r,r===`invitations`&&this.updateInvitations(),await this.updateComplete;let o=n.querySelector(`calendar-zone-picker`);await o?.updateComplete,t.focus(),n.open(),await n.updateComplete,o?.focus()},this.closeToolbarSubmenu=e=>{if(e.composedPath()[0]!==e.currentTarget)return;let t=e.currentTarget.dataset.submenu;this.toolbarSubmenu===t&&(this.toolbarSubmenu=void 0)},this.chooseToolbarZone=async e=>{this.renderRoot.querySelector(`.toolbar-menu`)?.close(),this.handleToolbarDisplayZoneChange(e),await this.keepToolbarFocus()},this.openInvitations=e=>{e.composedPath()[0]===e.currentTarget&&(this.invitationsOpen=!0,this.updateInvitations())},this.closeInvitations=async e=>{e.composedPath()[0]===e.currentTarget&&(this.invitationsOpen=!1,await this.keepToolbarFocus())},this.focusJumpDate=async()=>{let e=this.renderRoot.querySelector(`.jump-date-popup`),t=this.renderRoot.querySelector(`.jump-date-form alps-input`);t&&e&&(t.value=x(this.currentDate),await e.updateComplete,await t.updateComplete,t.focus())}}static{this.styles=[j,je,oe,w,h,e`
        :host {
            display: flex;
            flex-direction: column;
            width: 100%;
            height: 100%;
        }

        .app-container.collapsed .main-content {
            box-shadow: var(--edge-shadow-color, rgba(95, 95, 95, 0.1)) calc(-4px * var(--ui-inline-direction, 1)) 0 var(--edge-shadow-blur, 4px) -2px;
            z-index: 25;
            border-inline-start: var(--pane-border-width, 1px) solid var(--border-color, #e5e7eb);
            position: relative;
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
            overflow: hidden;
            display: flex;
            flex-direction: column;
        }

        .sidebar-scroll-content {
            padding: 16px;
            display: flex;
            flex-direction: column;
            height: 100%;
            box-sizing: border-box;
            gap: 24px;
        }

        .calendars-list {
            flex: 1;
            overflow-y: auto;
        }

        .calendar-item {
            display: flex;
            align-items: center;
            position: relative;
            min-block-size: 36px;
            padding: 3px 8px;
            box-sizing: border-box;
            border-radius: var(--radius-md, 6px);
            cursor: pointer;
            color: var(--text-primary);
            margin-bottom: 2px;
            user-select: none;
            transition: background 0.15s;
        }

        /* As a folder in the mail sidebar is, on any ground. */
        .calendar-item:hover {
            background-color: var(--hover-color, rgba(0, 0, 0, 0.05));
        }

        @media (pointer: coarse) {
            .calendar-item {
                min-block-size: 44px;
            }
        }

        .tasks-toggle {
            position: relative;
        }

        .task-switch-input {
            position: absolute;
            inset: 0;
            inline-size: 100%;
            block-size: 100%;
            margin: 0;
            opacity: 0;
            cursor: pointer;
        }

        .tasks-toggle:has(.task-switch-input:focus-visible) {
            outline: 2px solid var(--accent-color, #005A9E);
            outline-offset: -2px;
        }

        .completed-toggle {
            margin-inline-start: 24px;
        }

        .calendar-order-status {
            position: absolute;
            inline-size: 1px;
            block-size: 1px;
            overflow: hidden;
            clip-path: inset(50%);
            white-space: nowrap;
        }

        /* The part of the row that is its checkbox: the box and the name. The
           row's menu sits beside it, not in it. */
        .calendar-control {
            display: flex;
            align-items: center;
            flex: 1;
            min-width: 0;
            border-radius: var(--radius-sm, 4px);
        }

        .calendar-item span {
            font-size: 14px;
            color: var(--text-primary, #111827);
            flex: 1;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }

        .calendar-item .calendar-lock,
        .calendar-item .calendar-default {
            flex: none;
            margin-inline-start: 8px;
            color: var(--text-secondary, #4b5563);
        }

        .calendar-lock svg,
        .calendar-default svg {
            width: 14px;
            height: 14px;
            fill: currentColor;
        }

        .calendar-item .calendar-description {
            display: block;
            font-size: 12px;
            color: var(--text-secondary, #4b5563);
        }
        /* Drawn in the calendar's colour, the legend for its events.
           Forced colors would paint the box and its fill in system colours
           and lose the colour: kept. The check says whether it is on. */
        .calendar-checkbox {
            forced-color-adjust: none;
            width: 16px;
            height: 16px;
            border-radius: var(--radius-sm, 4px);
            border: 2px solid var(--cal-color);
            display: flex;
            align-items: center;
            justify-content: center;
            box-sizing: border-box;
            background-color: transparent;
            margin-inline-end: 8px;
            flex-shrink: 0;
        }

        .calendar-checkbox.checked {
            background-color: var(--cal-color);
        }

        /* Tasks have no calendar colour of their own. */
        .calendar-checkbox.tasks {
            flex: none;
            forced-color-adjust: auto;
            --cal-color: var(--text-secondary, #4b5563);
        }

        @media (forced-colors: active) {
            .calendar-checkbox.tasks {
                border-color: CanvasText;
                background-color: Canvas;
            }
            .calendar-checkbox.tasks.checked {
                forced-color-adjust: none;
                border-color: Highlight;
                background-color: Highlight;
                --cal-text: HighlightText;
            }
        }

        .calendar-checkbox svg {
            width: 12px;
            height: 12px;
            color: var(--cal-text, #fff);
            fill: currentColor;
        }

        .sidebar-footer-btn {
            background: transparent;
            border: none;
            color: var(--text-primary);
            font-weight: 500;
            font-size: 14px;
            cursor: pointer;
            display: flex;
            align-items: center;
            gap: 6px;
            padding: 8px;
            border-radius: var(--radius-md, 6px);
            width: 100%;
        }

        .sidebar-footer-btn:hover {
            background-color: var(--border-color, #e5e7eb);
        }

        .sidebar-footer-btn svg {
            width: 18px;
            height: 18px;
            color: var(--text-secondary, #4b5563);
        }

        .calendar-actions {
            display: none;
            align-items: center;
            margin-inline-start: auto;
            margin-inline-end: -4px;
        }

        @media (hover: hover) {
            .calendar-item:hover .calendar-actions {
                display: flex;
            }
        }
        @media (hover: none) {
            .calendar-actions { display: flex; }
        }
        /* Shown while the keyboard is in its row, so that Tab reaches the
           menu from the calendar's checkbox: a button inside display: none is
           no Tab stop, and so it could never take the focus that shows it.
           Not while a click has put the focus on the checkbox: a click leaves
           the row as it was. */
        .calendar-item:focus-within:not(:has(.calendar-control:focus:not(:focus-visible))) .calendar-actions {
            display: flex;
        }
        .calendar-actions:focus-within,
        .calendar-actions.popup-open,
        .calendar-actions.storage-open {
            display: flex;
        }

        .main-content {
            flex: 1;
            display: flex;
            flex-direction: column;
            overflow: hidden;
            background-color: var(--bg-primary, #ffffff);
            justify-content: center;
            /* The toolbar fits itself to the room the calendar has, which an
               event or task open beside it takes a part of. */
            container: calendar-main / inline-size;
        }

        /* The event or task open beside the calendar, the whole height of
           it: the panel's toolbar in line with the calendar's. */
        task-panel, event-panel, calendar-event-editor {
            flex: 0 0 var(--task-panel-width, 340px);
            min-width: 0;
            container: calendar-panel / inline-size;
            border-inline-start: var(--pane-border-width, 1px) solid var(--border-color, #e5e7eb);
            /* A pane beside the calendar, in the tone a theme gives one. */
            --detail-bg: var(--pane-bg, var(--bg-primary, #ffffff));
        }
        /* On a phone the open event or task takes the calendar's place. */
        .layout.mobile task-panel, .layout.mobile event-panel, .layout.mobile calendar-event-editor {
            flex: 1;
            border-inline-start: none;
        }
        .layout.mobile.panel-open .main-content {
            display: none;
        }

        @container calendar-panel (inline-size <= 360px) {
            alps-toggle[slot="creation"] {
                --toggle-padding-inline: 8px;
            }
        }

        .share-invitations {
            flex: none;
            max-block-size: min(38vh, 320px);
            overflow: auto;
            border-block-end: 1px solid var(--border-color, #e5e7eb);
            padding: 12px 16px;
        }

        .share-invitations h2 {
            font-size: 16px;
            margin: 0;
        }

        .share-invitations ul {
            list-style: none;
            margin: 8px 0 0;
            padding: 0;
        }

        .share-invitations li, .share-invitation-actions {
            display: flex;
            align-items: center;
            flex-wrap: wrap;
            gap: 8px;
        }

        .share-invitations li + li {
            margin-block-start: 8px;
        }

        .share-invitation-details {
            flex: 1;
            min-inline-size: min(100%, 180px);
            overflow-wrap: anywhere;
        }

        .share-invitation-details small + small {
            margin-inline-start: 8px;
        }

        .toolbar {
            display: flex;
            align-items: center;
            justify-content: space-between;
            height: 57px;
            padding: 0 24px;
            box-sizing: border-box;
            border-bottom: 1px solid var(--border-color, #e5e7eb);
            flex-shrink: 0;
            background: var(--bg-primary, #ffffff);
        }

        .toolbar-left {
            flex: 1;
            display: flex;
            align-items: center;
            gap: 8px;
            min-width: 0;
        }

        /* The button's padding hangs into the toolbar's, so its text lines up
           with the rest. The heading, not the button, takes the margin: the
           button may fill the heading, and no more. */
        .toolbar-left h2 {
            min-inline-size: 0;
            margin: 0;
            margin-inline-start: -6px;
            font-size: 24px;
            font-weight: 600;
        }

        /* The title opens Go to date. Block boxes down to the button, so a
           long title ends in an ellipsis rather than pushing the rest out. */
        .title alps-popup {
            display: block;
            min-inline-size: 0;
        }

        /* The shared button at the heading's size, which 1em follows. */
        .title-button {
            --btn-font-size: 1em;
            --btn-padding: 1px 5px;
            --btn-gap: 6px;
        }

        .title-text {
            min-inline-size: 0;
            overflow: hidden;
            white-space: nowrap;
            text-overflow: ellipsis;
            font-weight: 600;
            color: var(--text-primary, #111827);
        }

        .title-icon {
            display: none;
            flex: none;
            color: var(--text-muted);
        }

        .title-icon svg {
            width: 16px;
            height: 16px;
            fill: currentColor;
        }

        .toolbar-left .sub-title {
            font-weight: 300;
            color: var(--text-secondary, #4b5563);
        }

        .toolbar-center {
            flex: 1;
            display: flex;
            justify-content: center;
        }

        .toolbar-right {
            flex: 1;
            display: flex;
            justify-content: flex-end;
            align-items: center;
            gap: 8px;
        }

        .view-select {
            display: none;
            inline-size: 9rem;
        }

        /* Beside an open event or task, or in a narrow window, the toolbar has
           less room than the title, the views and the buttons take in a row:
           the views become a list to pick from, and the title gives way. */
        @container calendar-main (max-width: 880px) {
            .toolbar {
                padding: 0 16px;
                gap: 12px;
            }
            .toolbar-left h2 {
                font-size: 20px;
            }
            .toolbar-center, .toolbar-right {
                flex: none;
            }
            .view-toggle {
                display: none;
            }
            .view-select {
                display: block;
            }
        }
        @container calendar-main (max-width: 600px) {
            .toolbar {
                padding: 0 12px;
                gap: 8px;
            }
            .toolbar-left h2 {
                font-size: 18px;
            }
            .toolbar-right {
                gap: 2px;
            }
            .view-select {
                inline-size: 7rem;
            }
        }
        /* The zone chip gives up its name before the title gives up any of its
           own: the clock alone, the zone in its name and in the menu. */
        @container calendar-main (max-width: 1240px) {
            .zone-chip::part(chip-name) {
                display: none;
            }
        }
        /* No room left for the title: it is still the heading screen readers
           find, and the name of Go to date, which a calendar icon stands for. */
        @container calendar-main (max-width: 480px) {
            .toolbar-left {
                flex: none;
            }
            .title-text {
                position: absolute;
                inline-size: 1px;
                block-size: 1px;
                overflow: hidden;
                clip-path: inset(50%);
            }
            .title-button::part(caret) {
                display: none;
            }
            .title-icon {
                display: flex;
            }
            .zone-chip {
                display: none;
            }
        }

        /* Invitations waiting for an answer, beside the title. */
        /* A compact alps-button, the height of the toolbar's other controls. */
        .invitations-pill {
            flex: none;
            --btn-padding: 5px 10px;
            --btn-gap: 6px;
            --btn-font-size: 13px;
        }

        .invitation-count {
            font-weight: 600;
            font-variant-numeric: tabular-nums;
        }

        /* The zones and the invitations open beside the menu, from its items. */
        .toolbar-submenu {
            display: block;
        }

        /* The toolbar's popups, each as wide as its content wants and no wider
           than the window. Where a submenu has no room beside the menu for
           its --popup-size, it opens below the item. */
        .jump-date-popup, .invitations-popup, .toolbar-submenu {
            --popup-width: min(var(--popup-size), calc(100vw - 24px));
            --popup-min-width: 0;
            --popup-max-width: calc(100vw - 24px);
        }

        .jump-date-popup {
            --popup-size: 22rem;
        }

        .invitations-popup, .toolbar-submenu.invitation-list {
            --popup-size: 20rem;
        }

        .toolbar-submenu[data-submenu="zone"] {
            --popup-size: 18rem;
        }

        /* What an item is at: the zone in use, On or Off, how many wait. */
        .toolbar-menu .item-end {
            flex: none;
            margin-inline-start: 8px;
        }

        .toolbar-menu .item-detail {
            max-inline-size: 10rem;
            overflow: hidden;
            white-space: nowrap;
            text-overflow: ellipsis;
            font-size: 12px;
            color: var(--text-muted, #6b7280);
        }

        .toolbar-menu .item-count {
            font-size: 12px;
            font-weight: 600;
            font-variant-numeric: tabular-nums;
            color: var(--btn-primary-bg, #2563eb);
        }

        /* Live updates while they change: busy, not dimmed. */
        .toolbar-menu .calendar-push[aria-disabled="true"] {
            opacity: 1;
            cursor: progress;
        }

        /* The invitations waiting for an answer, as links in a menu. */
        .invitation-list .menu-status {
            margin: 0;
            padding: 8px 16px;
            font-size: 13px;
            color: var(--text-muted, #6b7280);
        }

        .invitation-list .menu-status[hidden] {
            display: none;
        }

        .invitation-list .invitation-item {
            text-decoration: none;
        }

        .invitation-list .invitation-item .item-text {
            display: flex;
            flex-direction: column;
            min-inline-size: 0;
        }

        .invitation-list .invitation-title,
        .invitation-list .invitation-meta {
            overflow: hidden;
            white-space: nowrap;
            text-overflow: ellipsis;
        }

        .invitation-list .invitation-meta {
            font-size: 12px;
            color: var(--text-muted, #6b7280);
        }

        .jump-date-form {
            display: grid;
            grid-template-columns: minmax(0, 1fr) auto;
            align-items: end;
            gap: 8px;
            padding: 12px;
            color: var(--text-primary);
        }
        .jump-date-form alps-input { min-inline-size: 0; }
        .jump-date-form alps-button { align-self: end; }

        .mobile-bottom-header {
            height: 57px;
            box-sizing: border-box;
            padding: 0 12px;
            border-top: 1px solid var(--border-color, #e5e7eb);
            display: flex;
            align-items: center;
            justify-content: center;
            background: var(--bg-primary, #ffffff);
            flex-shrink: 0;
            position: relative;
            z-index: 10;
            box-shadow: var(--edge-shadow-color, rgba(95, 95, 95, 0.1)) 0 -4px var(--edge-shadow-blur, 4px) -2px;
        }

        .mobile-bottom-actions {
            display: flex;
            width: 100%;
        }

        @media (max-width: 768px) {
            .toolbar {
                padding: 0 12px;
            }
            .toolbar-left {
                flex: 1;
                min-width: 0;
            }
            .toolbar-left h2 {
                font-size: 18px;
            }
            .toolbar-left h2 .sub-title {
                display: none;
            }
            .toolbar-right {
                flex: unset;
                gap: 4px;
            }
        }

        .search-dates {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: 8px;
            padding: 4px 16px;
            color: var(--text-secondary);
        }

        /* A toggle: the shared button, pressed while every date is searched. */
        .search-scope {
          --btn-padding: 6px 10px;
        }

        .calendar-body {
            flex: 1;
            display: flex;
            flex-direction: column;
            overflow: hidden;
            position: relative;
        }
    `]}async applyDisplayZone(e){if(e===this.requestedDisplayZone)return;this.requestedDisplayZone=e;let t=++this.displayZoneLoad,n;try{n=await le(e)}catch(n){if(t!==this.displayZoneLoad)return;this.toolbarDisplayZoneOverride===e&&(this.toolbarDisplayZoneOverride=void 0),this.requestedDisplayZone=this.appliedDisplayZone,console.error(`Failed to load the calendar display time zone`,n),this.reportFailure(`calendar.loadFailed`);return}if(t===this.displayZoneLoad){if(this.displayZone=n,this.appliedDisplayZone=e,this.initialBrowserDate&&(this.currentDate=n.date(new Date),this.initialBrowserDate=!1,!D(window.location.hash))){let e=this.hashFor(this.viewMode,this.currentDate,this.searchQuery,this.searchScope,this.linkedCalendar);history.replaceState(history.state,``,z(e,this.openItem))}this.fetchData()}}getConfiguredDisplayZone(){return Xe(this.settingsStore?.getState().calendarDisplayZone)}getToolbarDisplayZone(){return this.toolbarDisplayZoneOverride??this.getConfiguredDisplayZone()}getToolbarZoneChoices(e){let t=this.getConfiguredDisplayZone(),n=this.i18nStore?.t(`calendar.browserZone`)??``,r=[t,e,n].join(`
`);if(this.toolbarZoneChoices?.key!==r){let i=[...new Set([`UTC`,e,t].filter(Boolean))],a=fn.filter(e=>!i.includes(e)).sort();this.toolbarZoneChoices={key:r,choices:[{value:``,label:n,detail:e},...[...i,...a].map(e=>({value:e,label:e}))]}}return this.toolbarZoneChoices.choices}getFirstDayOfWeek(){return this.settingsStore?.getState()?.weekStart??1}async connectedCallback(){super.connectedCallback();let e=ke()??``,t=/^#\/calendar\/?(?:\?|$)/.test(e);if(this.initialBrowserDate=t,this.showInitialLoader=ve(),t){let e=this.settingsStore?.getState(),t=Je(e?.calendarDefaultView);this.viewMode=t===`last-used`?Ke(e?.calendarLastUsedView):t,this.awaitingDefaultView=!(!this.settingsStore||this.settingsStore.recordRead)}else this.awaitingDefaultView=!1;window.addEventListener(`resize`,this.handleResize),window.addEventListener(`hashchange`,this.handleHashChange),document.addEventListener(`keydown`,this.handleShortcut),this.settingsStore&&(this._lastWeekStart=this.getFirstDayOfWeek(),this.settingsStore.addEventListener(`change`,this._handleSettingsChange),this._handleSettingsChange()),this.parseHash(e),this.refreshInvitationCount(),await this.fetchData()}disconnectedCallback(){ut(),super.disconnectedCallback(),this.linkedRead?.abort(),this.linkedRead=void 0,this.itemEntry=!1,this.storageDialogCalendarPath=void 0,this.storageDialogTrigger=void 0,this.shareInvitationsRead?.abort(),this.shareInvitationsRead=void 0,this.sharingProbe++,this.sharingMenu=void 0,window.removeEventListener(`resize`,this.handleResize),window.removeEventListener(`hashchange`,this.handleHashChange),document.removeEventListener(`keydown`,this.handleShortcut),this.settingsStore&&this.settingsStore.removeEventListener(`change`,this._handleSettingsChange),this.syncIntervalTimer&&=(clearInterval(this.syncIntervalTimer),null),this.awaitingDefaultView=!1,this.displayZoneLoad++,this.requestedDisplayZone=this.appliedDisplayZone,this.fetchSeq++,this.invitationCountSeq++,this.invitationCount=void 0,this.pendingInvitations=[],this.invitationsOpen=!1,this.loadedEventWindow=void 0,this.clearPushHighlights()}async refreshInvitationCount(e=!0){let t=Ge();if(!this.isConnected||!t)return;let n=++this.invitationCountSeq;try{let r=await ee.fetchInbox({useRecent:e});n===this.invitationCountSeq&&t===Ge()&&(this.invitationCount=pe(r.items),this.pendingInvitations=r.items.filter(e=>e.canRespond))}catch{n===this.invitationCountSeq&&(this.invitationCount=void 0,this.pendingInvitations=[])}}async updateInvitations(){this.invitationsUpdating=!0;try{await this.refreshInvitationCount(!1)}finally{this.invitationsUpdating=!1}}renderInvitationList(){let e=(e,t)=>this.i18nStore?.t(e,t)??``,t=this.invitationsUpdating?e(`calendar.menuUpdating`):this.invitationCount===void 0?e(`invitations.inboxFailed`):this.pendingInvitations.length?``:e(`invitations.inboxEmpty`);return f`
            <p class="menu-status" role="status" ?hidden=${!t}>${t}</p>
            ${this.pendingInvitations.map(t=>{let n=t.state===`update`?`updated`:`invitation`,r=t.messageUid?`#/mailbox/INBOX?${new URLSearchParams({uid:t.messageUid})}`:`#/calendar/invitations`;return f`<a class="dropdown-item invitation-item" href=${r}>
                    <span class="item-text">
                        <bdi class="invitation-title">${t.summary||e(`calendar.noTitle`)}</bdi>
                        <span class="invitation-meta">${e(`invitations.kinds.${n}`)}${t.person?f` · ${Ue(t.person.name,t.person.email)}`:``}</span>
                    </span>
                </a>`})}
        `}reportFailure(e){window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(e),type:`error`,duration:5e3}}))}parseHash(e=window.location.hash){if(!e.startsWith(`#/calendar`))return!1;let[t,n]=e.substring(1).split(`?`),r=t.split(`/`),i=!1;if(r.length>=3){let e=r[2];un.includes(e)&&(this.awaitingDefaultView=!1,this.viewMode!==e&&(this.viewMode=e,i=!0))}if(r.length>=4){let e=r[3],t=new Date(this.currentDate);if(this.viewMode===`year`){let n=parseInt(e,10);isNaN(n)||t.setFullYear(n)}else if(this.viewMode===`month`){let[n,r]=e.split(`-`);n&&r&&(t=new Date(parseInt(n,10),parseInt(r,10)-1,1))}else{let[n,r,i]=e.split(`-`);n&&r&&i&&(t=kn(parseInt(n,10),parseInt(r,10),parseInt(i,10)))}(t.getFullYear()!==this.currentDate.getFullYear()||t.getMonth()!==this.currentDate.getMonth()||t.getDate()!==this.currentDate.getDate())&&(this.currentDate=t,i=!0)}let a=new URLSearchParams(n),o=a.get(`cal`)||void 0;this.linkedCalendar!==o&&(this.linkedCalendar=o,this.pendingCalendarFocus=o?{path:o,show:!1}:void 0,i=!0);let s=a.get(`q`)??``,c={from:a.get(`from`)??``,to:a.get(`to`)??``},l=s&&a.get(`scope`)===`all`?`all`:s&&hn(c)?c:void 0,u=t===`/calendar`||t===`/calendar/`,d=wt(a),f=d?``:a.get(`task`)??``,p=u&&!d&&!f?this.openItem:void 0;if(p&&`task`in p?f=p.task:p&&(d=p.event),this.addressTask=f,this.addressEvent=d,(!this.panelEdit||this.addressKeepsEditor())&&this.syncEventLink(d),this.searchQuery!==s&&(this.searchQuery=s,i=!0),this.searchScope!==l&&(this.searchScope===`all`||l===`all`||this.searchScope?.from!==l?.from||this.searchScope?.to!==l?.to)&&(this.searchScope=l,i=!0),this.settingsStore?.recordRead&&!this.awaitingDefaultView&&this.rememberCalendarView(),!D(window.location.hash)&&u){let e=this.hashFor(this.viewMode,this.currentDate,this.searchQuery,this.searchScope,o);history.replaceState(history.state,``,z(e,d?{event:d}:f?{task:f}:void 0))}return i}rememberCalendarView(){let e=this.settingsStore;if(!e?.recordRead)return;let t=e.getState();Je(t.calendarDefaultView)===`last-used`&&Ke(t.calendarLastUsedView)!==this.viewMode&&e.updateSettings({calendarLastUsedView:this.viewMode})}get openItem(){if(this.openTask)return{task:this.openTask.path};if(this.eventLink)return{event:this.eventLink}}loadedEvent(e){return this.events.find(t=>Dt(e,t))}syncEventLink(e){if(JSON.stringify(e)===JSON.stringify(this.eventLink))return;let t=this.eventLink;this.eventLink=e,e&&t&&this.linkedEvent&&e.path===t.path&&e.uid===t.uid&&e.occurrence===t.occurrence||(this.linkedRead?.abort(),this.linkedRead=void 0,this.linkedEvent=e&&this.loadedEvent(e),this.eventLinkFailed=!1,e&&!this.linkedEvent&&this.readEventLink(e))}async readEventLink(e,t=!1){this.linkedRead?.abort();let n=new AbortController;this.linkedRead=n;try{let t=await k.fetchLinkedEvent(e,n.signal);if(n.signal.aborted)return;this.linkedEvent=t,this.eventLinkFailed=!1,t.path!==e.path&&this.eventLink===e&&(this.eventLink={...e,path:t.path},this.replaceAddress(z(this.viewHash(),{event:this.eventLink})))}catch(e){if(n.signal.aborted)return;(!t||I(e))&&(this.linkedEvent=void 0,this.eventLinkFailed=!0)}finally{this.linkedRead===n&&(this.linkedRead=void 0)}}followLinkedEvent(){let e=this.eventLink;if(!e||this.panelEdit||this.eventLinkFailed)return;let t=this.loadedEvent(e);t?(this.linkedRead?.abort(),this.linkedRead=void 0,this.linkedEvent=t):(this.linkedEvent||!this.linkedRead)&&this.readEventLink(e,!!this.linkedEvent)}viewHash(){return this.hashFor(this.viewMode,this.currentDate,this.searchQuery,this.searchScope)}writeHash(e,t){fe(e)?this.parseHash(e)&&this.fetchData():window.location.hash!==e&&(t===`push`?window.location.hash=e:(history.replaceState(history.state,``,e),this.parseHash(e)&&this.fetchData()))}replaceAddress(e){let t=this.itemEntry&&window.location.hash===this.itemEntryHash;this.writeHash(e,`replace`),t&&(this.itemEntryHash=window.location.hash)}showItemInAddress(e){let t=z(this.viewHash(),e);this.itemEntry&&window.location.hash===this.itemEntryHash?(this.writeHash(t,`replace`),this.itemEntryHash=t):(this.writeHash(t,`push`),this.itemEntry=window.location.hash===t,this.itemEntryHash=t)}async openEventPanel(e){!this.openTask&&this.eventLink&&Dt(this.eventLink,e)||await this.leavePanel()&&this.showEvent(e)}showEvent(e){let t=Et(e);this.openTask=void 0,this.taskPanelEditing=!1,this.addressTask=``,this.panelEdit=void 0,this.linkedRead?.abort(),this.linkedRead=void 0,this.eventLink=t,this.linkedEvent=e,this.eventLinkFailed=!1,this.showItemInAddress({event:t})}leavePanel(){let e=this.renderRoot?.querySelector(`task-panel, calendar-event-editor`);return e?e.confirmLeave():Promise.resolve(!0)}addressKeepsEditor(){let e=this.addressEvent,t=this.eventLink;return this.addressTask?!1:t?!!e&&e.path===t.path&&e.uid===t.uid&&e.occurrence===t.occurrence&&(e.edit||!t.edit):!e}closePanel(e=`replace`){let t=!!this.openItem;this.openTask=void 0,this.taskPanelEditing=!1,this.panelEdit=void 0,this.addressTask=``,this.linkedRead?.abort(),this.linkedRead=void 0,this.eventLink=void 0,this.linkedEvent=void 0,this.eventLinkFailed=!1,t&&e!==`none`&&(e===`back`&&this.itemEntry&&window.location.hash===this.itemEntryHash?(this.itemEntry=!1,history.back()):(this.itemEntry=!1,this.writeHash(this.viewHash(),`replace`)))}async followAddress(e=!1){if(this.panelEdit&&!this.addressKeepsEditor()){if(!await this.leavePanel()){this.replaceAddress(z(this.viewHash(),this.openItem));return}this.panelEdit&&!this.addressKeepsEditor()&&(this.panelEdit=void 0,this.syncEventLink(this.addressEvent))}let t=this.addressTask,n=this.openTask?.path??``;if(t===n)return;if(n){if(!await this.leavePanel()){this.replaceAddress(z(this.viewHash(),{task:n}));return}if(this.addressTask!==t)return;this.openTask=void 0,this.taskPanelEditing=!1}if(!t)return;let r=this.events.find(e=>e.task?.path===t);r?.task?(this.openTask={...r.task,color:r.color},this.taskPanelEditing=!1):(e||!this.loading)&&(this.addressTask=``,this.replaceAddress(z(this.viewHash(),this.openItem)))}leaveEditLink(){let e=this.eventLink;e?.edit&&this.replaceAddress(z(this.viewHash(),{event:{...e,edit:!1}}))}hashFor(e,t,n=``,r,i){let a=x(t),o=`#/calendar/${e}/${e===`year`?a.slice(0,-6):e===`month`?a.slice(0,-3):a}`;return n&&(o+=`?q=${encodeURIComponent(n)}`,r===`all`?o+=`&scope=all`:r&&(o+=`&from=${r.from}&to=${r.to}`)),i&&(o+=`${n?`&`:`?`}cal=${encodeURIComponent(i)}`),o}navigate(e,t,n=``,r){this.initialBrowserDate=!1,this.awaitingDefaultView=!1;let i=z(this.hashFor(e,t,n,r),this.openItem);fe(i)?this.parseHash(i)&&this.fetchData():window.location.hash===i?this.fetchData():window.location.hash=i}async fetchData(e){if(!this.isConnected)return;let t=++this.fetchSeq;this.notConfigured=!1,this.loading=!0,this.isSpinning=!0;let n=this.showTasks&&!this.searchQuery?Ce.fetchTasks(this.showCompletedTasks?void 0:`active`).catch(e=>be(e)?(t===this.fetchSeq&&(this.notConfigured=!0),null):(console.error(`Failed to load tasks for the calendar`,e),t===this.fetchSeq&&this.reportFailure(`tasks.loadFailed`),null)):Promise.resolve(null);try{let r,i,a=this.currentDate.getFullYear(),o=this.currentDate.getMonth();this.viewMode===`year`?(r=new Date(a,0,1),i=new Date(a+1,0,1)):this.viewMode===`month`?(r=new Date(a,o,1),i=new Date(a,o+1,0),r.setDate(r.getDate()-14),i.setDate(i.getDate()+14)):this.viewMode===`week`?(r=ie(this.currentDate,this.getFirstDayOfWeek()),i=new Date(r),i.setDate(r.getDate()+7)):this.viewMode===`agenda`?{start:r,end:i}=pn(this.currentDate):(r=new Date(this.currentDate),r.setHours(0,0,0,0),i=new Date(r),i.setDate(i.getDate()+1));let s=this.displayZone.startOfDay(r),c=this.displayZone.startOfDay(i),l=this.currentSearchWindow(),u=l??{start:r,end:i},d=l&&{start:this.displayZone.startOfDay(l.start),end:this.displayZone.startOfDay(l.end)},f=this.searchScope===`all`?this.displayZone.name??(Intl.DateTimeFormat().resolvedOptions().timeZone||`UTC`):void 0,p=JSON.stringify([this.viewMode,s,c,this.searchQuery,this.searchScope,d,f]),ee=k.fetchEvents(s,c,this.searchQuery,{searchWindow:d,wallWindow:u,allDatesZone:f});ee.catch(()=>{});let m=await k.fetchCalendars();if(t!==this.fetchSeq)return;this.loadShareInvitations(t),this.scheduling=m.scheduling===`server`?`server`:`email`;let h=await ee;if(t!==this.fetchSeq)return;(h.failedCalendars??0)>0&&this.reportFailure(`calendar.someCalendarsFailed`);let g=(await n)?.tasks??[];if(t!==this.fetchSeq)return;let _=me(m.calendars),v=_e(g,{zone:this.displayZone,includeCompleted:this.showCompletedTasks}),te=[...h.events??[],...v].map(e=>{let t=h.series?.[e.path],n=t??e,r=n.etag?.replace(/^"|"$/g,``);return{...e,seriesMaster:t,color:e.color||_(e.calendarPath||e.path),canMove:!n.task&&!n.readOnly&&!!r&&!r.startsWith(`W/`)&&T(n,m.calendars).length>0}});if(this.loadedEventWindow!==p||h.failedCalendars?this.clearPushHighlights():e&&this.highlightPushChanges(te,e),this.loadedEventWindow=h.failedCalendars?void 0:p,this.events=te,this.taskLists=m.calendars.filter(se).map(e=>({...e,color:_(e.path)})),this.followOpenTask(),this.followLinkedEvent(),this.followAddress(!0),this.calendars=m.calendars.filter(Pe).map(e=>({...e,color:_(e.path)})),this.calendarHomeQuota=m.quota,this.listedCalendarPaths=new Set(this.calendars.map(e=>e.path)),this.calendarListingPartial=!!m.partial,(!this.settingsStore||this.settingsStore.recordRead)&&!m.partial){let e=[...this.hiddenCalendarPaths].filter(e=>this.listedCalendarPaths.has(e));e.length<this.hiddenCalendarPaths.size&&this.saveHiddenCalendars(e)}let y=this.pendingCalendarFocus;y&&(this.firstViewLanded(),await this.focusCalendar(y,t),t===this.fetchSeq&&this.pendingCalendarFocus===y&&(this.pendingCalendarFocus=void 0))}catch(e){if(be(e)){t===this.fetchSeq&&(this.notConfigured=!0,this.events=[],this.loadedEventWindow=void 0,this.clearPushHighlights(),this.calendars=[],this.listedCalendarPaths=new Set,this.calendarListingPartial=!1,this.calendarHomeQuota=void 0);return}console.error(e),t===this.fetchSeq&&this.reportFailure(`calendar.loadFailed`)}finally{t===this.fetchSeq&&(this.loading=!1,this.firstViewLanded())}}firstViewLanded(){this.pageReady||(this.pageReady=!0,we(this),this.showInitialLoader&&(this.showInitialLoader=!1,de()))}highlightPushChanges(e,t){let n=Ct(this.events,e.filter(e=>this.isShown(e)),t);n.size&&(this.pushUpdatedEvents=n,clearTimeout(this.pushHighlightTimer),this.pushHighlightTimer=setTimeout(()=>this.clearPushHighlights(),1500))}clearPushHighlights(){clearTimeout(this.pushHighlightTimer),this.pushHighlightTimer=void 0,this.pushUpdatedEvents.size&&(this.pushUpdatedEvents=new Set)}changeDate(e,t){let n=new Date(this.currentDate),r=t||this.viewMode;if(r===`year`||r===`month`){let t=r===`year`?e*12:e,i=new Date(n.getFullYear(),n.getMonth()+t+1,0).getDate();n=new Date(n.getFullYear(),n.getMonth()+t,Math.min(n.getDate(),i))}else r===`week`||r===`agenda`?n.setDate(n.getDate()+e*(r===`agenda`?dn:7)):n.setDate(n.getDate()+e);this.navigate(r,n)}get canCreateEvent(){return this.calendars.some(e=>!e.readOnly)}get canCreateTask(){return this.taskLists.some(e=>!e.readOnly)}get creation(){let e=this.canCreateTask;return this.canCreateEvent?e?`both`:`event`:e?`task`:!1}async openNewItem(e,t=e&&!this.canCreateEvent?`task`:`event`,n=!1){if(t===`event`&&!this.canCreateEvent||t===`task`&&(!e||!this.canCreateTask))return;this.isMobile&&(this.mobileSidebarOpen=!1);let r=$e(),i=n&&this.panelEdit?.opener!==void 0?this.panelEdit.opener:r instanceof HTMLElement&&!et()?r:null;if(!await this.leavePanel())return;this.closePanel(`back`);let a={occurrence:!1,following:!1,slot:e,fromSwitch:n,opener:i};if(t===`task`&&e){let{date:t,allDay:n,hour:r}=e;a.taskDue=r===void 0||n?{allDay:!0,due:`${x(t)}T00:00:00Z`}:{allDay:!1,due:this.displayZone.atTime(t,r,0).toISOString()}}this.panelEdit=a}creationSwitch(e){if(!e?.slot||this.creation!==`both`)return p;let t=e.taskDue?`task`:`event`;return f`
            <alps-toggle slot="creation" .label=${this.i18nStore?.t(`calendar.createKind`)}
                .options=${[{value:`event`,label:this.i18nStore?.t(`invitations.kinds.event`)},{value:`task`,label:this.i18nStore?.t(`invitations.kinds.task`)}]}
                .value=${t}
                @change=${n=>{n.currentTarget.value=t,this.openNewItem(e.slot,n.detail.value,!0)}}
            ></alps-toggle>
        `}async openEventEditor(e,t){e.readOnly||(e.task?this.openTaskPanel(e.task,!0):await this.leavePanel()&&this.showEventEditor(e,!!t&&t!==`series`&&!!e.recurrenceId,t===`following`))}async rescheduleEvent(e,t){if(!ot(e))return;let n=e.task&&yt(e.task,t,this.displayZone);(e.task?!n:!vt(e,e,t,this.displayZone))||await this.leavePanel()&&(this.panelEdit?.taskDue?this.closePanel():this.panelEdit&&this.leaveEventEditor(),this.taskPanelEditing&&(this.taskPanelEditing=!1,this.followOpenTask()),e.task&&n?this.saveTaskMove({task:e.task,due:n}):(e.canEditOccurrence||e.canEditFollowing)&&e.recurrenceId?this.scopeChoice={event:e,action:`move`,move:t}:this.saveMove({event:e,occurrence:!1,following:!1,move:t}))}async saveMove(e,t){this.pendingMove=void 0;let{event:n,occurrence:r,following:i,move:a}=e,o=r?n:n.seriesMaster??n;if(!r&&o.seriesDetailsOnly){this.reportFailure(`calendar.seriesCannotMove`);return}let s=vt(o,n,a,this.displayZone),c=vt(n,n,a,this.displayZone);if(!s||!c||!o.etag)return;if(t===void 0){let t=!!(i?n.seriesMaster?.ended:o.ended)&&new Date(s.end)<=new Date;if(ge({...o,ended:t},this.scheduling)){this.pendingMove={...e,ask:`notify`};return}}let l=e=>e===n||e.path===n.path&&e.uid===n.uid&&e.recurrenceId===n.recurrenceId&&e.start===n.start&&!e.task;this.events=this.events.map(e=>l(e)?{...e,...c}:e);try{let e=await k.updateEvent(o.path,{etag:o.etag,resolveFields:[`time`],start:s.start,end:s.end,allDay:g(o),recurrenceId:r?o.recurrenceId:void 0,following:i||void 0,notify:t,lang:this.i18nStore?.getLanguage?.()});ae(e,e=>this.i18nStore?.t(e)),await this.fetchData();let n=e.path||o.path,a=this.events.filter(e=>e.path===n&&!e.task).sort((e,t)=>Math.abs(Date.parse(e.start)-Date.parse(c.start))-Math.abs(Date.parse(t.start)-Date.parse(c.start)))[0]??await k.fetchEvent(n).catch(()=>void 0);a&&!this.panelEdit&&!this.taskPanelEditing&&this.showEvent(a)}catch(t){if(t instanceof F&&t.message===`calendar_series_notify_unavailable`)this.pendingMove={...e,ask:`refused`};else{let e=I(t),n=P(t),r=t instanceof E,i=t instanceof F&&t.message===`calendar_split_copy_changed`;e||n||r||i||console.error(`Failed to move event`,t),this.reportFailure(e?`calendar.deletedElsewhere`:n?`calendar.moveChangedElsewhere`:r?`calendar.eventWallTimeInvalid`:i?`calendar.splitCopyChanged`:`calendar.saveEventFailed`)}await this.fetchData()}}async saveTaskMove(e,t){this.pendingTaskMove=void 0;let{task:n,due:r}=e;if(t===void 0&&m(n,this.scheduling)){this.pendingTaskMove=e;return}let[i]=_e([{...n,due:r}],{zone:this.displayZone,includeCompleted:!0});this.events=this.events.map(e=>e.task?.path===n.path?{...e,...i}:e);try{let e=await Ce.updateTask(n.path,{...ce(n),due:r,notify:t,lang:this.i18nStore?.getLanguage?.()});e.sendFailed&&this.reportFailure(`invitations.notTold`),await this.fetchData(),!this.panelEdit&&!this.taskPanelEditing&&await this.openTaskPanel(e)}catch(e){let t=I(e),n=P(e);!t&&!n&&console.error(`Failed to move task`,e),this.reportFailure(t?`tasks.deletedElsewhere`:n?`tasks.moveChangedElsewhere`:`tasks.saveFailed`),await this.fetchData()}}openMoveModal(e){e.canMove&&(this.eventToMove=e,this.moveCalendarPath=``,this.moveScope=``,this.moveError=``)}async moveEvent(){let e=this.eventToMove,t=e?.seriesMaster??e;if(!t?.etag||this.moving||!T(t,this.calendars).some(e=>e.path===this.moveCalendarPath))return;let n=e?.canMoveFollowing&&!!e.recurrenceId;if(n&&!this.moveScope)return;let r=this.moveScope===`following`?e?.recurrenceId:void 0;if(this.moveScope!==`following`||n&&r){this.moveError=``,this.moving=!0;try{await k.moveEvent(t.path,this.moveCalendarPath,t.etag,r),this.eventToMove=void 0,r&&this.linkedEvent?.path===t.path&&this.closePanel(),this.fetchData()}catch(e){P(e)?(this.moveError=`calendar.moveConflict`,this.fetchData()):I(e)?(this.moveError=`calendar.deletedElsewhere`,this.fetchData()):e instanceof F&&e.status===409&&e.message===`calendar_move_unconfirmed`?(this.moveError=`calendar.moveUnconfirmed`,this.fetchData()):e instanceof F&&e.status===409&&e.message===`calendar_split_copy_changed`?(this.moveError=`calendar.splitCopyChanged`,this.fetchData()):this.moveError=e instanceof F&&e.status===501?`calendar.moveUnsupported`:`calendar.moveFailed`}finally{this.moving=!1}}}showEventEditor(e,t,n=!1){!this.openTask&&this.eventLink&&Dt(this.eventLink,e)||this.showEvent(e),this.panelEdit={event:e,occurrence:t,following:n}}editorHasFocus(){let e=this.renderRoot.querySelector(`calendar-event-editor`);return!!e&&(Qe(e)||et())}async focusEventPen(){await this.updateComplete,await this.renderRoot.querySelector(`event-panel`)?.focusPen()}willUpdate(e){super.willUpdate(e);let t=this.linkedEvent;if(this.eventLink?.edit&&t&&!t.readOnly&&!this.panelEdit&&!this.openTask){let e=!t.canEditOccurrence&&!!t.canEditFollowing;this.panelEdit={event:t,occurrence:!!t.canEditOccurrence||e,following:e}}}viewShows(e){let t=this.currentDate;if(this.viewMode===`year`)return e.getFullYear()===t.getFullYear();if(this.viewMode===`month`)return e.getFullYear()===t.getFullYear()&&e.getMonth()===t.getMonth();if(this.viewMode===`week`){let n=ie(t,this.getFirstDayOfWeek()),r=new Date(n);return r.setDate(n.getDate()+7),e>=n&&e<r}if(this.viewMode===`agenda`){let{start:n,end:r}=pn(t);return e>=n&&e<r}return e.toDateString()===t.toDateString()}dayForViewSwitch(e){if(e===`day`||e===`week`||e===`agenda`){let e=this.displayZone.date(new Date);if(this.viewShows(e))return e}return this.currentDate}goToToday(){this.navigate(`day`,this.displayZone.date(new Date))}renderToolbarMenu(e,t){let n=e=>this.i18nStore?.t(e)??``,r=this.getToolbarDisplayZone(),i=r?e.find(e=>e.value===r)?.label??r:n(`calendar.menuBrowserZone`),a=this.toolbarSubmenu;return f`
            <alps-popup class="toolbar-menu" align="end" position="bottom">
                <alps-icon-btn slot="trigger" class="toolbar-menu-btn" icon="dotsThreeVertical" title=${n(`general.moreOptions`)}></alps-icon-btn>
                <alps-popup class="toolbar-submenu" data-submenu="zone"
                    @popup-close=${this.closeToolbarSubmenu}>
                    <button type="button" slot="trigger" class="dropdown-item" data-view="zone" aria-haspopup="dialog"
                        @click=${this.openToolbarSubmenu}>
                        ${N(`clock`)}<span class="item-text">${n(`calendar.menuTimeZone`)}</span>
                        <bdi class="item-end item-detail">${i}</bdi>
                        <span class="submenu-caret" aria-hidden="true">${N(`caretRight`)}</span>
                    </button>
                    ${a===`zone`?f`
                        <calendar-zone-picker inline .value=${r} .choices=${e}
                            label=${n(`calendar.displayZone`)} description=${t} empty=${n(`calendar.noZones`)}
                            @zone-change=${this.chooseToolbarZone}></calendar-zone-picker>
                    `:``}
                </alps-popup>
                ${this.push.renderMenuItem()}
                <alps-popup class="toolbar-submenu invitation-list" data-submenu="invitations"
                    @popup-close=${this.closeToolbarSubmenu}>
                    <button type="button" slot="trigger" class="dropdown-item" data-view="invitations"
                        aria-disabled=${this.invitationCount===0?`true`:p}
                        @click=${this.openToolbarSubmenu}>
                        ${N(`tray`)}<span class="item-text">${n(`calendar.menuInvitations`)}</span>
                        ${this.invitationCount?f`<span class="item-end item-count">${this.invitationCount.toLocaleString(this.i18nStore?.getIntlLanguage?.())}</span>`:this.invitationCount===0?f`<span class="item-end item-detail">${n(`calendar.menuNone`)}</span>`:``}
                        <span class="submenu-caret" aria-hidden="true">${N(`caretRight`)}</span>
                    </button>
                    ${a===`invitations`?this.renderInvitationList():``}
                </alps-popup>
            </alps-popup>
        `}async keepToolbarFocus(){await this.updateComplete,et()&&this.renderRoot.querySelector(`.toolbar-menu-btn`)?.focus()}submitJumpDate(e){e.preventDefault();let t=e.currentTarget.querySelector(`alps-input[name="date"]`);if(!t?.reportValidity())return;let n=t.value,r=An(n);r&&(this.renderRoot.querySelector(`.jump-date-popup`)?.close(),this.handleDateSelected(r))}setViewMode(e){this.navigate(e,this.dayForViewSwitch(e))}handleDateSelected(e){this.navigate(`day`,e),Ne(this.renderRoot),this.isMobile&&(this.mobileSidebarOpen=!1)}handleAddCalendar(){this.promptFields=[{id:`name`,label:this.i18nStore?.t(`calendar.calendarName`),autofocus:!0}],this.promptMode=`add`,this.promptOpen=!0}handleRenameCalendar(e){this.promptFields=[{id:`name`,label:this.i18nStore?.t(`calendar.calendarName`),value:e.name,autofocus:!0}],this.promptMode=`rename`,this.promptTarget=e,this.promptOpen=!0}handleEditCalendarProperty(e,t){this.promptFields=[{id:t,label:this.i18nStore?.t(`calendar.${t}`),value:e[t],autofocus:!0,...t===`color`?{type:`color`}:{multiline:!0}}],this.promptMode=t,this.promptTarget=e,this.promptErrors={},this.promptOpen=!0}async saveCalendarProperty(e,t,n){if(t===`description`&&n===e.description)this.promptOpen=!1;else{this.promptBusy=!0;try{await k.updateCalendar(e.path,{[t]:n}),this.promptOpen=!1,await this.fetchData()}catch{this.promptErrors={[t]:this.i18nStore?.t(`calendar.saveCalendarFailed`)??``}}finally{this.promptBusy=!1}}}async handleExportCalendar(e){let t=this.username;try{let n=await k.exportCalendar(e.path);if(this.username!==t)return;let r=URL.createObjectURL(n),i=document.createElement(`a`);i.href=r,i.download=`${e.name.trim()||`calendar`}.ics`,i.click(),setTimeout(()=>URL.revokeObjectURL(r),0)}catch{this.isConnected&&t===this.username&&this.reportFailure(`calendar.exportFailed`)}}handleDeleteCalendar(e){this.calendarToDelete=e}async _executeDeleteCalendar(){if(!this.calendarToDelete)return;let e=this.calendarToDelete,t=this.username;this.calendarToDelete=null;try{await k.deleteCalendar(e.path),this.calendars=this.calendars.filter(t=>t.path!==e.path),this.taskLists=this.taskLists.filter(t=>t.path!==e.path),this.listedCalendarPaths.delete(e.path);let n=e.path.endsWith(`/`)?e.path:`${e.path}/`,r=e=>!!e&&e.startsWith(n);(r(this.eventLink?.path)||r(this.openTask?.path))&&this.closePanel(),this.username===t&&this.hiddenCalendarPaths.has(e.path)&&(!this.settingsStore||this.settingsStore.recordRead)&&this.saveHiddenCalendars([...this.hiddenCalendarPaths].filter(t=>t!==e.path)),await this.fetchData()}catch(e){console.error(`Failed to delete calendar`,e),this.reportFailure(`calendar.deleteCalendarFailed`)}}async _executeDeleteEvent(e=!0){let t=this.eventToDelete;this.eventToDelete=void 0,t&&!t.readOnly&&await this.deleteSelectedEvent(t,e,t.deleteOccurrenceId,t.deleteFollowing)}askDeleteEvent(e){if(e.readOnly)return;let t=e.role===`organizer`?!!e.canCancelFollowing:!!(e.canEditOccurrence||e.canEditFollowing);(e.canEditOccurrence||e.canCancelOccurrence||t)&&e.recurrenceId&&e.etag?this.scopeChoice={event:e,action:`delete`}:this.eventToDelete=e}askRespondToEvent(e,t){e.readOnly||(e.seriesMaster?this.scopeChoice={event:e,action:`respond`,status:t}:this.respondToEvent(e,t))}chooseScope(e,t=!1){let n=this.scopeChoice;this.scopeChoice=void 0,!n||e&&!n.event.recurrenceId||(n.action===`move`?this.saveMove({event:n.event,occurrence:e,following:t,move:n.move}):n.action===`respond`?this.respondToEvent(n.event,n.status,e?n.event.recurrenceId:void 0):e?n.event.canCancelOccurrence||t&&n.event.canCancelFollowing?this.eventToDelete={...n.event,deleteOccurrenceId:n.event.recurrenceId,deleteFollowing:t}:this.deleteSelectedEvent(n.event,!1,n.event.recurrenceId,t):this.eventToDelete=n.event)}async deleteSelectedEvent(e,t,n,r=!1){try{if(e.task)(await Ce.deleteTask(e.task.path,{notify:t,lang:this.i18nStore?.getLanguage?.()}))?.sendFailed&&this.reportFailure(`invitations.notTold`),this.openTask?.path===e.task.path&&this.closePanel();else{let i=await k.deleteEvent(e.path,{notify:t,lang:this.i18nStore?.getLanguage?.(),...n?{recurrenceId:n,etag:e.etag,following:r}:{}});ae(i,e=>this.i18nStore?.t(e)),this.eventLink&&this.linkedEvent?.path===e.path&&this.closePanel()}await this.fetchData()}catch(t){n&&(I(t)||P(t))?(this.reportFailure(I(t)?`calendar.deletedElsewhere`:`calendar.saveConflict`),await this.fetchData()):(console.error(`Failed to delete event`,t),this.reportFailure(e.task?`tasks.deleteFailed`:`calendar.deleteEventFailed`))}}isShown(e){let t=this.listedCalendarPaths.has(e.calendarPath),n=!this.hiddenCalendarPaths.has(e.calendarPath);return e.task?this.showTasks&&(!t||n)&&(this.showCompletedTasks||e.task.status!==`completed`):t&&n}toggleTasks(){this.showTasks=!this.showTasks,Mn(bn,this.showTasks),this.fetchData()}toggleCompletedTasks(){this.showCompletedTasks=!this.showCompletedTasks,Mn(xn,this.showCompletedTasks),this.fetchData()}async respondToEvent(e,t,n){if(!e.readOnly)try{(await k.respondToEvent(e,t,this.i18nStore?.getLanguage?.(),n)).sendFailed&&this.reportFailure(`invitations.sendFailed`),this.refreshInvitationCount(),await this.fetchData()}catch(t){if(I(t)){this.reportFailure(e.task?`tasks.deletedElsewhere`:`calendar.deletedElsewhere`),await this.fetchData();return}console.error(`Failed to answer the invitation`,t);let n=P(t);this.reportFailure(n?`invitations.changedElsewhere`:`invitations.answerFailed`),n&&await this.fetchData()}}askToResend(e){!e.event.readOnly&&e.event.etag&&(this.resendChoice=e)}async resendInvitation(){let e=this.resendChoice;if(this.resendChoice=void 0,e?.event.etag)try{if(await k.resendInvitation(e.event.path,e.event.etag,e.recipient),!this.isConnected)return;window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(`invitations.resendRequested`),type:`success`,duration:5e3}})),await this.fetchData()}catch(e){if(!this.isConnected)return;this.reportFailure(P(e)?`invitations.changedElsewhere`:`invitations.resendFailed`),await this.fetchData()}}async completeTask(e,t=!0){if(!(e.readOnly||this.completingTask)){this.completingTask=e.path;try{let n=await Ce.completeTask(e.path,t,this.i18nStore?.getLanguage?.());n?.sendFailed&&this.reportFailure(`invitations.notTold`),this.openTask?.path===e.path&&!this.taskPanelEditing&&(this.openTask={...n,color:this.openTask.color}),await this.fetchData()}catch(t){if(I(t)){this.reportFailure(`tasks.deletedElsewhere`),this.openTask?.path===e.path&&this.closePanel(),await this.fetchData();return}console.error(`Failed to update task`,t),this.reportFailure(`tasks.completeFailed`)}finally{this.completingTask=``}}}async openTaskPanel(e,t=!1){if(this.openTask?.path===e.path&&this.taskPanelEditing||!await this.leavePanel())return;let n=this.events.find(t=>t.task?.path===e.path);this.linkedRead?.abort(),this.linkedRead=void 0,this.eventLink=void 0,this.linkedEvent=void 0,this.eventLinkFailed=!1,this.panelEdit=void 0,this.openTask={...e,color:e.color??n?.color},this.taskPanelEditing=t&&!e.readOnly,this.addressTask=e.path,this.showItemInAddress({task:e.path})}followOpenTask(){let e=this.openTask;if(!e||this.taskPanelEditing)return;let t=this.events.find(t=>t.task?.path===e.path);t?.task&&(this.openTask={...t.task,color:t.color})}renderTaskSwitch(e,t,n,r){return f`
            <label class="calendar-item tasks-toggle ${e}">
                <input type="checkbox"
                    class="task-switch-input"
                    .checked=${n}
                    @change=${r}
                    @keydown=${e=>{e.key===`Enter`&&!e.repeat&&(e.preventDefault(),e.currentTarget.click())}}
                >
                <span class="calendar-checkbox tasks ${n?`checked`:``}" aria-hidden="true">
                    ${n?N(`check`):p}
                </span>
                <span>${this.i18nStore?.t(t)}</span>
            </label>
        `}handleCheckboxKeyDown(e,t){(e.key===` `||e.key===`Enter`)&&(e.preventDefault(),e.repeat||t())}saveHiddenCalendars(e){this.hiddenCalendarPaths=new Set(e),this.settingsStore?.updateSettings({hiddenCalendars:e})}toggleCalendar(e){let t=[...this.hiddenCalendarPaths];this.saveHiddenCalendars(this.hiddenCalendarPaths.has(e)?t.filter(t=>t!==e):Dn([...t,e]))}async handlePromptSubmit(e){if((this.promptMode===`description`||this.promptMode===`color`)&&this.promptTarget){await this.saveCalendarProperty(this.promptTarget,this.promptMode,e.detail[this.promptMode]);return}this.promptOpen=!1;let t=e.detail.name;if(t)try{this.promptMode===`add`?await k.createCalendar(t):this.promptMode===`rename`&&this.promptTarget&&await k.renameCalendar(this.promptTarget.path,t),await this.fetchData()}catch(e){console.error(`Failed to save calendar`,e),this.reportFailure(`calendar.saveCalendarFailed`)}}handlePromptCancel(){this.promptOpen=!1}get orderedCalendars(){let e=this.settingsStore?.getState().calendarOrder;if(!e?.length)return this.calendars;let t=new Map(e.map((e,t)=>[e,t]));return this.calendars.slice().sort((n,r)=>(t.get(n.path)??e.length)-(t.get(r.path)??e.length))}get calendarOrderBlocked(){return this.savingCalendarOrder||this.calendarListingPartial&&!this.settingsStore?.recordRead}async moveCalendar(e,t,n){if(this.calendarOrderBlocked)return;let r=[...this.orderedCalendars],i=r.findIndex(e=>e.path===t.path),a=i+n;if(i<0||a<0||a>=r.length)return;let o=e.currentTarget.closest(`alps-popup`),s=o?.querySelector(`[slot="trigger"]`)?.shadowRoot?.querySelector(`button`),c=e.detail===0;o?.close();let l=r[a].path;[r[i],r[a]]=[r[a],r[i]];let u=r.map(e=>e.path),d=this.calendarListingPartial,f=this.settingsStore?.getState().calendarOrder??[],p=d?On(f,u,t.path,l,n):u;this.savingCalendarOrder=!0,this.calendarOrderAnnouncement=``;try{let e=(!d||!p&&f.length===0)&&!r.some(e=>e.delegated)&&(await k.reorderCalendars(u)).persisted;if(!e&&!p){this.reportFailure(`calendar.saveCalendarFailed`);return}e&&(this.calendars=r),d&&e||await this.settingsStore?.updateSettings({calendarOrder:e?[]:p}),this.calendarOrderAnnouncement=`${t.name}, ${a+1} / ${r.length}`,e&&this.fetchData()}catch{this.reportFailure(`calendar.saveCalendarFailed`)}finally{this.savingCalendarOrder=!1,await this.updateComplete,c&&s?.focus({preventScroll:!0})}}async toggleCalendarFreeBusy(e,t){if(!(t.includeInFreeBusy===void 0||t.readOnly||t.delegated||this.savingCalendarFreeBusy)){e.currentTarget.closest(`alps-popup`)?.close(),this.savingCalendarFreeBusy=!0;try{let{includeInFreeBusy:e}=await k.setCalendarFreeBusy(t.path,!t.includeInFreeBusy);this.calendars=this.calendars.map(n=>n.path===t.path?{...n,includeInFreeBusy:e}:n),this.fetchData()}catch{this.reportFailure(`calendar.saveCalendarFailed`)}finally{this.savingCalendarFreeBusy=!1}}}get importPending(){return!!this.importJob&&!this.importJob.result&&!this.importJob.errorKey}async startImport(e){let t=this.importTarget;if(t&&!this.importPending){this.importJob={calendar:t},this.showImportJob=!0;try{let n=await k.importCalendar(t.path,e.detail,e=>{this.importJob={calendar:t,progress:e}});this.importJob={calendar:t,result:n},n.imported&&this.isConnected&&this.fetchData()}catch(e){let n=e instanceof F?e.status:0,r=n===400?`calendar.import.invalidFile`:n===413?`calendar.import.tooLarge`:n===429?`calendar.import.busy`:`calendar.import.failed`;this.importJob={calendar:t,progress:this.importJob?.progress,errorKey:r},this.isConnected&&nt(e)&&this.fetchData()}}}renderImportStatus(){let e=this.importJob;if(!e)return``;let t=e=>this.i18nStore?.t(e),{result:n,progress:r,errorKey:i}=e,a=i?t(i):n?tn(this.i18nStore,n):en(this.i18nStore,r);return f`
            <alps-banner variant=${i?`error`:`info`}>
                <span role="status">${a}</span>
                <alps-button slot="action" variant="text" @click=${()=>{this.importTarget=e.calendar,this.showImportJob=!0}}>${t(`calendar.import.progressTitle`)}</alps-button>
                ${this.importPending?``:f`
                    <alps-icon-btn slot="action" icon="x" title=${t(`toast.dismiss`)}
                        @click=${()=>{this.importJob=void 0}}></alps-icon-btn>
                `}
            </alps-banner>
        `}async loadShareInvitations(e){this.shareInvitationsRead?.abort();let t=new AbortController;this.shareInvitationsRead=t;try{let n=await k.fetchShareInvitations(t.signal);e===this.fetchSeq&&!t.signal.aborted&&(this.shareInvitations=n)}catch{}finally{this.shareInvitationsRead===t&&(this.shareInvitationsRead=void 0)}}async respondToCalendarShare(e,t){if(!this.respondingToShare){this.respondingToShare=!0;try{let{calendarPath:n}=await k.respondToShare(e.path,t);if(this.shareInvitations=this.shareInvitations.filter(t=>t.path!==e.path),n&&this.isConnected&&!D(window.location.hash)){this.linkedCalendar=n,this.pendingCalendarFocus={path:n,show:!0};let e=this.hashFor(this.viewMode,this.currentDate,this.searchQuery,this.searchScope,n);history.replaceState(history.state,``,e)}await this.fetchData()}catch(e){if(!this.isConnected)return;I(e)||this.reportFailure(`calendar.shareReplyFailed`),await this.fetchData()}finally{this.respondingToShare=!1}}}async focusCalendar({path:e,show:t},n){let r=e.replace(/\/+$/,``),i=this.calendars.find(e=>e.path.replace(/\/+$/,``)===r);if(!i||(t&&this.hiddenCalendarPaths.has(i.path)&&this.toggleCalendar(i.path),this.sidebarCollapsed=!1,this.isMobile&&(this.mobileSidebarOpen=!0),await this.updateComplete,await O(this),n!==this.fetchSeq))return;let a=this.renderRoot.querySelectorAll(`.calendar-control[data-calendar-path]`);Array.from(a).find(e=>e.dataset.calendarPath===i.path)?.focus()}renderShareInvitations(){if(this.shareInvitations.length===0)return``;let e=(e,t)=>this.i18nStore?.t(e,t);return f`
            <section class="share-invitations" aria-labelledby="calendar-shares-heading" aria-busy=${this.respondingToShare}>
                <h2 id="calendar-shares-heading">${e(`calendar.shareInvitations`)}</h2>
                <ul>
                    ${c(this.shareInvitations,e=>e.path,t=>f`
                        <li aria-label=${t.name||e(`invitations.calendar`)}>
                            <div class="share-invitation-details">
                                <strong><bdi>${t.name||e(`invitations.calendar`)}</bdi></strong><br>
                                <small>${e(t.access===`read`?`calendar.readOnly`:`calendar.shareWriteAccess`)}</small>
                                ${t.owner?f`<small><bdi>${e(`calendar.shareFrom`,{owner:t.owner})}</bdi></small>`:``}
                            </div>
                            <div class="share-invitation-actions">
                                <alps-button variant="primary" ?disabled=${this.respondingToShare} @click=${()=>this.respondToCalendarShare(t,`accept`)}>${e(`invitations.accept`)}</alps-button>
                                <alps-button ?disabled=${this.respondingToShare} @click=${()=>this.respondToCalendarShare(t,`decline`)}>${e(`invitations.decline`)}</alps-button>
                                <alps-button variant="text" ?disabled=${this.respondingToShare} @click=${()=>this.respondToCalendarShare(t,`dismiss`)}>${e(`toast.dismiss`)}</alps-button>
                            </div>
                        </li>
                    `)}
                </ul>
            </section>
        `}get username(){return this.settingsStore?.getState().loginUsername||``}openSearchDates(){let e=this.searchScope===`all`?mn():this.searchScope??mn();this.searchDateFields=[{id:`from`,label:this.i18nStore?.t(`calendar.startDate`),value:e.from,type:`date`,autofocus:!0},{id:`to`,label:this.i18nStore?.t(`calendar.endDate`),value:e.to,type:`date`,validate:(e,t)=>hn({from:t.from,to:t.to})?void 0:this.i18nStore?.t(`calendar.invalidSearchDates`)}]}applySearchDates(e){hn(e.detail)&&(this.searchDateFields=void 0,this.navigate(this.viewMode,this.currentDate,this.searchQuery,e.detail))}currentSearchWindow(){if(this.searchQuery&&this.searchScope!==`all`)return hn(this.searchScope??mn())}async openCalendarActions(e){this.activeKebabMenu=e.path,this.sharingMenu=void 0;let t=++this.sharingProbe;if(!(e.readOnly||e.delegated))try{let n=await k.fetchCalendarSharing(e.path);n.available&&t===this.sharingProbe&&(this.sharingMenu={calendar:e,sharees:n.sharees})}catch{}}closeCalendarActions(e){this.activeKebabMenu===e.path&&(this.activeKebabMenu=null,this.sharingProbe++,this.sharingMenu=void 0)}openCalendarSharing(e){let t=this.sharingMenu;e.currentTarget.closest(`alps-popup`)?.close(),this.sharingDialog=t}openCalendarStorage(e,t){let n=e.currentTarget.closest(`alps-popup`);this.storageDialogTrigger=n?.querySelector(`[slot="trigger"]`)?.shadowRoot?.querySelector(`button`)??void 0,this.storageDialogCalendarPath=t.path,n?.close()}closeCalendarStorage(){this.storageDialogTrigger?.focus({preventScroll:!0}),this.storageDialogTrigger=void 0,this.storageDialogCalendarPath=void 0}renderCalendarMenu(e,t,n,r,i){let a=!e.readOnly&&!e.delegated,o=[[!e.readOnly&&this.settingsStore?f`
                    <button type="button" class="dropdown-item" @click=${t=>{t.currentTarget.closest(`alps-popup`)?.close(),this.settingsStore.updateSettings({defaultEventCalendar:e.path===i?``:e.path})}}>
                        ${N(e.path===i?`starFour`:`starFourFill`)}
                        <span class="item-text">${this.i18nStore?.t(e.path===i?`calendar.clearDefaultForNewEvents`:`calendar.setDefaultForNewEvents`)}</span>
                    </button>
                `:null,...a?[f`
                        <button type="button" class="dropdown-item" @click=${t=>{let n=t.target.closest(`alps-popup`);n&&n.close(),this.handleRenameCalendar(e)}}>
                            ${N(`pen`)} <span class="item-text">${this.i18nStore?.t(`calendar.rename`)}</span>
                        </button>
                    `,f`
                        <button type="button" class="dropdown-item" @click=${t=>{t.currentTarget.closest(`alps-popup`)?.close(),this.handleEditCalendarProperty(e,`description`)}}>
                            ${N(`fileText`)} <span class="item-text">${this.i18nStore?.t(`calendar.description`)}</span>
                        </button>
                    `,f`
                        <button type="button" class="dropdown-item" @click=${t=>{t.currentTarget.closest(`alps-popup`)?.close(),this.handleEditCalendarProperty(e,`color`)}}>
                            ${N(`palette`)} <span class="item-text">${this.i18nStore?.t(`calendar.color`)}</span>
                        </button>
                    `]:[]],[e.readOnly?null:f`
                    <button type="button" class="dropdown-item" ?disabled=${this.importPending} @click=${t=>{t.currentTarget.closest(`alps-popup`)?.close(),this.importTarget=e,this.showImportJob=!1}}>
                        ${N(`file`)} <span class="item-text">${this.i18nStore?.t(`calendar.import.title`)}</span>
                    </button>
                `,f`
                    <button type="button" class="dropdown-item" @click=${t=>{t.currentTarget.closest(`alps-popup`)?.close(),this.handleExportCalendar(e)}}>
                        ${N(`downloadSimple`)} <span class="item-text">${this.i18nStore?.t(`calendar.exportCalendar`)}</span>
                    </button>
                `,f`
                    <button type="button" class="dropdown-item" @click=${t=>this.openCalendarStorage(t,e)}>
                        ${N(`archiveBox`)} <span class="item-text">${this.i18nStore?.t(`calendar.storage.title`)}</span>
                    </button>
                `],n.length>1?[f`
                    <button type="button" class="dropdown-item" ?disabled=${this.calendarOrderBlocked||t===0}
                        @click=${t=>this.moveCalendar(t,e,-1)}>
                        ${N(`caretUp`)} <span class="item-text">${this.i18nStore?.t(`folderList.moveUp`)}</span>
                    </button>
                `,f`
                    <button type="button" class="dropdown-item" ?disabled=${this.calendarOrderBlocked||t===n.length-1}
                        @click=${t=>this.moveCalendar(t,e,1)}>
                        ${N(`caretDown`)} <span class="item-text">${this.i18nStore?.t(`folderList.moveDown`)}</span>
                    </button>
                `]:[],[a&&e.includeInFreeBusy!==void 0?f`
                    <button type="button" class="dropdown-item" aria-pressed=${e.includeInFreeBusy}
                        ?disabled=${this.savingCalendarFreeBusy}
                        @click=${t=>this.toggleCalendarFreeBusy(t,e)}>
                        ${N(e.includeInFreeBusy?`check`:`minus`)}
                        <span class="item-text">${this.i18nStore?.t(`calendar.includeInFreeBusy`)}</span>
                    </button>
                `:null,a&&this.sharingMenu?.calendar.path===e.path?f`
                    <button type="button" class="dropdown-item" @click=${this.openCalendarSharing}>
                        ${N(`userPlus`)} <span class="item-text">${this.i18nStore?.t(`folderList.share`)}</span>
                    </button>
                `:null],a&&r>1&&!Me(e.path)?[f`
                    <button type="button" class="dropdown-item text-danger" @click=${t=>{let n=t.target.closest(`alps-popup`);n&&n.close(),this.handleDeleteCalendar(e)}}>
                        ${N(`trash`)} <span class="item-text">${this.i18nStore?.t(`calendar.delete`)}</span>
                    </button>
                `]:[]],s=!1;return o.map(e=>{if(!e.some(Boolean))return p;let t=s?f`<hr class="dropdown-divider">`:p;return s=!0,f`${t}${e}`})}render(){let e=this.orderedCalendars,t=Intl.DateTimeFormat().resolvedOptions().timeZone||`UTC`,n=this.getToolbarZoneChoices(t),r=this.i18nStore?.t(`calendar.displayZoneIs`,{zone:this.displayZone.name||t})??``,i=e.filter(e=>!e.delegated).length,a=this.scopeChoice,o=a&&gn[a.action],u=a?.action===`delete`,d=a?.action===`respond`&&!a.event.canRespondOccurrence,ee=a?.action===`delete`?!!(a.event.canEditOccurrence||a.event.canCancelOccurrence):!!a?.event.canEditOccurrence,h=a?.action===`delete`?a.event.role===`organizer`?!!a.event.canCancelFollowing:!!(a.event.canEditOccurrence||a.event.canEditFollowing):!!a?.event.canEditFollowing,g=a!=null&&a.action!==`respond`&&!ee,_=a?.action===`move`&&!!(a.event.seriesMaster??a.event).seriesDetailsOnly,v=a!=null&&a.action!==`respond`&&!g&&h,te=this.eventToDelete?.deleteOccurrenceId,y=this.eventToDelete?.deleteFollowing,re=!te&&this.eventToDelete?.seriesMaster,b=re||this.eventToDelete,ae=b?.task?`tasks.deleteTask`:y?`calendar.deleteFollowing`:te?`calendar.deleteOccurrence`:re?`calendar.deleteSeries`:`calendar.deleteEvent`,oe=b?.seriesMaster?.ended??b?.ended,se=y&&this.scheduling!==`server`&&!oe,ce=this.i18nStore?.t(`calendar.months.${this.currentDate.getMonth()}`),le=this.promptMode===`add`?`calendar.addCalendar`:this.promptMode===`rename`?`calendar.renameCalendar`:`calendar.${this.promptMode}`,S=this.currentDate.getFullYear(),C=this.getFirstDayOfWeek(),w;this.searchQuery||(this.viewMode===`agenda`&&(w=pn(this.currentDate)),this.viewMode===`week`&&this.isMobile&&(w=pn(ie(this.currentDate,C))));let T=un.map(e=>({value:e,label:this.i18nStore?.t(`calendar.${e}`)})),de=``;de=this.searchQuery?this.i18nStore?.t(`calendar.searchResults`):w?new Intl.DateTimeFormat(this.i18nStore?.getIntlLanguage?.(),{month:`short`,day:`numeric`,year:`numeric`}).formatRange(w.start,new Date(w.end-1)):this.viewMode===`year`?S.toString():this.viewMode===`day`?`${this.currentDate.getDate()} ${ce}`:ce;let fe=w&&ue(w.start,w.end,this.displayZone),E=this.events.filter(e=>this.isShown(e)&&(!fe||fe(e))).map(e=>this.pushUpdatedEvents.has(xt(e))?{...e,pushUpdated:!0}:e),pe=this.currentSearchWindow(),D=this.settingsStore?.getState()?.defaultEventCalendar??``,me=this.i18nStore?.t(`calendar.defaultForNewEvents`),he=this.creation,O=this.panelEdit,_e=O?.event&&(O.occurrence?O.event:O.event.seriesMaster??O.event);return f`
            <alps-initial-loader ?hidden=${!this.showInitialLoader}></alps-initial-loader>
            <app-header 
                currentTab="calendar"
                .username=${this.username}
                .isMobile=${this.isMobile}
                .searchQuery=${this.searchQuery}
                @toggle-sidebar=${()=>this.mobileSidebarOpen=!this.mobileSidebarOpen}
                @search-submit=${e=>{this.navigate(this.viewMode,this.currentDate,e.detail.value,this.searchScope)}}
            ></app-header>
            <div class="app-container ${this.sidebarCollapsed&&!this.isMobile?`collapsed`:``} ${this.isSidebarDragging?`dragging`:``}" style="${!this.sidebarCollapsed&&!this.isMobile?`--sidebar-width: ${this.sidebarWidth}px;`:``}">
                <div class="layout ${this.isMobile?`mobile`:``} ${this.openTask||this.eventLink||O?`panel-open`:``}">
                    <alps-sidebar 
                        class="${this.isMobile?`mobile-sidebar`:`desktop-sidebar`} ${this.mobileSidebarOpen?`open`:``}"
                        .isMobile=${this.isMobile}
                        .isOpen=${this.mobileSidebarOpen}
                        .collapsed=${this.sidebarCollapsed&&!this.isMobile}
                        .width=${this.sidebarWidth}
                        @toggle-collapse=${()=>{let e=!this.sidebarCollapsed;this.sidebarCollapsed=e,this.settingsStore&&this.settingsStore.updateSettings({sidebarCollapsed:e})}}
                        @sidebar-resize=${e=>{let t=e.detail.newWidth;t<yn?(this.sidebarCollapsed||(this.sidebarCollapsed=!0,this.settingsStore&&this.settingsStore.updateSettings({sidebarCollapsed:!0})),this.sidebarWidth=_n):(this.sidebarCollapsed&&(this.sidebarCollapsed=!1,this.settingsStore&&this.settingsStore.updateSettings({sidebarCollapsed:!1})),this.sidebarWidth=Math.min(Math.max(t,180),vn))}}
                        @drag-start=${()=>this.isSidebarDragging=!0}
                        @drag-end=${()=>this.isSidebarDragging=!1}
                        @close-sidebar=${()=>this.mobileSidebarOpen=!1}
                    >
                    <!-- Frame and content follow the strip state alps-sidebar
                         provides: collapsed, they keep everything (the
                         calendars, their menus, the mini-month), dimmed,
                         inert and behind the main view. -->
                    <alps-sidebar-frame class="sidebar-wrapper">
                        <alps-toolbar class="sidebar-header">
                            <alps-create-button 
                                icon="calendarPlus" 
                                ?disabled=${!this.canCreateEvent}
                                @click=${()=>this.openNewItem()}
                            >${this.i18nStore?.t(`calendar.addEvent`)}</alps-create-button>
                        </alps-toolbar>
                        <alps-sidebar-content class="sidebar-content">
                            <div class="sidebar-scroll-content">
                                <div class="calendars-list">
                                    <alps-sidebar-heading heading=${this.i18nStore?.t(`calendar.myCalendars`)??``}></alps-sidebar-heading>
                                    <span class="calendar-order-status" role="status">${this.calendarOrderAnnouncement}</span>
                                    ${c(e,e=>e.path,(t,n)=>f`
                                        <div class="calendar-item" @click=${()=>this.toggleCalendar(t.path)}>
                                            <!-- The calendar's checkbox: one Tab stop, named by
                                                 the calendar. Not the whole row, which also
                                                 holds the calendar's menu. -->
                                            <div class="calendar-control"
                                                role="checkbox"
                                                tabindex="0"
                                                data-calendar-path=${t.path}
                                                aria-label=${t.name}
                                                aria-describedby=${l(t.description||t.delegated?`calendar-description-${n}`:void 0)}
                                                aria-checked=${this.hiddenCalendarPaths.has(t.path)?`false`:`true`}
                                                @keydown=${e=>this.handleCheckboxKeyDown(e,()=>this.toggleCalendar(t.path))}
                                            >
                                                <div class="calendar-checkbox ${this.hiddenCalendarPaths.has(t.path)?``:`checked`}" style="--cal-color: ${t.color}; --cal-text: ${ne(t.color)}">
                                                    ${this.hiddenCalendarPaths.has(t.path)?``:N(`check`)}
                                                </div>
                                                <span>
                                                    <bdi>${t.name}</bdi>
                                                    ${t.description||t.delegated?f`
                                                        <span id=${`calendar-description-${n}`}>
                                                            ${t.description?f`<span class="calendar-description" title=${t.description}><bdi>${t.description}</bdi></span>`:``}
                                                            ${t.delegated?f`<span class="calendar-description">${this.i18nStore?.t(`calendar.delegated`)}</span>`:``}
                                                        </span>
                                                    `:``}
                                                </span>
                                                ${t.readOnly?f`
                                                    <span class="calendar-lock" role="img" aria-label=${this.i18nStore?.t(`calendar.readOnly`)} title=${this.i18nStore?.t(`calendar.readOnly`)}>
                                                        ${N(`lock`)}
                                                    </span>
                                                `:``}
                                            </div>

                                            ${!t.readOnly&&t.path===D?f`
                                                <span class="calendar-default" role="img" aria-label=${me} title=${me}>
                                                    ${N(`starFourFill`)}
                                                </span>
                                            `:``}
                                            <div class="calendar-actions ${this.activeKebabMenu===t.path?`popup-open`:``} ${this.storageDialogCalendarPath===t.path?`storage-open`:``}" @click=${e=>e.stopPropagation()}>
                                                <alps-popup 
                                                    align="end" 
                                                    position="bottom"
                                                    @popup-open=${()=>this.openCalendarActions(t)}
                                                    @popup-close=${()=>this.closeCalendarActions(t)}
                                                >
                                                    <alps-icon-btn slot="trigger" class="kebab-btn" icon="dotsThreeCircleVertical" title=${this.i18nStore?.t(`general.moreOptions`)}></alps-icon-btn>
                                                    ${this.renderCalendarMenu(t,n,e,i,D)}
                                                </alps-popup>
                                            </div>
                                        </div>
                                    `)}
                                    <div role="group" aria-label=${this.i18nStore?.t(`tasks.title`)}>
                                        ${this.renderTaskSwitch(`active-toggle`,`tasks.title`,this.showTasks,()=>this.toggleTasks())}
                                        ${this.showTasks?this.renderTaskSwitch(`completed-toggle`,`tasks.completed`,this.showCompletedTasks,()=>this.toggleCompletedTasks()):p}
                                    </div>
                                </div>

                                <alps-sidebar-calendar
                                    .selectedDate=${this.currentDate}
                                    .events=${E}
                                    .weekStart=${this.getFirstDayOfWeek()}
                                    @date-selected=${e=>this.handleDateSelected(e.detail.date)}
                                ></alps-sidebar-calendar>
                            </div>
                        </alps-sidebar-content>
                    </alps-sidebar-frame>
                    <alps-icon-btn slot="footer-actions" icon="calendarPlus" title=${this.i18nStore?.t(`calendar.addCalendar`)} @click=${this.handleAddCalendar}></alps-icon-btn>
                </alps-sidebar>

                <div class="main-content">
                    ${this.notConfigured?f`<alps-banner role="status">${this.i18nStore?.t(`calendar.notConfigured`)}</alps-banner>`:``}
                    ${this.renderImportStatus()}
                    ${this.renderShareInvitations()}
                    <div class="toolbar">
                        <div class="toolbar-left">
                            <h2 class="title">
                                <alps-popup class="jump-date-popup" align="start" position="bottom"
                                    @popup-open=${this.focusJumpDate}>
                                    <alps-button slot="trigger" class="title-button" variant="text" caret haspopup="dialog"
                                        title=${this.i18nStore?.t(`calendar.jumpToDate`)??``}>
                                        <span class="title-text">${de} <span class="sub-title">${this.viewMode!==`year`&&!w?S:``}</span></span>
                                        <span class="title-icon" aria-hidden="true">${N(`calendarBlank`)}</span>
                                    </alps-button>
                                    <form class="jump-date-form" role="dialog" aria-label=${this.i18nStore?.t(`calendar.jumpToDate`)}
                                        @submit=${this.submitJumpDate}>
                                        <alps-input inputId="calendar-jump-date" name="date" type="date"
                                            label=${this.i18nStore?.t(`calendar.date`)} required
                                            .value=${x(this.currentDate)}></alps-input>
                                        <alps-button type="submit" variant="primary">${this.i18nStore?.t(`calendar.jumpToDateSubmit`)}</alps-button>
                                    </form>
                                </alps-popup>
                            </h2>
                            ${this.invitationCount||this.invitationsOpen?f`
                                <alps-popup class="invitations-popup invitation-list" align="start" position="bottom"
                                    @popup-open=${this.openInvitations}
                                    @popup-close=${this.closeInvitations}>
                                    <alps-button slot="trigger" class="invitations-pill" icon="tray"
                                        label=${this.i18nStore?.t(`invitations.inboxPending`,{count:this.invitationCount??0})??``}
                                        title=${this.i18nStore?.t(`calendar.menuInvitations`)??``}><span
                                        class="invitation-count">${(this.invitationCount??0).toLocaleString(this.i18nStore?.getIntlLanguage?.())}</span></alps-button>
                                    ${this.invitationsOpen?this.renderInvitationList():``}
                                </alps-popup>
                            `:``}
                            ${this.toolbarDisplayZoneOverride===void 0?``:f`
                                <calendar-zone-picker class="zone-chip" .value=${this.getToolbarDisplayZone()} .choices=${n}
                                    label=${this.i18nStore?.t(`calendar.displayZone`)??``} description=${r}
                                    empty=${this.i18nStore?.t(`calendar.noZones`)??``}
                                    @zone-change=${this.chooseToolbarZone}></calendar-zone-picker>
                            `}
                        </div>
                        ${this.isMobile?``:f`
                        <div class="toolbar-center">
                            <alps-toggle class="view-toggle"
                                label=${this.i18nStore?.t(`calendar.view`)}
                                .options=${T}
                                .value=${this.viewMode}
                                @change=${e=>this.setViewMode(e.detail.value)}
                            ></alps-toggle>
                            <alps-select class="view-select"
                                label=${this.i18nStore?.t(`calendar.view`)??``}
                                .options=${T}
                                .value=${this.viewMode}
                                @change=${e=>this.setViewMode(e.target.value)}
                            ></alps-select>
                        </div>
                        `}
                        <div class="toolbar-right">
                            <alps-icon-btn 
                                icon="arrowsClockwise" 
                                title="${this.i18nStore?.t(`mailboxPage.refresh`)}" 
                                ?spinning=${this.isSpinning}
                                @animationiteration=${this.handleSpinIteration}
                                @click=${()=>{this.fetchData(),this.refreshInvitationCount(!1)}}
                            ></alps-icon-btn>
                            ${this.renderToolbarMenu(n,r)}
                            <!-- The days last, at the edge, as the pages are in the mail list. -->
                            <alps-nav-buttons 
                                label="${this.i18nStore?.t(`calendar.today`)}"
                                @previous=${()=>this.changeDate(-1)}
                                @center=${()=>this.goToToday()}
                                @next=${()=>this.changeDate(1)}
                            ></alps-nav-buttons>
                        </div>
                    </div>

                    ${this.searchQuery?f`
                        <div class="search-dates">
                            <alps-button @click=${this.openSearchDates}>${this.i18nStore?.t(`calendar.searchDates`)}</alps-button>
                            <alps-button class="search-scope" variant="normal" .pressed=${this.searchScope===`all`}
                                @click=${()=>this.navigate(this.viewMode,this.currentDate,this.searchQuery,this.searchScope===`all`?void 0:`all`)}>${this.i18nStore?.t(`calendar.searchAllDates`)}</alps-button>
                            ${pe?f`
                                <bdi>${new Intl.DateTimeFormat(this.i18nStore?.getIntlLanguage?.(),{dateStyle:`medium`}).formatRange(pe.start,pe.last)}</bdi>
                            `:``}
                        </div>
                    `:``}
                    <div class="calendar-body"
                        @create-event=${e=>void this.openNewItem(e.detail)}
                        @reschedule-event=${e=>void this.rescheduleEvent(e.detail.event,e.detail.move)}
                        @open-task=${e=>void this.openTaskPanel(e.detail.task)}
                        @open-event=${e=>void this.openEventPanel(e.detail.event)}>
                        ${this.searchQuery||w?f`
                            <calendar-list-view
                                .events=${E}
                                .emptyLabel=${w?this.i18nStore?.t(`calendar.emptyAgenda`):void 0}
                            ></calendar-list-view>
                        `:f`
                            ${this.viewMode===`year`?f`
                                <calendar-year-view 
                                .year=${S}
                                .events=${E}
                                .weekStart=${this.getFirstDayOfWeek()}
                                @date-selected=${e=>this.handleDateSelected(e.detail.date)}
                            ></calendar-year-view>
                        `:``}
                        ${this.viewMode===`month`?f`
                            <calendar-month-view 
                                .date=${this.currentDate} 
                                .events=${E}
                                .createAllowed=${he}
                                .weekStart=${this.getFirstDayOfWeek()}
                                .compact=${this.isMobile}
                                @show-day-events=${e=>this.navigate(`agenda`,e.detail.date)}
                            ></calendar-month-view>
                        `:``}
                        ${this.viewMode===`week`?f`
                            <calendar-week-view 
                                .date=${this.currentDate} 
                                .events=${E}
                                .createAllowed=${he}
                                .weekStart=${this.getFirstDayOfWeek()}
                            ></calendar-week-view>
                        `:``}
                            ${this.viewMode===`day`?f`
                                <calendar-day-view 
                                    .date=${this.currentDate} 
                                    .events=${E}
                                    .createAllowed=${he}
                                ></calendar-day-view>
                            `:``}
                        `}
                    </div>
                    ${this.isMobile?f`
                        <div class="mobile-bottom-header">
                            <div class="mobile-bottom-actions">
                                <alps-toggle 
                                    full-width
                                    label=${this.i18nStore?.t(`calendar.view`)}
                                    .options=${T}
                                    .value=${this.viewMode}
                                    @change=${e=>this.setViewMode(e.detail.value)}
                                ></alps-toggle>
                            </div>
                        </div>
                    `:``}
                </div>
                ${this.openTask||O?.taskDue?f`
                    <task-panel
                        .initialDue=${O?.taskDue}
                        .initialFocus=${O?.taskDue&&O.fromSwitch?`creation`:`title`}
                        .returnFocusTo=${O?.taskDue?O.opener:void 0}
                        .task=${this.openTask}
                        ?editing=${!!O?.taskDue||this.taskPanelEditing}
                        ?back=${this.isMobile}
                        ?pending=${this.completingTask===this.openTask?.path}
                        .lists=${this.taskLists}
                        .scheduling=${this.scheduling}
                        @edit=${()=>{this.taskPanelEditing=!0}}
                        @cancel-edit=${()=>{O?.taskDue?this.closePanel():(this.taskPanelEditing=!1,this.followOpenTask())}}
                        @close=${()=>this.closePanel(`back`)}
                        @saved=${e=>{let t=e.detail.task;this.openTask={...t,color:this.taskLists.find(e=>e.path===t.calendarPath)?.color},this.taskPanelEditing=!1,O?.taskDue&&(this.panelEdit=void 0,this.addressTask=t.path,this.showItemInAddress({task:t.path})),this.fetchData()}}
                        @conflict=${()=>void this.fetchData()}
                        @toggle-complete=${e=>void this.completeTask(e.detail.task,e.detail.done)}
                        @delete=${e=>{let t=e.detail.task;this.eventToDelete={path:t.path,readOnly:t.readOnly,task:t}}}
                    >${this.creationSwitch(O)}</task-panel>
                `:O?s(O,f`
                    <calendar-event-editor
                        .event=${_e}
                        .editingSeries=${!O.occurrence&&!!O.event?.seriesMaster}
                        .editingOccurrence=${O.occurrence}
                        .editingFollowing=${O.following}
                        .initialDate=${O.slot?.date}
                        .initialHour=${O.slot?.hour}
                        .initialAllDay=${O.slot?.allDay}
                        .initialFocus=${O.fromSwitch?`creation`:`title`}
                        .returnFocusTo=${O.opener}
                        .calendars=${this.calendars}
                        .defaultEventCalendar=${D}
                        .scheduling=${this.scheduling}
                        ?back=${this.isMobile}
                        @cancel-edit=${this.leaveEventEditor}
                        @saved=${this.handleEventSaved}
                        @conflict=${()=>void this.fetchData()}
                    >${this.creationSwitch(O)}</calendar-event-editor>
                `):this.eventLink?f`
                    <event-panel
                        .event=${this.linkedEvent}
                        ?failed=${this.eventLinkFailed}
                        ?back=${this.isMobile}
                        @edit=${e=>this.openEventEditor(e.detail.event,e.detail.scope)}
                        @delete=${e=>this.askDeleteEvent(e.detail.event)}
                        @move=${e=>this.openMoveModal(e.detail.event)}
                        @close=${()=>this.closePanel(`back`)}
                        @respond-event=${e=>this.askRespondToEvent(e.detail.event,e.detail.status)}
                        @resend-invitation=${e=>this.askToResend(e.detail)}
                    ></event-panel>
                `:p}
            </div>

            ${this.eventToMove?this.renderMoveDialog(this.eventToMove):``}

            ${this.resendChoice?f`
                <ui-confirm
                    .heading=${this.i18nStore?.t(`invitations.resend`)??``}
                    .confirmText=${this.i18nStore?.t(`invitations.resend`)??``}
                    @confirm=${()=>void this.resendInvitation()}
                    @cancel=${()=>this.resendChoice=void 0}
                >${He(this.i18nStore,this.resendChoice.event.seriesMaster||this.resendChoice.event.rrule?`invitations.resendSeriesConfirm`:`invitations.resendConfirm`,{recipient:Be(this.resendChoice.recipient)})}</ui-confirm>
            `:``}

            ${o?f`
                <ui-confirm
                    .heading=${this.i18nStore?.t(o.heading)??``}
                    .message=${d?``:this.i18nStore?.t(_?`calendar.seriesCannotMove`:`calendar.chooseOccurrenceScope`)??``}
                    .confirmText=${this.i18nStore?.t(d?o.series:g?o.following:o.occurrence)??``}
                    .secondaryText=${d||_?void 0:this.i18nStore?.t(o.series)}
                    .isDanger=${u}
                    @confirm=${()=>this.chooseScope(!d,g)}
                    @secondary=${()=>this.chooseScope(!1)}
                    @cancel=${()=>this.scopeChoice=void 0}
                >
                    ${v&&o.following?f`
                        <alps-button slot="extra-action" variant="text" @click=${()=>this.chooseScope(!0,!0)}>
                            ${this.i18nStore?.t(o.following)}
                        </alps-button>
                    `:``}
                </ui-confirm>
            `:``}

            ${this.pendingTaskMove?f`
                <ui-confirm
                    class="move-notify"
                    heading=${this.i18nStore?.t(`invitations.notifyTitle`)}
                    message=${this.i18nStore?.t(`tasks.notifyChanges`)}
                    confirmText=${this.i18nStore?.t(`invitations.send`)}
                    secondaryText=${this.i18nStore?.t(`invitations.dontSend`)}
                    @confirm=${()=>void this.saveTaskMove(this.pendingTaskMove,!0)}
                    @secondary=${()=>void this.saveTaskMove(this.pendingTaskMove,!1)}
                    @cancel=${()=>this.pendingTaskMove=void 0}
                ></ui-confirm>
            `:``}

            ${this.pendingMove?.ask===`notify`?f`
                <ui-confirm
                    class="move-notify"
                    heading=${this.i18nStore?.t(`invitations.notifyTitle`)}
                    message=${this.i18nStore?.t(`invitations.notifyChanges`)}
                    confirmText=${this.i18nStore?.t(`invitations.send`)}
                    secondaryText=${this.i18nStore?.t(`invitations.dontSend`)}
                    @confirm=${()=>void this.saveMove(this.pendingMove,!0)}
                    @secondary=${()=>void this.saveMove(this.pendingMove,!1)}
                    @cancel=${()=>this.pendingMove=void 0}
                ></ui-confirm>
            `:this.pendingMove?.ask===`refused`?f`
                <ui-confirm
                    class="move-notify"
                    heading=${this.i18nStore?.t(`invitations.notifyUnavailableTitle`)}
                    message=${this.i18nStore?.t(`invitations.notifyUnavailable`)}
                    confirmText=${this.i18nStore?.t(`invitations.saveWithoutSending`)}
                    @confirm=${()=>void this.saveMove(this.pendingMove,!1)}
                    @cancel=${()=>this.pendingMove=void 0}
                ></ui-confirm>
            `:``}

            ${this.searchDateFields?f`
                <ui-prompt
                    .heading=${this.i18nStore?.t(`calendar.searchDates`)}
                    .confirmText=${this.i18nStore?.t(`calendar.applySearchDates`)}
                    .fields=${this.searchDateFields}
                    @submit=${this.applySearchDates}
                    @cancel=${()=>this.searchDateFields=void 0}
                ></ui-prompt>
            `:``}

            ${this.importTarget?f`
                <calendar-import-modal .calendar=${this.importTarget}
                    .importing=${this.showImportJob&&this.importPending}
                    .progress=${this.showImportJob?this.importJob?.progress:void 0}
                    .result=${this.showImportJob?this.importJob?.result:void 0}
                    .errorKey=${this.showImportJob?this.importJob?.errorKey??``:``}
                    @close-import=${()=>{this.importTarget=void 0}}
                    @start-import=${this.startImport}
                ></calendar-import-modal>
            `:``}

            ${this.sharingDialog?f`
                <calendar-share-dialog .calendar=${this.sharingDialog.calendar} .sharees=${this.sharingDialog.sharees}
                    @close-calendar-sharing=${()=>{this.sharingDialog=void 0}}
                ></calendar-share-dialog>
            `:``}

            ${(()=>{let e=this.storageDialogCalendarPath?this.calendars.find(e=>e.path===this.storageDialogCalendarPath):void 0;return e?f`
                    <calendar-storage-dialog
                        .i18nStore=${this.i18nStore}
                        .calendar=${e}
                        .homeQuota=${this.calendarHomeQuota}
                        .baseHash=${this.hashFor(this.viewMode,this.currentDate,this.searchQuery,this.searchScope)}
                        @close-calendar-storage=${this.closeCalendarStorage}
                    ></calendar-storage-dialog>
                `:``})()}

            ${this.promptOpen?f`
                <ui-prompt 
                    heading=${this.i18nStore?.t(le)}
                    .fields=${this.promptFields}
                    .busy=${this.promptBusy}
                    .errors=${this.promptErrors}
                    @submit=${this.handlePromptSubmit} 
                    @cancel=${this.handlePromptCancel}
                ></ui-prompt>
            `:``}

            ${this.calendarToDelete?f`
                <ui-confirm
                    heading="${this.i18nStore?.t(`calendar.deleteCalendar`)}"
                    .message=${this.i18nStore?.t(`calendar.deleteCalendarConfirm`,{name:this.calendarToDelete.name})??``}
                    confirmText="${this.i18nStore?.t(`calendar.delete`)}"
                    isDanger
                    @confirm=${this._executeDeleteCalendar}
                    @cancel=${()=>this.calendarToDelete=null}
                ></ui-confirm>
            `:``}

            ${b&&(b.task?m(b.task,this.scheduling):se||ge(b,this.scheduling))?f`
                <ui-confirm
                    class="delete-meeting"
                    heading="${this.i18nStore?.t(ae)}"
                    message="${this.i18nStore?.t(b.task?b.task.role===`organizer`?`tasks.deleteTellAssignees`:`tasks.deleteTellAssigner`:b.role===`organizer`?`invitations.deleteTellGuests`:`invitations.deleteTellOrganizer`)}"
                    confirmText="${this.i18nStore?.t(`invitations.deleteAndTell`)}"
                    secondaryText="${this.i18nStore?.t(`invitations.deleteOnly`)}"
                    isDanger
                    @confirm=${()=>this._executeDeleteEvent(!0)}
                    @secondary=${()=>this._executeDeleteEvent(!1)}
                    @cancel=${()=>this.eventToDelete=void 0}
                ></ui-confirm>
            `:b?f`
                <ui-confirm
                    heading="${this.i18nStore?.t(ae)}"
                    .message=${this.i18nStore?.t(b.task?`tasks.deleteTaskConfirm`:re?`calendar.deleteSeriesConfirm`:`calendar.deleteEventConfirm`)??``}
                    confirmText="${this.i18nStore?.t(`calendar.delete`)}"
                    isDanger
                    @confirm=${()=>this._executeDeleteEvent()}
                    @cancel=${()=>this.eventToDelete=void 0}
                ></ui-confirm>
            `:``}
        `}renderMoveDialog(e){let t=e=>this.i18nStore?.t(e)??``,n=T(e.seriesMaster??e,this.calendars),r=t(`calendar.calendar`),i=t(`calendar.chooseOccurrenceScope`),a=e.canMoveFollowing&&!!e.recurrenceId;return f`<ui-modal class="move-event-modal" heading=${t(e.seriesMaster&&!a?`calendar.moveSeries`:`calendar.moveEvent`)}
            ?dismissible=${!this.moving} @cancel=${()=>{this.eventToMove=void 0}}>
            ${a?f`
                <label for="event-move-scope">${i}</label>
                <alps-select id="event-move-scope" label=${i} .value=${this.moveScope}
                    .options=${[{value:``,label:``,disabled:!0},{value:`series`,label:t(`calendar.moveSeries`)},{value:`following`,label:t(`calendar.moveFollowing`)}]} ?disabled=${this.moving}
                    @change=${e=>{this.moveScope=e.target.value===`following`?`following`:`series`}}>
                </alps-select>
            `:``}
            <label for="event-move-calendar">${r}</label>
            <alps-select id="event-move-calendar" label=${r} .value=${this.moveCalendarPath}
                .options=${[{value:``,label:t(`calendar.chooseMoveCalendar`),disabled:!0},...n.map(e=>({value:e.path,label:e.name}))]}
                @change=${e=>{this.moveCalendarPath=e.target.value}}
                ?disabled=${this.moving}
            ></alps-select>
            ${this.moveError?f`<p role="alert">${t(this.moveError)}</p>`:``}
            <div slot="actions">
                <alps-button variant="text" ?disabled=${this.moving} @click=${()=>{this.eventToMove=void 0}}>${t(`general.cancel`)}</alps-button>
                <alps-button variant="primary" ?disabled=${this.moving||a&&!this.moveScope||!n.some(e=>e.path===this.moveCalendarPath)}
                    ?spinning=${this.moving} @click=${this.moveEvent}>${t(`calendar.move`)}</alps-button>
            </div>
        </ui-modal>`}};M([o({context:A})],$.prototype,`i18nStore`,void 0),M([o({context:Ye})],$.prototype,`settingsStore`,void 0),M([a()],$.prototype,`calendars`,void 0),M([a()],$.prototype,`calendarHomeQuota`,void 0),M([a()],$.prototype,`storageDialogCalendarPath`,void 0),M([a()],$.prototype,`savingCalendarOrder`,void 0),M([a()],$.prototype,`savingCalendarFreeBusy`,void 0),M([a()],$.prototype,`calendarOrderAnnouncement`,void 0),M([a()],$.prototype,`importTarget`,void 0),M([a()],$.prototype,`importJob`,void 0),M([a()],$.prototype,`showImportJob`,void 0),M([a()],$.prototype,`events`,void 0),M([i({context:S}),a()],$.prototype,`displayZone`,void 0),M([a()],$.prototype,`toolbarDisplayZoneOverride`,void 0),M([a()],$.prototype,`invitationCount`,void 0),M([a()],$.prototype,`pendingInvitations`,void 0),M([a()],$.prototype,`invitationsUpdating`,void 0),M([a()],$.prototype,`pushUpdatedEvents`,void 0),M([a()],$.prototype,`currentDate`,void 0),M([a()],$.prototype,`viewMode`,void 0),M([a()],$.prototype,`loading`,void 0),M([a()],$.prototype,`isSpinning`,void 0),M([a()],$.prototype,`showInitialLoader`,void 0),M([a()],$.prototype,`panelEdit`,void 0),M([a()],$.prototype,`eventToMove`,void 0),M([a()],$.prototype,`moveCalendarPath`,void 0),M([a()],$.prototype,`moveScope`,void 0),M([a()],$.prototype,`moveError`,void 0),M([a()],$.prototype,`moving`,void 0),M([a()],$.prototype,`eventLink`,void 0),M([a()],$.prototype,`linkedEvent`,void 0),M([a()],$.prototype,`eventLinkFailed`,void 0),M([a()],$.prototype,`scopeChoice`,void 0),M([a()],$.prototype,`pendingMove`,void 0),M([a()],$.prototype,`pendingTaskMove`,void 0),M([a()],$.prototype,`toolbarSubmenu`,void 0),M([a()],$.prototype,`invitationsOpen`,void 0),M([a()],$.prototype,`resendChoice`,void 0),M([a()],$.prototype,`hiddenCalendarPaths`,void 0),M([a()],$.prototype,`showTasks`,void 0),M([a()],$.prototype,`showCompletedTasks`,void 0),M([a()],$.prototype,`openTask`,void 0),M([a()],$.prototype,`taskPanelEditing`,void 0),M([a()],$.prototype,`completingTask`,void 0),M([a()],$.prototype,`taskLists`,void 0),M([a()],$.prototype,`searchQuery`,void 0),M([a()],$.prototype,`searchScope`,void 0),M([a()],$.prototype,`searchDateFields`,void 0),M([a()],$.prototype,`sidebarWidth`,void 0),M([a()],$.prototype,`sidebarCollapsed`,void 0),M([a()],$.prototype,`isMobile`,void 0),M([a()],$.prototype,`mobileSidebarOpen`,void 0),M([a()],$.prototype,`shareInvitations`,void 0),M([a()],$.prototype,`respondingToShare`,void 0),M([a()],$.prototype,`promptOpen`,void 0),M([a()],$.prototype,`promptFields`,void 0),M([a()],$.prototype,`promptBusy`,void 0),M([a()],$.prototype,`promptErrors`,void 0),M([a()],$.prototype,`promptMode`,void 0),M([a()],$.prototype,`promptTarget`,void 0),M([a()],$.prototype,`calendarToDelete`,void 0),M([a()],$.prototype,`eventToDelete`,void 0),M([a()],$.prototype,`scheduling`,void 0),M([a()],$.prototype,`activeKebabMenu`,void 0),M([a()],$.prototype,`sharingMenu`,void 0),M([a()],$.prototype,`sharingDialog`,void 0),M([a()],$.prototype,`isSidebarDragging`,void 0),M([a()],$.prototype,`notConfigured`,void 0),$=M([r(`calendar-page`)],$);export{$ as CalendarPage};