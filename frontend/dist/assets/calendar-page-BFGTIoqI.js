import{S as e,_ as t,a as n,b as r,c as i,d as a,f as o,l as s,m as c,p as l,s as u,u as d,v as f}from"./lit-C1JpwTAY.js";import{Bt as p,Ct as ee,Dt as m,Et as h,Gt as te,Ht as g,Jt as _,Kt as v,Ot as ne,St as re,Tt as ie,Ut as y,Vt as b,Wt as x,Xt as S,Yt as ae,_t as C,a as oe,at as se,b as w,bt as T,c as ce,d as le,dt as E,ft as ue,gt as D,ht as O,i as de,kt as k,l as fe,lt as pe,mt as me,ot as he,pt as A,qt as ge,u as _e,ut as ve,v as ye,vt as be,wt as xe,x as Se,xt as Ce,y as we,yt as j}from"./index-Bxt9lmLK.js";import{n as Te,t as Ee}from"./task-panel-DGlcAX5H.js";import{a as M,h as De,n as N,t as P,x as F}from"./alps-button-BupimuPW.js";import{T as Oe,b as ke,c as Ae,i as je,l as Me,n as Ne,o as Pe,p as Fe,s as Ie,w as Le,x as Re}from"./settings-store-CHUFzp1F.js";import{a as ze}from"./alps-input-D4JroRWq.js";import{c as I,l as Be,n as L,o as R}from"./fetch-utils-B24hy36E.js";import{t as Ve}from"./ui-confirm-D93mbt1F.js";import"./alps-address-input-COzmMBuy.js";import"./alps-icon-btn-KlIl7DjX.js";import"./calendar-invitations-page-DoMX_2P4.js";var He=`application/x-alps-calendar-event`,z,B,Ue=e`
    button[draggable="true"] {
        cursor: grab;
        -webkit-user-select: none;
        user-select: none;
    }
    [data-event-drop] {
        outline: 2px solid var(--accent-color, #2563eb);
        outline-offset: -2px;
    }
    @media (forced-colors: active) {
        [data-event-drop] { outline-color: Highlight; }
    }
`;function We(e){return!!e.path&&!!e.etag&&!e.etag.startsWith(`W/`)&&!e.readOnly&&!e.task&&e.role!==`attendee`&&(!e.organizer||e.role===`organizer`)}function Ge(e,t,n,r=0){!e.dataTransfer||!We(t)?e.preventDefault():(z={event:t,day:n,minuteOffset:r},e.dataTransfer.setData(He,`1`),e.dataTransfer.effectAllowed=`move`)}function Ke(e){B!==e&&(B?.removeAttribute(`data-event-drop`),B=e,B?.setAttribute(`data-event-drop`,``))}function qe(){z=void 0,Ke(void 0)}function Je(e,t){return z&&e.dataTransfer?.types.includes(He)&&(t===`day`||t===`all-day`===C(z.event))}function Ye(e,t){Je(e,t)&&(e.preventDefault(),e.dataTransfer.dropEffect=`move`,Ke(e.currentTarget))}function Xe(e){e.currentTarget===B&&(e.relatedTarget instanceof Node&&B?.contains(e.relatedTarget)||Ke(void 0))}function Ze(e,t,n,r){if(!z||!Je(e,n)||e.dataTransfer?.getData(He)!==`1`)return;e.preventDefault(),e.stopPropagation();let{event:i,day:a,minuteOffset:o}=z,s=r===void 0?void 0:Math.max(0,Math.min(1425,Math.round((r-o)/15)*15)),c=e.currentTarget;qe(),c.dispatchEvent(new CustomEvent(`reschedule-event`,{detail:{event:i,move:{date:t,minutes:s,from:a}},bubbles:!0,composed:!0}))}function Qe(e){return Date.parse(`${j(e)}T00:00:00Z`)}function $e(e){let t=e.slice(0,19);return Date.parse(`${t}Z`)}function et(e,t,n){let r=n?Qe(n):e;return r>e?{day:r,clock:0}:{day:e,clock:t}}function tt(e,t,n,r){let i=Qe(n.date);if(e.floating&&!C(e)){let r=$e(t.start),a=$e(e.start),o=$e(e.end);if(![r,a,o].every(Number.isFinite)||o<a)return;let s=Date.parse(`${t.start.slice(0,10)}T00:00:00Z`),c=et(s,r-s,n.from),l=i-c.day,u=n.minutes===void 0?0:n.minutes*6e4-c.clock;if(l===0&&u===0)return;let d=a+l+u;return d===a?void 0:{start:new Date(d).toISOString().slice(0,19),end:new Date(d+(o-a)).toISOString().slice(0,19)}}let a=new Date(t.start),o=new Date(e.start),s=new Date(e.end);if(![a,o,s].every(e=>Number.isFinite(+e))||s<o)return;let c;if(C(e))c=new Date(+o+i-et(+a,0,n.from).day);else{let e=et(Qe(r.date(a)),r.clockMilliseconds(a),n.from),t=i-e.day,s=n.minutes===void 0?0:n.minutes*6e4-e.clock;if(t===0&&s===0)return;let l=new Date(Qe(r.date(o))+t+r.clockMilliseconds(o)+s),u=new Date(`${l.toISOString().slice(0,10)}T00:00:00`);c=r.atTime(u,l.getUTCHours(),l.getUTCMinutes(),l.getUTCSeconds(),l.getUTCMilliseconds())}if(+c!=+o)return{start:c.toISOString(),end:new Date(+c+(+s-o)).toISOString()}}var nt=e`
    [data-push-updated] {
        box-shadow: inset 0 0 0 2px currentColor;
    }
    @media (forced-colors: active) {
        [data-push-updated]:not(:focus-visible) {
            outline: 2px solid Highlight;
            outline-offset: -2px;
        }
    }
`;function rt(e){return`${e.path}\0${e.recurrenceId??``}`}function it(e){return JSON.stringify([e.summary,e.start,e.end,e.allDay,e.eventState,e.status,e.location,e.description,e.conferenceLink,e.eventUrl,e.classification,e.organizer,e.attendees,e.reminders,e.otherReminders])}function at(e,t,n){let r=new Map(e.filter(e=>!e.task&&n.has(e.calendarPath)).map(e=>[rt(e),it(e)])),i=new Set;for(let e of t){if(e.task||!n.has(e.calendarPath))continue;let t=rt(e);r.get(t)!==it(e)&&i.add(t)}return i}function ot(e){let t=e.get(`eventPath`),n=e.get(`eventUID`);if(t&&n)return{path:t,uid:n,occurrence:e.get(`occurrence`)||void 0,edit:e.get(`edit`)===`1`}}function V(e,t){let[n,r]=e.split(`?`),i=new URLSearchParams(r);return i.set(`eventPath`,t.path),i.set(`eventUID`,t.uid),t.occurrence?i.set(`occurrence`,t.occurrence):i.delete(`occurrence`),t.edit?i.set(`edit`,`1`):i.delete(`edit`),`${n}?${i}`}function st(e,t=!1){return{path:e.path,uid:e.uid,occurrence:e.recurrenceId,edit:t}}var ct=0,lt=class extends t{constructor(...e){super(...e),this.options=[],this.value=``,this.label=``,this.name=`alps-toggle-${++ct}`}static{this.styles=[N,e`
    :host {
      display: inline-flex;
    }

    .group {
      display: flex;
      flex: 1;
      box-sizing: border-box;
      background-color: var(--bg-secondary, #f3f4f6);
      border-radius: 6px;
      padding: 2px;
      border: 1px solid var(--border-color, #e5e7eb);
    }

    label {
      position: relative;
      padding: 4px 16px;
      border-radius: 4px;
      cursor: pointer;
      font-family: inherit;
      font-size: 13px;
      font-weight: 500;
      line-height: normal;
      text-align: center;
      color: var(--text-secondary, #4b5563);
      transition: all 0.2s;
    }

    label:has(:checked) {
      background-color: var(--bg-primary, #ffffff);
      color: var(--text-primary, #111827);
      box-shadow: 0 1px 3px rgba(0,0,0,0.1);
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
      width: 100%;
      height: 100%;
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
  `]}render(){return r`
      <div class="group" role="radiogroup" aria-label=${this.label||f}>
        ${this.options.map(e=>r`
          <label>
            <input
              type="radio"
              name=${this.name}
              .value=${e.value}
              .checked=${n(this.value===e.value)}
              @change=${()=>this._select(e.value)}
            >${e.label}
          </label>
        `)}
      </div>
    `}_select(e){this.value!==e&&(this.value=e,this.dispatchEvent(new CustomEvent(`change`,{detail:{value:e}})))}};P([a({type:Array})],lt.prototype,`options`,void 0),P([a({type:String})],lt.prototype,`value`,void 0),P([a({type:String})],lt.prototype,`label`,void 0),lt=P([o(`alps-toggle`)],lt);var ut={DAILY:`calendar.repeatDaily`,WEEKLY:`calendar.repeatWeekly`,MONTHLY:`calendar.repeatMonthly`,YEARLY:`calendar.repeatYearly`},dt={SU:0,MO:1,TU:2,WE:3,TH:4,FR:5,SA:6};function ft(e,t,n,r){let i=C(e),a=new Intl.DateTimeFormat(r,i?{dateStyle:`medium`,timeZone:`UTC`}:{dateStyle:`medium`,timeStyle:`medium`,timeZone:n.name}),o=i?new Date(e.start):n.parseEventTime(e.start,t),s=i?new Date(e.end):n.parseEventTime(e.end,t);i&&s>o&&s.setUTCDate(s.getUTCDate()-1);let c=a.format(o),l=a.format(s);return c===l?c:`${c} – ${l}`}function pt(e,t){return!!e&&!!t&&e.frequency===t.frequency&&e.interval===t.interval&&e.count===t.count&&e.untilDate===t.untilDate&&(e.weekdays??[]).join(`,`)===(t.weekdays??[]).join(`,`)}function mt(e){return(e??[]).map(e=>`${e.amount} ${e.unit} (${e.when})`).join(`, `)}function ht(e,t){let n=(e??[]).map(e=>Ee(e,t.i18nStore));return new Intl.ListFormat(t.i18nStore?.getIntlLanguage?.(),{type:`unit`,style:`short`}).format(n)}function gt(e,t,n){let r=n.i18nStore,i=(e,t)=>r?.t(e,t)??e,a=r?.getIntlLanguage?.(),o=Object.keys(ut).find(e=>t===`FREQ=${e}`);if(e??=o&&{frequency:o,interval:1},!e)return t?void 0:i(`calendar.repeatNone`);let s=[e.interval>1?i(`calendar.repeatEvery.${e.frequency}`,{count:e.interval}):i(ut[e.frequency])];if(e.weekdays?.length&&s.push(new Intl.ListFormat(a,{type:`conjunction`}).format(e.weekdays.map(e=>i(`calendar.days.${dt[e]}`)))),e.count&&s.push(i(`calendar.repeatEndsAfter`,{count:e.count})),e.untilDate){let t=new Intl.DateTimeFormat(a,{dateStyle:`medium`,timeZone:`UTC`}).format(new Date(`${e.untilDate}T00:00:00Z`));s.push(i(`calendar.repeatEndsOn`,{date:t}))}return s.join(` · `)}function _t(e,t,n,r,i={}){let a=[],o=(e,t,n=``,r=``)=>{n!==r&&a.push({key:e,label:t,draft:n,latest:r})},s=t.role!==`attendee`&&(!t.organizer||t.role===`organizer`);if(o(`summary`,`calendar.summary`,e.summary,t.summary),Date.parse(e.start)!==Date.parse(t.start)||Date.parse(e.end)!==Date.parse(t.end)||C(e)!==C(t)){let o=e=>{let a=ft(e,!!t.floating,i.zone??b,n);return C(e)&&r?`${r} · ${a}`:a},s=o(e),c=o(t);a.push({key:`time`,label:`calendar.conflict.dateTime`,draft:s===c?`${e.start} – ${e.end}`:s,latest:s===c?`${t.start} – ${t.end}`:c})}o(`location`,`calendar.location`,e.location,t.location),e.conferenceLink!==void 0&&s&&o(`conferenceLink`,`calendar.meetingLink`,e.conferenceLink,t.conferenceLink),e.classification!==void 0&&o(`classification`,`calendar.classification`,e.classification,t.classification),e.reminders!==void 0&&mt(e.reminders)!==mt(t.reminders)&&a.push({key:`reminders`,label:`calendar.reminders.title`,draft:ht(e.reminders,i),latest:ht(t.reminders,i)}),o(`description`,`calendar.description`,e.description,t.description);let c=(e,t,n)=>{let r=gt(e,t,i),o=gt(n.repeat,n.rrule,i),s=i.i18nStore?.t(`calendar.repeatCustom`)??`calendar.repeatCustom`;a.push(r===void 0&&o===void 0?{key:`rrule`,label:`calendar.repeat`,draft:t??``,latest:n.rrule??``}:{key:`rrule`,label:`calendar.repeat`,draft:r??s,latest:o??s})};if(e.replaceRepeat?c(e.repeatDraft,void 0,t.seriesMaster??t):e.recurrenceId||(e.repeatDraft?pt(e.repeatDraft,t.repeat)||c(e.repeatDraft,void 0,t):(e.rrule??``)!==(t.rrule??``)&&c(e.rrule&&e.rrule===i.opened?.rrule?i.opened.repeat:void 0,e.rrule,t)),e.attendees&&s){let n=e=>(e??[]).map(ve).sort().join(`, `);o(`attendees`,`invitations.guests`,n(e.attendees),n(t.attendees))}return a}function vt(e,t,n){let r={etag:t,resolveFields:n,recurrenceId:e.recurrenceId,following:e.following,notify:e.notify,lang:e.lang};for(let t of n)switch(t){case`time`:Object.assign(r,{start:e.start,end:e.end,allDay:e.allDay,timeZone:e.timeZone});break;case`rrule`:Object.assign(r,{rrule:e.rrule,repeatDraft:e.repeatDraft,replaceRepeat:e.replaceRepeat});break;case`reminders`:r.reminders=e.reminders?.map(({amount:e,unit:t,when:n})=>({amount:e,unit:t,when:n}));break;case`attendees`:r.attendees=e.attendees;break;case`conferenceLink`:r.conferenceLink=e.conferenceLink;break;case`classification`:r.classification=e.classification;break;default:r[t]=e[t]}return r}function yt(e,t){let n=new Intl.DateTimeFormat(e,{hour:`numeric`,minute:`2-digit`,hourCycle:`h12`,timeZone:`UTC`}),r=t?n:new Intl.DateTimeFormat(e,{hour:`2-digit`,minute:`2-digit`,hourCycle:`h23`,timeZone:`UTC`}),i=(e,t=0)=>new Date(Date.UTC(2e3,0,1,e,t)),a=t=>t.normalize(`NFKC`).replace(/\p{Bidi_Control}/gu,``).replace(/\s+/g,` `).trim().toLocaleLowerCase(e),o=e=>a(n.formatToParts(i(e)).find(e=>e.type===`dayPeriod`)?.value??``),s=[{marker:o(1),offset:0},{marker:o(13),offset:12},...[`a.m.`,`a.m`,`am`,`a`].map(e=>({marker:e,offset:0})),...[`p.m.`,`p.m`,`pm`,`p`].map(e=>({marker:e,offset:12}))].filter(({marker:e})=>e).sort((e,t)=>t.marker.length-e.marker.length),c=new Intl.NumberFormat(e,{useGrouping:!1}),l=Array.from({length:10},(e,t)=>a(c.format(t))),u=e=>String(e).padStart(2,`0`);return{format(e){if(!e)return``;let[t,n]=e.split(`:`).map(Number);return r.format(i(t,n))},parse(e){let n=[...a(e)].map(e=>{let t=l.indexOf(e);return t<0?e:String(t)}).join(``),r;for(let e of s){if(n.startsWith(e.marker))n=n.slice(e.marker.length).trim();else if(n.endsWith(e.marker))n=n.slice(0,-e.marker.length).trim();else continue;r=e.offset;break}let i=/^(\d{1,2})[.:,](\d{2})$/.exec(n),o=/^(\d{1,2})(\d{2})?$/.exec(n),c=i??o;if(!c)return;let d=Number(c[1]),f=Number(c[2]??`0`);if(!(f>59||d>23)){if(r!==void 0){if(d<1||d>12)return;d=d%12+r}else if(t&&d>=1&&d<=12)return;return`${u(d)}:${u(f)}`}}}}var bt=typeof Intl.supportedValuesOf==`function`?Intl.supportedValuesOf(`timeZone`):[],xt=[`DAILY`,`WEEKLY`,`MONTHLY`,`YEARLY`],St=[`MO`,`TU`,`WE`,`TH`,`FR`,`SA`,`SU`],Ct=9999;function wt(e,t){return e.frequency===t?.frequency&&e.interval===t.interval&&e.count===t.count&&e.untilDate===t.untilDate&&(e.weekdays??[]).join(`,`)===(t.weekdays??[]).join(`,`)}function Tt(e){let t=new Date(e);return Number.isNaN(+t)?e:t.toISOString()}function Et(e){let t=e?.replace(/^"|"$/g,``);return!!t&&!t.startsWith(`W/`)}var H=class extends t{constructor(...e){super(...e),this.displayZone=b,this.fieldZone=b,this.hasTimedFields=!1,this.editingSeries=!1,this.editingOccurrence=!1,this.editingFollowing=!1,this.calendars=[],this.defaultEventCalendar=``,this.open=!1,this.scheduling=`email`,this.summary=``,this.location=``,this.conferenceLink=``,this.classification=``,this.calendarPath=``,this.description=``,this.startDate=``,this.startTime=``,this.endDate=``,this.endTime=``,this.timeDrafts={},this.invalidTimes={},this.isAllDay=!1,this.isSaving=!1,this.rruleFreq=``,this.originalRRule=``,this.repeatInterval=`1`,this.repeatDays=[],this.repeatEnd=`never`,this.repeatCount=`1`,this.repeatUntil=``,this.creationZone=`UTC`,this.browserZone=`UTC`,this.creationZoneOptions=[],this.reminders=[],this.remindersChanged=!1,this.attendees=[],this.resourceTypes=new Map,this.askNotify=!1,this.calendarChosen=!1,this.clock=new S(this),this.suggestGuests=async e=>(await A.directorySuggestions(e)).map(e=>({...e,description:e.userType?this.resourceLabel(e.userType):void 0})),this.selectGuest=e=>{let{address:t,userType:n}=e.detail;n&&(this.resourceTypes=new Map(this.resourceTypes).set(t.toLowerCase(),n))}}static{this.styles=[N,Ve,e`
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
            .repeat-options input[type="number"],
            .repeat-options input[type="date"],
            .zone-conversion input {
                font: inherit;
                font-size: max(1rem, 1em);
                min-block-size: 2.25rem;
                color: var(--text-primary, #111827);
                background: var(--bg-primary, #ffffff);
                border: 1px solid var(--border-color, #e5e7eb);
                border-radius: 4px;
                padding-inline: 8px;
                box-sizing: border-box;
                max-inline-size: 100%;
            }
            .repeat-options input[type="number"] {
                inline-size: 7rem;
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
            textarea {
                width: 100%;
                box-sizing: border-box;
                padding: 8px 12px;
                border: 1px solid var(--border-color, #e5e7eb);
                border-radius: 4px;
                font-family: inherit;
                font-size: 14px;
                resize: vertical;
                min-height: 80px;
                background: var(--bg-primary, #ffffff);
                color: var(--text-primary, #111827);
            }
            /* The transparent outline paints nothing here; forced colors,
               which drop the border colour and the shadow, give it a system
               colour. */
            textarea:focus {
                outline: 2px solid transparent;
                border-color: var(--accent-color, #2563eb);
                box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.2);
            }
            .event-editor::part(dialog) { block-size: 100dvh; }
            .event-editor::part(card) {
                box-sizing: border-box;
                max-inline-size: calc(100% - 32px);
                max-block-size: calc(100vh - 32px);
                max-block-size: calc(100dvh - 32px);
                overflow: auto;
                overscroll-behavior: contain;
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
            .check-availability { margin-block-start: 8px; }
            .availability-result { margin-block-start: 8px; }
            .availability-guests { padding-inline-start: 20px; }
            .availability-guests li { margin-block: 4px; }
        `]}willUpdate(e){if(this.fieldZone===this.displayZone||!this.open||e.has(`open`)||!this.event||this.event.floating||!this.startDate||!this.endDate)return;if(this.isAllDay){this.hasTimedFields||(this.fieldZone=this.displayZone);return}if(this.timeDrafts.start!==void 0||this.timeDrafts.end!==void 0)return;let t=this.formTimes();this.fieldZone=this.displayZone,this.showTimes(t),this.drawn={fields:this.timeFields(),times:t}}updated(e){if(e.has(`open`)&&this.open){this.fieldZone=this.displayZone;let e=e=>e.toString().padStart(2,`0`);this.calendarChosen=!1,this.askNotify=!1,this.notifyRefused=void 0,this.conversion=void 0,this.conflict=void 0,this.timeDrafts={},this.invalidTimes={},this.announcedTimeError=void 0,this.browserZone=Intl.DateTimeFormat().resolvedOptions().timeZone||`UTC`,this.creationZone=Ie(this.settingsStore?.getState().calendarDisplayZone)||this.browserZone,this.creationZoneOptions=[...new Set([this.creationZone,this.browserZone,`UTC`,...bt])].sort().map(e=>({value:e,label:e})),this.resetRepeat(),this.attendees=(this.event?.attendees??[]).map(ve);let t=new Map;for(let e of this.event?.attendees??[])e.userType&&t.set(e.email.toLowerCase(),e.userType);if(this.resourceTypes=t,this.conferenceLink=this.event?.conferenceLink??``,this.classification=this.event?.classification??``,this.reminders=this.event?.reminders??[],this.remindersChanged=!1,this.event){let t=this.proposedTimes??this.event;this.summary=this.event.summary||``,this.location=this.event.location||``,this.description=this.event.description||``,this.calendarPath=this.event.calendarPath||(this.calendars.length>0?this.calendars[0].path:``);let n=C(this.event);if(this.isAllDay=n,n){let n=new Date(t.start);this.startDate=`${n.getUTCFullYear()}-${e(n.getUTCMonth()+1)}-${e(n.getUTCDate())}`,this.startTime=`00:00`;let r=new Date(t.end);r.setUTCDate(r.getUTCDate()-1),this.endDate=`${r.getUTCFullYear()}-${e(r.getUTCMonth()+1)}-${e(r.getUTCDate())}`,this.endDate<this.startDate&&(this.endDate=this.startDate),this.endTime=`00:00`}else this.event.floating?(this.startDate=t.start.slice(0,10),this.startTime=t.start.slice(11,16),this.endDate=t.end.slice(0,10),this.endTime=t.end.slice(11,16)):this.showTimes(t)}else{this.summary=``,this.location=``,this.description=``,this.calendarPath=this.initialCalendarPath();let t=new Date,n=this.initialDate??this.displayZone.date(t);if(this.initialAllDay===void 0?this.initialDate&&this.initialHour===void 0&&n.getHours()===0&&n.getMinutes()===0:this.initialAllDay)this.isAllDay=!0,this.startDate=j(n),this.startTime=`00:00`,this.endDate=this.startDate,this.endTime=`00:00`;else{this.isAllDay=!1;let r=1440,i=t=>`${e(Math.floor(t/60)%24)}:${e(t%60)}`,a=this.initialDate?(this.initialHour??n.getHours())*60+(this.initialHour===void 0?n.getMinutes():0):(Math.floor(this.displayZone.minutes(t)/60)+1)*60;a>=r&&(n=x(n));let o=a%r+Ae(this.settingsStore?.getState().calendarEventDuration);this.startDate=j(n),this.startTime=i(a),this.endDate=j(o>=r?x(n):n),this.endTime=i(o)}}let n=!!this.event&&!this.isAllDay&&!this.event.floating,r=this.proposedTimes??(n?{start:Tt(this.event.start),end:Tt(this.event.end)}:void 0);this.drawn=r&&{fields:this.timeFields(),times:r},this.hasTimedFields=!this.isAllDay}else this.open&&!this.event&&(e.has(`calendars`)||e.has(`defaultEventCalendar`))&&(this.calendarChosen&&this.canSaveToCalendar||(this.calendarChosen=!1,this.calendarPath=this.initialCalendarPath()));if(this.open&&e.has(`conflict`)){let t=e.get(`conflict`);this.conflict&&(!t||!!t.latest!=!!this.conflict.latest)&&this.renderRoot.querySelector(`#event-conflict-heading`)?.focus()}this.availability&&(!this.open||this.availability.key!==JSON.stringify(this.availabilityInput()))&&(this.availabilityRead?.abort(),this.availability=void 0)}disconnectedCallback(){super.disconnectedCallback(),this.availabilityRead?.abort(),this.availability=void 0}handleCancel(){this.open=!1,this.dispatchEvent(new CustomEvent(`close`))}showTimes(e){let t=e=>e.toString().padStart(2,`0`),n=this.fieldZone,r=new Date(e.start),i=new Date(e.end);this.startDate=j(n.date(r)),this.endDate=j(n.date(i));let a=e=>{let r=n.minutes(e);return`${t(Math.floor(r/60))}:${t(r%60)}`};this.startTime=a(r),this.endTime=a(i)}timeFields(){return{...this.wallTimes(),allDay:this.isAllDay}}availabilityInput(){let e=this.attendees.map(e=>re(e)?.email.toLowerCase()).filter(e=>!!e);if(e.length===0||!this.startDate||!this.endDate)return;let t=[...new Set(e)].map(e=>({email:e}));if(this.creatingTimedEvent){let{start:e,end:n}=this.wallTimes();return e<n?{start:e,end:n,timeZone:this.creationZone,attendees:t}:void 0}let n,r;if(this.isAllDay)n=this.fieldZone.startOfDay(new Date(`${this.startDate}T00:00:00`)),r=this.fieldZone.startOfDay(x(new Date(`${this.endDate}T00:00:00`)));else{let e=this.formTimes();n=this.fieldZone.parseEventTime(e.start,this.event?.floating),r=this.fieldZone.parseEventTime(e.end,this.event?.floating)}if(n<r)return{start:n.toISOString(),end:r.toISOString(),attendees:t}}async checkAvailability(){if(this.shadowRoot?.querySelector(`alps-address-input.guests`)?.commitPending(),!this.isAllDay&&(!this.commitTime(`start`)||!this.commitTime(`end`)))return;let e=this.availabilityInput();if(!e)return;this.availabilityRead?.abort();let t=new AbortController;this.availabilityRead=t;let n=JSON.stringify(e);this.availability={key:n};try{let r=await A.checkAvailability(e,t.signal);t.signal.aborted||(this.availability={key:n,result:r})}catch{t.signal.aborted||(this.availability={key:n,result:{status:`unavailable`}})}}renderAvailability(){let e=e=>this.i18nStore?.t(`calendar.availability.${e}`)??``,t=this.availabilityInput(),n=this.availability?.key===JSON.stringify(t)?this.availability:void 0,i=n?.result,a=!!n&&!i,o=this.creatingTimedEvent?this.creationZone:this.fieldZone.name,s=new Intl.DateTimeFormat(this.i18nStore?.getIntlLanguage?.(),{dateStyle:`medium`,timeStyle:`short`,...o?{timeZone:o}:{}});return r`
            <alps-button class="check-availability" ?disabled=${!t||a}
                ?spinning=${a} @click=${this.checkAvailability}>${e(`check`)}</alps-button>
            <div class="availability-result" aria-live="polite">
                ${a?e(`loading`):``}
                ${i?.status===`ok`?r`
                    <ul class="availability-guests">
                        ${i.guests?.map(t=>r`<li>
                            <bdi>${t.email}</bdi> · ${e(t.status)}
                            ${t.busy?.length?r`<ul class="availability-guests">
                                ${t.busy.map(e=>r`<li>${s.format(new Date(e.start))} – ${s.format(new Date(e.end))}</li>`)}
                            </ul>`:``}
                        </li>`)}
                    </ul>`:i?e(i.status):``}
            </div>`}formTimes(){let{start:e,end:t}=this.wallTimes(),n=this.drawn?.fields.allDay===this.isAllDay?this.drawn:void 0;if(this.isAllDay){if(n&&n.fields.start===e&&n.fields.end===t)return{...n.times};let r=new Date(`${this.endDate}T00:00:00.000Z`);return r.setUTCDate(r.getUTCDate()+1),{start:`${this.startDate}T00:00:00.000Z`,end:r.toISOString()}}if(this.event?.floating){let n=this.proposedTimes??this.event;return{start:n.start.slice(0,16)===e?n.start:`${e}:00`,end:n.end.slice(0,16)===t?n.end:`${t}:00`}}let r=(e,t)=>{let[n,r]=(t||`00:00`).split(`:`).map(Number);return this.fieldZone.atTime(new Date(`${e}T00:00:00`),n,r).toISOString()};return{start:n&&n.fields.start===e?n.times.start:r(this.startDate,this.startTime),end:n&&n.fields.end===t?n.times.end:r(this.endDate,this.endTime)}}setStart(e){Object.assign(this,e),e.isAllDay===!1&&(this.hasTimedFields=!0),this.startDate&&this.endDate<this.startDate&&(this.endDate=this.startDate),!this.isAllDay&&this.startDate&&this.endDate===this.startDate&&this.startTime&&this.endTime&&this.endTime<this.startTime&&(this.endTime=this.startTime,(this.timeDrafts.end!==void 0||this.invalidTimes.end)&&(this.timeDrafts={...this.timeDrafts,end:void 0},this.invalidTimes={...this.invalidTimes,end:!1},this.announcedTimeError===`end`&&(this.announcedTimeError=void 0)))}get timeEntry(){return yt(this.i18nStore?.getIntlLanguage?.(),this.clock.hour12)}updateTimeDraft(e,t){this.timeDrafts={...this.timeDrafts,[e]:t},this.invalidTimes[e]&&this.timeEntry.parse(t)&&(this.invalidTimes={...this.invalidTimes,[e]:!1},this.announcedTimeError===e&&(this.announcedTimeError=void 0))}commitTime(e){let t=this.timeDrafts[e];if(t===void 0)return!0;let n=this.timeEntry.parse(t);return this.invalidTimes={...this.invalidTimes,[e]:n===void 0},n!==void 0&&(this.timeDrafts={...this.timeDrafts,[e]:void 0},e===`start`?this.setStart({startTime:n}):this.endTime=n,!0)}timeLabel(e){return this.i18nStore?.t(e===`start`?`calendar.startTime`:`calendar.endTime`)}renderTimeField(e,t,n,i=!1){let a=`event-${e}-time`,o=n.format(`13:15`);return r`
            <div class="form-group">
                <label for=${a}>${this.i18nStore?.t(`calendar.time`)}</label>
                <alps-input
                    id=${a}
                    label=${this.timeLabel(e)}
                    input-dir="ltr"
                    input-mode=${this.clock.hour12?`text`:`decimal`}
                    placeholder=${o}
                    ?disabled=${i}
                    .errorMessage=${this.invalidTimes[e]?this.i18nStore?.t(`calendar.invalidTime`,{example:o}):``}
                    .value=${this.timeDrafts[e]??n.format(t)}
                    required
                    @input=${t=>this.updateTimeDraft(e,t.target.value)}
                    @change=${()=>{this.announcedTimeError=this.commitTime(e)?void 0:e}}
                ></alps-input>
            </div>
        `}endsBeforeStart(){if(this.isAllDay)return this.endDate<this.startDate;if(this.creatingTimedEvent||this.event?.floating){let{start:e,end:t}=this.wallTimes();return t<e}let{start:e,end:t}=this.formTimes();return new Date(t).getTime()<new Date(e).getTime()}get othersMeeting(){let e=this.event;return e?.role===`attendee`||!!e?.organizer&&e.role!==`organizer`}get canChangeGuests(){return!this.othersMeeting&&(!this.editingOccurrence||!this.editingFollowing&&this.event?.role===`organizer`)}writableEventCalendars(){return k(this.calendars.filter(D))}initialCalendarPath(){let e=this.writableEventCalendars();return e.find(e=>e.path===this.defaultEventCalendar)?.path??e[0]?.path??``}get canSaveToCalendar(){let e=this.calendars.find(e=>e.path===this.calendarPath);return this.event?!this.event.readOnly&&!e?.readOnly:!!e&&!e.readOnly&&D(e)}get followingRepeatSource(){if(this.editingFollowing&&this.event?.canMoveFollowing)return this.event.seriesMaster}resetRepeat(){let e=this.followingRepeatSource??this.event,t=xt.find(t=>e?.rrule===`FREQ=${t}`);this.openedRepeat=e?.repeat??(t?{frequency:t,interval:1}:void 0);let n=this.openedRepeat;this.rruleFreq=n?.frequency??(e?.rrule?`CUSTOM`:``),this.repeatInterval=String(n?.interval??1),this.repeatDays=n?.weekdays??[],this.repeatEnd=n?.untilDate?`until`:n?.count?`count`:`never`,this.repeatCount=String(n?.count??1),this.repeatUntil=n?.untilDate??``}repeatDraft(){let e=xt.find(e=>e===this.rruleFreq);if(!e||this.editingOccurrence&&!this.followingRepeatSource)return;let t={frequency:e,interval:Number(this.repeatInterval)},n=St.filter(e=>this.repeatDays.includes(e));return e===`WEEKLY`&&n.length&&(t.weekdays=n),this.repeatEnd===`count`&&(t.count=Number(this.repeatCount)),this.repeatEnd===`until`&&(t.untilDate=this.repeatUntil),t}replacesFollowingRepeat(e=this.repeatDraft()){return!!(this.followingRepeatSource&&this.rruleFreq!==`CUSTOM`&&(e?!wt(e,this.openedRepeat):this.followingRepeatSource.rrule))}get creatingTimedEvent(){return!this.event&&!this.isAllDay}wallTimes(){return{start:`${this.startDate}T${this.startTime||`00:00`}`,end:`${this.endDate}T${this.endTime||`00:00`}`}}validRepeat(){for(let e of this.shadowRoot.querySelectorAll(`.repeat-options input`))if(!e.reportValidity())return e.focus(),!1;return!0}resourceLabel(e){return this.i18nStore?.t(e===`ROOM`?`calendar.attendeeRoom`:`calendar.attendeeResource`)??``}setGuestAddresses(e){this.attendees=e;let t=new Set(e.map(e=>re(e)?.email.toLowerCase()));this.resourceTypes=new Map([...this.resourceTypes].filter(([e])=>t.has(e)))}guestPayload(){return this.attendees.flatMap(e=>{let t=re(e);return t?[{...t,userType:this.resourceTypes.get(t.email.toLowerCase())}]:[]})}async handleSave(){if(this.conflict||this.isSaving||(this.shadowRoot?.querySelector(`alps-address-input.guests`)?.commitPending(),!this.summary.trim()||!this.startDate||!this.endDate))return;if(!this.isAllDay){let e=this.commitTime(`start`),t=this.commitTime(`end`);if(!e||!t){await this.updateComplete,this.renderRoot.querySelector(e?`#event-end-time`:`#event-start-time`)?.focus();return}}let e=this.conferenceLink.trim(),t=this.shadowRoot?.querySelector(`#event-conference-link`);if(t&&(t.setCustomValidity(e&&!T(e)?this.i18nStore.t(`calendar.invalidMeetingLink`,{http:`http://`,https:`https://`}):``),!t.reportValidity()))return;let n=this.shadowRoot?.querySelector(`calendar-reminder-editor`);if(n&&!n.reportValidity()||(!this.editingFollowing||this.replacesFollowingRepeat())&&!this.validRepeat())return;if(this.endsBeforeStart()){window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(`calendar.endBeforeStart`),type:`error`,duration:8e3}}));return}if(!this.canSaveToCalendar)return;let r=!!(this.editingFollowing?this.event?.seriesMaster?.ended:this.event?.ended)&&new Date(this.formTimes().end)<=new Date;this.event?.path&&!this.othersMeeting&&ie({...this.event,ended:r},this.scheduling)?this.askNotify=!0:await this.save()}draftInput(e){let t=!this.editingOccurrence&&this.event?.seriesDetailsOnly,n=t?this.event:void 0,r=t?void 0:this.repeatDraft(),i=this.creatingTimedEvent?this.creationZone:void 0,a=!r?.untilDate||this.isAllDay===(this.event?C(this.event):!1),o=t||!this.editingOccurrence&&(this.rruleFreq===`CUSTOM`||r&&a&&wt(r,this.openedRepeat)),s=this.replacesFollowingRepeat(r),c=(this.editingFollowing?s:!o)?r:void 0,{start:l,end:u}=n??(i?this.wallTimes():this.formTimes()),d=this.conferenceLink.trim();return{summary:this.summary,location:this.location,conferenceLink:this.othersMeeting||d===(this.event?.conferenceLink??``)?void 0:d?T(d):``,classification:this.classification===(this.event?.classification??``)?void 0:this.classification,description:this.description,start:l,end:u,timeZone:i,allDay:n?C(n):this.isAllDay,calendarPath:this.calendarPath,rrule:o?this.event?.rrule:void 0,repeatDraft:c,recurrenceId:this.editingOccurrence?this.event?.recurrenceId:void 0,following:this.editingFollowing||void 0,replaceRepeat:s||void 0,reminders:this.remindersChanged?this.reminders:void 0,etag:this.event?.etag,attendees:this.canChangeGuests&&!t?this.guestPayload():void 0,notify:e,lang:this.i18nStore?.getLanguage?.()}}saveWithoutSending(){let e=this.notifyRefused?.resolution;this.notifyRefused=void 0,this.save(!1,e&&{...e,notify:!1})}finishSave(){this.open=!1,this.dispatchEvent(new CustomEvent(`saved`))}async save(e,t){if(this.askNotify=!1,!this.canSaveToCalendar)return;this.isSaving=!0;let n=this.conflict?.draft;try{n??=this.draftInput(e);let r=t??n,i=this.event&&this.event.path?await A.updateEvent(this.event.path,r):await A.createEvent(n);te(i,e=>this.i18nStore?.t(e)),this.finishSave()}catch(e){if(this.event?.path&&n&&I(e)){this.conflict={draft:n,choices:{}},this.dispatchEvent(new CustomEvent(`conflict`));return}if(e instanceof L&&e.message===`calendar_series_notify_unavailable`){this.notifyRefused={resolution:t};return}let r=R(e),i=e instanceof he,a=e instanceof L&&e.message===`calendar_repeat_unconfirmed`,o=e instanceof L&&e.message===`calendar_split_copy_changed`,s=!!(t??n)?.repeatDraft&&e instanceof L&&e.status===400;r||i||s||a||o||console.error(`Failed to save event`,e),(r||a||o)&&(this.conflict=void 0,this.dispatchEvent(new CustomEvent(`conflict`)));let c=r?`calendar.deletedElsewhere`:i?`calendar.eventWallTimeInvalid`:a?`calendar.repeatChangeUnconfirmed`:o?`calendar.splitCopyChanged`:s?`calendar.repeatInvalid`:`calendar.saveEventFailed`;window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(c),type:`error`,duration:8e3}}))}finally{this.isSaving=!1}}openConversion(){this.conversion={timeZone:this.browserZone===`UTC`?``:this.browserZone,wallTime:this.browserZone===`UTC`?``:this.localClock(this.event.start,this.browserZone)}}localClock(e,t){return new Intl.DateTimeFormat(`en-GB`,{hour:`2-digit`,minute:`2-digit`,second:`2-digit`,hourCycle:`h23`,timeZone:t}).format(new Date(e))}async convertSeries(e){let t=this.event,n=this.conversion;if(!t?.etag||!n?.timeZone||e&&!n.preview||this.isSaving)return;this.isSaving=!0;let r={etag:t.etag,timeZone:n.timeZone,wallTime:n.wallTime,lang:this.i18nStore?.getLanguage?.()};try{if(e)(await A.convertSeriesZone(t.path,r,!0)).sendFailed&&window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(`invitations.notTold`),type:`error`,duration:8e3}})),this.open=!1,this.dispatchEvent(new CustomEvent(`saved`));else{let e=await A.convertSeriesZone(t.path,r,!1);this.conversion={timeZone:e.timeZone,wallTime:e.wallTime,preview:e}}}catch(e){let t=R(e),r=t||I(e);r&&this.dispatchEvent(new CustomEvent(`conflict`));let i=t?`calendar.deletedElsewhere`:r?`calendar.saveConflict`:e instanceof pe?`calendar.seriesZoneUnsupported`:e instanceof he?`calendar.repeatWallTimeInvalid`:`calendar.saveEventFailed`;this.conversion={...n,preview:void 0,error:this.i18nStore?.t(i)}}finally{this.isSaving=!1}}renderConversion(e){let t=e=>this.i18nStore?.t(e),n=()=>{this.isSaving||(this.conversion=void 0)},i=(e,t)=>{let n;try{n=new Intl.DateTimeFormat(this.i18nStore?.getLanguage?.(),{dateStyle:`medium`,timeStyle:`short`,timeZone:t})}catch{}return r`<ul>${e.map(e=>r`
                <li><bdi>${n?.formatRange(new Date(e.start),new Date(e.end))??`${e.start} – ${e.end}`}</bdi></li>
            `)}</ul>`};return r`
            <ui-modal .heading=${t(`calendar.convertSeriesZone`)??``} .dismissible=${!this.isSaving} @cancel=${n}>
                <div class="zone-conversion">
                    <div class="form-group">
                        <label for="series-target-zone">${t(`calendar.repeatTimeZone`)}</label>
                        <input id="series-target-zone" list="series-time-zones" dir="ltr" .value=${e.timeZone}
                            ?disabled=${this.isSaving} @input=${e=>{this.conversion={timeZone:e.target.value,wallTime:``}}}>
                        <datalist id="series-time-zones">
                            ${bt.map(e=>r`<option value=${e}></option>`)}
                        </datalist>
                    </div>
                    <div class="form-group">
                        <label for="series-wall-time">${t(`calendar.startTime`)}</label>
                        <input id="series-wall-time" type="time" step="1" .value=${e.wallTime}
                            ?disabled=${this.isSaving} @input=${t=>{this.conversion={timeZone:e.timeZone,wallTime:t.target.value}}}>
                    </div>
                    ${e.error?r`<p role="alert">${e.error}</p>`:``}
                    ${e.preview?r`
                        <h3>${t(`calendar.seriesZoneBefore`)}</h3>
                        ${i(e.preview.before,e.preview.timeZone)}
                        <h3>${t(`calendar.seriesZoneAfter`)}</h3>
                        ${i(e.preview.after,e.preview.timeZone)}
                        ${this.event?.attendees?.length&&!this.event.ended?r`<p>${t(`calendar.seriesZoneNotify`)}</p>`:``}
                    `:``}
                </div>
                <alps-button slot="actions" variant="text" @click=${n} ?disabled=${this.isSaving}>
                    ${t(`general.cancel`)}
                </alps-button>
                ${e.preview?r`
                    <alps-button slot="actions" variant="primary" @click=${()=>this.convertSeries(!0)}
                        ?disabled=${this.isSaving} ?spinning=${this.isSaving}>${t(`calendar.confirmSeriesZone`)}</alps-button>
                `:r`
                    <alps-button slot="actions" variant="primary" @click=${()=>this.convertSeries(!1)}
                        ?disabled=${this.isSaving||!e.timeZone} ?spinning=${this.isSaving}>${t(`calendar.previewSeriesZone`)}</alps-button>
                `}
            </ui-modal>
        `}renderRepeatOptions(){return!this.rruleFreq||this.rruleFreq===`CUSTOM`?``:r`
            <div class="repeat-options">
                <div class="form-group">
                    <label for="event-repeat-interval">${this.i18nStore?.t(`calendar.repeatInterval`)}</label>
                    <input id="event-repeat-interval" name="repeatInterval" type="number" min="1" max=${Ct}
                        required .value=${this.repeatInterval}
                        @input=${e=>this.repeatInterval=e.target.value}>
                </div>
                ${this.rruleFreq===`WEEKLY`?r`
                    <fieldset class="form-group">
                        <legend>${this.i18nStore?.t(`calendar.repeatOn`)}</legend>
                        <div class="repeat-days">
                            ${St.map((e,t)=>r`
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
                    ${[[`never`,`calendar.repeatForever`],[`count`,`calendar.repeatAfter`],[`until`,`calendar.repeatUntil`]].map(([e,t])=>r`
                        <div class="repeat-choice">
                            <input id="event-repeat-end-${e}" name="repeatEnd" value=${e} type="radio"
                                .checked=${this.repeatEnd===e} @change=${()=>this.repeatEnd=e}>
                            <label for="event-repeat-end-${e}">${this.i18nStore?.t(t)}</label>
                        </div>
                    `)}
                    ${this.repeatEnd===`count`?r`
                        <label for="event-repeat-count">${this.i18nStore?.t(`calendar.repeatCount`)}</label>
                        <input id="event-repeat-count" name="repeatCount" type="number" min="1" max=${Ct}
                            required .value=${this.repeatCount}
                            @input=${e=>this.repeatCount=e.target.value}>
                    `:this.repeatEnd===`until`?r`
                        <label for="event-repeat-until">${this.i18nStore?.t(`calendar.repeatLastDate`)}</label>
                        <input id="event-repeat-until" name="repeatUntil" type="date" required
                            min=${this.isAllDay?this.startDate:``} .value=${this.repeatUntil}
                            @input=${e=>this.repeatUntil=e.target.value}>
                    `:``}
                </fieldset>
                ${!this.isAllDay&&!this.creatingTimedEvent&&!this.event?.floating&&(this.rruleFreq===`WEEKLY`||this.repeatEnd===`until`)?r`
                    <p class="repeat-zone">${Le(this.i18nStore,`calendar.repeatZone`,{zone:r`<bdi>${(this.followingRepeatSource??this.event)?.repeatZone||`UTC`}</bdi>`})}</p>
                `:``}
            </div>
        `}async reviewLatest(){let e=this.event,t=this.conflict;if(!e?.path||!t||t.loading)return;let n={...t,loading:!0,error:void 0};this.conflict=n;try{let r=await A.fetchEvent(e.path,t.draft.recurrenceId);if(!this.open||this.conflict!==n)return;this.conflict=r.uid===e.uid&&r.recurrenceId===t.draft.recurrenceId?{draft:t.draft,latest:r,choices:{}}:{draft:t.draft,choices:{},error:`calendar.deletedElsewhere`}}catch(e){if(!this.open||this.conflict!==n)return;this.conflict={...t,loading:!1,error:R(e)?`calendar.deletedElsewhere`:`calendar.conflict.reviewFailed`}}}differences(e){return e.latest?_t(e.draft,e.latest,this.i18nStore?.getIntlLanguage?.(),this.i18nStore?.t(`calendar.allDay`),{zone:this.fieldZone,i18nStore:this.i18nStore,opened:this.event}):[]}async saveResolution(){let e=this.conflict,t=e?.latest;if(!e||!t||this.isSaving)return;let n=this.differences(e);if(n.some(({key:t})=>!e.choices[t]))return;let r=n.filter(({key:t})=>e.choices[t]===`draft`).map(({key:e})=>e);r.length===0?this.finishSave():!t.readOnly&&Et(t.etag)&&await this.save(void 0,vt(e.draft,t.etag,r))}renderConflict(e){let t=e=>this.i18nStore?.t(e)??e,n=this.differences(e),i=!e.latest?.readOnly&&Et(e.latest?.etag);return r`<section class="conflict-review" aria-labelledby="event-conflict-heading">
            <h3 id="event-conflict-heading" tabindex="-1">${t(`calendar.conflict.title`)}</h3>
            ${e.latest?r`
                ${n.map(n=>r`<div class="conflict-field">
                    <label for=${`event-resolution-${n.key}`}>${t(n.label)}</label>
                    <dl>
                        <dt>${t(`calendar.conflict.draft`)}</dt><dd dir="auto">${n.draft||t(`calendar.conflict.empty`)}</dd>
                        <dt>${t(`calendar.conflict.latest`)}</dt><dd dir="auto">${n.latest||t(`calendar.conflict.empty`)}</dd>
                    </dl>
                    <alps-select id=${`event-resolution-${n.key}`} data-conflict-field=${n.key}
                        label=${t(n.label)} .value=${e.choices[n.key]??``} ?disabled=${this.isSaving}
                        .options=${[{value:``,label:t(`calendar.conflict.choose`),disabled:!0},{value:`draft`,label:t(`calendar.conflict.keepDraft`),disabled:!i},{value:`latest`,label:t(`calendar.conflict.keepLatest`)}]}
                        @change=${t=>{let r=t.target.value;this.conflict={...e,choices:{...e.choices,[n.key]:r}}}}
                    ></alps-select>
                </div>`)}
                ${n.length?``:r`<p>${t(`calendar.conflict.same`)}</p>`}
                ${i?``:r`<p>${t(e.latest.readOnly?`calendar.readOnly`:`calendar.conflict.needsVersion`)}</p>`}
            `:r`
                <p role="alert">${t(e.error??`calendar.saveConflict`)}</p>
                <div class="buttons">
                    <alps-button class="review-latest" @click=${this.reviewLatest} ?disabled=${e.loading??!1}
                        ?spinning=${e.loading??!1}>${t(`calendar.conflict.reviewLatest`)}</alps-button>
                </div>
            `}
        </section>`}render(){if(!this.open)return r``;if(this.conversion)return this.renderConversion(this.conversion);let e=!this.editingOccurrence&&!!this.event?.seriesDetailsOnly,t=this.editingFollowing?`calendar.editFollowing`:this.editingOccurrence?`calendar.editOccurrence`:this.editingSeries?`calendar.editSeries`:this.event?`calendar.editEvent`:`calendar.newEvent`,n=this.event?this.calendars:this.writableEventCalendars(),i=this.timeEntry,a=this.announcedTimeError&&this.i18nStore?.t(`calendar.invalidTime`,{example:i.format(`13:15`)}),o=new Map(this.event?.attendees?.map(e=>[e.email.toLowerCase(),this.i18nStore?.t(`invitations.statuses.${_(e.status)}`)??``]));for(let[e,t]of this.resourceTypes){let n=this.resourceLabel(t),r=o.get(e);o.set(e,r?`${n} · ${r}`:n)}let s=Array.from(se,([e,t])=>({value:e,label:this.i18nStore?.t(t)??t})),c=this.event?.classification;return c&&!se.has(c)&&s.push({value:c,label:c}),r`
            <ui-modal class="event-editor"
                heading="${this.i18nStore?.t(t)}"
                width="450px"
                ?dismissible=${!this.isSaving}
                @cancel=${this.handleCancel}
            >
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

                ${n.length>1?r`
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

                ${this.othersMeeting?r`
                    <div class="form-group organized-by">
                        ${Le(this.i18nStore,`invitations.organizedBy`,{name:this.event?.organizer?ke(this.event.organizer.name,this.event.organizer.email):``})}
                    </div>
                `:this.canChangeGuests?r`
                    <div class="form-group">
                        <label for="event-guests">${this.i18nStore?.t(`invitations.guests`)}</label>
                        <alps-address-input
                            id="event-guests"
                            class="guests"
                            contact-groups
                            .extraSuggestions=${this.suggestGuests}
                            label=${this.i18nStore?.t(`invitations.guests`)}
                            .addresses=${this.attendees}
                            .addressNotes=${o}
                            ?disabled=${e}
                            @addresses-changed=${e=>this.setGuestAddresses(e.detail.addresses)}
                            @suggestion-selected=${this.selectGuest}
                        ></alps-address-input>
                        ${e?``:this.renderAvailability()}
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
                    ${this.isAllDay?``:this.renderTimeField(`start`,this.startTime,i,e)}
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
                    ${this.isAllDay?``:this.renderTimeField(`end`,this.endTime,i,e)}
                </div>
                <div role="status" class="time-announcement">
                    ${!this.isAllDay&&this.announcedTimeError&&a?r`<span>${this.timeLabel(this.announcedTimeError)}</span> ${a}`:``}
                </div>

                ${this.event&&!this.isAllDay&&!this.event.floating?r`
                    <!-- The zone the times are in, as a new event names its own; said again when it changes. -->
                    <p class="times-zone" aria-live="polite">${Le(this.i18nStore,`calendar.timesZone`,{zone:r`<bdi>${this.fieldZone.name||this.browserZone}</bdi>`})}</p>
                `:``}

                ${this.creatingTimedEvent?r`
                    <div class="form-group">
                        <label for="event-time-zone">${this.i18nStore?.t(`calendar.eventTimeZone`)}</label>
                        <alps-select id="event-time-zone" label=${this.i18nStore?.t(`calendar.eventTimeZone`)??``}
                            .value=${this.creationZone}
                            .options=${this.creationZoneOptions}
                            @change=${e=>this.creationZone=e.target.value}></alps-select>
                    </div>
                `:``}

                <div class="form-group" style="display: flex; align-items: center; gap: 8px;">
                    <input type="checkbox" id="allday-checkbox" .checked=${this.isAllDay}
                        ?disabled=${e||this.editingFollowing||this.editingOccurrence&&this.event?.role===`organizer`}
                        @change=${e=>this.setStart({isAllDay:e.target.checked})}>
                    <label for="allday-checkbox" style="margin-bottom: 0; cursor: pointer;">${this.i18nStore?.t(`calendar.allDay`)}</label>
                </div>

                ${!this.editingOccurrence||this.followingRepeatSource?r`<div class="form-group">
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
                ${!e&&this.event?.utcRepeat&&this.event.etag&&this.canSaveToCalendar&&!this.othersMeeting?r`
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

                ${this.othersMeeting?``:r`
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
                    <textarea dir="auto" 
                        id="event-description"
                        .value=${this.description} 
                        @input=${e=>this.description=e.target.value}
                        placeholder=${this.i18nStore?.t(`calendar.addDescription`)}
                    ></textarea>
                </div>

                <div class="form-group">
                    <label for="event-classification">${this.i18nStore?.t(`calendar.classification`)}</label>
                    <alps-select
                        id="event-classification"
                        label=${this.i18nStore?.t(`calendar.classification`)}
                        .value=${this.classification}
                        .options=${s}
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

                <div slot="actions">
                    <alps-button variant="text" @click=${this.handleCancel} ?disabled=${this.isSaving}>
                        ${this.i18nStore?.t(`general.cancel`)}
                    </alps-button>
                    ${this.conflict?r`
                        <alps-button variant="text" @click=${()=>{this.conflict=void 0}} ?disabled=${this.isSaving}>
                            ${this.i18nStore?.t(`calendar.conflict.back`)}
                        </alps-button>
                        ${this.conflict.latest?r`<alps-button class="conflict-save" variant="primary" @click=${this.saveResolution}
                            ?disabled=${this.isSaving||this.differences(this.conflict).some(({key:e})=>!this.conflict?.choices[e])}
                            ?spinning=${this.isSaving}>${this.i18nStore?.t(`calendar.conflict.save`)}</alps-button>`:``}
                    `:r`<alps-button variant="primary" @click=${this.handleSave} ?disabled=${this.isSaving||!this.summary||!this.canSaveToCalendar} ?spinning=${this.isSaving}>
                        ${this.i18nStore?.t(`general.save`)}
                    </alps-button>`}
                </div>
            </ui-modal>

            ${this.askNotify?r`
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

            ${this.notifyRefused?r`
                <ui-confirm
                    heading=${this.i18nStore?.t(`invitations.notifyUnavailableTitle`)}
                    message=${this.i18nStore?.t(`invitations.notifyUnavailable`)}
                    confirmText=${this.i18nStore?.t(`invitations.saveWithoutSending`)}
                    @confirm=${this.saveWithoutSending}
                    @cancel=${()=>{this.notifyRefused=void 0}}
                ></ui-confirm>
            `:``}
        `}};P([l({context:g,subscribe:!0}),d()],H.prototype,`displayZone`,void 0),P([l({context:M})],H.prototype,`i18nStore`,void 0),P([l({context:Fe})],H.prototype,`settingsStore`,void 0),P([a({type:Object})],H.prototype,`event`,void 0),P([a({attribute:!1})],H.prototype,`proposedTimes`,void 0),P([a({type:Boolean})],H.prototype,`editingSeries`,void 0),P([a({type:Boolean})],H.prototype,`editingOccurrence`,void 0),P([a({type:Boolean})],H.prototype,`editingFollowing`,void 0),P([a({type:Object})],H.prototype,`initialDate`,void 0),P([a({attribute:!1})],H.prototype,`initialHour`,void 0),P([a({type:Boolean})],H.prototype,`initialAllDay`,void 0),P([a({type:Array})],H.prototype,`calendars`,void 0),P([a({type:String})],H.prototype,`defaultEventCalendar`,void 0),P([a({type:Boolean})],H.prototype,`open`,void 0),P([a({type:String})],H.prototype,`scheduling`,void 0),P([d()],H.prototype,`summary`,void 0),P([d()],H.prototype,`location`,void 0),P([d()],H.prototype,`conferenceLink`,void 0),P([d()],H.prototype,`classification`,void 0),P([d()],H.prototype,`calendarPath`,void 0),P([d()],H.prototype,`description`,void 0),P([d()],H.prototype,`startDate`,void 0),P([d()],H.prototype,`startTime`,void 0),P([d()],H.prototype,`endDate`,void 0),P([d()],H.prototype,`endTime`,void 0),P([d()],H.prototype,`timeDrafts`,void 0),P([d()],H.prototype,`invalidTimes`,void 0),P([d()],H.prototype,`announcedTimeError`,void 0),P([d()],H.prototype,`isAllDay`,void 0),P([d()],H.prototype,`isSaving`,void 0),P([d()],H.prototype,`rruleFreq`,void 0),P([d()],H.prototype,`originalRRule`,void 0),P([d()],H.prototype,`repeatInterval`,void 0),P([d()],H.prototype,`repeatDays`,void 0),P([d()],H.prototype,`repeatEnd`,void 0),P([d()],H.prototype,`repeatCount`,void 0),P([d()],H.prototype,`repeatUntil`,void 0),P([d()],H.prototype,`creationZone`,void 0),P([d()],H.prototype,`conversion`,void 0),P([d()],H.prototype,`reminders`,void 0),P([d()],H.prototype,`attendees`,void 0),P([d()],H.prototype,`resourceTypes`,void 0),P([d()],H.prototype,`askNotify`,void 0),P([d()],H.prototype,`notifyRefused`,void 0),P([d()],H.prototype,`conflict`,void 0),P([d()],H.prototype,`availability`,void 0),H=P([o(`calendar-event-modal`)],H);function Dt(e){if(e&&!e.task){if(e.eventState===`cancelled`)return{glyph:`×`,label:`invitations.kinds.cancelled`};if(e.eventState===`tentative`||e.role===`attendee`&&e.status===`tentative`)return{glyph:`≈`,label:`invitations.statuses.tentative`};if(e.role===`attendee`&&(!e.status||e.status===`needs-action`))return{glyph:`?`,label:`invitations.statuses.needsAction`}}}var Ot=class extends t{constructor(...e){super(...e),this.showLabel=!1}static{this.styles=e`
        .badge {
            display: inline-flex;
            align-items: center;
            gap: .35em;
            margin-inline-end: .3em;
            white-space: nowrap;
        }

        .glyph {
            display: inline-grid;
            place-items: center;
            inline-size: 1em;
            block-size: 1em;
            border: 1px solid currentColor;
            border-radius: 50%;
            font-weight: 600;
            line-height: 1;
        }
    `}render(){let e=Dt(this.event);if(!e)return f;let t=this.i18nStore?.t(e.label);return r`
            <span class="badge" role="img" aria-label=${t??``} title=${t??``}>
                <span class="glyph" aria-hidden="true">${e.glyph}</span>
                ${this.showLabel?r`<span>${t}</span>`:f}
            </span>
        `}};P([a({attribute:!1})],Ot.prototype,`event`,void 0),P([a({attribute:!1})],Ot.prototype,`i18nStore`,void 0),P([a({type:Boolean,attribute:`show-label`})],Ot.prototype,`showLabel`,void 0),Ot=P([o(`calendar-event-state`)],Ot);function kt(e){switch(e){case`1.0`:return`invitations.schedulePending`;case`1.1`:return`invitations.scheduleSent`;case`1.2`:return`invitations.scheduleDelivered`}if(e.startsWith(`2.`))return`invitations.scheduleProcessed`;if(/^[345]\./.test(e))return`invitations.scheduleError`}var U=class extends t{constructor(...e){super(...e),this.clock=new S(this),this.displayZone=b,this.showActions=!0}static{this.styles=e`
        :host {
            display: block;
            padding: 12px;
            min-width: 280px;
            max-width: 320px;
            white-space: normal;
            cursor: default;
            box-sizing: border-box;
            background: var(--bg-primary, #ffffff);
            border-radius: 8px;
        }

        .header {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            padding: 4px 4px 12px 4px;
        }

        .title-container {
            display: flex;
            gap: 12px;
            align-items: flex-start;
        }

        /* The event's calendar, by its colour. Drawn by its background
           alone, which forced colors repaint as the page: kept. */
        .color-dot {
            width: 12px;
            height: 12px;
            border-radius: 50%;
            margin-top: 5px;
            flex-shrink: 0;
            forced-color-adjust: none;
        }

        .title {
            margin: 0;
            font-size: 16px;
            font-weight: 600;
            color: var(--text-primary, #111827);
            word-break: break-word;
            line-height: 1.4;
        }

        .edit-btn {
            color: var(--text-secondary, #6b7280);
            margin-inline-start: 12px;
            flex-shrink: 0;
        }

        .card {
            background: var(--bg-secondary, #f3f4f6);
            border-radius: 8px;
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
            display: block;
            border: 0;
            border-radius: 2px;
            padding: 2px 0;
            background: transparent;
            color: var(--accent-color, #005a9e);
            font: inherit;
            text-align: start;
            text-decoration: underline;
            cursor: pointer;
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
    `}formatEventDate(e){let t=e.start,n=C(e),r;return r=n?new Date(t.split(`T`)[0]+`T00:00:00`):this.displayZone.date(this.displayZone.parseEventTime(t,e.floating)),`${this.i18nStore?.t(`calendar.days.${r.getDay()}`)}, ${this.i18nStore?.t(`calendar.monthsShort.${r.getMonth()}`)} ${r.getDate()}, ${r.getFullYear()}`}formatEventTimeRange(e){let t=this.displayZone.parseEventTime(e.start,e.floating),n=this.displayZone.parseEventTime(e.end,e.floating);if(C(e))return this.i18nStore?.t(`calendar.allDay`);let r={hour:`2-digit`,minute:`2-digit`,hour12:this.clock.hour12,timeZone:this.displayZone.name},i=this.displayZone.date(n);return this.displayZone.date(t).toDateString()===i.toDateString()?`${t.toLocaleTimeString(void 0,r)} - ${n.toLocaleTimeString(void 0,r)}`:`${t.toLocaleTimeString(void 0,r)} - ${this.i18nStore?.t(`calendar.monthsShort.${i.getMonth()}`)} ${i.getDate()} ${n.toLocaleTimeString(void 0,r)}`}handleEdit(e){e.stopPropagation();let t=this.closest(`alps-popup`);t&&t.close(),setTimeout(()=>{this.dispatchEvent(new CustomEvent(`edit-event`,{detail:{event:this.event},bubbles:!0,composed:!0}))},10)}handleDelete(e){e.stopPropagation();let t=this.closest(`alps-popup`);t&&t.close(),setTimeout(()=>{this.dispatchEvent(new CustomEvent(`delete-event`,{detail:{event:this.event},bubbles:!0,composed:!0}))},10)}handleMove(e){e.stopPropagation(),this.closest(`alps-popup`)?.close(),this.dispatchEvent(new CustomEvent(`move-event`,{detail:{event:this.event},bubbles:!0,composed:!0}))}handleRespond(e,t){e.stopPropagation();let n=this.closest(`alps-popup`);n&&n.close(),setTimeout(()=>{this.dispatchEvent(new CustomEvent(`respond-event`,{detail:{event:this.event,status:t},bubbles:!0,composed:!0}))},10)}handleResend(e,t){e.stopPropagation(),this.dispatchEvent(new CustomEvent(`resend-invitation`,{detail:{event:this.event,recipient:t},bubbles:!0,composed:!0})),this.closest(`alps-popup`)?.close()}answerable(e){return this.showActions&&!e.readOnly&&!e.ended&&new Date(e.end)>new Date}renderMeeting(e){if(!e.organizer&&!e.attendees?.length)return``;let t=e=>this.i18nStore?.t(e),n=e=>ke(e.name,e.email),i=(n,i)=>r`
            <alps-button
                class="answer-${n}"
                variant=${e.status===n?`primary`:`normal`}
                aria-pressed=${e.status===n?`true`:`false`}
                @click=${e=>this.handleRespond(e,n)}
            >${t(i)}</alps-button>
        `;return r`
            <div class="card meeting">
                ${e.organizer?r`
                    <div class="card-label">${t(`invitations.organizer`)}</div>
                    <div class="description-text">${n(e.organizer)}</div>
                `:``}
                ${e.attendees?.length?r`
                    <div class="card-label">${t(`invitations.guests`)}</div>
                    <ul class="people">
                        ${e.attendees.map(i=>r`<li>
                            <div class="person">
                                <span>${n(i)}</span>
                                ${i.schedulingStatuses?.length?r`<div class="scheduling-status">
                                    <span>${t(`invitations.schedulingStatus`)}</span>
                                    ${i.schedulingStatuses.map(e=>{let n=kt(e);return n?r`<span>${t(n)} <bdi>(${e})</bdi></span>`:r`<bdi>${e}</bdi>`})}
                                </div>`:``}
                                ${i.canResend&&e.role===`organizer`&&this.answerable(e)?r`
                                    <button type="button" class="guest-resend"
                                        aria-label=${this.i18nStore?.t(`invitations.resendTo`,{recipient:Oe(i.email)})}
                                        @click=${e=>this.handleResend(e,i.email)}>
                                        ${t(`invitations.resend`)}
                                    </button>
                                `:``}
                            </div>
                            <span class="status">${t(`invitations.statuses.${_(i.status)}`)}</span>
                        </li>`)}
                    </ul>
                `:``}
                ${e.role===`attendee`?r`
                    <div class="card-label">${t(`invitations.yourAnswer`)}</div>
                    ${this.answerable(e)?r`
                        <div class="answers">
                            ${i(`accepted`,`invitations.accept`)}
                            ${i(`tentative`,`invitations.maybe`)}
                            ${i(`declined`,`invitations.decline`)}
                        </div>
                    `:r`<div class="description-text answer-status">${t(`invitations.statuses.${_(e.status)}`)}</div>`}
                `:``}
            </div>
        `}render(){if(!this.event)return r``;let e=this.event,t=e.seriesMaster&&!e.canEditOccurrence&&!e.canEditFollowing,n=e.role===`organizer`?!!e.canCancelFollowing:!!(e.canEditOccurrence||e.canEditFollowing),i=e.seriesMaster&&!e.canEditOccurrence&&!e.canCancelOccurrence&&!n,a=T(e.conferenceLink),o=T(e.eventUrl),s=se.get(e.classification??``);return r`
            <div class="header">
                <div class="title-container">
                    <div class="color-dot" style="background-color: ${e.color||`var(--accent-color, #2563eb)`}"></div>
                    <h3 class="title"><bdi>${e.summary||this.i18nStore?.t(`calendar.noTitle`)}</bdi></h3>
                </div>
                ${!this.showActions||e.readOnly?``:r`<div style="display: flex; gap: 4px;">
                    <alps-icon-btn class="edit-btn" icon="pen" title=${this.i18nStore?.t(t?`calendar.editSeries`:`calendar.editEvent`)} @click=${this.handleEdit}></alps-icon-btn>
                    ${e.canMove?r`<alps-icon-btn icon="folder" title=${this.i18nStore?.t(e.seriesMaster&&!e.canMoveFollowing?`calendar.moveSeries`:`calendar.moveEvent`)} @click=${this.handleMove}></alps-icon-btn>`:``}
                    <alps-icon-btn class="delete-btn" icon="trash" title=${this.i18nStore?.t(i?`calendar.deleteSeries`:`calendar.deleteEvent`)} @click=${this.handleDelete} style="color: var(--error, #ef4444);"></alps-icon-btn>
                </div>`}
            </div>

            <div class="card">
                <calendar-event-state .event=${e} .i18nStore=${this.i18nStore} show-label></calendar-event-state>
                <div class="date-primary">${this.formatEventDate(e)}</div>
                <div class="date-secondary">${this.formatEventTimeRange(e)}</div>
            </div>

            ${a||o?r`
                <div class="card event-links">
                    ${a?r`<a class="conference-link" href=${a} target="_blank" rel="noopener noreferrer">${this.i18nStore?.t(`calendar.joinMeeting`)}</a>`:``}
                    ${o&&o!==a?r`<a class="event-link" href=${o} target="_blank" rel="noopener noreferrer">${this.i18nStore?.t(`calendar.eventLink`)}</a>`:``}
                </div>
            `:``}

            ${this.renderMeeting(e)}

            ${e.location?r`
            <div class="card">
                <div class="card-label">${this.i18nStore?.t(`calendar.location`)}</div>
                <div class="description-text" dir="auto">${e.location}</div>
            </div>`:``}

            ${e.description?r`
            <div class="card">
                <div class="card-label">${this.i18nStore?.t(`calendar.notes`)}</div>
                <div class="description-text" dir="auto">${e.description}</div>
            </div>`:``}

            ${e.classification?r`
                <div class="card classification">
                    <div class="card-label">${this.i18nStore?.t(`calendar.classification`)}</div>
                    <div class="description-text"><bdi>${s?this.i18nStore?.t(s):e.classification}</bdi></div>
                </div>
            `:``}

            ${this.showActions&&e.path&&e.uid?r`
                <div class="card event-links">
                    <a href=${V(ce()??`#/calendar`,st(e))}
                        @click=${e=>this.followEventLink(e)}
                    >${this.i18nStore?.t(`calendar.openEventLink`)}</a>
                </div>
            `:``}
        `}followEventLink(e){e.stopPropagation(),e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||this.closest(`alps-popup`)?.close()}};P([l({context:g,subscribe:!0}),d()],U.prototype,`displayZone`,void 0),P([l({context:M})],U.prototype,`i18nStore`,void 0),P([a({type:Object})],U.prototype,`event`,void 0),P([a({type:Boolean})],U.prototype,`showActions`,void 0),U=P([o(`calendar-event-preview`)],U);var At={accepted:`invitations.statuses.accepted`,declined:`invitations.statuses.declined`,pending:`invitations.statuses.needsAction`,invalid:`calendar.sharing.invalid`},W=class extends t{constructor(...e){super(...e),this.sharees=[],this.busy=!1,this.errorKey=``,this.confirmed=!1}static{this.styles=[N,Ve,e`
        form {
            display: grid;
            gap: 8px;
        }

        input, select {
            padding: 6px 8px;
            min-inline-size: 0;
            font: inherit;
            color: var(--text-primary, #111827);
            background: var(--bg-primary, #fff);
            border: 1px solid var(--border-color, #e5e7eb);
            border-radius: 6px;
        }

        form button {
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
    `]}t(e,t){return this.i18nStore?.t(e,t)??``}nameOf(e){return e.name||e.href.replace(/^mailto:/i,``)}close(){this.busy||this.dispatchEvent(new CustomEvent(`close-calendar-sharing`,{bubbles:!0,composed:!0}))}async change(e){if(this.busy)return!1;this.busy=!0,this.errorKey=``,this.confirmed=!1;try{let t=await A.changeCalendarSharing(this.calendar.path,e);return this.sharees=t.sharees,this.confirmed=!0,!0}catch(e){let t=e instanceof L?e.status:0;return this.errorKey=t===400?`folderShare.errorInvalidAddress`:t===403?`calendar.sharing.refused`:t===502?`calendar.sharing.unconfirmed`:`folderShare.errorGeneric`,!1}finally{this.busy=!1}}async grant(e){e.preventDefault();let t=e.currentTarget,n=new FormData(t),r=String(n.get(`email`)??``).trim(),i=String(n.get(`access`)??``);await this.change({email:r,access:i})&&t.reset()}revoke(){let e=this.revoking;this.revoking=void 0,e&&this.change({href:e.href,access:`no-access`})}accessOptions(e=`read`){return r`
            <option value="read" ?selected=${e===`read`}>${this.t(`folderShare.levelRead`)}</option>
            <option value="read-write" ?selected=${e===`read-write`}>${this.t(`calendar.sharing.readWrite`)}</option>
        `}render(){return r`
            <ui-modal
                heading=${this.t(`folderShare.title`,{folder:this.calendar.name})}
                width="520px"
                ?dismissible=${!this.busy}
                @cancel=${this.close}
            >
                <form @submit=${this.grant} aria-busy=${this.busy}>
                    <label for="calendar-share-email">${this.t(`folderShare.address`)}</label>
                    <input type="email" name="email" id="calendar-share-email" required ?disabled=${this.busy}>
                    <label for="calendar-share-access">${this.t(`folderShare.level`)}</label>
                    <select name="access" id="calendar-share-access" ?disabled=${this.busy}>${this.accessOptions()}</select>
                    <button type="submit" class="btn-confirm" ?disabled=${this.busy}>${this.t(`folderShare.grant`)}</button>
                </form>
                <div class="access">
                    <h4 id="calendar-share-heading">${this.t(`folderShare.currentAccess`)}</h4>
                    ${this.sharees.length?r`
                        <ul role="list" aria-labelledby="calendar-share-heading">
                            ${this.sharees.map(e=>r`
                                <li>
                                    <div class="sharee">
                                        <bdi>${this.nameOf(e)}</bdi>
                                        ${e.status?r`<div class="share-state">${this.t(At[e.status])}</div>`:f}
                                    </div>
                                    <select aria-label=${this.t(`folderShare.levelFor`,{who:this.nameOf(e)})}
                                        .value=${n(e.access)} ?disabled=${this.busy}
                                        @change=${t=>void this.change({href:e.href,access:t.currentTarget.value})}>
                                        ${this.accessOptions(e.access)}
                                    </select>
                                    <button class="btn-cancel" type="button" ?disabled=${this.busy}
                                        aria-label=${this.t(`folderShare.revokeFor`,{who:this.nameOf(e)})}
                                        @click=${()=>{this.revoking=e}}>${this.t(`folderShare.revoke`)}</button>
                                </li>
                            `)}
                        </ul>
                    `:r`<p>${this.t(`folderShare.noneYet`)}</p>`}
                </div>
                <p class="status" role="status">${this.confirmed?this.t(`calendar.sharing.updated`):f}</p>
                <p class="error" role="alert">${this.errorKey?this.t(this.errorKey):f}</p>
                <button class="btn-cancel" type="button" slot="actions" ?disabled=${this.busy}
                    @click=${this.close}>${this.t(`folderShare.done`)}</button>
            </ui-modal>
            ${this.revoking?r`
                <ui-confirm
                    heading=${this.t(`folderShare.revokeTitle`)}
                    message=${this.t(`folderShare.revokeMessage`,{who:this.nameOf(this.revoking),folder:this.calendar.name})}
                    confirmText=${this.t(`folderShare.revoke`)}
                    ?isDanger=${!0}
                    @cancel=${()=>{this.revoking=void 0}}
                    @confirm=${this.revoke}
                ></ui-confirm>
            `:f}
        `}};P([l({context:M})],W.prototype,`i18nStore`,void 0),P([a({attribute:!1})],W.prototype,`calendar`,void 0),P([a({attribute:!1})],W.prototype,`sharees`,void 0),P([d()],W.prototype,`busy`,void 0),P([d()],W.prototype,`errorKey`,void 0),P([d()],W.prototype,`confirmed`,void 0),P([d()],W.prototype,`revoking`,void 0),W=P([o(`calendar-share-dialog`)],W);var G=class extends t{constructor(...e){super(...e),this.baseHash=`#/calendar`,this.failed=!1,this.closing=!1,this.handleEventLinkClick=e=>{e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||this.close()}}static{this.styles=[N,e`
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
    `]}t(e){return this.i18nStore?.t(e)??``}disconnectedCallback(){this.read?.abort(),this.read=void 0,super.disconnectedCallback()}async firstUpdated(){let e=this.renderRoot.querySelector(`ui-modal`),t=this.renderRoot.querySelector(`alps-button[slot="actions"]`);await Promise.all([e?.updateComplete,t?.updateComplete]),this.isConnected&&!this.closing&&t?.shadowRoot?.querySelector(`button`)?.focus()}willUpdate(){this.calendar?.path&&this.calendar.path!==this.loadedPath&&this.loadItems()}async loadItems(){if(this.read?.abort(),this.loadedPath=this.calendar.path,this.items=void 0,this.failed=!1,!D(this.calendar)){this.read=void 0;return}let e=new AbortController;this.read=e;try{let t=await A.fetchStorageItems(e.signal,this.calendar.path);e.signal.aborted||(this.items=t)}catch{e.signal.aborted||(this.failed=!0)}finally{this.read===e&&(this.read=void 0)}}close(){this.closing||(this.closing=!0,this.renderRoot.querySelector(`ui-modal`)?.close(),this.dispatchEvent(new CustomEvent(`close-calendar-storage`,{bubbles:!0,composed:!0})))}renderScope(e,t){return r`
            <li>
                <div class="storage-scope-name"><bdi>${e}</bdi></div>
                <dl>
                    ${t.usedBytes===void 0?f:r`
                        <div>
                            <dt>${this.t(`calendar.storage.used`)}</dt>
                            <dd><bdi>${De(t.usedBytes,this.i18nStore)}</bdi></dd>
                        </div>
                    `}
                    ${t.availableBytes===void 0?f:r`
                        <div>
                            <dt>${this.t(`calendar.storage.available`)}</dt>
                            <dd><bdi>${De(t.availableBytes,this.i18nStore)}</bdi></dd>
                        </div>
                    `}
                </dl>
            </li>
        `}render(){let e=this.calendar;if(!e)return f;let t=!e.delegated&&this.homeQuota!==void 0,n=!!(e.quota||t),i=this.items,a=this.failed?`failed`:i?i.partial?`partial`:i.items.length?void 0:`unavailable`:`loading`;return r`
            <ui-modal
                heading=${this.t(`calendar.storage.title`)}
                width="480px"
                dismissible
                @cancel=${this.close}
            >
                <div class="storage-content">
                    ${e.quota?f:r`<p class="calendar-name"><bdi>${e.name}</bdi></p>`}
                    ${n?r`
                        <ul class="storage-scopes" role="list">
                            ${e.quota?this.renderScope(e.name,e.quota):f}
                            ${t?this.renderScope(this.t(`calendar.storage.home`),this.homeQuota):f}
                        </ul>
                    `:f}
                    ${D(e)?r`
                        <div class="storage-section">
                            <h4 class="storage-heading">${this.t(`calendar.storage.largest`)}</h4>
                            <div class="status" role="status">${a?r`<p>${this.t(`calendar.storage.${a}`)}</p>`:f}</div>
                            ${i?.items.length?r`
                                <ol class="storage-items" role="list">
                                    ${i.items.map(e=>r`
                                        <li>
                                            <a href=${V(this.baseHash,{path:e.path,uid:e.uid,edit:!1})}
                                                @click=${this.handleEventLinkClick}>
                                                <bdi>${e.summary||this.t(`tasks.untitled`)}</bdi>
                                            </a>
                                            <span class="storage-size"><bdi>${De(e.bytes,this.i18nStore)}</bdi></span>
                                        </li>
                                    `)}
                                </ol>
                            `:f}
                        </div>
                    `:f}
                </div>
                <alps-button slot="actions" variant="normal"
                    @click=${this.close}>${this.t(`general.close`)}</alps-button>
            </ui-modal>
        `}};P([l({context:M,subscribe:!0}),a({attribute:!1})],G.prototype,`i18nStore`,void 0),P([a({attribute:!1})],G.prototype,`calendar`,void 0),P([a({attribute:!1})],G.prototype,`homeQuota`,void 0),P([a({type:String})],G.prototype,`baseHash`,void 0),P([d()],G.prototype,`items`,void 0),P([d()],G.prototype,`failed`,void 0),G=P([o(`calendar-storage-dialog`)],G);function jt(e,t){return t?r`${e?.t(`calendar.import.processing`)} <bdi>${t.processed} / ${t.total}</bdi>`:e?.t(`calendar.import.preparing`)}function Mt(e,t){return r`
        ${e?.t(`calendar.import.count`,{count:t.imported})}
        · ${e?.t(`calendar.import.skippedLabel`)} <bdi>${t.skipped}</bdi>
        · ${e?.t(`calendar.import.failedLabel`)} <bdi>${t.failed}</bdi>
    `}var K=class extends t{constructor(...e){super(...e),this.importing=!1,this.errorKey=``}static{this.styles=[N,Ve,e`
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
    `]}chooseFile(e){this.file=e.currentTarget.files?.[0]}close(){this.dispatchEvent(new CustomEvent(`close-import`,{bubbles:!0,composed:!0}))}submit(e){if(e.preventDefault(),!this.file||this.importing)return;let t=this.file;this.file=void 0,this.dispatchEvent(new CustomEvent(`start-import`,{detail:t,bubbles:!0,composed:!0}))}updated(e){e.has(`importing`)&&this.importing&&this.shadowRoot?.querySelector(`.close-import`)?.focus()}render(){let e=e=>this.i18nStore?.t(e);return r`
            <ui-modal heading=${e(`calendar.import.title`)??``} width="460px" @cancel=${this.close}>
                <p class="destination">
                    ${Le(this.i18nStore,`calendar.import.destination`,{calendar:r`<bdi>${this.calendar.name}</bdi>`})}
                </p>
                <div role="status">${this.result?Mt(this.i18nStore,this.result):f}</div>
                ${this.importing?r`
                    <progress aria-label=${e(`calendar.import.progressTitle`)??``}
                        max=${i(this.progress?.total||void 0)}
                        value=${i(this.progress?.processed)}></progress>
                    <p>${jt(this.i18nStore,this.progress)}</p>
                `:this.result?r`
                    ${this.result.issues.length?r`
                        <ul class="issues">
                            ${this.result.issues.map(t=>r`
                                <li><bdi>${t.title||e(`tasks.untitled`)}</bdi> · ${e(`calendar.import.${t.reason}`)}</li>
                            `)}
                        </ul>
                    `:f}
                `:r`
                    ${this.errorKey&&this.progress?Mt(this.i18nStore,this.progress):f}
                    <form id="calendar-import-form" @submit=${this.submit}>
                        <label for="calendar-import-file">${e(`calendar.import.file`)}</label>
                        <input id="calendar-import-file" type="file" accept=".ics,text/calendar" required @change=${this.chooseFile}>
                        <p class="error" role="alert">${this.errorKey?e(this.errorKey):f}</p>
                    </form>
                `}
                <div slot="actions" class="actions">
                    ${this.importing||this.result?r`
                        <button type="button" class="btn-confirm close-import" @click=${this.close}>${e(`general.close`)}</button>
                    `:r`
                        <button type="button" class="btn-cancel" @click=${this.close}>${e(`general.cancel`)}</button>
                        <button type="submit" form="calendar-import-form" class="btn-confirm"
                            ?disabled=${!this.file}>${e(`calendar.import.submit`)}</button>
                    `}
                </div>
            </ui-modal>
        `}};P([l({context:M})],K.prototype,`i18nStore`,void 0),P([a({attribute:!1})],K.prototype,`calendar`,void 0),P([a({type:Boolean})],K.prototype,`importing`,void 0),P([a({attribute:!1})],K.prototype,`progress`,void 0),P([a({attribute:!1})],K.prototype,`result`,void 0),P([a({attribute:!1})],K.prototype,`errorKey`,void 0),P([d()],K.prototype,`file`,void 0),K=P([o(`calendar-import-modal`)],K);var Nt=8,Pt=e=>e.toLocaleLowerCase().replace(/_/g,` `),q=class extends t{constructor(...e){super(...e),this.value=``,this.choices=[],this.label=``,this.description=``,this.empty=``,this.open=!1,this.search=``,this.active=0,this.found=[],this.handleOpen=async()=>{this.open=!0,this.search=``,this.active=Math.max(0,this.choices.findIndex(e=>e.value===this.value)),this.reveal=`center`,await this.updateComplete,await this.popup?.updateComplete,this.input?.focus()},this.handleClose=()=>{this.open=!1},this.handleSearch=e=>{this.search=e.target.value,this.active=0,this.reveal=`nearest`},this.handleKeydown=e=>{if(ze(e))return;let t=this.found.length-1,n;switch(e.key){case`ArrowDown`:n=this.active+1;break;case`ArrowUp`:n=this.active-1;break;case`PageDown`:n=this.active+Nt;break;case`PageUp`:n=this.active-Nt;break;case`Enter`:{e.preventDefault();let t=this.found[this.active];t&&this.choose(t);return}default:return}e.preventDefault(),t<0||(this.active=Math.max(0,Math.min(t,n)),this.reveal=`nearest`)}}static{this.styles=[N,e`
        :host {
            display: inline-block;
            flex: none;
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

        input {
            inline-size: 100%;
            block-size: 36px;
            padding-block: 0;
            padding-inline: 36px 12px;
            background: var(--alps-input-bg, var(--bg-primary, #ffffff));
            border: 1px solid var(--border-color, #e5e7eb);
            border-radius: var(--input-radius, 6px);
            color: var(--text-primary, #111827);
            font-family: var(--font-base, 'Inter', sans-serif);
            font-size: var(--input-font-size, 14px);
            box-sizing: border-box;
            outline: none;
        }

        /* The transparent outline paints nothing here; forced colors, which
           drop the border colour and the shadow, give it a system colour. */
        input:focus {
            border-color: var(--accent-color, #005A9E);
            box-shadow: 0 0 0 2px rgba(0, 90, 158, 0.2);
            outline: 2px solid transparent;
        }

        input::placeholder {
            color: var(--text-muted, #9ca3af);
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
            border-radius: 6px;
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
    `]}willUpdate(e){if(!e.has(`open`)&&!e.has(`search`)&&!e.has(`choices`))return;if(!this.open){this.found=[];return}let t=Pt(this.search.trim());this.found=t?this.choices.filter(e=>Pt(`${e.label}\n${e.detail??``}\n${e.value}`).includes(t)):this.choices,this.active=Math.min(this.active,Math.max(0,this.found.length-1))}updated(){if(!this.reveal)return;let e=this.reveal;this.reveal=void 0,this.renderRoot.querySelector(`.zone.active`)?.scrollIntoView({block:e})}choose(e){this.popup?.close(),this.dispatchEvent(new CustomEvent(`zone-change`,{detail:{zone:e.value},bubbles:!0,composed:!0}))}render(){return r`
            <alps-popup align="end" position="bottom"
                style="--popup-width: min(18rem, calc(100vw - 24px)); --popup-max-width: calc(100vw - 24px);"
                @popup-open=${this.handleOpen} @popup-close=${this.handleClose}>
                <alps-icon-btn slot="trigger" icon="clock" title=${this.description}
                    aria-haspopup="dialog"></alps-icon-btn>
                ${this.open?this.renderPicker():f}
            </alps-popup>
        `}renderPicker(){let e=this.choices.find(e=>e.value===this.value);return r`
            <div class="picker" role="dialog" aria-label=${this.label}>
                <label class="title" for="zone-search">${this.label}</label>
                <div class="search">
                    ${F(`magnifyingGlass`)}
                    <input id="zone-search" type="text" role="combobox" autocomplete="off" spellcheck="false"
                        aria-expanded="true" aria-controls="zones" aria-autocomplete="list"
                        aria-activedescendant=${this.found.length?`zone-${this.active}`:f}
                        placeholder=${e?.label??this.value}
                        .value=${this.search}
                        @input=${this.handleSearch}
                        @keydown=${this.handleKeydown}>
                </div>
                <hr class="divider">
                <div class="zones" id="zones" role="listbox" aria-label=${this.label} ?hidden=${!this.found.length}>
                    ${this.found.map((e,t)=>r`
                        <div class="zone ${t===this.active?`active`:``}" id="zone-${t}"
                            role="option" aria-selected=${String(e.value===this.value)}
                            @pointerdown=${e=>e.preventDefault()}
                            @click=${()=>this.choose(e)}>
                            <span class="check" aria-hidden="true">${F(`check`)}</span>
                            <span class="text">
                                <span class="name"><bdi>${e.label}</bdi></span>
                                ${e.detail?r`<span class="detail"><bdi>${e.detail}</bdi></span>`:f}
                            </span>
                        </div>
                    `)}
                </div>
                ${this.found.length?f:r`<div class="empty">${this.empty}</div>`}
            </div>
        `}};P([a()],q.prototype,`value`,void 0),P([a({attribute:!1})],q.prototype,`choices`,void 0),P([a()],q.prototype,`label`,void 0),P([a()],q.prototype,`description`,void 0),P([a()],q.prototype,`empty`,void 0),P([d()],q.prototype,`open`,void 0),P([d()],q.prototype,`search`,void 0),P([d()],q.prototype,`active`,void 0),P([s(`alps-popup`)],q.prototype,`popup`,void 0),P([s(`input`)],q.prototype,`input`,void 0),q=P([o(`calendar-zone-picker`)],q);var J=class extends t{constructor(...e){super(...e),this.displayZone=b,this.events=[],this.showTitle=!1,this.weekStart=1,this.focusDay=null,this.dayHadFocus=!1}getFirstDayOfWeek(){return this.weekStart??1}static{this.styles=e`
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

        .mini-grid {
            display: grid;
            grid-template-columns: repeat(7, 1fr);
            grid-auto-rows: 1fr;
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
            border-radius: 4px;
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

        .mini-day:hover {
            background-color: var(--bg-tertiary, #f3f4f6);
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
            border-radius: 50%;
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
    `}getMonthGrid(){let e=this.getFirstDayOfWeek(),t=(new Date(this.year,this.month,1).getDay()-e+7)%7,n=1-t,r=new Date(this.year,this.month+1,0).getDate(),i=Math.ceil((r+t)/7)*7,a=[];for(let e=0;e<i;e++)a.push(new Date(this.year,this.month,n+e));return a}hasEventsForDate(e){return this.events?.some(ue(e,x(e),this.displayZone))??!1}handleDateClick(e){this.focusDay=e,this.dispatchEvent(new CustomEvent(`date-selected`,{detail:{date:e},bubbles:!0,composed:!0}))}tabStop(e){if((t=>!!t&&e.some(e=>e.getTime()===t.getTime()))(this.focusDay))return this.focusDay;let t=this.displayZone.date(new Date);t.setHours(0,0,0,0);for(let e of[this.currentDate,t])if(e&&e.getFullYear()===this.year&&e.getMonth()===this.month)return new Date(this.year,this.month,e.getDate());return new Date(this.year,this.month,1)}handleDayKeyDown(e,t,n){if(e.key===`Enter`||e.key===` `){if(e.preventDefault(),e.key===` `&&e.repeat)return;this.handleDateClick(t);return}let r=getComputedStyle(this).direction===`rtl`?`ArrowLeft`:`ArrowRight`,i=r===`ArrowLeft`?`ArrowRight`:`ArrowLeft`,a=e.key===i?-1:e.key===r?1:e.key===`ArrowUp`?-7:e.key===`ArrowDown`?7:0;if(!a)return;e.preventDefault();let o=new Date(t.getFullYear(),t.getMonth(),t.getDate()+a);n.some(e=>e.getTime()===o.getTime())&&(this.focusDay=o,this.updateComplete.then(()=>this.renderRoot.querySelector(`.mini-day[tabindex="0"]`)?.focus()))}willUpdate(e){let t=e.get(`currentDate`);(e.has(`year`)||e.has(`month`)||e.has(`currentDate`)&&t?.getTime()!==this.currentDate?.getTime())&&(this.focusDay=null),this.dayHadFocus=!!this.renderRoot?.activeElement?.classList.contains(`mini-day`)}updated(e){this.dayHadFocus&&(e.has(`year`)||e.has(`month`))&&this.renderRoot.querySelector(`.mini-day[tabindex="0"]`)?.focus()}render(){let e=this.getMonthGrid(),t=this.getFirstDayOfWeek(),n=Array.from({length:7},(e,n)=>{let r=(t+n)%7;return this.i18nStore?.t(`calendar.daysNarrow.${r}`)}),i=this.displayZone.date(new Date);i.setHours(0,0,0,0);let a=this.tabStop(e).getTime(),o=new Intl.DateTimeFormat(this.i18nStore?.getIntlLanguage?.(),{dateStyle:`full`}),s=this.i18nStore?.t(`calendar.months.${this.month}`);return r`
            ${this.showTitle?r`<div class="year-month-title">${s}</div>`:``}
            <div class="mini-grid">
                ${n.map(e=>r`<div class="mini-day-name">${e}</div>`)}
                ${e.map(t=>{let n=t.getMonth()!==this.month,s=t.getTime()===i.getTime(),c=this.hasEventsForDate(t),l=t.getDay()===0||t.getDay()===6;return r`
                        <div 
                            class="mini-day ${s?`today`:``} ${c?`has-event`:``} ${l?`weekend`:``}"
                            style="${n?`opacity: 0.3`:``}"
                            role="button"
                            tabindex=${t.getTime()===a?`0`:`-1`}
                            aria-label=${o.format(t)}
                            aria-current=${s?`date`:f}
                            @click=${()=>this.handleDateClick(t)}
                            @keydown=${n=>this.handleDayKeyDown(n,t,e)}
                        >
                            <span class="day-num">${t.getDate()}</span>
                        </div>
                    `})}
            </div>
        `}};P([l({context:g,subscribe:!0}),d()],J.prototype,`displayZone`,void 0),P([l({context:M})],J.prototype,`i18nStore`,void 0),P([a({type:Number})],J.prototype,`year`,void 0),P([a({type:Number})],J.prototype,`month`,void 0),P([a({type:Array})],J.prototype,`events`,void 0),P([a({type:Boolean})],J.prototype,`showTitle`,void 0),P([a({type:Number})],J.prototype,`weekStart`,void 0),P([a({type:Object})],J.prototype,`currentDate`,void 0),P([d()],J.prototype,`focusDay`,void 0),J=P([o(`calendar-mini-month`)],J);var Ft=class extends t{constructor(...e){super(...e),this.value=0}static{this.styles=e`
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
    `}render(){let e=new Intl.NumberFormat(this.i18nStore?.getLanguage?.()).format(this.value),t=this.i18nStore?.t(`calendar.weekNumber`,{number:e});return r`
            <span class="week-number-label">${t}</span>
            <bdi class="week-number-value" aria-hidden="true" title=${t??``}>${e}</bdi>
        `}};P([a({attribute:!1})],Ft.prototype,`i18nStore`,void 0),P([a({type:Number})],Ft.prototype,`value`,void 0),Ft=P([o(`calendar-week-number`)],Ft);function It(e,t,n,r){let i=r.parseEventTime(e.start,e.floating),a=r.parseEventTime(e.end,e.floating),o=i<t?t:i,s=a>n?n:a,c=1152,l=e=>r.minutes(e)/60*48,u=i<=t?0:l(o),d=a>=n?c:l(s),f=d<=u&&s>o?(s.getTime()-o.getTime())/36e5*48:d-u;return{event:e,start:i,end:a,top:u,height:Math.min(Math.max(f,20),c-u)}}function Lt(e,t,n,r){let i=[],a,o=e.map(e=>It(e,t,n,r)).sort((e,t)=>e.top-t.top||t.height-e.height);for(let e of o){(!a||e.top>=a.bottom)&&(a={bottom:0,columnEnds:[],events:[]},i.push(a));let t=a.columnEnds.findIndex(t=>t<=e.top),n=t===-1?a.columnEnds.length:t,r=e.top+e.height;a.columnEnds[n]=r,a.bottom=Math.max(a.bottom,r),a.events.push({...e,column:n})}return i.flatMap(({columnEnds:e,events:t})=>t.map(t=>({...t,columns:e.length})))}var Y=class extends t{constructor(...e){super(...e),this.clock=new S(this),this.displayZone=b,this.days=[],this.events=[],this.createAllowed=!0,this.scrolled=!1,this.now=new Date}connectedCallback(){super.connectedCallback(),this.now=new Date,this.nowTimer=window.setInterval(()=>{this.now=new Date},6e4)}disconnectedCallback(){super.disconnectedCallback(),this.nowTimer!==void 0&&(clearInterval(this.nowTimer),this.nowTimer=void 0)}static{this.styles=[N,Ue,e`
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
            box-shadow: rgba(95, 95, 95, 0.1) 0 4px 4px -2px;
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
            border-radius: 50%;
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

        .time-label {
            position: absolute;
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

        alps-popup.time-event-popup {
            position: absolute;
            inset-inline-start: var(--event-start);
            inline-size: var(--event-width);
            padding-inline: min(2px, calc(var(--event-width) / 4));
            box-sizing: border-box;
            display: block;
            z-index: 5;
        }
        alps-popup.time-event-popup::part(trigger) {
            block-size: 100%;
        }
        .task-chip {
            display: block;
            width: 100%;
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
            background-color: rgba(37, 99, 235, 0.9);
            color: #ffffff;
            border-radius: 4px;
            padding: 4px 6px;
            font-size: 11px;
            overflow: hidden;
            box-shadow: 0 1px 3px rgba(0,0,0,0.1);
            cursor: pointer;
            box-sizing: border-box;
        }
        .time-event:hover {
            background-color: var(--accent-fill, #2563eb);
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

        .event-chip {
            inline-size: 100%;
            background-color: #f59e0b;
            color: #ffffff;
            font-size: 11px;
            padding: 2px 6px;
            border-radius: 4px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            cursor: pointer;
            box-shadow: 0 1px 2px rgba(0,0,0,0.1);
            opacity: 0.9;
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
            border: 1px solid;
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
            border-radius: 50%;
            background-color: var(--error, #ef4444);
        }
    `,nt]}getEventsForDate(e,t){let n=ue(e,x(e),this.displayZone);return this.events?.filter(e=>C(e)===t&&n(e))??[]}pointerMinutes(e){let t=e.currentTarget.getBoundingClientRect();return(e.clientY-t.top)*60/48}handleColumnClick(e,t){let n=e.currentTarget.getBoundingClientRect(),r=e.clientY-n.top;this.createTimedEvent(t,Math.floor(r/48))}createTimedEvent(e,t){this.dispatchEvent(new CustomEvent(`create-event`,{detail:{date:e,hour:Math.max(0,Math.min(23,t)),allDay:!1},bubbles:!0,composed:!0}))}handleAllDayCellClick(e){let t=new Date(e);t.setHours(0,0,0,0),this.dispatchEvent(new CustomEvent(`create-event`,{detail:{date:t,allDay:!0},bubbles:!0,composed:!0}))}handleSlotKey(e,t,n){if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;let r=getComputedStyle(this).direction===`rtl`?-1:1;switch(e.key){case`ArrowLeft`:t-=r;break;case`ArrowRight`:t+=r;break;case`ArrowUp`:n--;break;case`ArrowDown`:n++;break;default:return}let i=this.renderRoot.querySelector(`button[data-slot="${t}-${n}"]`);if(!i||i.getClientRects().length===0)return;e.preventDefault(),this.keyboardSlot={day:t,hour:n},i.focus({preventScroll:!0}),i.scrollIntoView({block:`nearest`,inline:`nearest`});let a=this.renderRoot.querySelector(`.time-grid-scroll`),o=this.renderRoot.querySelector(`.header-wrapper`).getBoundingClientRect().bottom-i.getBoundingClientRect().top;o>0&&(a.scrollTop-=o)}handleScroll(e){let t=e.target;this.scrolled=t.scrollTop>0}updated(e){if(!e.has(`days`)||!this.days.length)return;let t=e.get(`days`);if(t?.length===this.days.length&&this.days.every((e,n)=>e.toDateString()===t[n].toDateString()))return;let n=this.renderRoot.querySelector(`.time-grid-scroll`),r=this.renderRoot.querySelector(`.now-line`);n&&(n.scrollTop=r?Math.max(0,r.offsetTop-96):0)}render(){let e=Array.from({length:24},(e,t)=>t),t=this.i18nStore?.getIntlLanguage?.(),n=new Intl.DateTimeFormat(t,{dateStyle:`full`}),i={hour:`2-digit`,minute:`2-digit`,hour12:this.clock.hour12},a=new Intl.DateTimeFormat(t,{...i,timeZone:this.displayZone.name}),o=new Intl.DateTimeFormat(t,{...i,timeZone:`UTC`}),s=this.days.map(e=>n.format(e)),c=e.map(e=>o.format(new Date(Date.UTC(2e3,0,1,e)))),l=this.displayZone.date(new Date(this.now));l.setHours(0,0,0,0);let u=this.days.findIndex(e=>e.toDateString()===l.toDateString()),d=this.keyboardSlot??{day:Math.max(u,0),hour:u===-1?0:Math.floor(this.displayZone.minutes(this.now)/60)},p={day:Math.min(d.day,Math.max(this.days.length-1,0)),hour:d.hour};return r`
            <div class="time-grid-container">
                <div class="time-grid-scroll" @scroll=${this.handleScroll}>
                    <div class="header-wrapper ${this.scrolled?`scrolled`:``}">
                        <div class="time-grid-header">
                            <div class="time-axis-spacer">
                                ${this.weekNumber===void 0?f:r`
                                    <calendar-week-number .value=${this.weekNumber} .i18nStore=${this.i18nStore}></calendar-week-number>
                                `}
                            </div>
                            <div class="time-grid-days">
                                ${this.days.map(e=>{let t=e.getFullYear()===l.getFullYear()&&e.getMonth()===l.getMonth()&&e.getDate()===l.getDate();return r`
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
                                ${this.days.map((e,t)=>{let n=this.getEventsForDate(e,!0);return r`
                                        <div class="all-day-cell"
                                            @click=${this.createAllowed?()=>this.handleAllDayCellClick(e):f}
                                            @dragover=${e=>Ye(e,`all-day`)}
                                            @dragleave=${Xe}
                                            @drop=${t=>Ze(t,e,`all-day`)}
                                            style=${this.createAllowed?`cursor: pointer;`:f}>
                                            ${this.createAllowed?r`
                                                <button type="button" class="all-day-create"
                                                    aria-label=${this.i18nStore?.t(`calendar.addEventOn`,{date:s[t]})}
                                                    @click=${t=>{t.stopPropagation(),this.handleAllDayCellClick(e)}}></button>
                                            `:f}
                                            ${n.map(t=>{let n=r`
                                                    <button type="button" slot=${t.task?f:`trigger`}
                                                        @click=${t.task?()=>Ce(this,t.task):f}
                                                        class="event-chip ${t.task?`task`:``} ${t.status===`declined`?`declined`:``}"
                                                        draggable=${We(t)?`true`:`false`}
                                                        @dragstart=${n=>Ge(n,t,e)} @dragend=${qe}
                                                        ?data-push-updated=${t.pushUpdated}
                                                        style=${t.task?`border-color: ${t.color}`:t.color?`background-color: ${t.color}; color: ${h(t.color)}`:``}
                                                        title="${t.summary||this.i18nStore?.t(`calendar.noTitle`)}">
                                                        ${t.task?F(`checkCircle`):r`
                                                            <calendar-event-state .event=${t} .i18nStore=${this.i18nStore}></calendar-event-state>
                                                        `}<bdi>${t.summary||this.i18nStore?.t(`calendar.noTitle`)}</bdi>
                                                    </button>`;return t.task?r`
                                                    <div class="task-chip" @click=${e=>e.stopPropagation()}>${n}</div>
                                                `:r`
                                                    <alps-popup align="start" position="bottom" style="width: 100%; display: block;" @click=${e=>e.stopPropagation()}>
                                                        ${n}
                                                        <calendar-event-preview .event=${t}></calendar-event-preview>
                                                    </alps-popup>
                                                `})}
                                        </div>
                                    `})}
                            </div>
                        </div>
                    </div>

                    <div class="time-grid-body">
                        <div class="time-axis">
                            ${e.map(e=>r`
                                <div class="time-label" style="top: ${e*48}px">${c[e]}</div>
                            `)}
                        </div>
                        <div class="time-grid-columns">
                            ${this.createAllowed?r`<div class="time-slot-grid" role="grid" aria-label=${this.i18nStore?.t(`calendar.addEvent`)}>
                                ${e.map(e=>r`
                                    <div class="time-slot-row" role="row">
                                        ${this.days.map((t,n)=>r`
                                            <div role="gridcell">
                                                <button type="button" class="time-slot-button"
                                                    data-slot="${n}-${e}"
                                                    tabindex=${n===p.day&&e===p.hour?0:-1}
                                                    aria-label=${this.i18nStore?.t(`calendar.addEventAt`,{date:s[n],time:c[e]})}
                                                    @keydown=${t=>this.handleSlotKey(t,n,e)}
                                                    @click=${()=>this.createTimedEvent(t,e)}></button>
                                            </div>
                                        `)}
                                    </div>
                                `)}
                            </div>`:f}
                            ${this.days.map(e=>{let t=this.getEventsForDate(e,!1),n=this.displayZone.startOfDay(e),i=this.displayZone.startOfDay(x(e)),o=e.toDateString()===l.toDateString();return r`
                                    <div class="time-column"
                                        @click=${this.createAllowed?t=>this.handleColumnClick(t,e):f}
                                        @dragover=${e=>Ye(e,`timed`)}
                                        @dragleave=${Xe}
                                        @drop=${t=>Ze(t,e,`timed`,this.pointerMinutes(t))}
                                        style=${this.createAllowed?`cursor: pointer;`:f}>
                                        ${o?r`
                                            <div class="now-line" style="top: ${this.displayZone.minutes(this.now)/60*48}px"></div>
                                        `:``}
                                        ${Lt(t,n,i,this.displayZone).map(({event:t,start:n,end:i,top:o,height:s,column:c,columns:l})=>r`
                                                <alps-popup 
                                                    class="time-event-popup"
                                                    align="start" position="bottom" 
                                                    style="top: ${o}px; height: ${s}px; --event-start: ${c*100/l}%; --event-width: ${100/l}%;"
                                                    @click=${e=>e.stopPropagation()}>
                                                    <button type="button" slot="trigger"
                                                        class="time-event ${t.status===`declined`?`declined`:``}"
                                                        draggable=${We(t)?`true`:`false`}
                                                        @dragstart=${n=>Ge(n,t,e,this.pointerMinutes(n))}
                                                        @dragend=${qe}
                                                        ?data-push-updated=${t.pushUpdated}
                                                        style="${t.color?`background-color: ${t.color}; border-color: ${t.color}; color: ${h(t.color)};`:``}"
                                                        title="${t.summary||this.i18nStore?.t(`calendar.noTitle`)}">
                                                        <span class="time-event-title">
                                                            <calendar-event-state .event=${t} .i18nStore=${this.i18nStore}></calendar-event-state>
                                                            <bdi>${t.summary||this.i18nStore?.t(`calendar.noTitle`)}</bdi>
                                                        </span>
                                                        <bdi class="time-event-hours">${i>=n?a.formatRange(n,i):a.format(n)}</bdi>
                                                    </button>
                                                    <calendar-event-preview .event=${t}></calendar-event-preview>
                                                </alps-popup>
                                            `)}
                                    </div>
                                `})}
                        </div>
                    </div>
                </div>
            </div>
        `}};P([l({context:g,subscribe:!0}),d()],Y.prototype,`displayZone`,void 0),P([l({context:M})],Y.prototype,`i18nStore`,void 0),P([a({type:Array})],Y.prototype,`days`,void 0),P([a({type:Number})],Y.prototype,`weekNumber`,void 0),P([a({type:Array})],Y.prototype,`events`,void 0),P([a({attribute:!1})],Y.prototype,`createAllowed`,void 0),P([d()],Y.prototype,`scrolled`,void 0),P([d()],Y.prototype,`keyboardSlot`,void 0),P([d()],Y.prototype,`now`,void 0),Y=P([o(`calendar-time-grid`)],Y);var Rt=class extends t{constructor(...e){super(...e),this.events=[],this.createAllowed=!0}static{this.styles=e`
        :host {
            display: flex;
            height: 100%;
            width: 100%;
        }
    `}render(){return r`
            <calendar-time-grid 
                .days=${[this.date]} 
                .events=${this.events}
                .createAllowed=${this.createAllowed}
            ></calendar-time-grid>
        `}};P([a({type:Object})],Rt.prototype,`date`,void 0),P([a({type:Array})],Rt.prototype,`events`,void 0),P([a({attribute:!1})],Rt.prototype,`createAllowed`,void 0),Rt=P([o(`calendar-day-view`)],Rt);var X=class extends t{constructor(...e){super(...e),this.events=[],this.createAllowed=!0,this.weekStart=1}getFirstDayOfWeek(){return this.weekStart??1}static{this.styles=e`
        :host {
            display: flex;
            height: 100%;
            width: 100%;
        }
    `}getWeekDays(){let e=ne(this.date,this.getFirstDayOfWeek()),t=e.getFullYear(),n=e.getMonth(),r=e.getDate();return Array.from({length:7},(e,i)=>new Date(t,n,r+i))}render(){let e=this.getWeekDays();return r`
            <calendar-time-grid 
                .days=${e}
                .weekNumber=${m(e[0])}
                .events=${this.events}
                .createAllowed=${this.createAllowed}
                .i18nStore=${this.i18nStore}
            ></calendar-time-grid>
        `}};P([l({context:M}),a({attribute:!1})],X.prototype,`i18nStore`,void 0),P([a({type:Object})],X.prototype,`date`,void 0),P([a({type:Array})],X.prototype,`events`,void 0),P([a({attribute:!1})],X.prototype,`createAllowed`,void 0),P([a({type:Number})],X.prototype,`weekStart`,void 0),X=P([o(`calendar-week-view`)],X);var Z=class extends t{constructor(...e){super(...e),this.clock=new S(this),this.displayZone=b,this.events=[],this.createAllowed=!0,this.weekStart=1,this.compact=!1}getFirstDayOfWeek(){return this.weekStart??1}static{this.styles=[Ue,e`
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
            border-radius: 4px;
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
            border-radius: 12px;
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

        .task-chip {
            display: block;
            width: 100%;
        }
        .event-chip {
            display: flex;
            align-items: baseline;
            gap: 4px;
            inline-size: 100%;
            border: 0;
            font-family: inherit;
            text-align: start;
            background-color: var(--accent-fill, #2563eb);
            color: #ffffff;
            font-size: 11px;
            padding: 2px 6px;
            border-radius: 4px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            cursor: pointer;
            box-shadow: 0 1px 2px rgba(0,0,0,0.1);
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
            border: 1px solid;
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
            background-color: #f59e0b;
        }
    `,nt]}getMonthGrid(){let e=this.date.getFullYear(),t=this.date.getMonth(),n=this.getFirstDayOfWeek(),r=(new Date(e,t,1).getDay()-n+7)%7,i=1-r,a=new Date(e,t+1,0).getDate(),o=Math.ceil((a+r)/7)*7,s=[];for(let n=0;n<o;n++)s.push(new Date(e,t,i+n));return s}getEventsForDate(e,t){let n=ue(e,x(e),this.displayZone);return this.events?.filter(e=>C(e)===t&&n(e))??[]}handleCellClick(e){this.dispatchEvent(new CustomEvent(`create-event`,{detail:{date:e,allDay:!0},bubbles:!0,composed:!0}))}showDayEvents(e,t){e.stopPropagation(),this.dispatchEvent(new CustomEvent(`show-day-events`,{detail:{date:t},bubbles:!0,composed:!0}))}render(){let e=this.getMonthGrid(),t=this.i18nStore?.getIntlLanguage?.(),n=new Intl.DateTimeFormat(t,{hour:`2-digit`,minute:`2-digit`,hour12:this.clock.hour12,timeZone:this.displayZone.name}),i=new Intl.DateTimeFormat(t,{dateStyle:`full`}),a=new Intl.NumberFormat(t),o=this.getFirstDayOfWeek(),s=Array.from({length:7},(e,t)=>{let n=(o+t)%7;return this.i18nStore?.t(`calendar.daysShort.${n}`)}),c=this.displayZone.date(new Date);return c.setHours(0,0,0,0),r`
            <div class="month-view">
                <div class="month-header">
                    <div class="week-number-header" aria-hidden="true"></div>
                    ${s.map(e=>r`<div class="month-header-cell">${e}</div>`)}
                </div>
                <div class="month-grid">
                    ${e.map((e,t)=>{let o=e.getMonth()!==this.date.getMonth(),s=e.getTime()===c.getTime(),l=this.getEventsForDate(e,!0).concat(this.getEventsForDate(e,!1)),u=`day-count-${e.getTime()}`;return r`
                            ${t%7==0?r`
                                <calendar-week-number .value=${m(e)} .i18nStore=${this.i18nStore}></calendar-week-number>
                            `:f}
                            <div class="month-cell ${o?`other-month`:``}"
                                @click=${this.createAllowed?()=>this.handleCellClick(e):f}
                                @dragover=${e=>Ye(e,`day`)}
                                @dragleave=${Xe}
                                @drop=${t=>Ze(t,e,`day`)}
                                style=${this.createAllowed?`cursor: pointer;`:f}>
                                <div class="month-cell-header">
                                    ${!this.compact&&l.length>4?r`
                                        <button type="button" class="more-events" @click=${t=>this.showDayEvents(t,e)}>
                                            ${this.i18nStore?.t(`calendar.moreEvents`,{count:l.length-4})}
                                        </button>
                                    `:``}
                                    ${this.createAllowed?r`
                                        <button type="button" class="date-number ${s?`today`:``}"
                                            aria-label=${this.i18nStore?.t(`calendar.addEventOn`,{date:i.format(e)})}
                                            @click=${t=>{t.stopPropagation(),this.handleCellClick(e)}}>
                                            ${e.getDate()}
                                        </button>
                                    `:r`<span class="date-number ${s?`today`:``}">${e.getDate()}</span>`}
                                </div>
                                ${this.compact&&l.length>0?r`
                                    <button type="button" class="day-count"
                                        aria-label=${this.i18nStore?.t(`calendar.showEventsForDay`,{date:i.format(e)})}
                                        aria-describedby=${u}
                                        @click=${t=>this.showDayEvents(t,e)}
                                    ><span id=${u}>${a.format(l.length)}</span></button>
                                `:``}
                                ${this.compact?``:l.slice(0,4).map(t=>{let i=r`
                                        <button type="button" slot=${t.task?f:`trigger`}
                                            @click=${t.task?()=>Ce(this,t.task):f}
                                            class="event-chip ${C(t)?`all-day`:``} ${t.task?`task`:``} ${t.status===`declined`?`declined`:``}"
                                            draggable=${We(t)?`true`:`false`}
                                            @dragstart=${n=>Ge(n,t,e)} @dragend=${qe}
                                            ?data-push-updated=${t.pushUpdated}
                                            style=${t.task?`border-color: ${t.color}`:t.color?`background-color: ${t.color}; color: ${h(t.color)}`:``}
                                            title="${t.summary||this.i18nStore?.t(`calendar.noTitle`)}">
                                            ${t.task?F(`checkCircle`):r`
                                                <calendar-event-state .event=${t} .i18nStore=${this.i18nStore}></calendar-event-state>
                                            `}<bdi class="event-chip-title">${t.summary||this.i18nStore?.t(`calendar.noTitle`)}</bdi>
                                            ${C(t)?``:r`
                                                <bdi class="event-chip-time">${n.formatRange(this.displayZone.parseEventTime(t.start,t.floating),this.displayZone.parseEventTime(t.end,t.floating))}</bdi>
                                            `}
                                        </button>`;return t.task?r`
                                        <div class="task-chip" @click=${e=>e.stopPropagation()}>${i}</div>
                                    `:r`
                                        <alps-popup align="start" position="bottom" style="width: 100%; display: block;" @click=${e=>e.stopPropagation()}>
                                            ${i}
                                            <calendar-event-preview .event=${t}></calendar-event-preview>
                                        </alps-popup>
                                    `})}
                            </div>
                        `})}
                </div>
            </div>
        `}};P([l({context:g,subscribe:!0}),d()],Z.prototype,`displayZone`,void 0),P([l({context:M})],Z.prototype,`i18nStore`,void 0),P([a({type:Object})],Z.prototype,`date`,void 0),P([a({type:Array})],Z.prototype,`events`,void 0),P([a({attribute:!1})],Z.prototype,`createAllowed`,void 0),P([a({type:Number})],Z.prototype,`weekStart`,void 0),P([a({type:Boolean,reflect:!0})],Z.prototype,`compact`,void 0),Z=P([o(`calendar-month-view`)],Z);var zt=class extends t{constructor(...e){super(...e),this.events=[]}static{this.styles=e`
        :host {
            display: flex;
            height: 100%;
            width: 100%;
            background-color: var(--bg-primary, #ffffff);
        }

        .year-view {
            display: grid;
            grid-template-columns: repeat(1, 1fr);
            grid-auto-rows: minmax(240px, 1fr);
            gap: 48px 36px;
            padding: 32px 64px;
            overflow-y: auto;
            height: 100%;
            width: 100%;
            box-sizing: border-box;

            /* Fluid typography for the mini-months inside the year view */
            --mini-month-font-size: clamp(12px, 1.2vw, 18px);
            --mini-month-title-size: clamp(16px, 1.5vw, 24px);
            --mini-month-day-size: clamp(11px, 1vw, 16px);
        }

        calendar-mini-month {
            padding: 12px;
            box-sizing: border-box;
        }

        @media (min-width: 600px) {
            .year-view { grid-template-columns: repeat(2, 1fr); }
        }

        @media (min-width: 900px) {
            .year-view { grid-template-columns: repeat(3, 1fr); }
        }

        @media (min-width: 1200px) {
            .year-view { grid-template-columns: repeat(4, 1fr); }
        }
    `}render(){let e=Array.from({length:12},(e,t)=>t);return r`
            <div class="year-view">
                ${e.map(e=>r`
                    <calendar-mini-month 
                        .year=${this.year} 
                        .month=${e} 
                        .events=${this.events}
                        .showTitle=${!0}
                        .weekStart=${this.weekStart}
                    ></calendar-mini-month>
                `)}
            </div>
        `}};P([a({type:Number})],zt.prototype,`year`,void 0),P([a({type:Array})],zt.prototype,`events`,void 0),P([a({type:Number})],zt.prototype,`weekStart`,void 0),zt=P([o(`calendar-year-view`)],zt);var Bt=class extends t{constructor(...e){super(...e),this.clock=new S(this),this.displayZone=b,this.events=[]}static{this.styles=[N,e`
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

        /* The event's calendar, by its colour. Drawn by its background
           alone, which forced colors repaint as the page: kept. */
        .color-dot {
            width: 10px;
            height: 10px;
            border-radius: 50%;
            flex-shrink: 0;
            forced-color-adjust: none;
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
    `,nt]}render(){if(this.events.length===0)return r`
                <div class="list-container">
                    <div class="no-results">${this.emptyLabel??this.i18nStore?.t(`calendar.noResults`)}</div>
                </div>
            `;let e=this.events.map(e=>{let t=C(e),n=t?me(e.start,!0):this.displayZone.parseEventTime(e.start,e.floating);return{event:e,allDay:t,instant:n,date:t?n:this.displayZone.date(n)}}).sort((e,t)=>+e.date-t.date||+e.instant-t.instant);return r`
            <ol class="list-container" role="list">
                ${e.map(({event:e,allDay:t,instant:n,date:i})=>{let a=r`
                            <button type="button" slot=${e.task?f:`trigger`} class="event-item ${e.status===`declined`?`declined`:``}"
                                @click=${e.task?()=>Ce(this,e.task):f}
                                ?data-push-updated=${e.pushUpdated}>
                                <span class="event-date">
                                    <span class="date-day">${i.getDate()}</span>
                                    <span class="date-month">${this.i18nStore?.t(`calendar.monthsShort.${i.getMonth()}`)} ${i.getFullYear()}</span>
                                    <span class="date-time">
                                        ${t?this.i18nStore?.t(`calendar.allDay`):n.toLocaleTimeString([],{hour:`2-digit`,minute:`2-digit`,hour12:this.clock.hour12,timeZone:this.displayZone.name})}
                                    </span>
                                </span>
                                <span class="event-details">
                                    <span class="event-title">
                                        <span class="color-dot" style="background-color: ${e.color||`#2563eb`}"></span>
                                        <calendar-event-state .event=${e} .i18nStore=${this.i18nStore}></calendar-event-state>
                                        <bdi>${e.summary||this.i18nStore?.t(`calendar.noTitle`)}</bdi>
                                    </span>
                                    ${e.location?r`
                                        <span class="event-location">
                                            📍 ${e.location}
                                        </span>
                                    `:``}
                                </span>
                            </button>`;return r`
                        <li>
                            ${e.task?a:r`
                                <alps-popup align="start" position="bottom" style="width: 100%; display: block;" @click=${e=>e.stopPropagation()}>
                                    ${a}
                                    <calendar-event-preview .event=${e}></calendar-event-preview>
                                </alps-popup>
                            `}
                        </li>
                    `})}
            </ol>
        `}};P([l({context:g,subscribe:!0}),d()],Bt.prototype,`displayZone`,void 0),P([l({context:M})],Bt.prototype,`i18nStore`,void 0),P([a({type:Array})],Bt.prototype,`events`,void 0),P([a({attribute:!1})],Bt.prototype,`emptyLabel`,void 0),Bt=P([o(`calendar-list-view`)],Bt);var Q=class extends t{constructor(...e){super(...e),this.selectedDate=new Date,this.events=[],this.viewDate=new Date}static{this.styles=e`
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
    `}updated(e){e.has(`selectedDate`)&&this.selectedDate&&(this.viewDate=new Date(this.selectedDate))}changeMonth(e){this.viewDate=new Date(this.viewDate.getFullYear(),this.viewDate.getMonth()+e,1)}render(){let e=this.viewDate.getFullYear(),t=this.viewDate.getMonth(),n=this.i18nStore?.t(`calendar.months.${t}`);return r`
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
        `}};P([l({context:M})],Q.prototype,`i18nStore`,void 0),P([a({type:Object})],Q.prototype,`selectedDate`,void 0),P([a({type:Array})],Q.prototype,`events`,void 0),P([a({type:Number})],Q.prototype,`weekStart`,void 0),P([d()],Q.prototype,`viewDate`,void 0),Q=P([o(`alps-sidebar-calendar`)],Q);var Vt=class extends t{constructor(...e){super(...e),this._handleI18nChange=()=>this.requestUpdate(),this.label=`Today`}static{this.styles=[N,e`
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
            border-start-start-radius: 6px;
            border-end-start-radius: 6px;
        }
        
        .nav-buttons button:last-child {
            border-radius: 0;
            border-start-end-radius: 6px;
            border-end-end-radius: 6px;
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
    `]}handlePrevious(){this.dispatchEvent(new CustomEvent(`previous`,{bubbles:!0,composed:!0}))}handleNext(){this.dispatchEvent(new CustomEvent(`next`,{bubbles:!0,composed:!0}))}handleCenter(){this.dispatchEvent(new CustomEvent(`center`,{bubbles:!0,composed:!0}))}connectedCallback(){super.connectedCallback(),this.i18nStore?.addEventListener(`change`,this._handleI18nChange)}disconnectedCallback(){super.disconnectedCallback(),this.i18nStore?.removeEventListener(`change`,this._handleI18nChange)}render(){return r`
            <div class="nav-buttons">
                <button @click=${this.handlePrevious} aria-label=${this.i18nStore?.t(`general.previous`)||`Previous`}>
                    ${F(`caretLeft`)}
                </button>
                <button @click=${this.handleCenter}>
                    ${this.label}
                </button>
                <button @click=${this.handleNext} aria-label=${this.i18nStore?.t(`general.next`)||`Next`}>
                    ${F(`caretRight`)}
                </button>
            </div>
        `}};P([l({context:M})],Vt.prototype,`i18nStore`,void 0),P([a({type:String})],Vt.prototype,`label`,void 0),Vt=P([o(`alps-nav-buttons`)],Vt);var Ht=[...Ne,`agenda`],Ut=7,Wt=typeof Intl.supportedValuesOf==`function`?Intl.supportedValuesOf(`timeZone`):[];function Gt(e){let t=e.getFullYear(),n=e.getMonth(),r=e.getDate();return{start:new Date(t,n,r),end:new Date(t,n,r+Ut)}}function Kt(){let e=new Date,t=e.getFullYear(),n=e.getMonth(),r=e.getDate();return{from:j(new Date(t,n-3,r)),to:j(new Date(t,n+3,r))}}function qt({from:e,to:t}){let n=/^\d{4}-\d{2}-\d{2}$/;if(!n.test(e)||!n.test(t))return;let r=Date.parse(`${t}T00:00:00Z`)-Date.parse(`${e}T00:00:00Z`);if(!Number.isFinite(r)||r<0||r>=316224e5)return;let i=new Date(`${e}T00:00:00`),a=new Date(`${t}T00:00:00`);if(i.getFullYear()<2||j(i)!==e||j(a)!==t)return;let o=new Date(a);if(o.setDate(a.getDate()+1),o.setHours(0,0,0,0),!(o.getUTCFullYear()>9999))return{start:i,last:a,end:o}}var Jt={edit:{heading:`calendar.editEvent`,occurrence:`calendar.editOccurrence`,following:`calendar.editFollowing`,series:`calendar.editSeries`},delete:{heading:`calendar.deleteEvent`,occurrence:`calendar.deleteOccurrence`,following:`calendar.deleteFollowing`,series:`calendar.deleteSeries`},respond:{heading:`invitations.yourAnswer`,occurrence:`calendar.answerOccurrence`,following:void 0,series:`calendar.answerSeries`}},Yt=250,Xt=500,Zt=120,Qt=`alps.calendar.showTasks`,$t=200,en=8192,tn=200,nn=8192,rn=new TextEncoder;function an(e){let t=[],n=0;for(let r=e.length-1;r>=0&&t.length<$t;r--){let i=rn.encode(e[r]).length;n+i>en||(n+=i,t.push(e[r]))}return t.reverse()}function on(e,t,n,r,i){let a=new Set(t),o=a.size,s=t.reduce((e,t)=>e+rn.encode(t).length,0);if(o>tn||s>nn)return;let c=new Set(e),l=[...e,...t.filter(e=>!c.has(e))].filter(e=>e!==n);return l.splice(l.indexOf(r)+ +(i>0),0,n),l.filter(e=>{if(a.has(e))return!0;let t=rn.encode(e).length;return o>=tn||s+t>nn?!1:(o++,s+=t,!0)})}function sn(e,t,n){let r=new Date(0);return r.setFullYear(e,t-1,n),r.setHours(0,0,0,0),r}function cn(e){if(!/^\d{4}-\d{2}-\d{2}$/.test(e))return;let[t,n,r]=e.split(`-`).map(Number);if(!t)return;let i=sn(t,n,r);if(j(i)===e)return i}function ln(){try{return localStorage.getItem(Qt)!==`false`}catch{return!0}}function un(e){try{localStorage.setItem(Qt,String(e))}catch{}}var $=class extends t{constructor(...e){super(...e),this.push=new Te(this,e=>void this.fetchData(e),e=>this.i18nStore?.t(e)),this.calendars=[],this.savingCalendarOrder=!1,this.savingCalendarFreeBusy=!1,this.calendarOrderAnnouncement=``,this.showImportJob=!1,this.events=[],this.displayZone=b,this.requestedDisplayZone=``,this.appliedDisplayZone=``,this.displayZoneLoad=0,this.initialBrowserDate=!1,this.invitationCountSeq=0,this.pushUpdatedEvents=new Set,this.currentDate=new Date,this.viewMode=`month`,this.loading=!0,this.isSpinning=!1,this.modalOpen=!1,this.moveCalendarPath=``,this.moveScope=``,this.moveError=``,this.moving=!1,this.eventLinkFailed=!1,this.editingOccurrence=!1,this.editingFollowing=!1,this.hiddenCalendarPaths=new Set,this.listedCalendarPaths=new Set,this.calendarListingPartial=!1,this.showTasks=ln(),this.taskPanelEditing=!1,this.completingTask=``,this.taskLists=[],this.searchQuery=``,this.sidebarWidth=250,this.sidebarCollapsed=!1,this.isMobile=window.innerWidth<=768,this.mobileSidebarOpen=!1,this.shareInvitations=[],this.respondingToShare=!1,this.promptOpen=!1,this.promptFields=[],this.promptBusy=!1,this.promptErrors={},this.syncIntervalTimer=null,this.fetchSeq=0,this.awaitingDefaultView=!1,this.promptMode=null,this.promptTarget=null,this.calendarToDelete=null,this.scheduling=`email`,this.activeKebabMenu=null,this.sharingProbe=0,this.isSidebarDragging=!1,this._lastWeekStart=1,this.handleToolbarDisplayZoneChange=e=>{let t=e.detail.zone,n=this.getConfiguredDisplayZone();this.toolbarDisplayZoneOverride=t===n?void 0:t,this.applyDisplayZone(t)},this._handleSettingsChange=()=>{if(this.settingsStore){let e=this.settingsStore.getState();if(this.sidebarCollapsed=e.sidebarCollapsed,this.hiddenCalendarPaths=new Set(e.hiddenCalendars),this.settingsStore.recordRead){let t=Ie(e.calendarDisplayZone);this.savedDisplayZoneSeen!==void 0&&t!==this.savedDisplayZoneSeen&&(this.toolbarDisplayZoneOverride=void 0),this.savedDisplayZoneSeen=t,this.toolbarDisplayZoneOverride===t&&(this.toolbarDisplayZoneOverride=void 0);let n=this.toolbarDisplayZoneOverride??t;n||(this.initialBrowserDate=!1),this.applyDisplayZone(n)}let t=this.getFirstDayOfWeek(),n=t!==this._lastWeekStart;if(this._lastWeekStart=t,this.syncIntervalTimer&&=(clearInterval(this.syncIntervalTimer),null),e.checkMailInterval&&e.checkMailInterval>0){let t=e.checkMailInterval*60*1e3;this.syncIntervalTimer=setInterval(()=>{this.fetchData(),this.refreshInvitationCount()},t)}let r=!1;if(this.awaitingDefaultView&&this.settingsStore.recordRead){this.awaitingDefaultView=!1;let t=Pe(e.calendarDefaultView),n=t===`last-used`?Me(e.calendarLastUsedView):t;if(this.viewMode!==n){if(this.viewMode=n,!_e(window.location.hash)){let e=this.hashFor(this.viewMode,this.currentDate,this.searchQuery,this.searchScope,this.linkedCalendar);history.replaceState(history.state,``,this.eventLink?V(e,this.eventLink):e)}r=!0}}(r||n&&this.viewMode===`week`)&&this.fetchData(),this.settingsStore.recordRead&&!this.awaitingDefaultView&&this.rememberCalendarView(),this.requestUpdate()}},this.handleHashChange=()=>{this.initialBrowserDate=!1,this.parseHash()&&this.fetchData()},this.handleResize=()=>{this.isMobile=window.innerWidth<=768},this.notConfigured=!1,this.handleSpinIteration=()=>{this.loading||(this.isSpinning=!1)},this.handleShortcut=e=>{let t=window.location.hash;if(!le(t,`calendar`)||!oe(e)||e.shiftKey&&e.key!==`/`)return;if(e.key===`ArrowLeft`||e.key===`ArrowRight`){if(e.composedPath().some(e=>e instanceof HTMLElement&&e.tabIndex>=0))return;let n=getComputedStyle(this).direction===`rtl`?`ArrowLeft`:`ArrowRight`;e.preventDefault(),this.parseHash(t),this.changeDate(e.key===n?1:-1);return}if(this.settingsStore?.getState().keyboardShortcuts===!1)return;let n=de.find(([t])=>t===e.key)?.[1];if(n)this.parseHash(t),this.setViewMode(n);else if(e.key===`t`)this.goToToday();else if(e.key===`c`&&this.canCreateEvent)this.openCreateModal();else if(e.key===`/`)this.renderRoot.querySelector(`app-header`)?.focusSearch();else return;e.preventDefault()},this.focusJumpDate=()=>{let e=this.renderRoot.querySelector(`.jump-date-form alps-input`);e&&(e.value=j(this.currentDate),e.focus())}}static{this.styles=[N,w,ye,Se,e`
        :host {
            display: flex;
            flex-direction: column;
            width: 100%;
            height: 100%;
        }

        .app-container.collapsed .main-content {
            box-shadow: rgba(95, 95, 95, 0.1) calc(-4px * var(--ui-inline-direction, 1)) 0 4px -2px;
            z-index: 25;
            border-inline-start: 1px solid var(--border-color, #e5e7eb);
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
            border-radius: 6px;
            cursor: pointer;
            color: var(--text-primary);
            margin-bottom: 2px;
            user-select: none;
            transition: background 0.15s;
        }

        .calendar-item:hover {
            background-color: var(--bg-tertiary, #f3f4f6);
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
            border-radius: 4px;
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
            border-radius: 4px;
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
            border-radius: 6px;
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
        }

        /* The grid, and the task open beside it. Under the toolbar, which
           needs the whole width for its views and its buttons. */
        .calendar-row {
            flex: 1;
            display: flex;
            min-height: 0;
        }
        .calendar-row > .calendar-body {
            min-width: 0;
        }
        task-panel {
            flex: 0 0 var(--task-panel-width, 340px);
            min-width: 0;
            border-inline-start: 1px solid var(--border-color, #e5e7eb);
        }
        /* On a phone the open task takes the calendar's place, toolbar and all. */
        .layout.mobile task-panel {
            flex: 1;
            border-inline-start: none;
        }
        .layout.mobile.panel-open .main-content > :not(.calendar-row),
        .layout.mobile.panel-open .calendar-body {
            display: none;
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
            gap: 12px;
        }

        .toolbar-left h2 {
            margin: 0;
            font-size: 24px;
            font-weight: 600;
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

        .invitations-link {
            display: inline-grid;
            place-items: center;
            flex: none;
            position: relative;
            width: 30px;
            height: 30px;
            color: var(--text-muted);
            border-radius: var(--btn-radius, 4px);
            padding: 0;
            border: 0;
            background: transparent;
            cursor: pointer;
        }

        .invitations-link:hover {
            color: var(--text-primary);
            background: var(--hover-color);
        }

        /* As tall as the icon. An inline span is a line of text tall and sets
           the icon on its baseline, above the other toolbar icons. */
        .invitations-link > span {
            display: flex;
        }

        .invitations-link svg {
            width: 18px;
            height: 18px;
            fill: currentColor;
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

        .invitation-count {
            position: absolute;
            inset-block-start: -2px;
            inset-inline-end: -2px;
            display: grid;
            place-items: center;
            min-inline-size: 1rem;
            min-block-size: 1rem;
            padding-inline: 3px;
            box-sizing: border-box;
            border-radius: 1rem;
            background: var(--btn-primary-bg, #2563eb);
            color: var(--btn-primary-text, #fff);
            font-size: .65rem;
            font-weight: 600;
            pointer-events: none;
        }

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
            box-shadow: rgba(95, 95, 95, 0.1) 0 -4px 4px -2px;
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
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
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

        .search-scope {
            padding: 6px 10px;
            border: 1px solid var(--border-color);
            border-radius: 6px;
            background: var(--bg-secondary);
            color: var(--text-primary);
            font: inherit;
            cursor: pointer;
        }

        .search-scope[aria-pressed="true"] {
            border-color: currentColor;
            color: var(--accent-color);
        }

        .calendar-body {
            flex: 1;
            display: flex;
            flex-direction: column;
            overflow: hidden;
            position: relative;
        }
    `]}async applyDisplayZone(e){if(e===this.requestedDisplayZone)return;this.requestedDisplayZone=e;let t=++this.displayZoneLoad,n;try{n=await y(e)}catch(n){if(t!==this.displayZoneLoad)return;this.toolbarDisplayZoneOverride===e&&(this.toolbarDisplayZoneOverride=void 0),this.requestedDisplayZone=this.appliedDisplayZone,console.error(`Failed to load the calendar display time zone`,n),this.reportFailure(`calendar.loadFailed`);return}if(t===this.displayZoneLoad){if(this.displayZone=n,this.appliedDisplayZone=e,this.initialBrowserDate&&(this.currentDate=n.date(new Date),this.initialBrowserDate=!1,!_e(window.location.hash))){let e=this.hashFor(this.viewMode,this.currentDate,this.searchQuery,this.searchScope,this.linkedCalendar);history.replaceState(history.state,``,this.eventLink?V(e,this.eventLink):e)}this.fetchData()}}getConfiguredDisplayZone(){return Ie(this.settingsStore?.getState().calendarDisplayZone)}getToolbarDisplayZone(){return this.toolbarDisplayZoneOverride??this.getConfiguredDisplayZone()}getToolbarZoneChoices(e){let t=this.getConfiguredDisplayZone(),n=this.i18nStore?.t(`calendar.browserZone`)??``,r=[t,e,n].join(`
`);if(this.toolbarZoneChoices?.key!==r){let i=[...new Set([`UTC`,e,t].filter(Boolean))],a=Wt.filter(e=>!i.includes(e)).sort();this.toolbarZoneChoices={key:r,choices:[{value:``,label:n,detail:e},...[...i,...a].map(e=>({value:e,label:e}))]}}return this.toolbarZoneChoices.choices}getFirstDayOfWeek(){return this.settingsStore?.getState()?.weekStart??1}async connectedCallback(){super.connectedCallback();let e=ce()??``,t=/^#\/calendar\/?(?:\?|$)/.test(e);if(this.initialBrowserDate=t,t){let e=this.settingsStore?.getState(),t=Pe(e?.calendarDefaultView);this.viewMode=t===`last-used`?Me(e?.calendarLastUsedView):t,this.awaitingDefaultView=!(!this.settingsStore||this.settingsStore.recordRead)}else this.awaitingDefaultView=!1;window.addEventListener(`resize`,this.handleResize),window.addEventListener(`hashchange`,this.handleHashChange),document.addEventListener(`keydown`,this.handleShortcut),this.settingsStore&&(this._lastWeekStart=this.getFirstDayOfWeek(),this.settingsStore.addEventListener(`change`,this._handleSettingsChange),this._handleSettingsChange()),this.parseHash(e),this.refreshInvitationCount(),await this.fetchData()}disconnectedCallback(){qe(),super.disconnectedCallback(),this.linkedRead?.abort(),this.eventLink=void 0,this.storageDialogCalendarPath=void 0,this.storageDialogTrigger=void 0,this.shareInvitationsRead?.abort(),this.shareInvitationsRead=void 0,this.sharingProbe++,this.sharingMenu=void 0,window.removeEventListener(`resize`,this.handleResize),window.removeEventListener(`hashchange`,this.handleHashChange),document.removeEventListener(`keydown`,this.handleShortcut),this.settingsStore&&this.settingsStore.removeEventListener(`change`,this._handleSettingsChange),this.syncIntervalTimer&&=(clearInterval(this.syncIntervalTimer),null),this.awaitingDefaultView=!1,this.displayZoneLoad++,this.requestedDisplayZone=this.appliedDisplayZone,this.fetchSeq++,this.invitationCountSeq++,this.invitationCount=void 0,this.loadedEventWindow=void 0,this.clearPushHighlights()}async refreshInvitationCount(e=!0){let t=je();if(!this.isConnected||!t)return;let n=++this.invitationCountSeq;try{let r=await v.fetchInbox({useRecent:e});n===this.invitationCountSeq&&t===je()&&(this.invitationCount=ge(r.items))}catch{n===this.invitationCountSeq&&(this.invitationCount=void 0)}}reportFailure(e){window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(e),type:`error`,duration:5e3}}))}parseHash(e=window.location.hash){if(!e.startsWith(`#/calendar`))return!1;let[t,n]=e.substring(1).split(`?`),r=t.split(`/`),i=!1;if(r.length>=3){let e=r[2];Ht.includes(e)&&(this.awaitingDefaultView=!1,this.viewMode!==e&&(this.viewMode=e,i=!0))}if(r.length>=4){let e=r[3],t=new Date(this.currentDate);if(this.viewMode===`year`){let n=parseInt(e,10);isNaN(n)||t.setFullYear(n)}else if(this.viewMode===`month`){let[n,r]=e.split(`-`);n&&r&&(t=new Date(parseInt(n,10),parseInt(r,10)-1,1))}else{let[n,r,i]=e.split(`-`);n&&r&&i&&(t=sn(parseInt(n,10),parseInt(r,10),parseInt(i,10)))}(t.getFullYear()!==this.currentDate.getFullYear()||t.getMonth()!==this.currentDate.getMonth()||t.getDate()!==this.currentDate.getDate())&&(this.currentDate=t,i=!0)}let a=new URLSearchParams(n),o=a.get(`cal`)||void 0;this.linkedCalendar!==o&&(this.linkedCalendar=o,this.pendingCalendarFocus=o?{path:o,show:!1}:void 0,i=!0);let s=a.get(`q`)??``,c={from:a.get(`from`)??``,to:a.get(`to`)??``},l=s&&a.get(`scope`)===`all`?`all`:s&&qt(c)?c:void 0,u=ot(a);if(this.syncEventLink(u),this.searchQuery!==s&&(this.searchQuery=s,i=!0),this.searchScope!==l&&(this.searchScope===`all`||l===`all`||this.searchScope?.from!==l?.from||this.searchScope?.to!==l?.to)&&(this.searchScope=l,i=!0),this.settingsStore?.recordRead&&!this.awaitingDefaultView&&this.rememberCalendarView(),!_e(window.location.hash)&&(t===`/calendar`||t===`/calendar/`)){let e=this.hashFor(this.viewMode,this.currentDate,this.searchQuery,this.searchScope,o);history.replaceState(history.state,``,u?V(e,u):e)}return i}rememberCalendarView(){let e=this.settingsStore;if(!e?.recordRead)return;let t=e.getState();Pe(t.calendarDefaultView)===`last-used`&&Me(t.calendarLastUsedView)!==this.viewMode&&e.updateSettings({calendarLastUsedView:this.viewMode})}syncEventLink(e){JSON.stringify(e)!==JSON.stringify(this.eventLink)&&(this.linkedRead?.abort(),this.eventLink=e,this.linkedEvent=void 0,this.eventLinkFailed=!1,e&&this.readEventLink(e))}async readEventLink(e){let t=new AbortController;this.linkedRead=t;try{let n=await A.fetchLinkedEvent(e,t.signal);t.signal.aborted||(this.linkedEvent=n)}catch{t.signal.aborted||(this.eventLinkFailed=!0)}}closeEventLink(e=!1){let t=this.hashFor(this.viewMode,this.currentDate,this.searchQuery,this.searchScope),n=e&&this.linkedEvent?V(t,st(this.linkedEvent)):t;fe(n)||history.replaceState(history.state,``,n),this.parseHash(n)}hashFor(e,t,n=``,r,i){let a=j(t),o=`#/calendar/${e}/${e===`year`?a.slice(0,-6):e===`month`?a.slice(0,-3):a}`;return n&&(o+=`?q=${encodeURIComponent(n)}`,r===`all`?o+=`&scope=all`:r&&(o+=`&from=${r.from}&to=${r.to}`)),i&&(o+=`${n?`&`:`?`}cal=${encodeURIComponent(i)}`),o}navigate(e,t,n=``,r){this.initialBrowserDate=!1,this.awaitingDefaultView=!1;let i=this.hashFor(e,t,n,r);fe(i)?this.parseHash(i)&&this.fetchData():window.location.hash===i?this.fetchData():window.location.hash=i}async fetchData(e){if(!this.isConnected)return;let t=++this.fetchSeq;this.notConfigured=!1,this.loading=!0,this.isSpinning=!0;let n=this.showTasks&&!this.searchQuery?p.fetchTasks(`active`).catch(e=>ae(e)?(t===this.fetchSeq&&(this.notConfigured=!0),null):(console.error(`Failed to load tasks for the calendar`,e),t===this.fetchSeq&&this.reportFailure(`tasks.loadFailed`),null)):Promise.resolve(null);try{let r=await A.fetchCalendars();if(t!==this.fetchSeq)return;this.loadShareInvitations(t),this.scheduling=r.scheduling===`server`?`server`:`email`;let i,a,o=this.currentDate.getFullYear(),s=this.currentDate.getMonth();this.viewMode===`year`?(i=new Date(o,0,1),a=new Date(o+1,0,1)):this.viewMode===`month`?(i=new Date(o,s,1),a=new Date(o,s+1,0),i.setDate(i.getDate()-14),a.setDate(a.getDate()+14)):this.viewMode===`week`?(i=ne(this.currentDate,this.getFirstDayOfWeek()),a=new Date(i),a.setDate(i.getDate()+7)):this.viewMode===`agenda`?{start:i,end:a}=Gt(this.currentDate):(i=new Date(this.currentDate),i.setHours(0,0,0,0),a=new Date(i),a.setDate(a.getDate()+1));let c=this.displayZone.startOfDay(i),l=this.displayZone.startOfDay(a),u=this.currentSearchWindow(),d=u??{start:i,end:a},f=u&&{start:this.displayZone.startOfDay(u.start),end:this.displayZone.startOfDay(u.end)},p=this.searchScope===`all`?this.displayZone.name??(Intl.DateTimeFormat().resolvedOptions().timeZone||`UTC`):void 0,m=JSON.stringify([this.viewMode,c,l,this.searchQuery,this.searchScope,f,p]),h=await A.fetchEvents(c,l,this.searchQuery,{searchWindow:f,wallWindow:d,allDatesZone:p});if(t!==this.fetchSeq)return;(h.failedCalendars??0)>0&&this.reportFailure(`calendar.someCalendarsFailed`);let te=(await n)?.tasks??[];if(t!==this.fetchSeq)return;let g=E(r.calendars),_=[...h.events??[],...ee(te)].map(e=>{let t=h.series?.[e.path],n=t??e,i=n.etag?.replace(/^"|"$/g,``);return{...e,seriesMaster:t,color:e.color||g(e.calendarPath||e.path),canMove:!n.task&&!n.readOnly&&!!i&&!i.startsWith(`W/`)&&O(n,r.calendars).length>0}});if(this.loadedEventWindow!==m||h.failedCalendars?this.clearPushHighlights():e&&this.highlightPushChanges(_,e),this.loadedEventWindow=h.failedCalendars?void 0:m,this.events=_,this.taskLists=r.calendars.map(e=>({...e,color:g(e.path)})),this.followOpenTask(),this.calendars=r.calendars.filter(D).map(e=>({...e,color:g(e.path)})),this.calendarHomeQuota=r.quota,this.listedCalendarPaths=new Set(this.calendars.map(e=>e.path)),this.calendarListingPartial=!!r.partial,(!this.settingsStore||this.settingsStore.recordRead)&&!r.partial){let e=[...this.hiddenCalendarPaths].filter(e=>this.listedCalendarPaths.has(e));e.length<this.hiddenCalendarPaths.size&&this.saveHiddenCalendars(e)}let v=this.pendingCalendarFocus;v&&(await this.focusCalendar(v,t),t===this.fetchSeq&&this.pendingCalendarFocus===v&&(this.pendingCalendarFocus=void 0))}catch(e){if(ae(e)){t===this.fetchSeq&&(this.notConfigured=!0,this.events=[],this.loadedEventWindow=void 0,this.clearPushHighlights(),this.calendars=[],this.listedCalendarPaths=new Set,this.calendarListingPartial=!1,this.calendarHomeQuota=void 0);return}console.error(e),t===this.fetchSeq&&this.reportFailure(`calendar.loadFailed`)}finally{t===this.fetchSeq&&(this.loading=!1)}}highlightPushChanges(e,t){let n=at(this.events,e.filter(e=>this.isShown(e)),t);n.size&&(this.pushUpdatedEvents=n,clearTimeout(this.pushHighlightTimer),this.pushHighlightTimer=setTimeout(()=>this.clearPushHighlights(),1500))}clearPushHighlights(){clearTimeout(this.pushHighlightTimer),this.pushHighlightTimer=void 0,this.pushUpdatedEvents.size&&(this.pushUpdatedEvents=new Set)}changeDate(e,t){let n=new Date(this.currentDate),r=t||this.viewMode;if(r===`year`||r===`month`){let t=r===`year`?e*12:e,i=new Date(n.getFullYear(),n.getMonth()+t+1,0).getDate();n=new Date(n.getFullYear(),n.getMonth()+t,Math.min(n.getDate(),i))}else r===`week`||r===`agenda`?n.setDate(n.getDate()+e*(r===`agenda`?Ut:7)):n.setDate(n.getDate()+e);this.navigate(r,n)}get canCreateEvent(){return this.calendars.some(e=>!e.readOnly)}openCreateModal(e,t,n){this.canCreateEvent&&(this.selectedEvent=void 0,this.proposedTimes=void 0,this.editingOccurrence=!1,this.editingFollowing=!1,this.initialDate=e,this.initialHour=n,this.initialAllDay=t,this.modalOpen=!0,this.isMobile&&(this.mobileSidebarOpen=!1))}openEditModal(e,t){!e.readOnly&&(!t||We(e)&&tt(e,e,t,this.displayZone))&&(e.task?this.openTaskPanel(e.task,!0):(e.canEditOccurrence||e.canEditFollowing)&&e.recurrenceId&&e.etag?this.scopeChoice={event:e,action:`edit`,move:t}:this.showEventEditor(e,!1,!1,t))}openMoveModal(e){e.canMove&&(this.eventToMove=e,this.moveCalendarPath=``,this.moveScope=``,this.moveError=``)}async moveEvent(){let e=this.eventToMove,t=e?.seriesMaster??e;if(!t?.etag||this.moving||!O(t,this.calendars).some(e=>e.path===this.moveCalendarPath))return;let n=e?.canMoveFollowing&&!!e.recurrenceId;if(n&&!this.moveScope)return;let r=this.moveScope===`following`?e?.recurrenceId:void 0;if(this.moveScope!==`following`||n&&r){this.moveError=``,this.moving=!0;try{await A.moveEvent(t.path,this.moveCalendarPath,t.etag,r),this.eventToMove=void 0,this.fetchData()}catch(e){I(e)?(this.moveError=`calendar.moveConflict`,this.fetchData()):R(e)?(this.moveError=`calendar.deletedElsewhere`,this.fetchData()):e instanceof L&&e.status===409&&e.message===`calendar_move_unconfirmed`?(this.moveError=`calendar.moveUnconfirmed`,this.fetchData()):e instanceof L&&e.status===409&&e.message===`calendar_split_copy_changed`?(this.moveError=`calendar.splitCopyChanged`,this.fetchData()):this.moveError=e instanceof L&&e.status===501?`calendar.moveUnsupported`:`calendar.moveFailed`}finally{this.moving=!1}}}showEventEditor(e,t,n=!1,r){let i=t?e:e.seriesMaster??e;r&&!t&&i.seriesDetailsOnly?this.reportFailure(`calendar.seriesCannotMove`):(this.proposedTimes=r&&tt(i,e,r,this.displayZone),(!r||this.proposedTimes)&&(this.selectedEvent=e,this.editingOccurrence=t,this.editingFollowing=n,this.initialDate=void 0,this.initialAllDay=void 0,this.modalOpen=!0))}handleModalClose(){this.eventLink?.edit&&this.closeEventLink(!0),this.modalOpen=!1,this.selectedEvent=void 0,this.proposedTimes=void 0,this.editingOccurrence=!1,this.editingFollowing=!1,this.initialDate=void 0,this.initialAllDay=void 0}async handleModalSaved(){this.eventLink?.edit&&this.closeEventLink(!0),this.modalOpen=!1,this.selectedEvent=void 0,this.proposedTimes=void 0,this.editingOccurrence=!1,this.editingFollowing=!1,this.initialDate=void 0,this.initialAllDay=void 0,await this.fetchData()}viewShows(e){let t=this.currentDate;if(this.viewMode===`year`)return e.getFullYear()===t.getFullYear();if(this.viewMode===`month`)return e.getFullYear()===t.getFullYear()&&e.getMonth()===t.getMonth();if(this.viewMode===`week`){let n=ne(t,this.getFirstDayOfWeek()),r=new Date(n);return r.setDate(n.getDate()+7),e>=n&&e<r}if(this.viewMode===`agenda`){let{start:n,end:r}=Gt(t);return e>=n&&e<r}return e.toDateString()===t.toDateString()}dayForViewSwitch(e){if(e===`day`||e===`week`||e===`agenda`){let e=this.displayZone.date(new Date);if(this.viewShows(e))return e}return this.currentDate}goToToday(){this.navigate(`day`,this.displayZone.date(new Date))}submitJumpDate(e){e.preventDefault();let t=e.currentTarget.querySelector(`alps-input[name="date"]`);if(!t?.reportValidity())return;let n=t.value,r=cn(n);r&&(this.renderRoot.querySelector(`.jump-date-popup`)?.close(),this.handleDateSelected(r))}setViewMode(e){this.navigate(e,this.dayForViewSwitch(e))}handleDateSelected(e){this.navigate(`day`,e),we(this.renderRoot),this.isMobile&&(this.mobileSidebarOpen=!1)}handleAddCalendar(){this.promptFields=[{id:`name`,label:this.i18nStore?.t(`calendar.calendarName`),autofocus:!0}],this.promptMode=`add`,this.promptOpen=!0}handleRenameCalendar(e){this.promptFields=[{id:`name`,label:this.i18nStore?.t(`calendar.calendarName`),value:e.name,autofocus:!0}],this.promptMode=`rename`,this.promptTarget=e,this.promptOpen=!0}handleEditCalendarProperty(e,t){this.promptFields=[{id:t,label:this.i18nStore?.t(`calendar.${t}`),value:e[t],autofocus:!0,...t===`color`?{type:`color`}:{multiline:!0}}],this.promptMode=t,this.promptTarget=e,this.promptErrors={},this.promptOpen=!0}async saveCalendarProperty(e,t,n){if(t===`description`&&n===e.description)this.promptOpen=!1;else{this.promptBusy=!0;try{await A.updateCalendar(e.path,{[t]:n}),this.promptOpen=!1,await this.fetchData()}catch{this.promptErrors={[t]:this.i18nStore?.t(`calendar.saveCalendarFailed`)??``}}finally{this.promptBusy=!1}}}async handleExportCalendar(e){let t=this.username;try{let n=await A.exportCalendar(e.path);if(this.username!==t)return;let r=URL.createObjectURL(n),i=document.createElement(`a`);i.href=r,i.download=`${e.name.trim()||`calendar`}.ics`,i.click(),setTimeout(()=>URL.revokeObjectURL(r),0)}catch{this.isConnected&&t===this.username&&this.reportFailure(`calendar.exportFailed`)}}handleDeleteCalendar(e){this.calendarToDelete=e}async _executeDeleteCalendar(){if(!this.calendarToDelete)return;let e=this.calendarToDelete,t=this.username;this.calendarToDelete=null;try{await A.deleteCalendar(e.path),this.calendars=this.calendars.filter(t=>t.path!==e.path),this.listedCalendarPaths.delete(e.path),this.username===t&&this.hiddenCalendarPaths.has(e.path)&&(!this.settingsStore||this.settingsStore.recordRead)&&this.saveHiddenCalendars([...this.hiddenCalendarPaths].filter(t=>t!==e.path)),await this.fetchData()}catch(e){console.error(`Failed to delete calendar`,e),this.reportFailure(`calendar.deleteCalendarFailed`)}}async _executeDeleteEvent(e=!0){let t=this.eventToDelete;this.eventToDelete=void 0,t&&!t.readOnly&&await this.deleteSelectedEvent(t,e,t.deleteOccurrenceId,t.deleteFollowing)}askDeleteEvent(e){if(e.readOnly)return;let t=e.role===`organizer`?!!e.canCancelFollowing:!!(e.canEditOccurrence||e.canEditFollowing);(e.canEditOccurrence||e.canCancelOccurrence||t)&&e.recurrenceId&&e.etag?this.scopeChoice={event:e,action:`delete`}:this.eventToDelete=e}askRespondToEvent(e,t){e.readOnly||(e.seriesMaster?this.scopeChoice={event:e,action:`respond`,status:t}:this.respondToEvent(e,t))}chooseScope(e,t=!1){let n=this.scopeChoice;this.scopeChoice=void 0,!n||e&&!n.event.recurrenceId||(n.action===`edit`?this.showEventEditor(n.event,e,t,n.move):n.action===`respond`?this.respondToEvent(n.event,n.status,e?n.event.recurrenceId:void 0):e?n.event.canCancelOccurrence||t&&n.event.canCancelFollowing?this.eventToDelete={...n.event,deleteOccurrenceId:n.event.recurrenceId,deleteFollowing:t}:this.deleteSelectedEvent(n.event,!1,n.event.recurrenceId,t):this.eventToDelete=n.event)}async deleteSelectedEvent(e,t,n,r=!1){try{if(e.task)(await p.deleteTask(e.task.path,{notify:t,lang:this.i18nStore?.getLanguage?.()}))?.sendFailed&&this.reportFailure(`invitations.notTold`),this.openTask?.path===e.task.path&&this.closeTaskPanel();else{let i=await A.deleteEvent(e.path,{notify:t,lang:this.i18nStore?.getLanguage?.(),...n?{recurrenceId:n,etag:e.etag,following:r}:{}});te(i,e=>this.i18nStore?.t(e))}await this.fetchData()}catch(t){n&&(R(t)||I(t))?(this.reportFailure(R(t)?`calendar.deletedElsewhere`:`calendar.saveConflict`),await this.fetchData()):(console.error(`Failed to delete event`,t),this.reportFailure(e.task?`tasks.deleteFailed`:`calendar.deleteEventFailed`))}}isShown(e){let t=this.listedCalendarPaths.has(e.calendarPath),n=!this.hiddenCalendarPaths.has(e.calendarPath);return e.task?this.showTasks&&(!t||n):t&&n}toggleTasks(){this.showTasks=!this.showTasks,un(this.showTasks),this.fetchData()}async respondToEvent(e,t,n){if(!e.readOnly)try{(await A.respondToEvent(e,t,this.i18nStore?.getLanguage?.(),n)).sendFailed&&this.reportFailure(`invitations.sendFailed`),this.refreshInvitationCount(),await this.fetchData()}catch(t){if(R(t)){this.reportFailure(e.task?`tasks.deletedElsewhere`:`calendar.deletedElsewhere`),await this.fetchData();return}console.error(`Failed to answer the invitation`,t);let n=I(t);this.reportFailure(n?`invitations.changedElsewhere`:`invitations.answerFailed`),n&&await this.fetchData()}}askToResend(e){!e.event.readOnly&&e.event.etag&&(this.resendChoice=e)}async resendInvitation(){let e=this.resendChoice;if(this.resendChoice=void 0,e?.event.etag)try{if(await A.resendInvitation(e.event.path,e.event.etag,e.recipient),!this.isConnected)return;window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(`invitations.resendRequested`),type:`success`,duration:5e3}})),await this.fetchData()}catch(e){if(!this.isConnected)return;this.reportFailure(I(e)?`invitations.changedElsewhere`:`invitations.resendFailed`),await this.fetchData()}}async completeTask(e,t=!0){if(!(e.readOnly||this.completingTask)){this.completingTask=e.path;try{let n=await p.completeTask(e.path,t,this.i18nStore?.getLanguage?.());n?.sendFailed&&this.reportFailure(`invitations.notTold`),this.openTask?.path===e.path&&!this.taskPanelEditing&&(this.openTask={...n,color:this.openTask.color}),await this.fetchData()}catch(t){if(R(t)){this.reportFailure(`tasks.deletedElsewhere`),this.openTask?.path===e.path&&this.closeTaskPanel(),await this.fetchData();return}console.error(`Failed to update task`,t),this.reportFailure(`tasks.completeFailed`)}finally{this.completingTask=``}}}async openTaskPanel(e,t=!1){if(this.openTask?.path===e.path&&this.taskPanelEditing)return;let n=this.renderRoot?.querySelector(`task-panel`);if(n&&!await n.confirmLeave())return;let r=this.events.find(t=>t.task?.path===e.path);this.openTask={...e,color:e.color??r?.color},this.taskPanelEditing=t&&!e.readOnly}closeTaskPanel(){this.openTask=void 0,this.taskPanelEditing=!1}followOpenTask(){let e=this.openTask;if(!e||this.taskPanelEditing)return;let t=this.events.find(t=>t.task?.path===e.path);t?.task&&(this.openTask={...t.task,color:t.color})}handleCheckboxKeyDown(e,t){(e.key===` `||e.key===`Enter`)&&(e.preventDefault(),e.repeat||t())}saveHiddenCalendars(e){this.hiddenCalendarPaths=new Set(e),this.settingsStore?.updateSettings({hiddenCalendars:e})}toggleCalendar(e){let t=[...this.hiddenCalendarPaths];this.saveHiddenCalendars(this.hiddenCalendarPaths.has(e)?t.filter(t=>t!==e):an([...t,e]))}async handlePromptSubmit(e){if((this.promptMode===`description`||this.promptMode===`color`)&&this.promptTarget){await this.saveCalendarProperty(this.promptTarget,this.promptMode,e.detail[this.promptMode]);return}this.promptOpen=!1;let t=e.detail.name;if(t)try{this.promptMode===`add`?await A.createCalendar(t):this.promptMode===`rename`&&this.promptTarget&&await A.renameCalendar(this.promptTarget.path,t),await this.fetchData()}catch(e){console.error(`Failed to save calendar`,e),this.reportFailure(`calendar.saveCalendarFailed`)}}handlePromptCancel(){this.promptOpen=!1}get orderedCalendars(){let e=this.settingsStore?.getState().calendarOrder;if(!e?.length)return this.calendars;let t=new Map(e.map((e,t)=>[e,t]));return this.calendars.slice().sort((n,r)=>(t.get(n.path)??e.length)-(t.get(r.path)??e.length))}get calendarOrderBlocked(){return this.savingCalendarOrder||this.calendarListingPartial&&!this.settingsStore?.recordRead}async moveCalendar(e,t,n){if(this.calendarOrderBlocked)return;let r=[...this.orderedCalendars],i=r.findIndex(e=>e.path===t.path),a=i+n;if(i<0||a<0||a>=r.length)return;let o=e.currentTarget.closest(`alps-popup`),s=o?.querySelector(`[slot="trigger"]`)?.shadowRoot?.querySelector(`button`),c=e.detail===0;o?.close();let l=r[a].path;[r[i],r[a]]=[r[a],r[i]];let u=r.map(e=>e.path),d=this.calendarListingPartial,f=this.settingsStore?.getState().calendarOrder??[],p=d?on(f,u,t.path,l,n):u;this.savingCalendarOrder=!0,this.calendarOrderAnnouncement=``;try{let e=(!d||!p&&f.length===0)&&!r.some(e=>e.delegated)&&(await A.reorderCalendars(u)).persisted;if(!e&&!p){this.reportFailure(`calendar.saveCalendarFailed`);return}e&&(this.calendars=r),d&&e||await this.settingsStore?.updateSettings({calendarOrder:e?[]:p}),this.calendarOrderAnnouncement=`${t.name}, ${a+1} / ${r.length}`,e&&this.fetchData()}catch{this.reportFailure(`calendar.saveCalendarFailed`)}finally{this.savingCalendarOrder=!1,await this.updateComplete,c&&s?.focus({preventScroll:!0})}}async toggleCalendarFreeBusy(e,t){if(!(t.includeInFreeBusy===void 0||t.readOnly||t.delegated||this.savingCalendarFreeBusy)){e.currentTarget.closest(`alps-popup`)?.close(),this.savingCalendarFreeBusy=!0;try{let{includeInFreeBusy:e}=await A.setCalendarFreeBusy(t.path,!t.includeInFreeBusy);this.calendars=this.calendars.map(n=>n.path===t.path?{...n,includeInFreeBusy:e}:n),this.fetchData()}catch{this.reportFailure(`calendar.saveCalendarFailed`)}finally{this.savingCalendarFreeBusy=!1}}}get importPending(){return!!this.importJob&&!this.importJob.result&&!this.importJob.errorKey}async startImport(e){let t=this.importTarget;if(t&&!this.importPending){this.importJob={calendar:t},this.showImportJob=!0;try{let n=await A.importCalendar(t.path,e.detail,e=>{this.importJob={calendar:t,progress:e}});this.importJob={calendar:t,result:n},n.imported&&this.isConnected&&this.fetchData()}catch(e){let n=e instanceof L?e.status:0,r=n===400?`calendar.import.invalidFile`:n===413?`calendar.import.tooLarge`:n===429?`calendar.import.busy`:`calendar.import.failed`;this.importJob={calendar:t,progress:this.importJob?.progress,errorKey:r},this.isConnected&&Be(e)&&this.fetchData()}}}renderImportStatus(){let e=this.importJob;if(!e)return``;let t=e=>this.i18nStore?.t(e),{result:n,progress:i,errorKey:a}=e,o=a?t(a):n?Mt(this.i18nStore,n):jt(this.i18nStore,i);return r`
            <alps-banner variant=${a?`error`:`info`}>
                <span role="status">${o}</span>
                <alps-button slot="action" variant="text" @click=${()=>{this.importTarget=e.calendar,this.showImportJob=!0}}>${t(`calendar.import.progressTitle`)}</alps-button>
                ${this.importPending?``:r`
                    <alps-icon-btn slot="action" icon="x" title=${t(`toast.dismiss`)}
                        @click=${()=>{this.importJob=void 0}}></alps-icon-btn>
                `}
            </alps-banner>
        `}async loadShareInvitations(e){this.shareInvitationsRead?.abort();let t=new AbortController;this.shareInvitationsRead=t;try{let n=await A.fetchShareInvitations(t.signal);e===this.fetchSeq&&!t.signal.aborted&&(this.shareInvitations=n)}catch{}finally{this.shareInvitationsRead===t&&(this.shareInvitationsRead=void 0)}}async respondToCalendarShare(e,t){if(!this.respondingToShare){this.respondingToShare=!0;try{let{calendarPath:n}=await A.respondToShare(e.path,t);if(this.shareInvitations=this.shareInvitations.filter(t=>t.path!==e.path),n&&this.isConnected&&!_e(window.location.hash)){this.linkedCalendar=n,this.pendingCalendarFocus={path:n,show:!0};let e=this.hashFor(this.viewMode,this.currentDate,this.searchQuery,this.searchScope,n);history.replaceState(history.state,``,e)}await this.fetchData()}catch(e){if(!this.isConnected)return;R(e)||this.reportFailure(`calendar.shareReplyFailed`),await this.fetchData()}finally{this.respondingToShare=!1}}}async focusCalendar({path:e,show:t},n){let r=e.replace(/\/+$/,``),i=this.calendars.find(e=>e.path.replace(/\/+$/,``)===r);if(!i||(t&&this.hiddenCalendarPaths.has(i.path)&&this.toggleCalendar(i.path),this.sidebarCollapsed=!1,this.isMobile&&(this.mobileSidebarOpen=!0),await this.updateComplete,n!==this.fetchSeq))return;let a=this.renderRoot.querySelectorAll(`.calendar-control[data-calendar-path]`);Array.from(a).find(e=>e.dataset.calendarPath===i.path)?.focus()}renderShareInvitations(){if(this.shareInvitations.length===0)return``;let e=(e,t)=>this.i18nStore?.t(e,t);return r`
            <section class="share-invitations" aria-labelledby="calendar-shares-heading" aria-busy=${this.respondingToShare}>
                <h2 id="calendar-shares-heading">${e(`calendar.shareInvitations`)}</h2>
                <ul>
                    ${u(this.shareInvitations,e=>e.path,t=>r`
                        <li aria-label=${t.name||e(`invitations.calendar`)}>
                            <div class="share-invitation-details">
                                <strong><bdi>${t.name||e(`invitations.calendar`)}</bdi></strong><br>
                                <small>${e(t.access===`read`?`calendar.readOnly`:`calendar.shareWriteAccess`)}</small>
                                ${t.owner?r`<small><bdi>${e(`calendar.shareFrom`,{owner:t.owner})}</bdi></small>`:``}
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
        `}get username(){return this.settingsStore?.getState().loginUsername||``}openSearchDates(){let e=this.searchScope===`all`?Kt():this.searchScope??Kt();this.searchDateFields=[{id:`from`,label:this.i18nStore?.t(`calendar.startDate`),value:e.from,type:`date`,autofocus:!0},{id:`to`,label:this.i18nStore?.t(`calendar.endDate`),value:e.to,type:`date`,validate:(e,t)=>qt({from:t.from,to:t.to})?void 0:this.i18nStore?.t(`calendar.invalidSearchDates`)}]}applySearchDates(e){qt(e.detail)&&(this.searchDateFields=void 0,this.navigate(this.viewMode,this.currentDate,this.searchQuery,e.detail))}currentSearchWindow(){if(this.searchQuery&&this.searchScope!==`all`)return qt(this.searchScope??Kt())}async openCalendarActions(e){this.activeKebabMenu=e.path,this.sharingMenu=void 0;let t=++this.sharingProbe;if(!(e.readOnly||e.delegated))try{let n=await A.fetchCalendarSharing(e.path);n.available&&t===this.sharingProbe&&(this.sharingMenu={calendar:e,sharees:n.sharees})}catch{}}closeCalendarActions(e){this.activeKebabMenu===e.path&&(this.activeKebabMenu=null,this.sharingProbe++,this.sharingMenu=void 0)}openCalendarSharing(e){let t=this.sharingMenu;e.currentTarget.closest(`alps-popup`)?.close(),this.sharingDialog=t}openCalendarStorage(e,t){let n=e.currentTarget.closest(`alps-popup`);this.storageDialogTrigger=n?.querySelector(`[slot="trigger"]`)?.shadowRoot?.querySelector(`button`)??void 0,this.storageDialogCalendarPath=t.path,n?.close()}closeCalendarStorage(){this.storageDialogTrigger?.focus({preventScroll:!0}),this.storageDialogTrigger=void 0,this.storageDialogCalendarPath=void 0}renderCalendarMenu(e,t,n,i,a){let o=!e.readOnly&&!e.delegated,s=[[!e.readOnly&&this.settingsStore?r`
                    <button type="button" class="dropdown-item" @click=${t=>{t.currentTarget.closest(`alps-popup`)?.close(),this.settingsStore.updateSettings({defaultEventCalendar:e.path===a?``:e.path})}}>
                        ${F(e.path===a?`starFour`:`starFourFill`)}
                        <span class="item-text">${this.i18nStore?.t(e.path===a?`calendar.clearDefaultForNewEvents`:`calendar.setDefaultForNewEvents`)}</span>
                    </button>
                `:null,...o?[r`
                        <button type="button" class="dropdown-item" @click=${t=>{let n=t.target.closest(`alps-popup`);n&&n.close(),this.handleRenameCalendar(e)}}>
                            ${F(`pen`)} <span class="item-text">${this.i18nStore?.t(`calendar.rename`)}</span>
                        </button>
                    `,r`
                        <button type="button" class="dropdown-item" @click=${t=>{t.currentTarget.closest(`alps-popup`)?.close(),this.handleEditCalendarProperty(e,`description`)}}>
                            ${F(`fileText`)} <span class="item-text">${this.i18nStore?.t(`calendar.description`)}</span>
                        </button>
                    `,r`
                        <button type="button" class="dropdown-item" @click=${t=>{t.currentTarget.closest(`alps-popup`)?.close(),this.handleEditCalendarProperty(e,`color`)}}>
                            ${F(`palette`)} <span class="item-text">${this.i18nStore?.t(`calendar.color`)}</span>
                        </button>
                    `]:[]],[e.readOnly?null:r`
                    <button type="button" class="dropdown-item" ?disabled=${this.importPending} @click=${t=>{t.currentTarget.closest(`alps-popup`)?.close(),this.importTarget=e,this.showImportJob=!1}}>
                        ${F(`file`)} <span class="item-text">${this.i18nStore?.t(`calendar.import.title`)}</span>
                    </button>
                `,r`
                    <button type="button" class="dropdown-item" @click=${t=>{t.currentTarget.closest(`alps-popup`)?.close(),this.handleExportCalendar(e)}}>
                        ${F(`downloadSimple`)} <span class="item-text">${this.i18nStore?.t(`calendar.exportCalendar`)}</span>
                    </button>
                `,r`
                    <button type="button" class="dropdown-item" @click=${t=>this.openCalendarStorage(t,e)}>
                        ${F(`archiveBox`)} <span class="item-text">${this.i18nStore?.t(`calendar.storage.title`)}</span>
                    </button>
                `],n.length>1?[r`
                    <button type="button" class="dropdown-item" ?disabled=${this.calendarOrderBlocked||t===0}
                        @click=${t=>this.moveCalendar(t,e,-1)}>
                        ${F(`caretUp`)} <span class="item-text">${this.i18nStore?.t(`folderList.moveUp`)}</span>
                    </button>
                `,r`
                    <button type="button" class="dropdown-item" ?disabled=${this.calendarOrderBlocked||t===n.length-1}
                        @click=${t=>this.moveCalendar(t,e,1)}>
                        ${F(`caretDown`)} <span class="item-text">${this.i18nStore?.t(`folderList.moveDown`)}</span>
                    </button>
                `]:[],[o&&e.includeInFreeBusy!==void 0?r`
                    <button type="button" class="dropdown-item" aria-pressed=${e.includeInFreeBusy}
                        ?disabled=${this.savingCalendarFreeBusy}
                        @click=${t=>this.toggleCalendarFreeBusy(t,e)}>
                        ${F(e.includeInFreeBusy?`check`:`minus`)}
                        <span class="item-text">${this.i18nStore?.t(`calendar.includeInFreeBusy`)}</span>
                    </button>
                `:null,o&&this.sharingMenu?.calendar.path===e.path?r`
                    <button type="button" class="dropdown-item" @click=${this.openCalendarSharing}>
                        ${F(`userPlus`)} <span class="item-text">${this.i18nStore?.t(`folderList.share`)}</span>
                    </button>
                `:null],o&&i>1&&!be(e.path)?[r`
                    <button type="button" class="dropdown-item text-danger" @click=${t=>{let n=t.target.closest(`alps-popup`);n&&n.close(),this.handleDeleteCalendar(e)}}>
                        ${F(`trash`)} <span class="item-text">${this.i18nStore?.t(`calendar.delete`)}</span>
                    </button>
                `]:[]],c=!1;return s.map(e=>{if(!e.some(Boolean))return f;let t=c?r`<hr class="dropdown-divider">`:f;return c=!0,r`${t}${e}`})}render(){let e=this.orderedCalendars,t=Intl.DateTimeFormat().resolvedOptions().timeZone||`UTC`,n=this.getToolbarZoneChoices(t),a=this.i18nStore?.t(`calendar.displayZoneIs`,{zone:this.displayZone.name||t})??``,o=e.filter(e=>!e.delegated).length,s=this.scopeChoice,c=s&&Jt[s.action],l=s?.action===`delete`,d=s?.action===`respond`&&!s.event.canRespondOccurrence,p=s?.action===`delete`?!!(s.event.canEditOccurrence||s.event.canCancelOccurrence):!!s?.event.canEditOccurrence,ee=s?.action===`delete`?s.event.role===`organizer`?!!s.event.canCancelFollowing:!!(s.event.canEditOccurrence||s.event.canEditFollowing):!!s?.event.canEditFollowing,m=s!=null&&s.action!==`respond`&&!p,te=s?.action===`edit`&&!!s.move&&!!(s.event.seriesMaster??s.event).seriesDetailsOnly,g=s!=null&&s.action!==`respond`&&!m&&ee,_=this.eventToDelete?.deleteOccurrenceId,v=this.eventToDelete?.deleteFollowing,re=!_&&this.eventToDelete?.seriesMaster,y=re||this.eventToDelete,b=y?.task?`tasks.deleteTask`:v?`calendar.deleteFollowing`:_?`calendar.deleteOccurrence`:re?`calendar.deleteSeries`:`calendar.deleteEvent`,x=y?.seriesMaster?.ended??y?.ended,S=v&&this.scheduling!==`server`&&!x,ae=this.i18nStore?.t(`calendar.months.${this.currentDate.getMonth()}`),C=this.promptMode===`add`?`calendar.addCalendar`:this.promptMode===`rename`?`calendar.renameCalendar`:`calendar.${this.promptMode}`,oe=this.currentDate.getFullYear(),se=this.getFirstDayOfWeek(),w;this.searchQuery||(this.viewMode===`agenda`&&(w=Gt(this.currentDate)),this.viewMode===`week`&&this.isMobile&&(w=Gt(ne(this.currentDate,se))));let T=Ht.map(e=>({value:e,label:this.i18nStore?.t(`calendar.${e}`)})),ce=``;ce=this.searchQuery?this.i18nStore?.t(`calendar.searchResults`):w?new Intl.DateTimeFormat(this.i18nStore?.getIntlLanguage?.(),{month:`short`,day:`numeric`,year:`numeric`}).formatRange(w.start,new Date(w.end-1)):this.viewMode===`year`?oe.toString():this.viewMode===`day`?`${this.currentDate.getDate()} ${ae}`:ae;let le=w&&ue(w.start,w.end,this.displayZone),E=this.events.filter(e=>this.isShown(e)&&(!le||le(e))).map(e=>this.pushUpdatedEvents.has(rt(e))?{...e,pushUpdated:!0}:e),D=this.currentSearchWindow(),O=this.settingsStore?.getState()?.defaultEventCalendar??``,de=this.i18nStore?.t(`calendar.defaultForNewEvents`),k=this.eventLink?.edit&&this.linkedEvent&&!this.linkedEvent.readOnly?this.linkedEvent:void 0,fe=k?!k.canEditOccurrence&&!!k.canEditFollowing:this.editingFollowing,pe=k?!!k.canEditOccurrence||fe:this.editingOccurrence,me=k??this.selectedEvent;return r`
            <app-header 
                currentTab="calendar"
                .username=${this.username}
                .isMobile=${this.isMobile}
                .searchQuery=${this.searchQuery}
                @toggle-sidebar=${()=>this.mobileSidebarOpen=!this.mobileSidebarOpen}
                @search-submit=${e=>{this.navigate(this.viewMode,this.currentDate,e.detail.value,this.searchScope)}}
            ></app-header>
            <div class="app-container ${this.sidebarCollapsed&&!this.isMobile?`collapsed`:``} ${this.isSidebarDragging?`dragging`:``}" style="${!this.sidebarCollapsed&&!this.isMobile?`--sidebar-width: ${this.sidebarWidth}px;`:``}">
                <div class="layout ${this.isMobile?`mobile`:``} ${this.openTask?`panel-open`:``}">
                    <alps-sidebar 
                        class="${this.isMobile?`mobile-sidebar`:`desktop-sidebar`} ${this.mobileSidebarOpen?`open`:``}"
                        .isMobile=${this.isMobile}
                        .isOpen=${this.mobileSidebarOpen}
                        .collapsed=${this.sidebarCollapsed&&!this.isMobile}
                        .width=${this.sidebarWidth}
                        @toggle-collapse=${()=>{let e=!this.sidebarCollapsed;this.sidebarCollapsed=e,this.settingsStore&&this.settingsStore.updateSettings({sidebarCollapsed:e})}}
                        @sidebar-resize=${e=>{let t=e.detail.newWidth;t<Zt?(this.sidebarCollapsed||(this.sidebarCollapsed=!0,this.settingsStore&&this.settingsStore.updateSettings({sidebarCollapsed:!0})),this.sidebarWidth=Yt):(this.sidebarCollapsed&&(this.sidebarCollapsed=!1,this.settingsStore&&this.settingsStore.updateSettings({sidebarCollapsed:!1})),this.sidebarWidth=Math.min(Math.max(t,180),Xt))}}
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
                                @click=${()=>this.openCreateModal()}
                            >${this.i18nStore?.t(`calendar.addEvent`)}</alps-create-button>
                        </alps-toolbar>
                        <alps-sidebar-content class="sidebar-content">
                            <div class="sidebar-scroll-content">
                                <div class="calendars-list">
                                    <alps-sidebar-heading heading=${this.i18nStore?.t(`calendar.myCalendars`)??``}></alps-sidebar-heading>
                                    <span class="calendar-order-status" role="status">${this.calendarOrderAnnouncement}</span>
                                    ${u(e,e=>e.path,(t,n)=>r`
                                        <div class="calendar-item" @click=${()=>this.toggleCalendar(t.path)}>
                                            <!-- The calendar's checkbox: one Tab stop, named by
                                                 the calendar. Not the whole row, which also
                                                 holds the calendar's menu. -->
                                            <div class="calendar-control"
                                                role="checkbox"
                                                tabindex="0"
                                                data-calendar-path=${t.path}
                                                aria-label=${t.name}
                                                aria-describedby=${i(t.description||t.delegated?`calendar-description-${n}`:void 0)}
                                                aria-checked=${this.hiddenCalendarPaths.has(t.path)?`false`:`true`}
                                                @keydown=${e=>this.handleCheckboxKeyDown(e,()=>this.toggleCalendar(t.path))}
                                            >
                                                <div class="calendar-checkbox ${this.hiddenCalendarPaths.has(t.path)?``:`checked`}" style="--cal-color: ${t.color}; --cal-text: ${h(t.color)}">
                                                    ${this.hiddenCalendarPaths.has(t.path)?``:F(`check`)}
                                                </div>
                                                <span>
                                                    <bdi>${t.name}</bdi>
                                                    ${t.description||t.delegated?r`
                                                        <span id=${`calendar-description-${n}`}>
                                                            ${t.description?r`<span class="calendar-description" title=${t.description}><bdi>${t.description}</bdi></span>`:``}
                                                            ${t.delegated?r`<span class="calendar-description">${this.i18nStore?.t(`calendar.delegated`)}</span>`:``}
                                                        </span>
                                                    `:``}
                                                </span>
                                                ${t.readOnly?r`
                                                    <span class="calendar-lock" role="img" aria-label=${this.i18nStore?.t(`calendar.readOnly`)} title=${this.i18nStore?.t(`calendar.readOnly`)}>
                                                        ${F(`lock`)}
                                                    </span>
                                                `:``}
                                            </div>

                                            ${!t.readOnly&&t.path===O?r`
                                                <span class="calendar-default" role="img" aria-label=${de} title=${de}>
                                                    ${F(`starFourFill`)}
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
                                                    ${this.renderCalendarMenu(t,n,e,o,O)}
                                                </alps-popup>
                                            </div>
                                        </div>
                                    `)}
                                    <div class="calendar-item tasks-toggle" @click=${this.toggleTasks}>
                                        <div class="calendar-control"
                                            role="checkbox"
                                            tabindex="0"
                                            aria-checked=${this.showTasks?`true`:`false`}
                                            @keydown=${e=>this.handleCheckboxKeyDown(e,()=>this.toggleTasks())}
                                        >
                                            <div class="calendar-checkbox ${this.showTasks?`checked`:``}" style="--cal-color: var(--text-secondary, #4b5563)">
                                                ${this.showTasks?F(`check`):``}
                                            </div>
                                            <span>${this.i18nStore?.t(`tasks.title`)}</span>
                                        </div>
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
                    ${this.notConfigured?r`<alps-banner role="status">${this.i18nStore?.t(`calendar.notConfigured`)}</alps-banner>`:``}
                    ${this.renderImportStatus()}
                    ${this.renderShareInvitations()}
                    <div class="toolbar">
                        <div class="toolbar-left">
                            <h2>${ce} <span class="sub-title">${this.viewMode!==`year`&&!w?oe:``}</span></h2>
                        </div>
                        ${this.isMobile?``:r`
                        <div class="toolbar-center">
                            <alps-toggle
                                label=${this.i18nStore?.t(`calendar.view`)}
                                .options=${T}
                                .value=${this.viewMode}
                                @change=${e=>this.setViewMode(e.detail.value)}
                            ></alps-toggle>
                        </div>
                        `}
                        <div class="toolbar-right" style="display: flex; align-items: center; gap: 8px;">
                            <calendar-zone-picker .value=${this.getToolbarDisplayZone()} .choices=${n}
                                label=${this.i18nStore?.t(`calendar.displayZone`)??``} description=${a}
                                empty=${this.i18nStore?.t(`calendar.noZones`)??``}
                                @zone-change=${this.handleToolbarDisplayZoneChange}></calendar-zone-picker>
                            <alps-popup class="invitations-popup" align="end" position="bottom"
                                style="--popup-width: min(30rem, calc(100vw - 24px)); --popup-max-width: calc(100vw - 24px);"
                                @invitations-updated=${()=>void this.refreshInvitationCount(!1)}
                                @popup-open=${()=>this.renderRoot.querySelector(`calendar-invitations-page`)?.refresh()}>
                            <button type="button" slot="trigger" class="invitations-link"
                                aria-label=${this.i18nStore?.t(`invitations.inboxTitle`)}
                                aria-haspopup="dialog"
                                aria-describedby=${i(this.invitationCount===void 0?void 0:`invitation-count-description`)}
                                title=${this.i18nStore?.t(`invitations.inboxTitle`)}>
                                <span aria-hidden="true">${F(`tray`)}</span>
                                ${this.invitationCount?r`<span class="invitation-count" aria-hidden="true">${this.invitationCount.toLocaleString(this.i18nStore?.getIntlLanguage?.())}</span>`:``}
                            </button>
                            <calendar-invitations-page compact></calendar-invitations-page>
                            </alps-popup>
                            ${this.invitationCount===void 0?``:r`
                                <span hidden id="invitation-count-description">${this.i18nStore?.t(`invitations.inboxPending`,{count:this.invitationCount})}</span>
                            `}
                            ${this.push.render()}
                            <alps-popup class="jump-date-popup" align="end" position="bottom"
                                style="--popup-width: min(22rem, calc(100vw - 24px)); --popup-min-width: 0; --popup-max-width: calc(100vw - 24px);"
                                @popup-open=${this.focusJumpDate}>
                                <alps-icon-btn slot="trigger" icon="calendarBlank" title=${this.i18nStore?.t(`calendar.jumpToDate`)}
                                    aria-haspopup="dialog"></alps-icon-btn>
                                <form class="jump-date-form" role="dialog" aria-label=${this.i18nStore?.t(`calendar.jumpToDate`)}
                                    @submit=${this.submitJumpDate}>
                                    <alps-input inputId="calendar-jump-date" name="date" type="date"
                                        label=${this.i18nStore?.t(`calendar.date`)} required
                                        .value=${j(this.currentDate)}></alps-input>
                                    <alps-button type="submit" variant="primary">${this.i18nStore?.t(`calendar.jumpToDate`)}</alps-button>
                                </form>
                            </alps-popup>
                            <alps-icon-btn 
                                icon="arrowsClockwise" 
                                title="${this.i18nStore?.t(`mailboxPage.refresh`)}" 
                                ?spinning=${this.isSpinning}
                                @animationiteration=${this.handleSpinIteration}
                                @click=${()=>{this.fetchData(),this.refreshInvitationCount(!1)}}
                            ></alps-icon-btn>
                            <alps-nav-buttons 
                                label="${this.i18nStore?.t(`calendar.today`)}"
                                @previous=${()=>this.changeDate(-1)}
                                @center=${()=>this.goToToday()}
                                @next=${()=>this.changeDate(1)}
                            ></alps-nav-buttons>
                        </div>
                    </div>

                    ${this.searchQuery?r`
                        <div class="search-dates">
                            <alps-button @click=${this.openSearchDates}>${this.i18nStore?.t(`calendar.searchDates`)}</alps-button>
                            <button type="button" class="search-scope" aria-pressed=${this.searchScope===`all`}
                                @click=${()=>this.navigate(this.viewMode,this.currentDate,this.searchQuery,this.searchScope===`all`?void 0:`all`)}>
                                ${this.i18nStore?.t(`calendar.searchAllDates`)}
                            </button>
                            ${D?r`
                                <bdi>${new Intl.DateTimeFormat(this.i18nStore?.getIntlLanguage?.(),{dateStyle:`medium`}).formatRange(D.start,D.last)}</bdi>
                            `:``}
                        </div>
                    `:``}
                    <div class="calendar-row">
                        <div class="calendar-body"
                            @reschedule-event=${e=>this.openEditModal(e.detail.event,e.detail.move)}
                            @open-task=${e=>void this.openTaskPanel(e.detail.task)}
                            @respond-event=${e=>this.askRespondToEvent(e.detail.event,e.detail.status)}
                            @resend-invitation=${e=>this.askToResend(e.detail)}
                            @move-event=${e=>this.openMoveModal(e.detail.event)}>
                            ${this.searchQuery||w?r`
                                <calendar-list-view
                                    .events=${E}
                                    .emptyLabel=${w?this.i18nStore?.t(`calendar.emptyAgenda`):void 0}
                                    @edit-event=${e=>this.openEditModal(e.detail.event)}
                                    @delete-event=${e=>this.askDeleteEvent(e.detail.event)}
                                ></calendar-list-view>
                            `:r`
                                ${this.viewMode===`year`?r`
                                    <calendar-year-view 
                                    .year=${oe}
                                    .events=${E}
                                    .weekStart=${this.getFirstDayOfWeek()}
                                    @date-selected=${e=>this.handleDateSelected(e.detail.date)}
                                ></calendar-year-view>
                            `:``}
                            ${this.viewMode===`month`?r`
                                <calendar-month-view 
                                    .date=${this.currentDate} 
                                    .events=${E}
                                    .createAllowed=${this.canCreateEvent}
                                    .weekStart=${this.getFirstDayOfWeek()}
                                    .compact=${this.isMobile}
                                    @create-event=${e=>this.openCreateModal(e.detail.date,e.detail.allDay)}
                                    @show-day-events=${e=>this.navigate(`agenda`,e.detail.date)}
                                    @edit-event=${e=>this.openEditModal(e.detail.event)}
                                    @delete-event=${e=>this.askDeleteEvent(e.detail.event)}
                                ></calendar-month-view>
                            `:``}
                            ${this.viewMode===`week`?r`
                                <calendar-week-view 
                                    .date=${this.currentDate} 
                                    .events=${E}
                                    .createAllowed=${this.canCreateEvent}
                                    .weekStart=${this.getFirstDayOfWeek()}
                                    @create-event=${e=>this.openCreateModal(e.detail.date,e.detail.allDay,e.detail.hour)}
                                    @edit-event=${e=>this.openEditModal(e.detail.event)}
                                    @delete-event=${e=>this.askDeleteEvent(e.detail.event)}
                                ></calendar-week-view>
                            `:``}
                                ${this.viewMode===`day`?r`
                                    <calendar-day-view 
                                        .date=${this.currentDate} 
                                        .events=${E}
                                        .createAllowed=${this.canCreateEvent}
                                        @create-event=${e=>this.openCreateModal(e.detail.date,e.detail.allDay,e.detail.hour)}
                                        @edit-event=${e=>this.openEditModal(e.detail.event)}
                                        @delete-event=${e=>this.askDeleteEvent(e.detail.event)}
                                    ></calendar-day-view>
                                `:``}
                            `}
                        </div>
                        ${this.openTask?r`
                            <task-panel
                                .task=${this.openTask}
                                ?editing=${this.taskPanelEditing}
                                ?back=${this.isMobile}
                                ?pending=${this.completingTask===this.openTask.path}
                                .lists=${this.taskLists}
                                .scheduling=${this.scheduling}
                                @edit=${()=>{this.taskPanelEditing=!0}}
                                @cancel-edit=${()=>{this.taskPanelEditing=!1,this.followOpenTask()}}
                                @close=${()=>this.closeTaskPanel()}
                                @saved=${e=>{this.openTask={...e.detail.task,color:this.openTask?.color},this.taskPanelEditing=!1,this.fetchData()}}
                                @conflict=${()=>void this.fetchData()}
                                @toggle-complete=${e=>void this.completeTask(e.detail.task,e.detail.done)}
                                @delete=${e=>{let t=e.detail.task;this.eventToDelete={path:t.path,readOnly:t.readOnly,task:t}}}
                            ></task-panel>
                        `:f}
                    </div>
                    ${this.isMobile?r`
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

            </div>

            <calendar-event-modal
                .open=${!!k||this.modalOpen}
                .event=${pe?me:me?.seriesMaster??me}
                .proposedTimes=${k?void 0:this.proposedTimes}
                .editingSeries=${!pe&&!!me?.seriesMaster}
                .editingOccurrence=${pe}
                .editingFollowing=${fe}
                .initialDate=${this.initialDate}
                .initialHour=${this.initialHour}
                .initialAllDay=${this.initialAllDay}
                .calendars=${this.calendars}
                .defaultEventCalendar=${O}
                .scheduling=${this.scheduling}
                @close=${this.handleModalClose}
                @saved=${this.handleModalSaved}
                @conflict=${()=>void this.fetchData()}
            ></calendar-event-modal>

            ${this.eventToMove?this.renderMoveDialog(this.eventToMove):``}

            ${this.eventLink&&!k?this.renderEventLink():``}

            ${this.resendChoice?r`
                <ui-confirm
                    .heading=${this.i18nStore?.t(`invitations.resend`)??``}
                    .confirmText=${this.i18nStore?.t(`invitations.resend`)??``}
                    @confirm=${()=>void this.resendInvitation()}
                    @cancel=${()=>this.resendChoice=void 0}
                >${Le(this.i18nStore,this.resendChoice.event.seriesMaster||this.resendChoice.event.rrule?`invitations.resendSeriesConfirm`:`invitations.resendConfirm`,{recipient:Re(this.resendChoice.recipient)})}</ui-confirm>
            `:``}

            ${c?r`
                <ui-confirm
                    .heading=${this.i18nStore?.t(c.heading)??``}
                    .message=${d?``:this.i18nStore?.t(te?`calendar.seriesCannotMove`:`calendar.chooseOccurrenceScope`)??``}
                    .confirmText=${this.i18nStore?.t(d?c.series:m?c.following:c.occurrence)??``}
                    .secondaryText=${d||te?void 0:this.i18nStore?.t(c.series)}
                    .isDanger=${l}
                    @confirm=${()=>this.chooseScope(!d,m)}
                    @secondary=${()=>this.chooseScope(!1)}
                    @cancel=${()=>this.scopeChoice=void 0}
                >
                    ${g&&c.following?r`
                        <alps-button slot="extra-action" variant="text" @click=${()=>this.chooseScope(!0,!0)}>
                            ${this.i18nStore?.t(c.following)}
                        </alps-button>
                    `:``}
                </ui-confirm>
            `:``}

            ${this.searchDateFields?r`
                <ui-prompt
                    .heading=${this.i18nStore?.t(`calendar.searchDates`)}
                    .confirmText=${this.i18nStore?.t(`calendar.applySearchDates`)}
                    .fields=${this.searchDateFields}
                    @submit=${this.applySearchDates}
                    @cancel=${()=>this.searchDateFields=void 0}
                ></ui-prompt>
            `:``}

            ${this.importTarget?r`
                <calendar-import-modal .calendar=${this.importTarget}
                    .importing=${this.showImportJob&&this.importPending}
                    .progress=${this.showImportJob?this.importJob?.progress:void 0}
                    .result=${this.showImportJob?this.importJob?.result:void 0}
                    .errorKey=${this.showImportJob?this.importJob?.errorKey??``:``}
                    @close-import=${()=>{this.importTarget=void 0}}
                    @start-import=${this.startImport}
                ></calendar-import-modal>
            `:``}

            ${this.sharingDialog?r`
                <calendar-share-dialog .calendar=${this.sharingDialog.calendar} .sharees=${this.sharingDialog.sharees}
                    @close-calendar-sharing=${()=>{this.sharingDialog=void 0}}
                ></calendar-share-dialog>
            `:``}

            ${(()=>{let e=this.storageDialogCalendarPath?this.calendars.find(e=>e.path===this.storageDialogCalendarPath):void 0;return e?r`
                    <calendar-storage-dialog
                        .i18nStore=${this.i18nStore}
                        .calendar=${e}
                        .homeQuota=${this.calendarHomeQuota}
                        .baseHash=${this.hashFor(this.viewMode,this.currentDate,this.searchQuery,this.searchScope)}
                        @close-calendar-storage=${this.closeCalendarStorage}
                    ></calendar-storage-dialog>
                `:``})()}

            ${this.promptOpen?r`
                <ui-prompt 
                    heading=${this.i18nStore?.t(C)}
                    .fields=${this.promptFields}
                    .busy=${this.promptBusy}
                    .errors=${this.promptErrors}
                    @submit=${this.handlePromptSubmit} 
                    @cancel=${this.handlePromptCancel}
                ></ui-prompt>
            `:``}

            ${this.calendarToDelete?r`
                <ui-confirm
                    heading="${this.i18nStore?.t(`calendar.deleteCalendar`)}"
                    .message=${this.i18nStore?.t(`calendar.deleteCalendarConfirm`,{name:this.calendarToDelete.name})??``}
                    confirmText="${this.i18nStore?.t(`calendar.delete`)}"
                    isDanger
                    @confirm=${this._executeDeleteCalendar}
                    @cancel=${()=>this.calendarToDelete=null}
                ></ui-confirm>
            `:``}

            ${y&&(y.task?xe(y.task,this.scheduling):S||ie(y,this.scheduling))?r`
                <ui-confirm
                    class="delete-meeting"
                    heading="${this.i18nStore?.t(b)}"
                    message="${this.i18nStore?.t(y.task?y.task.role===`organizer`?`tasks.deleteTellAssignees`:`tasks.deleteTellAssigner`:y.role===`organizer`?`invitations.deleteTellGuests`:`invitations.deleteTellOrganizer`)}"
                    confirmText="${this.i18nStore?.t(`invitations.deleteAndTell`)}"
                    secondaryText="${this.i18nStore?.t(`invitations.deleteOnly`)}"
                    isDanger
                    @confirm=${()=>this._executeDeleteEvent(!0)}
                    @secondary=${()=>this._executeDeleteEvent(!1)}
                    @cancel=${()=>this.eventToDelete=void 0}
                ></ui-confirm>
            `:y?r`
                <ui-confirm
                    heading="${this.i18nStore?.t(b)}"
                    .message=${this.i18nStore?.t(y.task?`tasks.deleteTaskConfirm`:re?`calendar.deleteSeriesConfirm`:`calendar.deleteEventConfirm`)??``}
                    confirmText="${this.i18nStore?.t(`calendar.delete`)}"
                    isDanger
                    @confirm=${()=>this._executeDeleteEvent()}
                    @cancel=${()=>this.eventToDelete=void 0}
                ></ui-confirm>
            `:``}
        `}renderMoveDialog(e){let t=e=>this.i18nStore?.t(e)??``,n=O(e.seriesMaster??e,this.calendars),i=t(`calendar.calendar`),a=t(`calendar.chooseOccurrenceScope`),o=e.canMoveFollowing&&!!e.recurrenceId;return r`<ui-modal class="move-event-modal" heading=${t(e.seriesMaster&&!o?`calendar.moveSeries`:`calendar.moveEvent`)}
            ?dismissible=${!this.moving} @cancel=${()=>{this.eventToMove=void 0}}>
            ${o?r`
                <label for="event-move-scope">${a}</label>
                <alps-select id="event-move-scope" label=${a} .value=${this.moveScope}
                    .options=${[{value:``,label:``,disabled:!0},{value:`series`,label:t(`calendar.moveSeries`)},{value:`following`,label:t(`calendar.moveFollowing`)}]} ?disabled=${this.moving}
                    @change=${e=>{this.moveScope=e.target.value===`following`?`following`:`series`}}>
                </alps-select>
            `:``}
            <label for="event-move-calendar">${i}</label>
            <alps-select id="event-move-calendar" label=${i} .value=${this.moveCalendarPath}
                .options=${[{value:``,label:t(`calendar.chooseMoveCalendar`),disabled:!0},...n.map(e=>({value:e.path,label:e.name}))]}
                @change=${e=>{this.moveCalendarPath=e.target.value}}
                ?disabled=${this.moving}
            ></alps-select>
            ${this.moveError?r`<p role="alert">${t(this.moveError)}</p>`:``}
            <div slot="actions">
                <alps-button variant="text" ?disabled=${this.moving} @click=${()=>{this.eventToMove=void 0}}>${t(`general.cancel`)}</alps-button>
                <alps-button variant="primary" ?disabled=${this.moving||o&&!this.moveScope||!n.some(e=>e.path===this.moveCalendarPath)}
                    ?spinning=${this.moving} @click=${this.moveEvent}>${t(`calendar.move`)}</alps-button>
            </div>
        </ui-modal>`}renderEventLink(){let e=this.linkedEvent,t=e=>this.i18nStore?.t(e)??``,n=this.hashFor(this.viewMode,this.currentDate,this.searchQuery,this.searchScope);return r`<ui-modal class="event-link-modal" heading=${t(`calendar.eventDetails`)} @cancel=${()=>this.closeEventLink()}>
            ${e?r`
                <calendar-event-preview .event=${e} .showActions=${!1}></calendar-event-preview>
                ${e.readOnly?r`<p>${t(`calendar.readOnly`)}</p>`:``}
            `:this.eventLinkFailed?r`<p role="alert">${t(`calendar.eventLinkUnavailable`)}</p>`:r`<p role="status">${t(`calendar.loadingEventLink`)}</p>`}
            <div slot="actions">
                <alps-button variant="text" @click=${()=>this.closeEventLink()}>${t(`calendar.backToCalendar`)}</alps-button>
                ${e&&!e.readOnly?r`
                    <alps-button variant="primary" @click=${()=>{window.location.hash=V(n,st(e,!0))}}>${t(`calendar.editEvent`)}</alps-button>
                `:``}
            </div>
        </ui-modal>`}};P([l({context:M})],$.prototype,`i18nStore`,void 0),P([l({context:Fe})],$.prototype,`settingsStore`,void 0),P([d()],$.prototype,`calendars`,void 0),P([d()],$.prototype,`calendarHomeQuota`,void 0),P([d()],$.prototype,`storageDialogCalendarPath`,void 0),P([d()],$.prototype,`savingCalendarOrder`,void 0),P([d()],$.prototype,`savingCalendarFreeBusy`,void 0),P([d()],$.prototype,`calendarOrderAnnouncement`,void 0),P([d()],$.prototype,`importTarget`,void 0),P([d()],$.prototype,`importJob`,void 0),P([d()],$.prototype,`showImportJob`,void 0),P([d()],$.prototype,`events`,void 0),P([c({context:g}),d()],$.prototype,`displayZone`,void 0),P([d()],$.prototype,`toolbarDisplayZoneOverride`,void 0),P([d()],$.prototype,`invitationCount`,void 0),P([d()],$.prototype,`pushUpdatedEvents`,void 0),P([d()],$.prototype,`currentDate`,void 0),P([d()],$.prototype,`viewMode`,void 0),P([d()],$.prototype,`loading`,void 0),P([d()],$.prototype,`isSpinning`,void 0),P([d()],$.prototype,`modalOpen`,void 0),P([d()],$.prototype,`selectedEvent`,void 0),P([d()],$.prototype,`eventToMove`,void 0),P([d()],$.prototype,`moveCalendarPath`,void 0),P([d()],$.prototype,`moveScope`,void 0),P([d()],$.prototype,`moveError`,void 0),P([d()],$.prototype,`moving`,void 0),P([d()],$.prototype,`eventLink`,void 0),P([d()],$.prototype,`linkedEvent`,void 0),P([d()],$.prototype,`eventLinkFailed`,void 0),P([d()],$.prototype,`proposedTimes`,void 0),P([d()],$.prototype,`editingOccurrence`,void 0),P([d()],$.prototype,`editingFollowing`,void 0),P([d()],$.prototype,`scopeChoice`,void 0),P([d()],$.prototype,`resendChoice`,void 0),P([d()],$.prototype,`initialDate`,void 0),P([d()],$.prototype,`initialHour`,void 0),P([d()],$.prototype,`initialAllDay`,void 0),P([d()],$.prototype,`hiddenCalendarPaths`,void 0),P([d()],$.prototype,`showTasks`,void 0),P([d()],$.prototype,`openTask`,void 0),P([d()],$.prototype,`taskPanelEditing`,void 0),P([d()],$.prototype,`completingTask`,void 0),P([d()],$.prototype,`taskLists`,void 0),P([d()],$.prototype,`searchQuery`,void 0),P([d()],$.prototype,`searchScope`,void 0),P([d()],$.prototype,`searchDateFields`,void 0),P([d()],$.prototype,`sidebarWidth`,void 0),P([d()],$.prototype,`sidebarCollapsed`,void 0),P([d()],$.prototype,`isMobile`,void 0),P([d()],$.prototype,`mobileSidebarOpen`,void 0),P([d()],$.prototype,`shareInvitations`,void 0),P([d()],$.prototype,`respondingToShare`,void 0),P([d()],$.prototype,`promptOpen`,void 0),P([d()],$.prototype,`promptFields`,void 0),P([d()],$.prototype,`promptBusy`,void 0),P([d()],$.prototype,`promptErrors`,void 0),P([d()],$.prototype,`promptMode`,void 0),P([d()],$.prototype,`promptTarget`,void 0),P([d()],$.prototype,`calendarToDelete`,void 0),P([d()],$.prototype,`eventToDelete`,void 0),P([d()],$.prototype,`scheduling`,void 0),P([d()],$.prototype,`activeKebabMenu`,void 0),P([d()],$.prototype,`sharingMenu`,void 0),P([d()],$.prototype,`sharingDialog`,void 0),P([d()],$.prototype,`isSidebarDragging`,void 0),P([d()],$.prototype,`notConfigured`,void 0),$=P([o(`calendar-page`)],$);export{$ as CalendarPage};