import{Bt as e,Ct as t,Ft as n,Ht as r,It as i,Lt as a,Ot as o,Rt as s,St as c,Vt as l,_ as u,_t as d,at as f,bt as p,c as m,ct as ee,dt as h,ft as g,gt as _,ht as v,i as te,it as y,l as b,lt as x,mt as ne,ot as re,pt as S,r as ie,rt as C,s as w,st as ae,u as oe,ut as se,v as ce,vt as le,wt as ue,xt as de,y as fe,yt as pe,zt as me}from"./index-CHvcwNFp.js";import{S as T,_ as E,a as he,b as D,c as ge,d as O,f as k,m as _e,p as A,s as ve,u as j,v as M}from"./lit-C1JpwTAY.js";import{a as N,h as ye,n as P,t as F,x as I}from"./alps-button-H5COMUOI.js";import{_ as be,a as xe,i as Se,o as Ce,t as we,u as Te,x as Ee}from"./settings-store-CciMZ8-e.js";import{c as L,n as De,o as R}from"./fetch-utils-CaDblP9o.js";import"./task-modal-DWkN2hii.js";import{t as Oe}from"./ui-confirm-LkXd7w5b.js";import"./alps-input-C633juMT.js";import"./alps-address-input-DvuJuUwp.js";import"./alps-icon-btn-BwmEpHDF.js";import{t as ke}from"./alps-popup-DYyegJbh.js";function Ae(e){let t=e.get(`eventPath`),n=e.get(`eventUID`);if(t&&n)return{path:t,uid:n,occurrence:e.get(`occurrence`)||void 0,edit:e.get(`edit`)===`1`}}function je(e,t){let[n,r]=e.split(`?`),i=new URLSearchParams(r);return i.set(`eventPath`,t.path),i.set(`eventUID`,t.uid),t.occurrence?i.set(`occurrence`,t.occurrence):i.delete(`occurrence`),t.edit?i.set(`edit`,`1`):i.delete(`edit`),`${n}?${i}`}function Me(e,t=!1){return{path:e.path,uid:e.uid,occurrence:e.recurrenceId,edit:t}}var Ne=0,z=class extends E{constructor(...e){super(...e),this.options=[],this.value=``,this.label=``,this.name=`alps-toggle-${++Ne}`}static{this.styles=[P,T`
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
  `]}render(){return D`
      <div class="group" role="radiogroup" aria-label=${this.label||M}>
        ${this.options.map(e=>D`
          <label>
            <input
              type="radio"
              name=${this.name}
              .value=${e.value}
              .checked=${he(this.value===e.value)}
              @change=${()=>this._select(e.value)}
            >${e.label}
          </label>
        `)}
      </div>
    `}_select(e){this.value!==e&&(this.value=e,this.dispatchEvent(new CustomEvent(`change`,{detail:{value:e}})))}};F([O({type:Array})],z.prototype,`options`,void 0),F([O({type:String})],z.prototype,`value`,void 0),F([O({type:String})],z.prototype,`label`,void 0),z=F([k(`alps-toggle`)],z);function Pe(e,t){let n=S(e),r=new Intl.DateTimeFormat(t,n?{dateStyle:`medium`,timeZone:`UTC`}:{dateStyle:`medium`,timeStyle:`medium`}),i=new Date(e.start),a=new Date(e.end);n&&a>i&&a.setUTCDate(a.getUTCDate()-1);let o=r.format(i),s=r.format(a);return o===s?o:`${o} – ${s}`}function Fe(e,t){return!!e&&!!t&&e.frequency===t.frequency&&e.interval===t.interval&&e.count===t.count&&e.untilDate===t.untilDate&&(e.weekdays??[]).join(`,`)===(t.weekdays??[]).join(`,`)}function Ie(e){if(!e)return``;let t=[`FREQ=${e.frequency}`];return e.interval>1&&t.push(`INTERVAL=${e.interval}`),e.weekdays?.length&&t.push(`BYDAY=${e.weekdays.join(`,`)}`),e.count&&t.push(`COUNT=${e.count}`),e.untilDate&&t.push(`UNTIL=${e.untilDate.replaceAll(`-`,``)}`),t.join(`;`)}function Le(e){return(e??[]).map(e=>`${e.amount} ${e.unit} (${e.when})`).join(`, `)}function Re(e,t,n,r){let i=[],a=(e,t,n=``,r=``)=>{n!==r&&i.push({key:e,label:t,draft:n,latest:r})},o=t.role!==`attendee`&&(!t.organizer||t.role===`organizer`);if(a(`summary`,`calendar.summary`,e.summary,t.summary),Date.parse(e.start)!==Date.parse(t.start)||Date.parse(e.end)!==Date.parse(t.end)||S(e)!==S(t)){let a=e=>{let t=Pe(e,n);return S(e)&&r?`${r} · ${t}`:t},o=a(e),s=a(t);i.push({key:`time`,label:`calendar.conflict.dateTime`,draft:o===s?`${e.start} – ${e.end}`:o,latest:o===s?`${t.start} – ${t.end}`:s})}if(a(`location`,`calendar.location`,e.location,t.location),e.conferenceLink!==void 0&&o&&a(`conferenceLink`,`calendar.meetingLink`,e.conferenceLink,t.conferenceLink),e.classification!==void 0&&a(`classification`,`calendar.classification`,e.classification,t.classification),e.reminders!==void 0&&a(`reminders`,`calendar.reminders.title`,Le(e.reminders),Le(t.reminders)),a(`description`,`calendar.description`,e.description,t.description),e.recurrenceId||(e.repeatDraft?Fe(e.repeatDraft,t.repeat)||i.push({key:`rrule`,label:`calendar.repeat`,draft:Ie(e.repeatDraft),latest:t.rrule||Ie(t.repeat)}):a(`rrule`,`calendar.repeat`,e.rrule,t.rrule)),e.attendees&&o){let n=e=>(e??[]).map(re).sort().join(`, `);a(`attendees`,`invitations.guests`,n(e.attendees),n(t.attendees))}return i}function ze(e,t,n){let r={etag:t,resolveFields:n,recurrenceId:e.recurrenceId,following:e.following,notify:e.notify,lang:e.lang};for(let t of n)switch(t){case`time`:Object.assign(r,{start:e.start,end:e.end,allDay:e.allDay,timeZone:e.timeZone});break;case`rrule`:Object.assign(r,{rrule:e.rrule,repeatDraft:e.repeatDraft});break;case`reminders`:r.reminders=e.reminders?.map(({amount:e,unit:t,when:n})=>({amount:e,unit:t,when:n}));break;case`attendees`:r.attendees=e.attendees;break;case`conferenceLink`:r.conferenceLink=e.conferenceLink;break;case`classification`:r.classification=e.classification;break;default:r[t]=e[t]}return r}function Be(e,t){let n=new Intl.DateTimeFormat(e,{hour:`numeric`,minute:`2-digit`,hourCycle:`h12`,timeZone:`UTC`}),r=t?n:new Intl.DateTimeFormat(e,{hour:`2-digit`,minute:`2-digit`,hourCycle:`h23`,timeZone:`UTC`}),i=(e,t=0)=>new Date(Date.UTC(2e3,0,1,e,t)),a=t=>t.normalize(`NFKC`).replace(/\p{Bidi_Control}/gu,``).replace(/\s+/g,` `).trim().toLocaleLowerCase(e),o=e=>a(n.formatToParts(i(e)).find(e=>e.type===`dayPeriod`)?.value??``),s=[{marker:o(1),offset:0},{marker:o(13),offset:12},...[`a.m.`,`a.m`,`am`,`a`].map(e=>({marker:e,offset:0})),...[`p.m.`,`p.m`,`pm`,`p`].map(e=>({marker:e,offset:12}))].filter(({marker:e})=>e).sort((e,t)=>t.marker.length-e.marker.length),c=new Intl.NumberFormat(e,{useGrouping:!1}),l=Array.from({length:10},(e,t)=>a(c.format(t))),u=e=>String(e).padStart(2,`0`);return{format(e){if(!e)return``;let[t,n]=e.split(`:`).map(Number);return r.format(i(t,n))},parse(e){let n=[...a(e)].map(e=>{let t=l.indexOf(e);return t<0?e:String(t)}).join(``),r;for(let e of s){if(n.startsWith(e.marker))n=n.slice(e.marker.length).trim();else if(n.endsWith(e.marker))n=n.slice(0,-e.marker.length).trim();else continue;r=e.offset;break}let i=/^(\d{1,2})[.:,](\d{2})$/.exec(n),o=/^(\d{1,2})(\d{2})?$/.exec(n),c=i??o;if(!c)return;let d=Number(c[1]),f=Number(c[2]??`0`);if(!(f>59||d>23)){if(r!==void 0){if(d<1||d>12)return;d=d%12+r}else if(t&&d>=1&&d<=12)return;return`${u(d)}:${u(f)}`}}}}var Ve=typeof Intl.supportedValuesOf==`function`?Intl.supportedValuesOf(`timeZone`):[],He=[`DAILY`,`WEEKLY`,`MONTHLY`,`YEARLY`],Ue=[`MO`,`TU`,`WE`,`TH`,`FR`,`SA`,`SU`],We=9999;function Ge(e,t){return e.frequency===t?.frequency&&e.interval===t.interval&&e.count===t.count&&e.untilDate===t.untilDate&&(e.weekdays??[]).join(`,`)===(t.weekdays??[]).join(`,`)}function Ke(e){let t=e?.replace(/^"|"$/g,``);return!!t&&!t.startsWith(`W/`)}var B=class extends E{constructor(...e){super(...e),this.editingSeries=!1,this.editingOccurrence=!1,this.editingFollowing=!1,this.calendars=[],this.defaultEventCalendar=``,this.open=!1,this.scheduling=`email`,this.summary=``,this.location=``,this.conferenceLink=``,this.classification=``,this.calendarPath=``,this.description=``,this.startDate=``,this.startTime=``,this.endDate=``,this.endTime=``,this.timeDrafts={},this.invalidTimes={},this.isAllDay=!1,this.isSaving=!1,this.rruleFreq=``,this.originalRRule=``,this.repeatInterval=`1`,this.repeatDays=[],this.repeatEnd=`never`,this.repeatCount=`1`,this.repeatUntil=``,this.repeatCreationZone=`UTC`,this.browserZone=`UTC`,this.reminders=[],this.remindersChanged=!1,this.attendees=[],this.askNotify=!1,this.calendarChosen=!1,this.clock=new r(this)}static{this.styles=[P,Oe,T`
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
            .repeat-zone {
                font-size: 0.875rem;
                color: var(--text-secondary, #4b5563);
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
        `]}updated(e){if(e.has(`open`)&&this.open){let e=e=>e.toString().padStart(2,`0`);if(this.calendarChosen=!1,this.askNotify=!1,this.conversion=void 0,this.conflict=void 0,this.timeDrafts={},this.invalidTimes={},this.announcedTimeError=void 0,this.resetRepeat(),this.attendees=(this.event?.attendees??[]).map(re),this.conferenceLink=this.event?.conferenceLink??``,this.classification=this.event?.classification??``,this.reminders=this.event?.reminders??[],this.remindersChanged=!1,this.event){this.summary=this.event.summary||``,this.location=this.event.location||``,this.description=this.event.description||``,this.calendarPath=this.event.calendarPath||(this.calendars.length>0?this.calendars[0].path:``);let t=S(this.event);if(this.isAllDay=t,t){let t=new Date(this.event.start);this.startDate=`${t.getUTCFullYear()}-${e(t.getUTCMonth()+1)}-${e(t.getUTCDate())}`,this.startTime=`00:00`;let n=new Date(this.event.end);n.setUTCDate(n.getUTCDate()-1),this.endDate=`${n.getUTCFullYear()}-${e(n.getUTCMonth()+1)}-${e(n.getUTCDate())}`,this.endDate<this.startDate&&(this.endDate=this.startDate),this.endTime=`00:00`}else if(this.event.floating)this.startDate=this.event.start.slice(0,10),this.startTime=this.event.start.slice(11,16),this.endDate=this.event.end.slice(0,10),this.endTime=this.event.end.slice(11,16);else{let t=new Date(this.event.start);this.startDate=`${t.getFullYear()}-${e(t.getMonth()+1)}-${e(t.getDate())}`,this.startTime=`${e(t.getHours())}:${e(t.getMinutes())}`;let n=new Date(this.event.end);this.endDate=`${n.getFullYear()}-${e(n.getMonth()+1)}-${e(n.getDate())}`,this.endTime=`${e(n.getHours())}:${e(n.getMinutes())}`}}else{this.summary=``,this.location=``,this.description=``,this.calendarPath=this.initialCalendarPath();let t=this.initialDate?new Date(this.initialDate):new Date;if(this.initialAllDay===void 0?this.initialDate&&t.getHours()===0&&t.getMinutes()===0:this.initialAllDay)this.isAllDay=!0,this.startDate=`${t.getFullYear()}-${e(t.getMonth()+1)}-${e(t.getDate())}`,this.startTime=`00:00`,this.endDate=this.startDate,this.endTime=`00:00`;else{this.isAllDay=!1,this.initialDate||(t.setMinutes(0,0,0),t.setHours(t.getHours()+1)),this.startDate=`${t.getFullYear()}-${e(t.getMonth()+1)}-${e(t.getDate())}`,this.startTime=`${e(t.getHours())}:${e(t.getMinutes())}`;let n=Ce(this.settingsStore?.getState().calendarEventDuration),r=new Date(t.getTime()+n*6e4);this.endDate=`${r.getFullYear()}-${e(r.getMonth()+1)}-${e(r.getDate())}`,this.endTime=`${e(r.getHours())}:${e(r.getMinutes())}`}}}else this.open&&!this.event&&(e.has(`calendars`)||e.has(`defaultEventCalendar`))&&(this.calendarChosen&&this.canSaveToCalendar||(this.calendarChosen=!1,this.calendarPath=this.initialCalendarPath()))}handleCancel(){this.open=!1,this.dispatchEvent(new CustomEvent(`close`))}formTimes(){if(this.isAllDay){let e=new Date(`${this.endDate}T00:00:00.000Z`);return e.setUTCDate(e.getUTCDate()+1),{start:`${this.startDate}T00:00:00.000Z`,end:e.toISOString()}}if(this.event?.floating){let{start:e,end:t}=this.wallTimes();return{start:this.event.start.slice(0,16)===e?this.event.start:`${e}:00`,end:this.event.end.slice(0,16)===t?this.event.end:`${t}:00`}}return{start:new Date(`${this.startDate}T${this.startTime||`00:00`}`).toISOString(),end:new Date(`${this.endDate}T${this.endTime||`00:00`}`).toISOString()}}setStart(e){Object.assign(this,e),this.startDate&&this.endDate<this.startDate&&(this.endDate=this.startDate),!this.isAllDay&&this.startDate&&this.endDate===this.startDate&&this.startTime&&this.endTime&&this.endTime<this.startTime&&(this.endTime=this.startTime,(this.timeDrafts.end!==void 0||this.invalidTimes.end)&&(this.timeDrafts={...this.timeDrafts,end:void 0},this.invalidTimes={...this.invalidTimes,end:!1},this.announcedTimeError===`end`&&(this.announcedTimeError=void 0)))}get timeEntry(){return Be(this.i18nStore?.getIntlLanguage?.(),this.clock.hour12)}updateTimeDraft(e,t){this.timeDrafts={...this.timeDrafts,[e]:t},this.invalidTimes[e]&&this.timeEntry.parse(t)&&(this.invalidTimes={...this.invalidTimes,[e]:!1},this.announcedTimeError===e&&(this.announcedTimeError=void 0))}commitTime(e){let t=this.timeDrafts[e];if(t===void 0)return!0;let n=this.timeEntry.parse(t);return this.invalidTimes={...this.invalidTimes,[e]:n===void 0},n!==void 0&&(this.timeDrafts={...this.timeDrafts,[e]:void 0},e===`start`?this.setStart({startTime:n}):this.endTime=n,!0)}timeLabel(e){return this.i18nStore?.t(e===`start`?`calendar.startTime`:`calendar.endTime`)}renderTimeField(e,t,n){let r=`event-${e}-time`,i=n.format(`13:15`);return D`
            <div class="form-group">
                <label for=${r}>${this.i18nStore?.t(`calendar.time`)}</label>
                <alps-input
                    id=${r}
                    label=${this.timeLabel(e)}
                    input-dir="ltr"
                    input-mode=${this.clock.hour12?`text`:`decimal`}
                    placeholder=${i}
                    .errorMessage=${this.invalidTimes[e]?this.i18nStore?.t(`calendar.invalidTime`,{example:i}):``}
                    .value=${this.timeDrafts[e]??n.format(t)}
                    required
                    @input=${t=>this.updateTimeDraft(e,t.target.value)}
                    @change=${()=>{this.announcedTimeError=this.commitTime(e)?void 0:e}}
                ></alps-input>
            </div>
        `}endsBeforeStart(){if(this.isAllDay)return this.endDate<this.startDate;if(this.newTimedRepeat||this.event?.floating){let{start:e,end:t}=this.wallTimes();return t<e}let{start:e,end:t}=this.formTimes();return new Date(t).getTime()<new Date(e).getTime()}get othersMeeting(){let e=this.event;return e?.role===`attendee`||!!e?.organizer&&e.role!==`organizer`}writableEventCalendars(){return ue(this.calendars.filter(g))}initialCalendarPath(){let e=this.writableEventCalendars();return e.find(e=>e.path===this.defaultEventCalendar)?.path??e[0]?.path??``}get canSaveToCalendar(){let e=this.calendars.find(e=>e.path===this.calendarPath);return this.event?!this.event.readOnly&&!e?.readOnly:!!e&&!e.readOnly&&g(e)}resetRepeat(){this.browserZone=Intl.DateTimeFormat().resolvedOptions().timeZone||`UTC`,this.repeatCreationZone=this.browserZone;let e=He.find(e=>this.event?.rrule===`FREQ=${e}`);this.openedRepeat=this.event?.repeat??(e?{frequency:e,interval:1}:void 0);let t=this.openedRepeat;this.rruleFreq=t?.frequency??(this.event?.rrule?`CUSTOM`:``),this.repeatInterval=String(t?.interval??1),this.repeatDays=t?.weekdays??[],this.repeatEnd=t?.untilDate?`until`:t?.count?`count`:`never`,this.repeatCount=String(t?.count??1),this.repeatUntil=t?.untilDate??``}repeatDraft(){let e=He.find(e=>e===this.rruleFreq);if(!e||this.editingOccurrence)return;let t={frequency:e,interval:Number(this.repeatInterval)},n=Ue.filter(e=>this.repeatDays.includes(e));return e===`WEEKLY`&&n.length&&(t.weekdays=n),this.repeatEnd===`count`&&(t.count=Number(this.repeatCount)),this.repeatEnd===`until`&&(t.untilDate=this.repeatUntil),t}get newTimedRepeat(){return!this.event?.path&&!this.isAllDay&&He.some(e=>e===this.rruleFreq)}wallTimes(){return{start:`${this.startDate}T${this.startTime||`00:00`}`,end:`${this.endDate}T${this.endTime||`00:00`}`}}validRepeat(){for(let e of this.shadowRoot.querySelectorAll(`.repeat-options input`))if(!e.reportValidity())return e.focus(),!1;return!0}async handleSave(){if(this.conflict||this.isSaving||(this.shadowRoot?.querySelector(`alps-address-input.guests`)?.commitPending(),!this.summary.trim()||!this.startDate||!this.endDate))return;if(!this.isAllDay){let e=this.commitTime(`start`),t=this.commitTime(`end`);if(!e||!t){await this.updateComplete,this.renderRoot.querySelector(e?`#event-end-time`:`#event-start-time`)?.focus();return}}let e=this.conferenceLink.trim(),t=this.shadowRoot?.querySelector(`#event-conference-link`);if(t&&(t.setCustomValidity(e&&!_(e)?this.i18nStore.t(`calendar.invalidMeetingLink`,{http:`http://`,https:`https://`}):``),!t.reportValidity()))return;let n=this.shadowRoot?.querySelector(`calendar-reminder-editor`);if(n&&!n.reportValidity()||!this.validRepeat())return;if(this.endsBeforeStart()){window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(`calendar.endBeforeStart`),type:`error`,duration:8e3}}));return}if(!this.canSaveToCalendar)return;let r=!!this.event?.ended&&new Date(this.formTimes().end)<=new Date;this.event?.path&&!this.othersMeeting&&p({...this.event,ended:r},this.scheduling)?this.askNotify=!0:await this.save()}draftInput(e){let t=this.repeatDraft(),n=this.newTimedRepeat?this.repeatCreationZone:void 0,r=!t?.untilDate||this.isAllDay===(this.event?S(this.event):!1),i=!this.editingOccurrence&&(this.rruleFreq===`CUSTOM`||t&&r&&Ge(t,this.openedRepeat)),a=i?void 0:t,{start:o,end:s}=n?this.wallTimes():this.formTimes(),c=this.conferenceLink.trim();return{summary:this.summary,location:this.location,conferenceLink:this.othersMeeting||c===(this.event?.conferenceLink??``)?void 0:c?_(c):``,classification:this.classification===(this.event?.classification??``)?void 0:this.classification,description:this.description,start:o,end:s,timeZone:n,allDay:this.isAllDay,calendarPath:this.calendarPath,rrule:i?this.event?.rrule:void 0,repeatDraft:a,recurrenceId:this.editingOccurrence?this.event?.recurrenceId:void 0,following:this.editingFollowing||void 0,reminders:this.remindersChanged?this.reminders:void 0,etag:this.event?.etag,attendees:this.othersMeeting||this.editingOccurrence?void 0:this.attendees.map(d).filter(e=>e!==null),notify:e,lang:this.i18nStore?.getLanguage?.()}}finishSave(){this.open=!1,this.dispatchEvent(new CustomEvent(`saved`))}async save(e,t){if(this.askNotify=!1,!this.canSaveToCalendar)return;this.isSaving=!0;let n=this.conflict?.draft;try{n??=this.draftInput(e);let r=t??n;(this.event&&this.event.path?await x.updateEvent(this.event.path,r):await x.createEvent(n))?.sendFailed&&window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(`invitations.notTold`),type:`error`,duration:8e3}})),this.finishSave()}catch(e){if(this.event?.path&&n&&L(e)){this.conflict={draft:n,choices:{}},this.dispatchEvent(new CustomEvent(`conflict`));return}let r=R(e),i=e instanceof y,a=!!(t??n)?.repeatDraft&&e instanceof De&&e.status===400;r||i||a||console.error(`Failed to save event`,e),r&&(this.conflict=void 0,this.dispatchEvent(new CustomEvent(`conflict`)));let o=r?`calendar.deletedElsewhere`:i?`calendar.repeatWallTimeInvalid`:a?`calendar.repeatInvalid`:`calendar.saveEventFailed`;window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(o),type:`error`,duration:8e3}}))}finally{this.isSaving=!1}}openConversion(){this.conversion={timeZone:this.browserZone===`UTC`?``:this.browserZone,wallTime:this.browserZone===`UTC`?``:this.localClock(this.event.start,this.browserZone)}}localClock(e,t){return new Intl.DateTimeFormat(`en-GB`,{hour:`2-digit`,minute:`2-digit`,second:`2-digit`,hourCycle:`h23`,timeZone:t}).format(new Date(e))}async convertSeries(e){let t=this.event,n=this.conversion;if(!t?.etag||!n?.timeZone||e&&!n.preview||this.isSaving)return;this.isSaving=!0;let r={etag:t.etag,timeZone:n.timeZone,wallTime:n.wallTime,lang:this.i18nStore?.getLanguage?.()};try{if(e)(await x.convertSeriesZone(t.path,r,!0)).sendFailed&&window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(`invitations.notTold`),type:`error`,duration:8e3}})),this.open=!1,this.dispatchEvent(new CustomEvent(`saved`));else{let e=await x.convertSeriesZone(t.path,r,!1);this.conversion={timeZone:e.timeZone,wallTime:e.wallTime,preview:e}}}catch(e){let t=R(e),r=t||L(e);r&&this.dispatchEvent(new CustomEvent(`conflict`));let i=t?`calendar.deletedElsewhere`:r?`calendar.saveConflict`:e instanceof f?`calendar.seriesZoneUnsupported`:e instanceof y?`calendar.repeatWallTimeInvalid`:`calendar.saveEventFailed`;this.conversion={...n,preview:void 0,error:this.i18nStore?.t(i)}}finally{this.isSaving=!1}}renderConversion(e){let t=e=>this.i18nStore?.t(e),n=()=>{this.isSaving||(this.conversion=void 0)},r=(e,t)=>{let n;try{n=new Intl.DateTimeFormat(this.i18nStore?.getLanguage?.(),{dateStyle:`medium`,timeStyle:`short`,timeZone:t})}catch{}return D`<ul>${e.map(e=>D`
                <li><bdi>${n?.formatRange(new Date(e.start),new Date(e.end))??`${e.start} – ${e.end}`}</bdi></li>
            `)}</ul>`};return D`
            <ui-modal .heading=${t(`calendar.convertSeriesZone`)??``} .dismissible=${!this.isSaving} @cancel=${n}>
                <div class="zone-conversion">
                    <div class="form-group">
                        <label for="series-target-zone">${t(`calendar.repeatTimeZone`)}</label>
                        <input id="series-target-zone" list="series-time-zones" dir="ltr" .value=${e.timeZone}
                            ?disabled=${this.isSaving} @input=${e=>{this.conversion={timeZone:e.target.value,wallTime:``}}}>
                        <datalist id="series-time-zones">
                            ${Ve.map(e=>D`<option value=${e}></option>`)}
                        </datalist>
                    </div>
                    <div class="form-group">
                        <label for="series-wall-time">${t(`calendar.startTime`)}</label>
                        <input id="series-wall-time" type="time" step="1" .value=${e.wallTime}
                            ?disabled=${this.isSaving} @input=${t=>{this.conversion={timeZone:e.timeZone,wallTime:t.target.value}}}>
                    </div>
                    ${e.error?D`<p role="alert">${e.error}</p>`:``}
                    ${e.preview?D`
                        <h3>${t(`calendar.seriesZoneBefore`)}</h3>
                        ${r(e.preview.before,e.preview.timeZone)}
                        <h3>${t(`calendar.seriesZoneAfter`)}</h3>
                        ${r(e.preview.after,e.preview.timeZone)}
                        ${this.event?.attendees?.length&&!this.event.ended?D`<p>${t(`calendar.seriesZoneNotify`)}</p>`:``}
                    `:``}
                </div>
                <alps-button slot="actions" variant="text" @click=${n} ?disabled=${this.isSaving}>
                    ${t(`general.cancel`)}
                </alps-button>
                ${e.preview?D`
                    <alps-button slot="actions" variant="primary" @click=${()=>this.convertSeries(!0)}
                        ?disabled=${this.isSaving} ?spinning=${this.isSaving}>${t(`calendar.confirmSeriesZone`)}</alps-button>
                `:D`
                    <alps-button slot="actions" variant="primary" @click=${()=>this.convertSeries(!1)}
                        ?disabled=${this.isSaving||!e.timeZone} ?spinning=${this.isSaving}>${t(`calendar.previewSeriesZone`)}</alps-button>
                `}
            </ui-modal>
        `}renderRepeatOptions(){return!this.rruleFreq||this.rruleFreq===`CUSTOM`?``:D`
            <div class="repeat-options">
                ${this.newTimedRepeat?D`
                    <div class="form-group">
                        <label for="event-repeat-time-zone">${this.i18nStore?.t(`calendar.repeatTimeZone`)}</label>
                        <alps-select id="event-repeat-time-zone" label=${this.i18nStore?.t(`calendar.repeatTimeZone`)??``}
                            .value=${this.repeatCreationZone}
                            .options=${[...new Set([this.browserZone,`UTC`])].map(e=>({value:e,label:e}))}
                            @change=${e=>this.repeatCreationZone=e.target.value}></alps-select>
                    </div>
                `:``}
                <div class="form-group">
                    <label for="event-repeat-interval">${this.i18nStore?.t(`calendar.repeatInterval`)}</label>
                    <input id="event-repeat-interval" name="repeatInterval" type="number" min="1" max=${We}
                        required .value=${this.repeatInterval}
                        @input=${e=>this.repeatInterval=e.target.value}>
                </div>
                ${this.rruleFreq===`WEEKLY`?D`
                    <fieldset class="form-group">
                        <legend>${this.i18nStore?.t(`calendar.repeatOn`)}</legend>
                        <div class="repeat-days">
                            ${Ue.map((e,t)=>D`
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
                    ${[[`never`,`calendar.repeatForever`],[`count`,`calendar.repeatAfter`],[`until`,`calendar.repeatUntil`]].map(([e,t])=>D`
                        <div class="repeat-choice">
                            <input id="event-repeat-end-${e}" name="repeatEnd" value=${e} type="radio"
                                .checked=${this.repeatEnd===e} @change=${()=>this.repeatEnd=e}>
                            <label for="event-repeat-end-${e}">${this.i18nStore?.t(t)}</label>
                        </div>
                    `)}
                    ${this.repeatEnd===`count`?D`
                        <label for="event-repeat-count">${this.i18nStore?.t(`calendar.repeatCount`)}</label>
                        <input id="event-repeat-count" name="repeatCount" type="number" min="1" max=${We}
                            required .value=${this.repeatCount}
                            @input=${e=>this.repeatCount=e.target.value}>
                    `:this.repeatEnd===`until`?D`
                        <label for="event-repeat-until">${this.i18nStore?.t(`calendar.repeatLastDate`)}</label>
                        <input id="event-repeat-until" name="repeatUntil" type="date" required
                            min=${this.isAllDay?this.startDate:``} .value=${this.repeatUntil}
                            @input=${e=>this.repeatUntil=e.target.value}>
                    `:``}
                </fieldset>
                ${!this.isAllDay&&!this.newTimedRepeat&&(this.rruleFreq===`WEEKLY`||this.repeatEnd===`until`)?D`
                    <p class="repeat-zone">${Ee(this.i18nStore,`calendar.repeatZone`,{zone:D`<bdi>${this.event?.repeatZone||`UTC`}</bdi>`})}</p>
                `:``}
            </div>
        `}async reviewLatest(){let e=this.event,t=this.conflict;if(!e?.path||!t||t.loading)return;let n={...t,loading:!0,error:void 0};this.conflict=n;try{let r=await x.fetchEvent(e.path,t.draft.recurrenceId);if(!this.open||this.conflict!==n)return;this.conflict=r.uid===e.uid&&r.recurrenceId===t.draft.recurrenceId?{draft:t.draft,latest:r,choices:{}}:{draft:t.draft,choices:{},error:`calendar.deletedElsewhere`}}catch(e){if(!this.open||this.conflict!==n)return;this.conflict={...t,loading:!1,error:R(e)?`calendar.deletedElsewhere`:`calendar.conflict.reviewFailed`}}}differences(e){return e.latest?Re(e.draft,e.latest,this.i18nStore?.getIntlLanguage?.(),this.i18nStore?.t(`calendar.allDay`)):[]}async saveResolution(){let e=this.conflict,t=e?.latest;if(!e||!t||this.isSaving)return;let n=this.differences(e);if(n.some(({key:t})=>!e.choices[t]))return;let r=n.filter(({key:t})=>e.choices[t]===`draft`).map(({key:e})=>e);r.length===0?this.finishSave():!t.readOnly&&Ke(t.etag)&&await this.save(void 0,ze(e.draft,t.etag,r))}renderConflict(e){let t=e=>this.i18nStore?.t(e)??e,n=this.differences(e),r=!e.latest?.readOnly&&Ke(e.latest?.etag);return D`<section class="conflict-review" aria-labelledby="event-conflict-heading">
            <h3 id="event-conflict-heading">${t(`calendar.conflict.title`)}</h3>
            ${e.latest?D`
                ${n.map(n=>D`<div class="conflict-field">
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
                ${n.length?``:D`<p>${t(`calendar.conflict.same`)}</p>`}
                ${r?``:D`<p>${t(e.latest.readOnly?`calendar.readOnly`:`calendar.conflict.needsVersion`)}</p>`}
            `:D`
                <p role="alert">${t(e.error??`calendar.saveConflict`)}</p>
                <div class="buttons">
                    <alps-button class="review-latest" @click=${this.reviewLatest} ?disabled=${e.loading??!1}
                        ?spinning=${e.loading??!1}>${t(`calendar.conflict.reviewLatest`)}</alps-button>
                </div>
            `}
        </section>`}render(){if(!this.open)return D``;if(this.conversion)return this.renderConversion(this.conversion);let e=this.editingFollowing?`calendar.editFollowing`:this.editingOccurrence?`calendar.editOccurrence`:this.editingSeries?`calendar.editSeries`:this.event?`calendar.editEvent`:`calendar.newEvent`,t=this.event?this.calendars:this.writableEventCalendars(),n=this.timeEntry,r=this.announcedTimeError&&this.i18nStore?.t(`calendar.invalidTime`,{example:n.format(`13:15`)}),i=new Map(this.event?.attendees?.map(e=>[e.email.toLowerCase(),this.i18nStore?.t(`invitations.statuses.${l(e.status)}`)??``])),a=Array.from(C,([e,t])=>({value:e,label:this.i18nStore?.t(t)??t})),o=this.event?.classification;return o&&!C.has(o)&&a.push({value:o,label:o}),D`
            <ui-modal 
                heading="${this.i18nStore?.t(e)}"
                width="450px"
                ?dismissible=${!this.isSaving}
                @cancel=${this.handleCancel}
            >
                ${this.conflict?this.renderConflict(this.conflict):``}
                <div ?inert=${!!this.conflict} ?hidden=${!!this.conflict?.latest}>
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

                ${t.length>1?D`
                    <div class="form-group">
                        <label for="event-calendar">${this.i18nStore?.t(`calendar.calendar`)}</label>
                        <alps-select
                            id="event-calendar"
                            label=${this.i18nStore?.t(`calendar.calendar`)}
                            .value=${this.calendarPath}
                            .options=${t.map(e=>({value:e.path,label:e.name}))}
                            @change=${e=>{this.calendarChosen=!0,this.calendarPath=e.target.value}}
                            ?disabled=${!!this.event}
                        ></alps-select>
                    </div>
                `:``}

                ${this.editingOccurrence?``:this.othersMeeting?D`
                    <div class="form-group organized-by">
                        ${Ee(this.i18nStore,`invitations.organizedBy`,{name:this.event?.organizer?be(this.event.organizer.name,this.event.organizer.email):``})}
                    </div>
                `:D`
                    <div class="form-group">
                        <label for="event-guests">${this.i18nStore?.t(`invitations.guests`)}</label>
                        <alps-address-input
                            id="event-guests"
                            class="guests"
                            label=${this.i18nStore?.t(`invitations.guests`)}
                            .addresses=${this.attendees}
                            .addressNotes=${i}
                            @addresses-changed=${e=>{this.attendees=e.detail.addresses}}
                        ></alps-address-input>
                    </div>
                `}

                <div class="form-row">
                    <div class="form-group">
                        <label for="event-start-date">${this.i18nStore?.t(`calendar.startDate`)}</label>
                        <alps-input 
                            id="event-start-date"
                            label=${this.i18nStore?.t(`calendar.startDate`)}
                            type="date"
                            .value=${this.startDate} 
                            @input=${e=>this.setStart({startDate:e.target.value})}
                        ></alps-input>
                    </div>
                    ${this.isAllDay?``:this.renderTimeField(`start`,this.startTime,n)}
                </div>

                <div class="form-row">
                    <div class="form-group">
                        <label for="event-end-date">${this.i18nStore?.t(`calendar.endDate`)}</label>
                        <alps-input 
                            id="event-end-date"
                            label=${this.i18nStore?.t(`calendar.endDate`)}
                            type="date"
                            .value=${this.endDate} 
                            @input=${e=>this.endDate=e.target.value}
                        ></alps-input>
                    </div>
                    ${this.isAllDay?``:this.renderTimeField(`end`,this.endTime,n)}
                </div>
                <div role="status" class="time-announcement">
                    ${!this.isAllDay&&this.announcedTimeError&&r?D`<span>${this.timeLabel(this.announcedTimeError)}</span> ${r}`:``}
                </div>

                <div class="form-group" style="display: flex; align-items: center; gap: 8px;">
                    <input type="checkbox" id="allday-checkbox" .checked=${this.isAllDay} ?disabled=${this.editingFollowing}
                        @change=${e=>this.setStart({isAllDay:e.target.checked})}>
                    <label for="allday-checkbox" style="margin-bottom: 0; cursor: pointer;">${this.i18nStore?.t(`calendar.allDay`)}</label>
                </div>

                ${this.editingOccurrence?``:D`<div class="form-group">
                    <label for="event-repeat">${this.i18nStore?.t(`calendar.repeat`)}</label>
                    <alps-select
                        id="event-repeat"
                        label=${this.i18nStore?.t(`calendar.repeat`)}
                        .value=${this.rruleFreq}
                        .options=${[{value:``,label:this.i18nStore?.t(`calendar.repeatNone`)},{value:`DAILY`,label:this.i18nStore?.t(`calendar.repeatDaily`)},{value:`WEEKLY`,label:this.i18nStore?.t(`calendar.repeatWeekly`)},{value:`MONTHLY`,label:this.i18nStore?.t(`calendar.repeatMonthly`)},{value:`YEARLY`,label:this.i18nStore?.t(`calendar.repeatYearly`)},...this.event?.rrule&&!this.openedRepeat?[{value:`CUSTOM`,label:this.i18nStore?.t(`calendar.repeatCustom`)}]:[]]}
                        @change=${e=>this.rruleFreq=e.target.value}
                    ></alps-select>
                </div>
                ${this.renderRepeatOptions()}
                ${this.event?.utcRepeat&&this.event.etag&&this.canSaveToCalendar&&!this.othersMeeting?D`
                    <alps-button variant="text" @click=${this.openConversion} ?disabled=${this.isSaving}>
                        ${this.i18nStore?.t(`calendar.convertSeriesZone`)}
                    </alps-button>
                `:``}`}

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

                ${this.othersMeeting?``:D`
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
                </div>

                <div class="form-group">
                    <label for="event-classification">${this.i18nStore?.t(`calendar.classification`)}</label>
                    <alps-select
                        id="event-classification"
                        label=${this.i18nStore?.t(`calendar.classification`)}
                        .value=${this.classification}
                        .options=${a}
                        @change=${e=>this.classification=e.target.value}
                    ></alps-select>
                </div>

                <calendar-reminder-editor
                    .i18nStore=${this.i18nStore}
                    .reminders=${this.reminders}
                    .otherReminders=${this.event?.otherReminders??!1}
                    @reminders-changed=${e=>{this.reminders=e.detail,this.remindersChanged=!0}}
                ></calendar-reminder-editor>

                <div slot="actions">
                    <alps-button variant="text" @click=${this.handleCancel} ?disabled=${this.isSaving}>
                        ${this.i18nStore?.t(`general.cancel`)}
                    </alps-button>
                    ${this.conflict?D`
                        <alps-button variant="text" @click=${()=>{this.conflict=void 0}} ?disabled=${this.isSaving}>
                            ${this.i18nStore?.t(`calendar.conflict.back`)}
                        </alps-button>
                        ${this.conflict.latest?D`<alps-button class="conflict-save" variant="primary" @click=${this.saveResolution}
                            ?disabled=${this.isSaving||this.differences(this.conflict).some(({key:e})=>!this.conflict?.choices[e])}
                            ?spinning=${this.isSaving}>${this.i18nStore?.t(`calendar.conflict.save`)}</alps-button>`:``}
                    `:D`<alps-button variant="primary" @click=${this.handleSave} ?disabled=${this.isSaving||!this.summary||!this.canSaveToCalendar} ?spinning=${this.isSaving}>
                        ${this.i18nStore?.t(`general.save`)}
                    </alps-button>`}
                </div>
            </ui-modal>

            ${this.askNotify?D`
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
        `}};F([A({context:N})],B.prototype,`i18nStore`,void 0),F([A({context:Te})],B.prototype,`settingsStore`,void 0),F([O({type:Object})],B.prototype,`event`,void 0),F([O({type:Boolean})],B.prototype,`editingSeries`,void 0),F([O({type:Boolean})],B.prototype,`editingOccurrence`,void 0),F([O({type:Boolean})],B.prototype,`editingFollowing`,void 0),F([O({type:Object})],B.prototype,`initialDate`,void 0),F([O({type:Boolean})],B.prototype,`initialAllDay`,void 0),F([O({type:Array})],B.prototype,`calendars`,void 0),F([O({type:String})],B.prototype,`defaultEventCalendar`,void 0),F([O({type:Boolean})],B.prototype,`open`,void 0),F([O({type:String})],B.prototype,`scheduling`,void 0),F([j()],B.prototype,`summary`,void 0),F([j()],B.prototype,`location`,void 0),F([j()],B.prototype,`conferenceLink`,void 0),F([j()],B.prototype,`classification`,void 0),F([j()],B.prototype,`calendarPath`,void 0),F([j()],B.prototype,`description`,void 0),F([j()],B.prototype,`startDate`,void 0),F([j()],B.prototype,`startTime`,void 0),F([j()],B.prototype,`endDate`,void 0),F([j()],B.prototype,`endTime`,void 0),F([j()],B.prototype,`timeDrafts`,void 0),F([j()],B.prototype,`invalidTimes`,void 0),F([j()],B.prototype,`announcedTimeError`,void 0),F([j()],B.prototype,`isAllDay`,void 0),F([j()],B.prototype,`isSaving`,void 0),F([j()],B.prototype,`rruleFreq`,void 0),F([j()],B.prototype,`originalRRule`,void 0),F([j()],B.prototype,`repeatInterval`,void 0),F([j()],B.prototype,`repeatDays`,void 0),F([j()],B.prototype,`repeatEnd`,void 0),F([j()],B.prototype,`repeatCount`,void 0),F([j()],B.prototype,`repeatUntil`,void 0),F([j()],B.prototype,`repeatCreationZone`,void 0),F([j()],B.prototype,`conversion`,void 0),F([j()],B.prototype,`reminders`,void 0),F([j()],B.prototype,`attendees`,void 0),F([j()],B.prototype,`askNotify`,void 0),F([j()],B.prototype,`conflict`,void 0),B=F([k(`calendar-event-modal`)],B);function qe(e){if(e&&!e.task){if(e.eventState===`cancelled`)return{glyph:`×`,label:`invitations.kinds.cancelled`};if(e.eventState===`tentative`||e.role===`attendee`&&e.status===`tentative`)return{glyph:`≈`,label:`invitations.statuses.tentative`};if(e.role===`attendee`&&(!e.status||e.status===`needs-action`))return{glyph:`?`,label:`invitations.statuses.needsAction`}}}var V=class extends E{constructor(...e){super(...e),this.showLabel=!1}static{this.styles=T`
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
    `}render(){let e=qe(this.event);if(!e)return M;let t=this.i18nStore?.t(e.label);return D`
            <span class="badge" role="img" aria-label=${t??``} title=${t??``}>
                <span class="glyph" aria-hidden="true">${e.glyph}</span>
                ${this.showLabel?D`<span>${t}</span>`:M}
            </span>
        `}};F([O({attribute:!1})],V.prototype,`event`,void 0),F([O({attribute:!1})],V.prototype,`i18nStore`,void 0),F([O({type:Boolean,attribute:`show-label`})],V.prototype,`showLabel`,void 0),V=F([k(`calendar-event-state`)],V);var H=class extends E{constructor(...e){super(...e),this.clock=new r(this),this.displayZone=a,this.showActions=!0}static{this.styles=T`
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

        .people .status {
            color: var(--text-muted, #9ca3af);
            white-space: nowrap;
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
    `}formatEventDate(e){let t=e.start,n=S(e),r;return r=n?new Date(t.split(`T`)[0]+`T00:00:00`):this.displayZone.date(this.displayZone.parseEventTime(t,e.floating)),`${this.i18nStore?.t(`calendar.days.${r.getDay()}`)}, ${this.i18nStore?.t(`calendar.monthsShort.${r.getMonth()}`)} ${r.getDate()}, ${r.getFullYear()}`}formatEventTimeRange(e){let t=this.displayZone.parseEventTime(e.start,e.floating),n=this.displayZone.parseEventTime(e.end,e.floating);if(S(e))return this.i18nStore?.t(`calendar.allDay`);let r={hour:`2-digit`,minute:`2-digit`,hour12:this.clock.hour12,timeZone:this.displayZone.name},i=this.displayZone.date(n);return this.displayZone.date(t).toDateString()===i.toDateString()?`${t.toLocaleTimeString(void 0,r)} - ${n.toLocaleTimeString(void 0,r)}`:`${t.toLocaleTimeString(void 0,r)} - ${this.i18nStore?.t(`calendar.monthsShort.${i.getMonth()}`)} ${i.getDate()} ${n.toLocaleTimeString(void 0,r)}`}handleEdit(e){e.stopPropagation();let t=this.closest(`alps-popup`);t&&t.close(),setTimeout(()=>{this.dispatchEvent(new CustomEvent(`edit-event`,{detail:{event:this.event},bubbles:!0,composed:!0}))},10)}handleDelete(e){e.stopPropagation();let t=this.closest(`alps-popup`);t&&t.close(),setTimeout(()=>{this.dispatchEvent(new CustomEvent(`delete-event`,{detail:{event:this.event},bubbles:!0,composed:!0}))},10)}handleMove(e){e.stopPropagation(),this.closest(`alps-popup`)?.close(),this.dispatchEvent(new CustomEvent(`move-event`,{detail:{event:this.event},bubbles:!0,composed:!0}))}handleComplete(e){e.stopPropagation();let t=this.closest(`alps-popup`);t&&t.close(),setTimeout(()=>{this.dispatchEvent(new CustomEvent(`complete-task`,{detail:{task:this.event.task},bubbles:!0,composed:!0}))},10)}handleRespond(e,t){e.stopPropagation();let n=this.closest(`alps-popup`);n&&n.close(),setTimeout(()=>{this.dispatchEvent(new CustomEvent(`respond-event`,{detail:{event:this.event,status:t},bubbles:!0,composed:!0}))},10)}answerable(e){return this.showActions&&!e.readOnly&&!e.ended&&new Date(e.end)>new Date}renderMeeting(e){if(!e.organizer&&!e.attendees?.length)return``;let t=e=>this.i18nStore?.t(e),n=e=>be(e.name,e.email),r=(n,r)=>D`
            <alps-button
                class="answer-${n}"
                variant=${e.status===n?`primary`:`normal`}
                aria-pressed=${e.status===n?`true`:`false`}
                @click=${e=>this.handleRespond(e,n)}
            >${t(r)}</alps-button>
        `;return D`
            <div class="card meeting">
                ${e.organizer?D`
                    <div class="card-label">${t(`invitations.organizer`)}</div>
                    <div class="description-text">${n(e.organizer)}</div>
                `:``}
                ${e.attendees?.length?D`
                    <div class="card-label">${t(`invitations.guests`)}</div>
                    <ul class="people">
                        ${e.attendees.map(e=>D`<li><span>${n(e)}</span><span class="status">${t(`invitations.statuses.${l(e.status)}`)}</span></li>`)}
                    </ul>
                `:``}
                ${e.role===`attendee`?D`
                    <div class="card-label">${t(`invitations.yourAnswer`)}</div>
                    ${this.answerable(e)?D`
                        <div class="answers">
                            ${r(`accepted`,`invitations.accept`)}
                            ${r(`tentative`,`invitations.maybe`)}
                            ${r(`declined`,`invitations.decline`)}
                        </div>
                    `:D`<div class="description-text answer-status">${t(`invitations.statuses.${l(e.status)}`)}</div>`}
                `:``}
            </div>
        `}renderTask(e){let t=this.event,n=o(e);return D`
            <div class="header">
                <div class="title-container">
                    <div class="color-dot" style="background-color: ${t.color||`var(--accent-color, #2563eb)`}"></div>
                    <h3 class="title"><bdi>${e.title||this.i18nStore?.t(`tasks.untitled`)}</bdi></h3>
                </div>
                ${e.readOnly?``:D`<div style="display: flex; gap: 4px;">
                    <alps-icon-btn class="complete-btn" icon="checkCircle" title=${this.i18nStore?.t(`tasks.markDone`)} @click=${this.handleComplete}></alps-icon-btn>
                    <alps-icon-btn class="edit-btn" icon="pen" title=${this.i18nStore?.t(`tasks.editTask`)} @click=${this.handleEdit}></alps-icon-btn>
                    <alps-icon-btn class="delete-btn" icon="trash" title=${this.i18nStore?.t(`tasks.deleteTask`)} @click=${this.handleDelete} style="color: var(--error, #ef4444);"></alps-icon-btn>
                </div>`}
            </div>

            <div class="card">
                <div class="card-label">${this.i18nStore?.t(`tasks.due`)}</div>
                <div class="date-primary">${this.formatEventDate(t)}</div>
                ${n&&!e.allDay?D`<div class="date-secondary">${n.toLocaleTimeString([],{hour:`2-digit`,minute:`2-digit`,hour12:this.clock.hour12,timeZone:this.displayZone.name})}</div>`:``}
            </div>

            ${e.description?D`
            <div class="card">
                <div class="card-label">${this.i18nStore?.t(`tasks.notes`)}</div>
                <div class="description-text" dir="auto">${e.description}</div>
            </div>`:``}
        `}render(){if(!this.event)return D``;if(this.event.task)return this.renderTask(this.event.task);let e=this.event,t=e.seriesMaster&&!e.canEditOccurrence,n=_(e.conferenceLink),r=_(e.eventUrl),i=C.get(e.classification??``);return D`
            <div class="header">
                <div class="title-container">
                    <div class="color-dot" style="background-color: ${e.color||`var(--accent-color, #2563eb)`}"></div>
                    <h3 class="title"><bdi>${e.summary||this.i18nStore?.t(`calendar.noTitle`)}</bdi></h3>
                </div>
                ${!this.showActions||e.readOnly?``:D`<div style="display: flex; gap: 4px;">
                    <alps-icon-btn class="edit-btn" icon="pen" title=${this.i18nStore?.t(t?`calendar.editSeries`:`calendar.editEvent`)} @click=${this.handleEdit}></alps-icon-btn>
                    ${e.canMove?D`<alps-icon-btn icon="folder" title=${this.i18nStore?.t(e.seriesMaster?`calendar.moveSeries`:`calendar.moveEvent`)} @click=${this.handleMove}></alps-icon-btn>`:``}
                    <alps-icon-btn class="delete-btn" icon="trash" title=${this.i18nStore?.t(t?`calendar.deleteSeries`:`calendar.deleteEvent`)} @click=${this.handleDelete} style="color: var(--error, #ef4444);"></alps-icon-btn>
                </div>`}
            </div>

            <div class="card">
                <calendar-event-state .event=${e} .i18nStore=${this.i18nStore} show-label></calendar-event-state>
                <div class="date-primary">${this.formatEventDate(e)}</div>
                <div class="date-secondary">${this.formatEventTimeRange(e)}</div>
            </div>

            ${n||r?D`
                <div class="card event-links">
                    ${n?D`<a class="conference-link" href=${n} target="_blank" rel="noopener noreferrer">${this.i18nStore?.t(`calendar.joinMeeting`)}</a>`:``}
                    ${r&&r!==n?D`<a class="event-link" href=${r} target="_blank" rel="noopener noreferrer">${this.i18nStore?.t(`calendar.eventLink`)}</a>`:``}
                </div>
            `:``}

            ${this.renderMeeting(e)}

            ${e.location?D`
            <div class="card">
                <div class="card-label">${this.i18nStore?.t(`calendar.location`)}</div>
                <div class="description-text" dir="auto">${e.location}</div>
            </div>`:``}

            ${e.description?D`
            <div class="card">
                <div class="card-label">${this.i18nStore?.t(`calendar.notes`)}</div>
                <div class="description-text" dir="auto">${e.description}</div>
            </div>`:``}

            ${e.classification?D`
                <div class="card classification">
                    <div class="card-label">${this.i18nStore?.t(`calendar.classification`)}</div>
                    <div class="description-text"><bdi>${i?this.i18nStore?.t(i):e.classification}</bdi></div>
                </div>
            `:``}

            ${this.showActions&&e.path&&e.uid?D`
                <div class="card event-links">
                    <a href=${je(w()??`#/calendar`,Me(e))}
                        @click=${e=>this.followEventLink(e)}
                    >${this.i18nStore?.t(`calendar.openEventLink`)}</a>
                </div>
            `:``}
        `}followEventLink(e){e.stopPropagation(),e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||this.closest(`alps-popup`)?.close()}};F([A({context:s,subscribe:!0}),j()],H.prototype,`displayZone`,void 0),F([A({context:N})],H.prototype,`i18nStore`,void 0),F([O({type:Object})],H.prototype,`event`,void 0),F([O({type:Boolean})],H.prototype,`showActions`,void 0),H=F([k(`calendar-event-preview`)],H);var U=class extends E{constructor(...e){super(...e),this.importing=!1,this.errorKey=``}static{this.styles=[P,Oe,T`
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
    `]}chooseFile(e){this.file=e.currentTarget.files?.[0],this.errorKey=``}close(){this.importing||this.dispatchEvent(new CustomEvent(`close-import`,{bubbles:!0,composed:!0}))}async submit(e){if(e.preventDefault(),this.file&&!this.importing){this.importing=!0,this.errorKey=``;try{this.result=await x.importCalendar(this.calendar.path,this.file),this.result.imported>0&&this.dispatchEvent(new CustomEvent(`events-imported`,{bubbles:!0,composed:!0}))}catch(e){let t=e instanceof De?e.status:0;this.errorKey=t===400?`calendar.import.invalidFile`:t===413?`calendar.import.tooLarge`:`calendar.import.failed`}finally{this.importing=!1,await this.updateComplete,this.shadowRoot?.querySelector(this.result?`.done`:`input`)?.focus()}}}render(){let e=e=>this.i18nStore?.t(e);return D`
            <ui-modal
                heading=${e(`calendar.import.title`)??``}
                width="460px"
                ?dismissible=${!this.importing}
                @cancel=${this.close}
            >
                <p class="destination">
                    ${Ee(this.i18nStore,`calendar.import.destination`,{calendar:D`<bdi>${this.calendar.name}</bdi>`})}
                </p>
                <div role="status">
                    ${this.result?this.i18nStore?.t(`calendar.import.count`,{count:this.result.imported}):M}
                </div>
                ${this.result?D`
                    ${this.result.issues.length?D`
                        <ul class="issues">
                            ${this.result.issues.map(t=>D`
                                <li><bdi>${t.title||e(`tasks.untitled`)}</bdi> · ${e(`calendar.import.${t.reason}`)}</li>
                            `)}
                        </ul>
                    `:M}
                `:D`
                    <form id="calendar-import-form" @submit=${this.submit} aria-busy=${this.importing}>
                        <label for="calendar-import-file">${e(`calendar.import.file`)}</label>
                        <input id="calendar-import-file" type="file" accept=".ics,text/calendar" required
                            ?disabled=${this.importing} @change=${this.chooseFile}>
                        <p class="error" role="alert">${this.errorKey?e(this.errorKey):M}</p>
                    </form>
                `}
                <div slot="actions" class="actions">
                    ${this.result?D`
                        <button type="button" class="btn-confirm done" @click=${this.close}>${e(`general.close`)}</button>
                    `:D`
                        <button type="button" class="btn-cancel" ?disabled=${this.importing} @click=${this.close}>${e(`general.cancel`)}</button>
                        <button type="submit" form="calendar-import-form" class="btn-confirm"
                            ?disabled=${!this.file||this.importing}>${e(`calendar.import.submit`)}</button>
                    `}
                </div>
            </ui-modal>
        `}};F([A({context:N})],U.prototype,`i18nStore`,void 0),F([O({attribute:!1})],U.prototype,`calendar`,void 0),F([j()],U.prototype,`file`,void 0),F([j()],U.prototype,`importing`,void 0),F([j()],U.prototype,`result`,void 0),F([j()],U.prototype,`errorKey`,void 0),U=F([k(`calendar-import-modal`)],U);var W=class extends E{constructor(...e){super(...e),this.displayZone=a,this.events=[],this.showTitle=!1,this.weekStart=1,this.focusDay=null,this.dayHadFocus=!1}getFirstDayOfWeek(){return this.weekStart??1}static{this.styles=T`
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
    `}getMonthGrid(){let e=this.getFirstDayOfWeek(),t=(new Date(this.year,this.month,1).getDay()-e+7)%7,n=1-t,r=new Date(this.year,this.month+1,0).getDate(),i=Math.ceil((r+t)/7)*7,a=[];for(let e=0;e<i;e++)a.push(new Date(this.year,this.month,n+e));return a}hasEventsForDate(t){return this.events?.some(ee(t,e(t),this.displayZone))??!1}handleDateClick(e){this.focusDay=e,this.dispatchEvent(new CustomEvent(`date-selected`,{detail:{date:e},bubbles:!0,composed:!0}))}tabStop(e){if((t=>!!t&&e.some(e=>e.getTime()===t.getTime()))(this.focusDay))return this.focusDay;let t=this.displayZone.date(new Date);t.setHours(0,0,0,0);for(let e of[this.currentDate,t])if(e&&e.getFullYear()===this.year&&e.getMonth()===this.month)return new Date(this.year,this.month,e.getDate());return new Date(this.year,this.month,1)}handleDayKeyDown(e,t,n){if(e.key===`Enter`||e.key===` `){if(e.preventDefault(),e.key===` `&&e.repeat)return;this.handleDateClick(t);return}let r=getComputedStyle(this).direction===`rtl`?`ArrowLeft`:`ArrowRight`,i=r===`ArrowLeft`?`ArrowRight`:`ArrowLeft`,a=e.key===i?-1:e.key===r?1:e.key===`ArrowUp`?-7:e.key===`ArrowDown`?7:0;if(!a)return;e.preventDefault();let o=new Date(t.getFullYear(),t.getMonth(),t.getDate()+a);n.some(e=>e.getTime()===o.getTime())&&(this.focusDay=o,this.updateComplete.then(()=>this.renderRoot.querySelector(`.mini-day[tabindex="0"]`)?.focus()))}willUpdate(e){let t=e.get(`currentDate`);(e.has(`year`)||e.has(`month`)||e.has(`currentDate`)&&t?.getTime()!==this.currentDate?.getTime())&&(this.focusDay=null),this.dayHadFocus=!!this.renderRoot?.activeElement?.classList.contains(`mini-day`)}updated(e){this.dayHadFocus&&(e.has(`year`)||e.has(`month`))&&this.renderRoot.querySelector(`.mini-day[tabindex="0"]`)?.focus()}render(){let e=this.getMonthGrid(),t=this.getFirstDayOfWeek(),n=Array.from({length:7},(e,n)=>{let r=(t+n)%7;return this.i18nStore?.t(`calendar.daysNarrow.${r}`)}),r=this.displayZone.date(new Date);r.setHours(0,0,0,0);let i=this.tabStop(e).getTime(),a=new Intl.DateTimeFormat(this.i18nStore?.getIntlLanguage?.(),{dateStyle:`full`}),o=this.i18nStore?.t(`calendar.months.${this.month}`);return D`
            ${this.showTitle?D`<div class="year-month-title">${o}</div>`:``}
            <div class="mini-grid">
                ${n.map(e=>D`<div class="mini-day-name">${e}</div>`)}
                ${e.map(t=>{let n=t.getMonth()!==this.month,o=t.getTime()===r.getTime(),s=this.hasEventsForDate(t),c=t.getDay()===0||t.getDay()===6;return D`
                        <div 
                            class="mini-day ${o?`today`:``} ${s?`has-event`:``} ${c?`weekend`:``}" 
                            style="${n?`opacity: 0.3`:``}"
                            role="button"
                            tabindex=${t.getTime()===i?`0`:`-1`}
                            aria-label=${a.format(t)}
                            aria-current=${o?`date`:M}
                            @click=${()=>this.handleDateClick(t)}
                            @keydown=${n=>this.handleDayKeyDown(n,t,e)}
                        >
                            <span class="day-num">${t.getDate()}</span>
                        </div>
                    `})}
            </div>
        `}};F([A({context:s,subscribe:!0}),j()],W.prototype,`displayZone`,void 0),F([A({context:N})],W.prototype,`i18nStore`,void 0),F([O({type:Number})],W.prototype,`year`,void 0),F([O({type:Number})],W.prototype,`month`,void 0),F([O({type:Array})],W.prototype,`events`,void 0),F([O({type:Boolean})],W.prototype,`showTitle`,void 0),F([O({type:Number})],W.prototype,`weekStart`,void 0),F([O({type:Object})],W.prototype,`currentDate`,void 0),F([j()],W.prototype,`focusDay`,void 0),W=F([k(`calendar-mini-month`)],W);var Je=class extends E{constructor(...e){super(...e),this.value=0}static{this.styles=T`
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
    `}render(){let e=new Intl.NumberFormat(this.i18nStore?.getLanguage?.()).format(this.value),t=this.i18nStore?.t(`calendar.weekNumber`,{number:e});return D`
            <span class="week-number-label">${t}</span>
            <bdi class="week-number-value" aria-hidden="true" title=${t??``}>${e}</bdi>
        `}};F([O({attribute:!1})],Je.prototype,`i18nStore`,void 0),F([O({type:Number})],Je.prototype,`value`,void 0),Je=F([k(`calendar-week-number`)],Je);function Ye(e,t,n,r){let i=r.parseEventTime(e.start,e.floating),a=r.parseEventTime(e.end,e.floating),o=i<t?t:i,s=a>n?n:a,c=1152,l=e=>r.minutes(e)/60*48,u=i<=t?0:l(o),d=a>=n?c:l(s),f=d<=u&&s>o?(s.getTime()-o.getTime())/36e5*48:d-u;return{event:e,start:i,end:a,top:u,height:Math.min(Math.max(f,20),c-u)}}function Xe(e,t,n,r){let i=[],a,o=e.map(e=>Ye(e,t,n,r)).sort((e,t)=>e.top-t.top||t.height-e.height);for(let e of o){(!a||e.top>=a.bottom)&&(a={bottom:0,columnEnds:[],events:[]},i.push(a));let t=a.columnEnds.findIndex(t=>t<=e.top),n=t===-1?a.columnEnds.length:t,r=e.top+e.height;a.columnEnds[n]=r,a.bottom=Math.max(a.bottom,r),a.events.push({...e,column:n})}return i.flatMap(({columnEnds:e,events:t})=>t.map(t=>({...t,columns:e.length})))}var G=class extends E{constructor(...e){super(...e),this.clock=new r(this),this.displayZone=a,this.days=[],this.events=[],this.createAllowed=!0,this.scrolled=!1,this.now=new Date}connectedCallback(){super.connectedCallback(),this.now=new Date,this.nowTimer=window.setInterval(()=>{this.now=new Date},6e4)}disconnectedCallback(){super.disconnectedCallback(),this.nowTimer!==void 0&&(clearInterval(this.nowTimer),this.nowTimer=void 0)}static{this.styles=[P,T`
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
    `]}getEventsForDate(t,n){let r=ee(t,e(t),this.displayZone);return this.events?.filter(e=>S(e)===n&&r(e))??[]}handleColumnClick(e,t){let n=e.currentTarget.getBoundingClientRect(),r=e.clientY-n.top;this.createTimedEvent(t,Math.floor(r/48))}createTimedEvent(e,t){let n=this.displayZone.atTime(e,Math.max(0,Math.min(23,t)),0);this.dispatchEvent(new CustomEvent(`create-event`,{detail:{date:n,allDay:!1},bubbles:!0,composed:!0}))}handleAllDayCellClick(e){let t=new Date(e);t.setHours(0,0,0,0),this.dispatchEvent(new CustomEvent(`create-event`,{detail:{date:t,allDay:!0},bubbles:!0,composed:!0}))}handleSlotKey(e,t,n){if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;let r=getComputedStyle(this).direction===`rtl`?-1:1;switch(e.key){case`ArrowLeft`:t-=r;break;case`ArrowRight`:t+=r;break;case`ArrowUp`:n--;break;case`ArrowDown`:n++;break;default:return}let i=this.renderRoot.querySelector(`button[data-slot="${t}-${n}"]`);if(!i||i.getClientRects().length===0)return;e.preventDefault(),this.keyboardSlot={day:t,hour:n},i.focus({preventScroll:!0}),i.scrollIntoView({block:`nearest`,inline:`nearest`});let a=this.renderRoot.querySelector(`.time-grid-scroll`),o=this.renderRoot.querySelector(`.header-wrapper`).getBoundingClientRect().bottom-i.getBoundingClientRect().top;o>0&&(a.scrollTop-=o)}handleScroll(e){let t=e.target;this.scrolled=t.scrollTop>0}updated(e){if(!e.has(`days`)||!this.days.length)return;let t=e.get(`days`);if(t?.length===this.days.length&&this.days.every((e,n)=>e.toDateString()===t[n].toDateString()))return;let n=this.renderRoot.querySelector(`.time-grid-scroll`),r=this.renderRoot.querySelector(`.now-line`);n&&(n.scrollTop=r?Math.max(0,r.offsetTop-96):0)}render(){let t=Array.from({length:24},(e,t)=>t),n=this.i18nStore?.getIntlLanguage?.(),r=new Intl.DateTimeFormat(n,{dateStyle:`full`}),i={hour:`2-digit`,minute:`2-digit`,hour12:this.clock.hour12},a=new Intl.DateTimeFormat(n,{...i,timeZone:this.displayZone.name}),o=new Intl.DateTimeFormat(n,{...i,timeZone:`UTC`}),s=this.days.map(e=>r.format(e)),c=t.map(e=>o.format(new Date(Date.UTC(2e3,0,1,e)))),l=this.displayZone.date(new Date(this.now));l.setHours(0,0,0,0);let u=this.days.findIndex(e=>e.toDateString()===l.toDateString()),d=this.keyboardSlot??{day:Math.max(u,0),hour:u===-1?0:Math.floor(this.displayZone.minutes(this.now)/60)},f={day:Math.min(d.day,Math.max(this.days.length-1,0)),hour:d.hour};return D`
            <div class="time-grid-container">
                <div class="time-grid-scroll" @scroll=${this.handleScroll}>
                    <div class="header-wrapper ${this.scrolled?`scrolled`:``}">
                        <div class="time-grid-header">
                            <div class="time-axis-spacer">
                                ${this.weekNumber===void 0?M:D`
                                    <calendar-week-number .value=${this.weekNumber} .i18nStore=${this.i18nStore}></calendar-week-number>
                                `}
                            </div>
                            <div class="time-grid-days">
                                ${this.days.map(e=>{let t=e.getFullYear()===l.getFullYear()&&e.getMonth()===l.getMonth()&&e.getDate()===l.getDate();return D`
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
                                ${this.days.map((e,t)=>{let n=this.getEventsForDate(e,!0);return D`
                                        <div class="all-day-cell"
                                            @click=${this.createAllowed?()=>this.handleAllDayCellClick(e):M}
                                            style=${this.createAllowed?`cursor: pointer;`:M}>
                                            ${this.createAllowed?D`
                                                <button type="button" class="all-day-create"
                                                    aria-label=${this.i18nStore?.t(`calendar.addEventOn`,{date:s[t]})}
                                                    @click=${t=>{t.stopPropagation(),this.handleAllDayCellClick(e)}}></button>
                                            `:M}
                                            ${n.map(e=>D`
                                                <alps-popup align="start" position="bottom" style="width: 100%; display: block;" @click=${e=>e.stopPropagation()}>
                                                    <button type="button" slot="trigger"
                                                        class="event-chip ${e.task?`task`:``} ${e.status===`declined`?`declined`:``}" 
                                                        style=${e.task?`border-color: ${e.color}`:e.color?`background-color: ${e.color}; color: ${de(e.color)}`:``}
                                                        title="${e.summary||this.i18nStore?.t(`calendar.noTitle`)}">
                                                        ${e.task?I(`checkCircle`):D`
                                                            <calendar-event-state .event=${e} .i18nStore=${this.i18nStore}></calendar-event-state>
                                                        `}<bdi>${e.summary||this.i18nStore?.t(`calendar.noTitle`)}</bdi>
                                                    </button>
                                                    <calendar-event-preview .event=${e}></calendar-event-preview>
                                                </alps-popup>
                                            `)}
                                        </div>
                                    `})}
                            </div>
                        </div>
                    </div>

                    <div class="time-grid-body">
                        <div class="time-axis">
                            ${t.map(e=>D`
                                <div class="time-label" style="top: ${e*48}px">${c[e]}</div>
                            `)}
                        </div>
                        <div class="time-grid-columns">
                            ${this.createAllowed?D`<div class="time-slot-grid" role="grid" aria-label=${this.i18nStore?.t(`calendar.addEvent`)}>
                                ${t.map(e=>D`
                                    <div class="time-slot-row" role="row">
                                        ${this.days.map((t,n)=>D`
                                            <div role="gridcell">
                                                <button type="button" class="time-slot-button"
                                                    data-slot="${n}-${e}"
                                                    tabindex=${n===f.day&&e===f.hour?0:-1}
                                                    aria-label=${this.i18nStore?.t(`calendar.addEventAt`,{date:s[n],time:c[e]})}
                                                    @keydown=${t=>this.handleSlotKey(t,n,e)}
                                                    @click=${()=>this.createTimedEvent(t,e)}></button>
                                            </div>
                                        `)}
                                    </div>
                                `)}
                            </div>`:M}
                            ${this.days.map(t=>{let n=this.getEventsForDate(t,!1),r=this.displayZone.startOfDay(t),i=this.displayZone.startOfDay(e(t)),o=t.toDateString()===l.toDateString();return D`
                                    <div class="time-column"
                                        @click=${this.createAllowed?e=>this.handleColumnClick(e,t):M}
                                        style=${this.createAllowed?`cursor: pointer;`:M}>
                                        ${o?D`
                                            <div class="now-line" style="top: ${this.displayZone.minutes(this.now)/60*48}px"></div>
                                        `:``}
                                        ${Xe(n,r,i,this.displayZone).map(({event:e,start:t,end:n,top:r,height:i,column:o,columns:s})=>D`
                                                <alps-popup 
                                                    class="time-event-popup"
                                                    align="start" position="bottom" 
                                                    style="top: ${r}px; height: ${i}px; --event-start: ${o*100/s}%; --event-width: ${100/s}%;"
                                                    @click=${e=>e.stopPropagation()}>
                                                    <button type="button" slot="trigger"
                                                        class="time-event ${e.status===`declined`?`declined`:``}" 
                                                        style="${e.color?`background-color: ${e.color}; border-color: ${e.color}; color: ${de(e.color)};`:``}"
                                                        title="${e.summary||this.i18nStore?.t(`calendar.noTitle`)}">
                                                        <span class="time-event-title">
                                                            <calendar-event-state .event=${e} .i18nStore=${this.i18nStore}></calendar-event-state>
                                                            <bdi>${e.summary||this.i18nStore?.t(`calendar.noTitle`)}</bdi>
                                                        </span>
                                                        <bdi class="time-event-hours">${n>=t?a.formatRange(t,n):a.format(t)}</bdi>
                                                    </button>
                                                    <calendar-event-preview .event=${e}></calendar-event-preview>
                                                </alps-popup>
                                            `)}
                                    </div>
                                `})}
                        </div>
                    </div>
                </div>
            </div>
        `}};F([A({context:s,subscribe:!0}),j()],G.prototype,`displayZone`,void 0),F([A({context:N})],G.prototype,`i18nStore`,void 0),F([O({type:Array})],G.prototype,`days`,void 0),F([O({type:Number})],G.prototype,`weekNumber`,void 0),F([O({type:Array})],G.prototype,`events`,void 0),F([O({attribute:!1})],G.prototype,`createAllowed`,void 0),F([j()],G.prototype,`scrolled`,void 0),F([j()],G.prototype,`keyboardSlot`,void 0),F([j()],G.prototype,`now`,void 0),G=F([k(`calendar-time-grid`)],G);var K=class extends E{constructor(...e){super(...e),this.events=[],this.createAllowed=!0}static{this.styles=T`
        :host {
            display: flex;
            height: 100%;
            width: 100%;
        }
    `}render(){return D`
            <calendar-time-grid 
                .days=${[this.date]} 
                .events=${this.events}
                .createAllowed=${this.createAllowed}
            ></calendar-time-grid>
        `}};F([O({type:Object})],K.prototype,`date`,void 0),F([O({type:Array})],K.prototype,`events`,void 0),F([O({attribute:!1})],K.prototype,`createAllowed`,void 0),K=F([k(`calendar-day-view`)],K);var q=class extends E{constructor(...e){super(...e),this.events=[],this.createAllowed=!0,this.weekStart=1}getFirstDayOfWeek(){return this.weekStart??1}static{this.styles=T`
        :host {
            display: flex;
            height: 100%;
            width: 100%;
        }
    `}getWeekDays(){let e=t(this.date,this.getFirstDayOfWeek()),n=e.getFullYear(),r=e.getMonth(),i=e.getDate();return Array.from({length:7},(e,t)=>new Date(n,r,i+t))}render(){let e=this.getWeekDays();return D`
            <calendar-time-grid 
                .days=${e}
                .weekNumber=${c(e[0])}
                .events=${this.events}
                .createAllowed=${this.createAllowed}
                .i18nStore=${this.i18nStore}
            ></calendar-time-grid>
        `}};F([A({context:N}),O({attribute:!1})],q.prototype,`i18nStore`,void 0),F([O({type:Object})],q.prototype,`date`,void 0),F([O({type:Array})],q.prototype,`events`,void 0),F([O({attribute:!1})],q.prototype,`createAllowed`,void 0),F([O({type:Number})],q.prototype,`weekStart`,void 0),q=F([k(`calendar-week-view`)],q);var J=class extends E{constructor(...e){super(...e),this.displayZone=a,this.events=[],this.createAllowed=!0,this.weekStart=1,this.compact=!1}getFirstDayOfWeek(){return this.weekStart??1}static{this.styles=T`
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

        .event-chip {
            display: block;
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
    `}getMonthGrid(){let e=this.date.getFullYear(),t=this.date.getMonth(),n=this.getFirstDayOfWeek(),r=(new Date(e,t,1).getDay()-n+7)%7,i=1-r,a=new Date(e,t+1,0).getDate(),o=Math.ceil((a+r)/7)*7,s=[];for(let n=0;n<o;n++)s.push(new Date(e,t,i+n));return s}getEventsForDate(t,n){let r=ee(t,e(t),this.displayZone);return this.events?.filter(e=>S(e)===n&&r(e))??[]}handleCellClick(e){this.dispatchEvent(new CustomEvent(`create-event`,{detail:{date:e,allDay:!0},bubbles:!0,composed:!0}))}showDayEvents(e,t){e.stopPropagation(),this.dispatchEvent(new CustomEvent(`show-day-events`,{detail:{date:t},bubbles:!0,composed:!0}))}render(){let e=this.getMonthGrid(),t=this.i18nStore?.getIntlLanguage?.(),n=new Intl.DateTimeFormat(t,{dateStyle:`full`}),r=new Intl.NumberFormat(t),i=this.getFirstDayOfWeek(),a=Array.from({length:7},(e,t)=>{let n=(i+t)%7;return this.i18nStore?.t(`calendar.daysShort.${n}`)}),o=this.displayZone.date(new Date);return o.setHours(0,0,0,0),D`
            <div class="month-view">
                <div class="month-header">
                    <div class="week-number-header" aria-hidden="true"></div>
                    ${a.map(e=>D`<div class="month-header-cell">${e}</div>`)}
                </div>
                <div class="month-grid">
                    ${e.map((e,t)=>{let i=e.getMonth()!==this.date.getMonth(),a=e.getTime()===o.getTime(),s=this.getEventsForDate(e,!0).concat(this.getEventsForDate(e,!1)),l=`day-count-${e.getTime()}`;return D`
                            ${t%7==0?D`
                                <calendar-week-number .value=${c(e)} .i18nStore=${this.i18nStore}></calendar-week-number>
                            `:M}
                            <div class="month-cell ${i?`other-month`:``}"
                                @click=${this.createAllowed?()=>this.handleCellClick(e):M}
                                style=${this.createAllowed?`cursor: pointer;`:M}>
                                <div class="month-cell-header">
                                    ${!this.compact&&s.length>4?D`
                                        <button type="button" class="more-events" @click=${t=>this.showDayEvents(t,e)}>
                                            ${this.i18nStore?.t(`calendar.moreEvents`,{count:s.length-4})}
                                        </button>
                                    `:``}
                                    ${this.createAllowed?D`
                                        <button type="button" class="date-number ${a?`today`:``}"
                                            aria-label=${this.i18nStore?.t(`calendar.addEventOn`,{date:n.format(e)})}
                                            @click=${t=>{t.stopPropagation(),this.handleCellClick(e)}}>
                                            ${e.getDate()}
                                        </button>
                                    `:D`<span class="date-number ${a?`today`:``}">${e.getDate()}</span>`}
                                </div>
                                ${this.compact&&s.length>0?D`
                                    <button type="button" class="day-count"
                                        aria-label=${this.i18nStore?.t(`calendar.showEventsForDay`,{date:n.format(e)})}
                                        aria-describedby=${l}
                                        @click=${t=>this.showDayEvents(t,e)}
                                    ><span id=${l}>${r.format(s.length)}</span></button>
                                `:``}
                                ${this.compact?``:s.slice(0,4).map(e=>D`
                                    <alps-popup align="start" position="bottom" style="width: 100%; display: block;" @click=${e=>e.stopPropagation()}>
                                        <button type="button" slot="trigger"
                                            class="event-chip ${S(e)?`all-day`:``} ${e.task?`task`:``} ${e.status===`declined`?`declined`:``}"
                                            style=${e.task?`border-color: ${e.color}`:e.color?`background-color: ${e.color}; color: ${de(e.color)}`:``}
                                            title="${e.summary||this.i18nStore?.t(`calendar.noTitle`)}">
                                            ${e.task?I(`checkCircle`):D`
                                                <calendar-event-state .event=${e} .i18nStore=${this.i18nStore}></calendar-event-state>
                                            `}<bdi>${e.summary||this.i18nStore?.t(`calendar.noTitle`)}</bdi>
                                        </button>
                                        <calendar-event-preview .event=${e}></calendar-event-preview>
                                    </alps-popup>
                                `)}
                            </div>
                        `})}
                </div>
            </div>
        `}};F([A({context:s,subscribe:!0}),j()],J.prototype,`displayZone`,void 0),F([A({context:N})],J.prototype,`i18nStore`,void 0),F([O({type:Object})],J.prototype,`date`,void 0),F([O({type:Array})],J.prototype,`events`,void 0),F([O({attribute:!1})],J.prototype,`createAllowed`,void 0),F([O({type:Number})],J.prototype,`weekStart`,void 0),F([O({type:Boolean,reflect:!0})],J.prototype,`compact`,void 0),J=F([k(`calendar-month-view`)],J);var Y=class extends E{constructor(...e){super(...e),this.events=[]}static{this.styles=T`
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
    `}render(){let e=Array.from({length:12},(e,t)=>t);return D`
            <div class="year-view">
                ${e.map(e=>D`
                    <calendar-mini-month 
                        .year=${this.year} 
                        .month=${e} 
                        .events=${this.events}
                        .showTitle=${!0}
                        .weekStart=${this.weekStart}
                    ></calendar-mini-month>
                `)}
            </div>
        `}};F([O({type:Number})],Y.prototype,`year`,void 0),F([O({type:Array})],Y.prototype,`events`,void 0),F([O({type:Number})],Y.prototype,`weekStart`,void 0),Y=F([k(`calendar-year-view`)],Y);var X=class extends E{constructor(...e){super(...e),this.clock=new r(this),this.displayZone=a,this.events=[]}static{this.styles=[P,T`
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
    `]}render(){if(this.events.length===0)return D`
                <div class="list-container">
                    <div class="no-results">${this.emptyLabel??this.i18nStore?.t(`calendar.noResults`)}</div>
                </div>
            `;let e=this.events.map(e=>{let t=S(e),n=t?se(e.start,!0):this.displayZone.parseEventTime(e.start,e.floating);return{event:e,allDay:t,instant:n,date:t?n:this.displayZone.date(n)}}).sort((e,t)=>+e.date-t.date||+e.instant-t.instant);return D`
            <ol class="list-container" role="list">
                ${e.map(({event:e,allDay:t,instant:n,date:r})=>D`
                    <li>
                        <alps-popup align="start" position="bottom" style="width: 100%; display: block;" @click=${e=>e.stopPropagation()}>
                            <button type="button" slot="trigger" class="event-item ${e.status===`declined`?`declined`:``}">
                                <span class="event-date">
                                    <span class="date-day">${r.getDate()}</span>
                                    <span class="date-month">${this.i18nStore?.t(`calendar.monthsShort.${r.getMonth()}`)} ${r.getFullYear()}</span>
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
                                    ${e.location?D`
                                        <span class="event-location">
                                            📍 ${e.location}
                                        </span>
                                    `:``}
                                </span>
                            </button>
                            <calendar-event-preview .event=${e}></calendar-event-preview>
                        </alps-popup>
                    </li>
                `)}
            </ol>
        `}};F([A({context:s,subscribe:!0}),j()],X.prototype,`displayZone`,void 0),F([A({context:N})],X.prototype,`i18nStore`,void 0),F([O({type:Array})],X.prototype,`events`,void 0),F([O({attribute:!1})],X.prototype,`emptyLabel`,void 0),X=F([k(`calendar-list-view`)],X);var Z=class extends E{constructor(...e){super(...e),this.selectedDate=new Date,this.events=[],this.viewDate=new Date}static{this.styles=T`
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
    `}updated(e){e.has(`selectedDate`)&&this.selectedDate&&(this.viewDate=new Date(this.selectedDate))}changeMonth(e){this.viewDate=new Date(this.viewDate.getFullYear(),this.viewDate.getMonth()+e,1)}render(){let e=this.viewDate.getFullYear(),t=this.viewDate.getMonth(),n=this.i18nStore?.t(`calendar.months.${t}`);return D`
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
        `}};F([A({context:N})],Z.prototype,`i18nStore`,void 0),F([O({type:Object})],Z.prototype,`selectedDate`,void 0),F([O({type:Array})],Z.prototype,`events`,void 0),F([O({type:Number})],Z.prototype,`weekStart`,void 0),F([j()],Z.prototype,`viewDate`,void 0),Z=F([k(`alps-sidebar-calendar`)],Z);var Ze=class extends E{constructor(...e){super(...e),this._handleI18nChange=()=>this.requestUpdate(),this.label=`Today`}static{this.styles=[P,T`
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
    `]}handlePrevious(){this.dispatchEvent(new CustomEvent(`previous`,{bubbles:!0,composed:!0}))}handleNext(){this.dispatchEvent(new CustomEvent(`next`,{bubbles:!0,composed:!0}))}handleCenter(){this.dispatchEvent(new CustomEvent(`center`,{bubbles:!0,composed:!0}))}connectedCallback(){super.connectedCallback(),this.i18nStore?.addEventListener(`change`,this._handleI18nChange)}disconnectedCallback(){super.disconnectedCallback(),this.i18nStore?.removeEventListener(`change`,this._handleI18nChange)}render(){return D`
            <div class="nav-buttons">
                <button @click=${this.handlePrevious} aria-label=${this.i18nStore?.t(`general.previous`)||`Previous`}>
                    ${I(`caretLeft`)}
                </button>
                <button @click=${this.handleCenter}>
                    ${this.label}
                </button>
                <button @click=${this.handleNext} aria-label=${this.i18nStore?.t(`general.next`)||`Next`}>
                    ${I(`caretRight`)}
                </button>
            </div>
        `}};F([A({context:N})],Ze.prototype,`i18nStore`,void 0),F([O({type:String})],Ze.prototype,`label`,void 0),Ze=F([k(`alps-nav-buttons`)],Ze);var Qe=[...we,`agenda`],$e=7;function et(e){let t=e.getFullYear(),n=e.getMonth(),r=e.getDate();return{start:new Date(t,n,r),end:new Date(t,n,r+$e)}}function tt(){let e=new Date,t=e.getFullYear(),n=e.getMonth(),r=e.getDate();return{from:v(new Date(t,n-3,r)),to:v(new Date(t,n+3,r))}}function Q({from:e,to:t}){let n=/^\d{4}-\d{2}-\d{2}$/;if(!n.test(e)||!n.test(t))return;let r=Date.parse(`${t}T00:00:00Z`)-Date.parse(`${e}T00:00:00Z`);if(!Number.isFinite(r)||r<0||r>=316224e5)return;let i=new Date(`${e}T00:00:00`),a=new Date(`${t}T00:00:00`);if(i.getFullYear()<2||v(i)!==e||v(a)!==t)return;let o=new Date(a);if(o.setDate(a.getDate()+1),o.setHours(0,0,0,0),!(o.getUTCFullYear()>9999))return{start:i,last:a,end:o}}var nt={edit:{heading:`calendar.editEvent`,occurrence:`calendar.editOccurrence`,following:`calendar.editFollowing`,series:`calendar.editSeries`},delete:{heading:`calendar.deleteEvent`,occurrence:`calendar.deleteOccurrence`,following:`calendar.deleteFollowing`,series:`calendar.deleteSeries`},respond:{heading:`invitations.yourAnswer`,occurrence:`calendar.answerOccurrence`,following:void 0,series:`calendar.answerSeries`}},rt=250,it=500,at=120,ot=`alps.calendar.showTasks`,st=200,ct=8192,lt=new TextEncoder;function ut(e){let t=[],n=0;for(let r=e.length-1;r>=0&&t.length<st;r--){let i=lt.encode(e[r]).length;n+i>ct||(n+=i,t.push(e[r]))}return t.reverse()}function dt(e,t,n){let r=new Date(0);return r.setFullYear(e,t-1,n),r.setHours(0,0,0,0),r}function ft(e){if(!/^\d{4}-\d{2}-\d{2}$/.test(e))return;let[t,n,r]=e.split(`-`).map(Number);if(!t)return;let i=dt(t,n,r);if(v(i)===e)return i}function pt(){try{return localStorage.getItem(ot)!==`false`}catch{return!0}}function mt(e){try{localStorage.setItem(ot,String(e))}catch{}}var $=class extends E{constructor(...e){super(...e),this.calendars=[],this.savingCalendarOrder=!1,this.savingCalendarFreeBusy=!1,this.calendarOrderAnnouncement=``,this.events=[],this.displayZone=a,this.requestedDisplayZone=``,this.initialBrowserDate=!1,this.currentDate=new Date,this.viewMode=`month`,this.loading=!0,this.isSpinning=!1,this.modalOpen=!1,this.moveCalendarPath=``,this.moveError=``,this.moving=!1,this.eventLinkFailed=!1,this.editingOccurrence=!1,this.editingFollowing=!1,this.hiddenCalendarPaths=new Set,this.listedCalendarPaths=new Set,this.showTasks=pt(),this.taskModalOpen=!1,this.searchQuery=``,this.sidebarWidth=250,this.sidebarCollapsed=!1,this.isMobile=window.innerWidth<=768,this.mobileSidebarOpen=!1,this.promptOpen=!1,this.promptFields=[],this.promptBusy=!1,this.promptErrors={},this.syncIntervalTimer=null,this.fetchSeq=0,this.awaitingDefaultView=!1,this.promptMode=null,this.promptTarget=null,this.calendarToDelete=null,this.eventToDelete=null,this.scheduling=`email`,this.activeKebabMenu=null,this.isSidebarDragging=!1,this._lastWeekStart=1,this._handleSettingsChange=()=>{if(this.settingsStore){let e=this.settingsStore.getState();if(this.sidebarCollapsed=e.sidebarCollapsed,this.hiddenCalendarPaths=new Set(e.hiddenCalendars),this.settingsStore.recordRead){let t=xe(e.calendarDisplayZone);t||(this.initialBrowserDate=!1),this.applyDisplayZone(t)}let t=this.getFirstDayOfWeek(),n=t!==this._lastWeekStart;if(this._lastWeekStart=t,this.syncIntervalTimer&&=(clearInterval(this.syncIntervalTimer),null),e.checkMailInterval&&e.checkMailInterval>0){let t=e.checkMailInterval*60*1e3;this.syncIntervalTimer=setInterval(()=>{this.fetchData()},t)}let r=!1;if(this.awaitingDefaultView&&this.settingsStore.recordRead){this.awaitingDefaultView=!1;let t=Se(e.calendarDefaultView);this.viewMode!==t&&(this.viewMode=t,b(window.location.hash)||history.replaceState(history.state,``,this.hashFor(this.viewMode,this.currentDate,this.searchQuery)),r=!0)}(r||n&&this.viewMode===`week`)&&this.fetchData(),this.requestUpdate()}},this.handleHashChange=()=>{this.initialBrowserDate=!1,this.parseHash()&&this.fetchData()},this.handleResize=()=>{this.isMobile=window.innerWidth<=768},this.notConfigured=!1,this.handleSpinIteration=()=>{this.loading||(this.isSpinning=!1)},this.handleShortcut=e=>{let t=window.location.hash;if(!oe(t,`calendar`)||!te(e)||e.shiftKey&&e.key!==`/`)return;if(e.key===`ArrowLeft`||e.key===`ArrowRight`){if(e.composedPath().some(e=>e instanceof HTMLElement&&e.tabIndex>=0))return;let n=getComputedStyle(this).direction===`rtl`?`ArrowLeft`:`ArrowRight`;e.preventDefault(),this.parseHash(t),this.changeDate(e.key===n?1:-1);return}if(this.settingsStore?.getState().keyboardShortcuts===!1)return;let n=ie.find(([t])=>t===e.key)?.[1];if(n)this.parseHash(t),this.setViewMode(n);else if(e.key===`t`)this.goToToday();else if(e.key===`c`&&this.canCreateEvent)this.openCreateModal();else if(e.key===`/`)this.renderRoot.querySelector(`app-header`)?.focusSearch();else return;e.preventDefault()}}static{this.styles=[P,fe,u,ke,T`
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

        .calendar-storage {
            margin-block-start: 12px;
            padding-inline: 8px;
            color: var(--text-secondary);
            font-size: 0.8125rem;
            overflow-wrap: anywhere;
        }

        .calendar-storage summary {
            cursor: pointer;
            color: var(--text-primary);
            font-weight: 500;
        }

        .calendar-storage ul {
            list-style: none;
            margin-block: 8px 0;
            padding: 0;
        }

        .calendar-storage li + li {
            margin-block-start: 8px;
        }

        .calendar-storage dl {
            margin-block: 2px 0;
        }

        .calendar-storage dl > div {
            display: flex;
            justify-content: space-between;
            column-gap: 4px;
        }

        .calendar-storage dd {
            margin: 0;
            white-space: nowrap;
        }

        .calendar-item {
            display: flex;
            align-items: center;
            position: relative;
            height: 36px;
            padding: 0 8px;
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
        .calendar-actions.popup-open {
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

        .calendar-body {
            flex: 1;
            display: flex;
            flex-direction: column;
            overflow: hidden;
            position: relative;
        }
    `]}async applyDisplayZone(e){if(e===this.requestedDisplayZone)return;this.requestedDisplayZone=e;let t=await me(e);this.isConnected&&e===this.requestedDisplayZone&&(this.displayZone=t,this.initialBrowserDate&&(this.currentDate=t.date(new Date),this.initialBrowserDate=!1,b(window.location.hash)||history.replaceState(history.state,``,this.hashFor(this.viewMode,this.currentDate,this.searchQuery))),this.fetchData())}getFirstDayOfWeek(){return this.settingsStore?.getState()?.weekStart??1}async connectedCallback(){super.connectedCallback();let e=w()??``,t=/^#\/calendar\/?(?:\?|$)/.test(e);this.initialBrowserDate=t,t?(this.viewMode=Se(this.settingsStore?.getState().calendarDefaultView),this.awaitingDefaultView=!(!this.settingsStore||this.settingsStore.recordRead)):this.awaitingDefaultView=!1,window.addEventListener(`resize`,this.handleResize),window.addEventListener(`hashchange`,this.handleHashChange),document.addEventListener(`keydown`,this.handleShortcut),this.settingsStore&&(this._lastWeekStart=this.getFirstDayOfWeek(),this.settingsStore.addEventListener(`change`,this._handleSettingsChange),this._handleSettingsChange()),this.parseHash(e),await this.fetchData()}disconnectedCallback(){super.disconnectedCallback(),this.linkedRead?.abort(),this.eventLink=void 0,window.removeEventListener(`resize`,this.handleResize),window.removeEventListener(`hashchange`,this.handleHashChange),document.removeEventListener(`keydown`,this.handleShortcut),this.settingsStore&&this.settingsStore.removeEventListener(`change`,this._handleSettingsChange),this.syncIntervalTimer&&=(clearInterval(this.syncIntervalTimer),null),this.awaitingDefaultView=!1,this.fetchSeq++}reportFailure(e){window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(e),type:`error`,duration:5e3}}))}parseHash(e=window.location.hash){if(!e.startsWith(`#/calendar`))return!1;let[t,n]=e.substring(1).split(`?`),r=t.split(`/`),i=!1;if(r.length>=3){let e=r[2];Qe.includes(e)&&(this.awaitingDefaultView=!1,this.viewMode!==e&&(this.viewMode=e,i=!0))}if(r.length>=4){let e=r[3],t=new Date(this.currentDate);if(this.viewMode===`year`){let n=parseInt(e,10);isNaN(n)||t.setFullYear(n)}else if(this.viewMode===`month`){let[n,r]=e.split(`-`);n&&r&&(t=new Date(parseInt(n,10),parseInt(r,10)-1,1))}else{let[n,r,i]=e.split(`-`);n&&r&&i&&(t=dt(parseInt(n,10),parseInt(r,10),parseInt(i,10)))}(t.getFullYear()!==this.currentDate.getFullYear()||t.getMonth()!==this.currentDate.getMonth()||t.getDate()!==this.currentDate.getDate())&&(this.currentDate=t,i=!0)}let a=new URLSearchParams(n),o=a.get(`q`)??``,s={from:a.get(`from`)??``,to:a.get(`to`)??``},c=o&&Q(s)?s:void 0,l=Ae(a);if(this.syncEventLink(l),this.searchQuery!==o&&(this.searchQuery=o,i=!0),(this.searchDates?.from!==c?.from||this.searchDates?.to!==c?.to)&&(this.searchDates=c,i=!0),!b(window.location.hash)&&(t===`/calendar`||t===`/calendar/`)){let e=this.hashFor(this.viewMode,this.currentDate,this.searchQuery,this.searchDates);history.replaceState(history.state,``,l?je(e,l):e)}return i}syncEventLink(e){JSON.stringify(e)!==JSON.stringify(this.eventLink)&&(this.linkedRead?.abort(),this.eventLink=e,this.linkedEvent=void 0,this.eventLinkFailed=!1,e&&this.readEventLink(e))}async readEventLink(e){let t=new AbortController;this.linkedRead=t;try{let n=await x.fetchLinkedEvent(e,t.signal);t.signal.aborted||(this.linkedEvent=n)}catch{t.signal.aborted||(this.eventLinkFailed=!0)}}closeEventLink(e=!1){let t=this.hashFor(this.viewMode,this.currentDate,this.searchQuery,this.searchDates),n=e&&this.linkedEvent?je(t,Me(this.linkedEvent)):t;m(n)||history.replaceState(history.state,``,n),this.parseHash(n)}hashFor(e,t,n=``,r){let i=v(t),a=`#/calendar/${e}/${e===`year`?i.slice(0,-6):e===`month`?i.slice(0,-3):i}`;return n&&(a+=`?q=${encodeURIComponent(n)}`,r&&(a+=`&from=${r.from}&to=${r.to}`)),a}navigate(e,t,n=``,r){this.initialBrowserDate=!1,this.awaitingDefaultView=!1;let i=this.hashFor(e,t,n,r);m(i)?this.parseHash(i)&&this.fetchData():window.location.hash===i?this.fetchData():window.location.hash=i}async fetchData(){if(!this.isConnected)return;let e=++this.fetchSeq;this.notConfigured=!1,this.loading=!0,this.isSpinning=!0;let r=this.showTasks&&!this.searchQuery?n.fetchTasks(`active`).catch(t=>i(t)?(e===this.fetchSeq&&(this.notConfigured=!0),null):(console.error(`Failed to load tasks for the calendar`,t),e===this.fetchSeq&&this.reportFailure(`tasks.loadFailed`),null)):Promise.resolve(null);try{let n=await x.fetchCalendars();if(e!==this.fetchSeq)return;this.scheduling=n.scheduling===`server`?`server`:`email`;let i,a,o=this.currentDate.getFullYear(),s=this.currentDate.getMonth();this.viewMode===`year`?(i=new Date(o,0,1),a=new Date(o+1,0,1)):this.viewMode===`month`?(i=new Date(o,s,1),a=new Date(o,s+1,0),i.setDate(i.getDate()-14),a.setDate(a.getDate()+14)):this.viewMode===`week`?(i=t(this.currentDate,this.getFirstDayOfWeek()),a=new Date(i),a.setDate(i.getDate()+7)):this.viewMode===`agenda`?{start:i,end:a}=et(this.currentDate):(i=new Date(this.currentDate),i.setHours(0,0,0,0),a=new Date(i),a.setDate(a.getDate()+1));let c=this.displayZone.startOfDay(i),l=this.displayZone.startOfDay(a),u=this.searchQuery?Q(this.searchDates??tt()):void 0,d=u?await x.fetchEvents(c,l,this.searchQuery,{start:this.displayZone.startOfDay(u.start),end:this.displayZone.startOfDay(u.end)},{start:u.start,end:u.end}):await x.fetchEvents(c,l,this.searchQuery,void 0,{start:i,end:a});if(e!==this.fetchSeq)return;(d.failedCalendars??0)>0&&this.reportFailure(`calendar.someCalendarsFailed`);let f=(await r)?.tasks??[];if(e!==this.fetchSeq)return;let p=ae(n.calendars);if(this.events=[...d.events??[],...le(f)].map(e=>{let t=d.series?.[e.path],r=t??e,i=r.etag?.replace(/^"|"$/g,``);return{...e,seriesMaster:t,color:e.color||p(e.calendarPath||e.path),canMove:!r.task&&!r.readOnly&&!!i&&!i.startsWith(`W/`)&&h(r,n.calendars).length>0}}),this.calendars=n.calendars.filter(g).map(e=>({...e,color:p(e.path)})),this.calendarHomeQuota=n.quota,this.listedCalendarPaths=new Set(this.calendars.map(e=>e.path)),!this.settingsStore||this.settingsStore.recordRead){let e=[...this.hiddenCalendarPaths].filter(e=>this.listedCalendarPaths.has(e));e.length<this.hiddenCalendarPaths.size&&this.saveHiddenCalendars(e)}}catch(t){if(i(t)){e===this.fetchSeq&&(this.notConfigured=!0,this.events=[],this.calendars=[],this.listedCalendarPaths=new Set,this.calendarHomeQuota=void 0);return}console.error(t),e===this.fetchSeq&&this.reportFailure(`calendar.loadFailed`)}finally{e===this.fetchSeq&&(this.loading=!1)}}changeDate(e,t){let n=new Date(this.currentDate),r=t||this.viewMode;if(r===`year`||r===`month`){let t=r===`year`?e*12:e,i=new Date(n.getFullYear(),n.getMonth()+t+1,0).getDate();n=new Date(n.getFullYear(),n.getMonth()+t,Math.min(n.getDate(),i))}else r===`week`||r===`agenda`?n.setDate(n.getDate()+e*(r===`agenda`?$e:7)):n.setDate(n.getDate()+e);this.navigate(r,n)}get canCreateEvent(){return this.calendars.some(e=>!e.readOnly)}openCreateModal(e,t){this.canCreateEvent&&(this.selectedEvent=void 0,this.editingOccurrence=!1,this.editingFollowing=!1,this.initialDate=e,this.initialAllDay=t,this.modalOpen=!0,this.isMobile&&(this.mobileSidebarOpen=!1))}openEditModal(e){e.readOnly||(e.task?(this.editingTask=e.task,this.taskModalOpen=!0):(e.canEditOccurrence||e.canEditFollowing)&&e.recurrenceId&&e.etag?this.scopeChoice={event:e,action:`edit`}:this.showEventEditor(e,!1))}openMoveModal(e){e.canMove&&(this.eventToMove=e,this.moveCalendarPath=``,this.moveError=``)}async moveEvent(){let e=this.eventToMove?.seriesMaster??this.eventToMove;if(e?.etag&&!this.moving&&h(e,this.calendars).some(e=>e.path===this.moveCalendarPath)){this.moveError=``,this.moving=!0;try{await x.moveEvent(e.path,this.moveCalendarPath,e.etag),this.eventToMove=void 0,this.fetchData()}catch(e){L(e)?(this.moveError=`calendar.moveConflict`,this.fetchData()):R(e)?(this.moveError=`calendar.deletedElsewhere`,this.fetchData()):this.moveError=e instanceof De&&e.status===501?`calendar.moveUnsupported`:`calendar.moveFailed`}finally{this.moving=!1}}}showEventEditor(e,t,n=!1){this.selectedEvent=e,this.editingOccurrence=t,this.editingFollowing=n,this.initialDate=void 0,this.initialAllDay=void 0,this.modalOpen=!0}handleModalClose(){this.eventLink?.edit&&this.closeEventLink(!0),this.modalOpen=!1,this.selectedEvent=void 0,this.editingOccurrence=!1,this.editingFollowing=!1,this.initialDate=void 0,this.initialAllDay=void 0}async handleModalSaved(){this.eventLink?.edit&&this.closeEventLink(!0),this.modalOpen=!1,this.selectedEvent=void 0,this.editingOccurrence=!1,this.editingFollowing=!1,this.initialDate=void 0,this.initialAllDay=void 0,await this.fetchData()}viewShows(e){let n=this.currentDate;if(this.viewMode===`year`)return e.getFullYear()===n.getFullYear();if(this.viewMode===`month`)return e.getFullYear()===n.getFullYear()&&e.getMonth()===n.getMonth();if(this.viewMode===`week`){let r=t(n,this.getFirstDayOfWeek()),i=new Date(r);return i.setDate(r.getDate()+7),e>=r&&e<i}if(this.viewMode===`agenda`){let{start:t,end:r}=et(n);return e>=t&&e<r}return e.toDateString()===n.toDateString()}dayForViewSwitch(e){if(e===`day`||e===`week`||e===`agenda`){let e=this.displayZone.date(new Date);if(this.viewShows(e))return e}return this.currentDate}goToToday(){this.navigate(`day`,this.displayZone.date(new Date))}openJumpDate(){this.jumpDateFields=[{id:`jump-date`,label:this.i18nStore?.t(`calendar.date`),value:v(this.currentDate),type:`date`,autofocus:!0,validate:e=>ft(e)?void 0:this.i18nStore?.t(`calendar.invalidDate`)}]}submitJumpDate(e){let t=ft(e.detail[`jump-date`]);t&&(this.jumpDateFields=void 0,this.handleDateSelected(t))}setViewMode(e){this.navigate(e,this.dayForViewSwitch(e))}handleDateSelected(e){this.navigate(`day`,e),ce(this.renderRoot),this.isMobile&&(this.mobileSidebarOpen=!1)}handleAddCalendar(){this.promptFields=[{id:`name`,label:this.i18nStore?.t(`calendar.calendarName`),autofocus:!0}],this.promptMode=`add`,this.promptOpen=!0}handleRenameCalendar(e){this.promptFields=[{id:`name`,label:this.i18nStore?.t(`calendar.calendarName`),value:e.name,autofocus:!0}],this.promptMode=`rename`,this.promptTarget=e,this.promptOpen=!0}handleEditCalendarProperty(e,t){this.promptFields=[{id:t,label:this.i18nStore?.t(`calendar.${t}`),value:e[t],autofocus:!0,...t===`color`?{type:`color`}:{multiline:!0}}],this.promptMode=t,this.promptTarget=e,this.promptErrors={},this.promptOpen=!0}async saveCalendarProperty(e,t,n){if(t===`description`&&n===e.description)this.promptOpen=!1;else{this.promptBusy=!0;try{await x.updateCalendar(e.path,{[t]:n}),this.promptOpen=!1,await this.fetchData()}catch{this.promptErrors={[t]:this.i18nStore?.t(`calendar.saveCalendarFailed`)??``}}finally{this.promptBusy=!1}}}async handleExportCalendar(e){let t=this.username;try{let n=await x.exportCalendar(e.path);if(this.username!==t)return;let r=URL.createObjectURL(n),i=document.createElement(`a`);i.href=r,i.download=`${e.name.trim()||`calendar`}.ics`,i.click(),setTimeout(()=>URL.revokeObjectURL(r),0)}catch{this.isConnected&&t===this.username&&this.reportFailure(`calendar.exportFailed`)}}handleDeleteCalendar(e){this.calendarToDelete=e}async _executeDeleteCalendar(){if(!this.calendarToDelete)return;let e=this.calendarToDelete,t=this.username;this.calendarToDelete=null;try{await x.deleteCalendar(e.path),this.calendars=this.calendars.filter(t=>t.path!==e.path),this.listedCalendarPaths.delete(e.path),this.username===t&&this.hiddenCalendarPaths.has(e.path)&&(!this.settingsStore||this.settingsStore.recordRead)&&this.saveHiddenCalendars([...this.hiddenCalendarPaths].filter(t=>t!==e.path)),await this.fetchData()}catch(e){console.error(`Failed to delete calendar`,e),this.reportFailure(`calendar.deleteCalendarFailed`)}}async _executeDeleteEvent(e=!0){if(!this.eventToDelete||this.eventToDelete.readOnly)return;let t=this.eventToDelete;this.eventToDelete=null,await this.deleteSelectedEvent(t,e)}askDeleteEvent(e){e.readOnly||((e.canEditOccurrence||e.canEditFollowing)&&e.recurrenceId&&e.etag?this.scopeChoice={event:e,action:`delete`}:this.eventToDelete=e)}askRespondToEvent(e,t){e.readOnly||(e.seriesMaster?this.scopeChoice={event:e,action:`respond`,status:t}:this.respondToEvent(e,t))}chooseScope(e,t=!1){let n=this.scopeChoice;this.scopeChoice=void 0,!n||e&&!n.event.recurrenceId||(n.action===`edit`?this.showEventEditor(n.event,e,t):n.action===`respond`?this.respondToEvent(n.event,n.status,e?n.event.recurrenceId:void 0):e?this.deleteSelectedEvent(n.event,!1,n.event.recurrenceId,t):this.eventToDelete=n.event)}async deleteSelectedEvent(e,t,r,i=!1){try{e.task?(await n.deleteTask(e.task.path,{notify:t,lang:this.i18nStore?.getLanguage?.()}))?.sendFailed&&this.reportFailure(`invitations.notTold`):(await x.deleteEvent(e.path,{notify:t,lang:this.i18nStore?.getLanguage?.(),...r?{recurrenceId:r,etag:e.etag,following:i}:{}}))?.sendFailed&&this.reportFailure(`invitations.notTold`),await this.fetchData()}catch(t){r&&(R(t)||L(t))?(this.reportFailure(R(t)?`calendar.deletedElsewhere`:`calendar.saveConflict`),await this.fetchData()):(console.error(`Failed to delete event`,t),this.reportFailure(e.task?`tasks.deleteFailed`:`calendar.deleteEventFailed`))}}isShown(e){let t=this.listedCalendarPaths.has(e.calendarPath),n=!this.hiddenCalendarPaths.has(e.calendarPath);return e.task?this.showTasks&&(!t||n):t&&n}toggleTasks(){this.showTasks=!this.showTasks,mt(this.showTasks),this.fetchData()}async respondToEvent(e,t,n){if(!e.readOnly)try{(await x.respondToEvent(e,t,this.i18nStore?.getLanguage?.(),n)).sendFailed&&this.reportFailure(`invitations.sendFailed`),await this.fetchData()}catch(t){if(R(t)){this.reportFailure(e.task?`tasks.deletedElsewhere`:`calendar.deletedElsewhere`),await this.fetchData();return}console.error(`Failed to answer the invitation`,t);let n=L(t);this.reportFailure(n?`invitations.changedElsewhere`:`invitations.answerFailed`),n&&await this.fetchData()}}async completeTask(e){if(!e.readOnly)try{(await n.completeTask(e.path,!0,this.i18nStore?.getLanguage?.()))?.sendFailed&&this.reportFailure(`invitations.notTold`),await this.fetchData()}catch(e){if(R(e)){this.reportFailure(`tasks.deletedElsewhere`),await this.fetchData();return}console.error(`Failed to update task`,e),this.reportFailure(`tasks.completeFailed`)}}closeTaskModal(){this.taskModalOpen=!1,this.editingTask=void 0}handleCheckboxKeyDown(e,t){(e.key===` `||e.key===`Enter`)&&(e.preventDefault(),e.repeat||t())}saveHiddenCalendars(e){this.hiddenCalendarPaths=new Set(e),this.settingsStore?.updateSettings({hiddenCalendars:e})}toggleCalendar(e){let t=[...this.hiddenCalendarPaths];this.saveHiddenCalendars(this.hiddenCalendarPaths.has(e)?t.filter(t=>t!==e):ut([...t,e]))}async handlePromptSubmit(e){if((this.promptMode===`description`||this.promptMode===`color`)&&this.promptTarget){await this.saveCalendarProperty(this.promptTarget,this.promptMode,e.detail[this.promptMode]);return}this.promptOpen=!1;let t=e.detail.name;if(t)try{this.promptMode===`add`?await x.createCalendar(t):this.promptMode===`rename`&&this.promptTarget&&await x.renameCalendar(this.promptTarget.path,t),await this.fetchData()}catch(e){console.error(`Failed to save calendar`,e),this.reportFailure(`calendar.saveCalendarFailed`)}}handlePromptCancel(){this.promptOpen=!1}get orderedCalendars(){let e=this.settingsStore?.getState().calendarOrder;if(!e?.length)return this.calendars;let t=new Map(e.map((e,t)=>[e,t]));return this.calendars.slice().sort((n,r)=>(t.get(n.path)??e.length)-(t.get(r.path)??e.length))}async moveCalendar(e,t,n){let r=[...this.orderedCalendars],i=r.findIndex(e=>e.path===t.path),a=i+n;if(this.savingCalendarOrder||i<0||a<0||a>=r.length)return;let o=e.currentTarget.closest(`alps-popup`),s=o?.querySelector(`[slot="trigger"]`)?.shadowRoot?.querySelector(`button`),c=e.detail===0;o?.close(),[r[i],r[a]]=[r[a],r[i]];let l=r.map(e=>e.path);this.savingCalendarOrder=!0,this.calendarOrderAnnouncement=``;try{let{persisted:e}=await x.reorderCalendars(l);e&&(this.calendars=r),await this.settingsStore?.updateSettings({calendarOrder:e?[]:l}),this.calendarOrderAnnouncement=`${t.name}, ${a+1} / ${r.length}`,e&&this.fetchData()}catch{this.reportFailure(`calendar.saveCalendarFailed`)}finally{this.savingCalendarOrder=!1,await this.updateComplete,c&&s?.focus({preventScroll:!0})}}async toggleCalendarFreeBusy(e,t){if(!(t.includeInFreeBusy===void 0||t.readOnly||this.savingCalendarFreeBusy)){e.currentTarget.closest(`alps-popup`)?.close(),this.savingCalendarFreeBusy=!0;try{let{includeInFreeBusy:e}=await x.setCalendarFreeBusy(t.path,!t.includeInFreeBusy);this.calendars=this.calendars.map(n=>n.path===t.path?{...n,includeInFreeBusy:e}:n),this.fetchData()}catch{this.reportFailure(`calendar.saveCalendarFailed`)}finally{this.savingCalendarFreeBusy=!1}}}renderStorageScope(e,t){return D`
            <li>
                <bdi>${e}</bdi>
                <dl>
                    ${t.usedBytes===void 0?``:D`
                        <div>
                            <dt>${this.i18nStore?.t(`calendar.storage.used`)}</dt>
                            <dd><bdi>${ye(t.usedBytes,this.i18nStore)}</bdi></dd>
                        </div>
                    `}
                    ${t.availableBytes===void 0?``:D`
                        <div>
                            <dt>${this.i18nStore?.t(`calendar.storage.available`)}</dt>
                            <dd><bdi>${ye(t.availableBytes,this.i18nStore)}</bdi></dd>
                        </div>
                    `}
                </dl>
            </li>
        `}renderCalendarStorage(e){let t=e.flatMap(e=>e.quota?[this.renderStorageScope(e.name,e.quota)]:[]);return!this.calendarHomeQuota&&!t.length?``:D`
            <details class="calendar-storage">
                <summary>${this.i18nStore?.t(`calendar.storage.title`)}</summary>
                <ul role="list">
                    ${this.calendarHomeQuota?this.renderStorageScope(this.i18nStore?.t(`calendar.storage.home`)??``,this.calendarHomeQuota):``}
                    ${t}
                </ul>
            </details>
        `}get username(){return this.settingsStore?.getState().loginUsername||``}openSearchDates(){let e=this.searchDates??tt();this.searchDateFields=[{id:`from`,label:this.i18nStore?.t(`calendar.startDate`),value:e.from,type:`date`,autofocus:!0},{id:`to`,label:this.i18nStore?.t(`calendar.endDate`),value:e.to,type:`date`,validate:(e,t)=>Q({from:t.from,to:t.to})?void 0:this.i18nStore?.t(`calendar.invalidSearchDates`)}]}applySearchDates(e){Q(e.detail)&&(this.searchDateFields=void 0,this.navigate(this.viewMode,this.currentDate,this.searchQuery,e.detail))}render(){let e=this.orderedCalendars,n=this.scopeChoice,r=n&&nt[n.action],i=n?.action===`delete`,a=n?.action===`respond`&&!n.event.canRespondOccurrence,o=n!=null&&n.action!==`respond`&&!n.event.canEditOccurrence,s=n!=null&&n.action!==`respond`&&!o&&(i||!!n.event.canEditFollowing),c=this.eventToDelete?.seriesMaster,l=c??this.eventToDelete,u=l?.task?`tasks.deleteTask`:c?`calendar.deleteSeries`:`calendar.deleteEvent`,d=this.i18nStore?.t(`calendar.months.${this.currentDate.getMonth()}`),f=this.promptMode===`add`?`calendar.addCalendar`:this.promptMode===`rename`?`calendar.renameCalendar`:`calendar.${this.promptMode}`,m=this.currentDate.getFullYear(),h=this.getFirstDayOfWeek(),g;this.searchQuery||(this.viewMode===`agenda`&&(g=et(this.currentDate)),this.viewMode===`week`&&this.isMobile&&(g=et(t(this.currentDate,h))));let _=Qe.map(e=>({value:e,label:this.i18nStore?.t(`calendar.${e}`)})),v=``;v=this.searchQuery?this.i18nStore?.t(`calendar.searchResults`):g?new Intl.DateTimeFormat(this.i18nStore?.getIntlLanguage?.(),{month:`short`,day:`numeric`,year:`numeric`}).formatRange(g.start,new Date(g.end-1)):this.viewMode===`year`?m.toString():this.viewMode===`day`?`${this.currentDate.getDate()} ${d}`:d;let te=g&&ee(g.start,g.end,this.displayZone),y=this.events.filter(e=>this.isShown(e)&&(!te||te(e))),b=this.searchQuery?Q(this.searchDates??tt()):void 0,x=this.settingsStore?.getState()?.defaultEventCalendar??``,re=this.i18nStore?.t(`calendar.defaultForNewEvents`),S=this.eventLink?.edit&&this.linkedEvent&&!this.linkedEvent.readOnly?this.linkedEvent:void 0,ie=S?!S.canEditOccurrence&&!!S.canEditFollowing:this.editingFollowing,C=S?!!S.canEditOccurrence||ie:this.editingOccurrence,w=S??this.selectedEvent;return D`
            <app-header 
                currentTab="calendar"
                .username=${this.username}
                .isMobile=${this.isMobile}
                .searchQuery=${this.searchQuery}
                @toggle-sidebar=${()=>this.mobileSidebarOpen=!this.mobileSidebarOpen}
                @search-submit=${e=>{this.navigate(this.viewMode,this.currentDate,e.detail.value,this.searchDates)}}
            ></app-header>
            <div class="app-container ${this.sidebarCollapsed&&!this.isMobile?`collapsed`:``} ${this.isSidebarDragging?`dragging`:``}" style="${!this.sidebarCollapsed&&!this.isMobile?`--sidebar-width: ${this.sidebarWidth}px;`:``}">
                <div class="layout">
                    <alps-sidebar 
                        class="${this.isMobile?`mobile-sidebar`:`desktop-sidebar`} ${this.mobileSidebarOpen?`open`:``}"
                        .isMobile=${this.isMobile}
                        .isOpen=${this.mobileSidebarOpen}
                        .collapsed=${this.sidebarCollapsed&&!this.isMobile}
                        .width=${this.sidebarWidth}
                        @toggle-collapse=${()=>{let e=!this.sidebarCollapsed;this.sidebarCollapsed=e,this.settingsStore&&this.settingsStore.updateSettings({sidebarCollapsed:e})}}
                        @sidebar-resize=${e=>{let t=e.detail.newWidth;t<at?(this.sidebarCollapsed||(this.sidebarCollapsed=!0,this.settingsStore&&this.settingsStore.updateSettings({sidebarCollapsed:!0})),this.sidebarWidth=rt):(this.sidebarCollapsed&&(this.sidebarCollapsed=!1,this.settingsStore&&this.settingsStore.updateSettings({sidebarCollapsed:!1})),this.sidebarWidth=Math.min(Math.max(t,180),it))}}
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
                                    ${ve(e,e=>e.path,(t,n)=>D`
                                        <div class="calendar-item" @click=${()=>this.toggleCalendar(t.path)}>
                                            <!-- The calendar's checkbox: one Tab stop, named by
                                                 the calendar. Not the whole row, which also
                                                 holds the calendar's menu. -->
                                            <div class="calendar-control"
                                                role="checkbox"
                                                tabindex="0"
                                                aria-label=${t.name}
                                                aria-describedby=${ge(t.description?`calendar-description-${n}`:void 0)}
                                                aria-checked=${this.hiddenCalendarPaths.has(t.path)?`false`:`true`}
                                                @keydown=${e=>this.handleCheckboxKeyDown(e,()=>this.toggleCalendar(t.path))}
                                            >
                                                <div class="calendar-checkbox ${this.hiddenCalendarPaths.has(t.path)?``:`checked`}" style="--cal-color: ${t.color}; --cal-text: ${de(t.color)}">
                                                    ${this.hiddenCalendarPaths.has(t.path)?``:I(`check`)}
                                                </div>
                                                <span>
                                                    <bdi>${t.name}</bdi>
                                                    ${t.description?D`
                                                        <span id=${`calendar-description-${n}`} class="calendar-description" title=${t.description}><bdi>${t.description}</bdi></span>
                                                    `:``}
                                                </span>
                                                ${t.readOnly?D`
                                                    <span class="calendar-lock" role="img" aria-label=${this.i18nStore?.t(`calendar.readOnly`)} title=${this.i18nStore?.t(`calendar.readOnly`)}>
                                                        ${I(`lock`)}
                                                    </span>
                                                `:``}
                                            </div>

                                            ${!t.readOnly&&t.path===x?D`
                                                <span class="calendar-default" role="img" aria-label=${re} title=${re}>
                                                    ${I(`starFourFill`)}
                                                </span>
                                            `:``}
                                            <div class="calendar-actions ${this.activeKebabMenu===t.path?`popup-open`:``}" @click=${e=>e.stopPropagation()}>
                                                <alps-popup 
                                                    align="end" 
                                                    position="bottom"
                                                    @popup-open=${()=>{this.activeKebabMenu=t.path}}
                                                    @popup-close=${()=>{this.activeKebabMenu===t.path&&(this.activeKebabMenu=null)}}
                                                >
                                                    <alps-icon-btn slot="trigger" class="kebab-btn" icon="dotsThreeCircleVertical" title=${this.i18nStore?.t(`general.moreOptions`)}></alps-icon-btn>
                                                    ${t.readOnly?``:D`
                                                        ${this.settingsStore?D`
                                                            <button type="button" class="dropdown-item" @click=${e=>{e.currentTarget.closest(`alps-popup`)?.close(),this.settingsStore.updateSettings({defaultEventCalendar:t.path===x?``:t.path})}}>
                                                                ${I(t.path===x?`starFour`:`starFourFill`)}
                                                                <span class="item-text">${this.i18nStore?.t(t.path===x?`calendar.clearDefaultForNewEvents`:`calendar.setDefaultForNewEvents`)}</span>
                                                            </button>
                                                        `:``}
                                                        <button class="dropdown-item" @click=${e=>{let n=e.target.closest(`alps-popup`);n&&n.close(),this.handleRenameCalendar(t)}}>
                                                            ${I(`pen`)} <span class="item-text">${this.i18nStore?.t(`calendar.rename`)}</span>
                                                        </button>
                                                        <button class="dropdown-item" @click=${e=>{e.currentTarget.closest(`alps-popup`)?.close(),this.handleEditCalendarProperty(t,`description`)}}>
                                                            ${I(`fileText`)} <span class="item-text">${this.i18nStore?.t(`calendar.description`)}</span>
                                                        </button>
                                                        <button type="button" class="dropdown-item" @click=${e=>{e.currentTarget.closest(`alps-popup`)?.close(),this.handleEditCalendarProperty(t,`color`)}}>
                                                            ${I(`palette`)} <span class="item-text">${this.i18nStore?.t(`calendar.color`)}</span>
                                                        </button>
                                                        <button type="button" class="dropdown-item" @click=${e=>{e.currentTarget.closest(`alps-popup`)?.close(),this.importTarget=t}}>
                                                            ${I(`file`)} <span class="item-text">${this.i18nStore?.t(`calendar.import.title`)}</span>
                                                        </button>
                                                        ${this.calendars.length>1&&!ne(t.path)?D`
                                                            <button class="dropdown-item text-danger" @click=${e=>{let n=e.target.closest(`alps-popup`);n&&n.close(),this.handleDeleteCalendar(t)}}>
                                                                ${I(`trash`)} <span class="item-text">${this.i18nStore?.t(`calendar.delete`)}</span>
                                                            </button>
                                                        `:``}
                                                    `}
                                                    <button type="button" class="dropdown-item" @click=${e=>{e.currentTarget.closest(`alps-popup`)?.close(),this.handleExportCalendar(t)}}>
                                                        ${I(`downloadSimple`)} <span class="item-text">${this.i18nStore?.t(`calendar.exportCalendar`)}</span>
                                                    </button>
                                                    ${e.length>1?D`
                                                        <button class="dropdown-item" ?disabled=${this.savingCalendarOrder||n===0}
                                                            @click=${e=>this.moveCalendar(e,t,-1)}>
                                                            ${I(`caretUp`)} <span class="item-text">${this.i18nStore?.t(`folderList.moveUp`)}</span>
                                                        </button>
                                                        <button class="dropdown-item" ?disabled=${this.savingCalendarOrder||n===e.length-1}
                                                            @click=${e=>this.moveCalendar(e,t,1)}>
                                                            ${I(`caretDown`)} <span class="item-text">${this.i18nStore?.t(`folderList.moveDown`)}</span>
                                                        </button>
                                                    `:``}
                                                    ${t.includeInFreeBusy===void 0?``:D`
                                                        <button class="dropdown-item" aria-pressed=${t.includeInFreeBusy}
                                                            ?disabled=${this.savingCalendarFreeBusy||!!t.readOnly}
                                                            @click=${e=>this.toggleCalendarFreeBusy(e,t)}>
                                                            ${I(t.includeInFreeBusy?`check`:`minus`)}
                                                            <span class="item-text">${this.i18nStore?.t(`calendar.includeInFreeBusy`)}</span>
                                                        </button>
                                                    `}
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
                                                ${this.showTasks?I(`check`):``}
                                            </div>
                                            <span>${this.i18nStore?.t(`tasks.title`)}</span>
                                        </div>
                                    </div>
                                    ${this.renderCalendarStorage(e)}
                                </div>

                                <alps-sidebar-calendar
                                    .selectedDate=${this.currentDate}
                                    .events=${y}
                                    .weekStart=${this.getFirstDayOfWeek()}
                                    @date-selected=${e=>this.handleDateSelected(e.detail.date)}
                                ></alps-sidebar-calendar>
                            </div>
                        </alps-sidebar-content>
                    </alps-sidebar-frame>
                    <alps-icon-btn slot="footer-actions" icon="calendarPlus" title=${this.i18nStore?.t(`calendar.addCalendar`)} @click=${this.handleAddCalendar}></alps-icon-btn>
                </alps-sidebar>

                <div class="main-content">
                    ${this.notConfigured?D`<alps-banner role="status">${this.i18nStore?.t(`calendar.notConfigured`)}</alps-banner>`:``}
                    <div class="toolbar">
                        <div class="toolbar-left">
                            <h2>${v} <span class="sub-title">${this.viewMode!==`year`&&!g?m:``}</span></h2>
                        </div>
                        ${this.isMobile?``:D`
                        <div class="toolbar-center">
                            <alps-toggle 
                                label=${this.i18nStore?.t(`calendar.view`)}
                                .options=${_}
                                .value=${this.viewMode}
                                @change=${e=>this.setViewMode(e.detail.value)}
                            ></alps-toggle>
                        </div>
                        `}
                        <div class="toolbar-right" style="display: flex; align-items: center; gap: 8px;">
                            <alps-icon-btn icon="calendarBlank" title=${this.i18nStore?.t(`calendar.jumpToDate`)} @click=${this.openJumpDate}></alps-icon-btn>
                            <alps-icon-btn 
                                icon="arrowsClockwise" 
                                title="${this.i18nStore?.t(`mailboxPage.refresh`)}" 
                                ?spinning=${this.isSpinning}
                                @animationiteration=${this.handleSpinIteration}
                                @click=${this.fetchData}
                            ></alps-icon-btn>
                            <alps-nav-buttons 
                                label="${this.i18nStore?.t(`calendar.today`)}"
                                @previous=${()=>this.changeDate(-1)}
                                @center=${()=>this.goToToday()}
                                @next=${()=>this.changeDate(1)}
                            ></alps-nav-buttons>
                        </div>
                    </div>

                    ${b?D`
                        <div class="search-dates">
                            <alps-button @click=${this.openSearchDates}>${this.i18nStore?.t(`calendar.searchDates`)}</alps-button>
                            <bdi>${new Intl.DateTimeFormat(this.i18nStore?.getIntlLanguage?.(),{dateStyle:`medium`}).formatRange(b.start,b.last)}</bdi>
                        </div>
                    `:``}
                    <div class="calendar-body" @complete-task=${e=>void this.completeTask(e.detail.task)}
                        @respond-event=${e=>this.askRespondToEvent(e.detail.event,e.detail.status)}
                        @move-event=${e=>this.openMoveModal(e.detail.event)}>
                        ${this.searchQuery||g?D`
                            <calendar-list-view
                                .events=${y}
                                .emptyLabel=${g?this.i18nStore?.t(`calendar.emptyAgenda`):void 0}
                                @edit-event=${e=>this.openEditModal(e.detail.event)}
                                @delete-event=${e=>this.askDeleteEvent(e.detail.event)}
                            ></calendar-list-view>
                        `:D`
                            ${this.viewMode===`year`?D`
                                <calendar-year-view 
                                .year=${m}
                                .events=${y}
                                .weekStart=${this.getFirstDayOfWeek()}
                                @date-selected=${e=>this.handleDateSelected(e.detail.date)}
                            ></calendar-year-view>
                        `:``}
                        ${this.viewMode===`month`?D`
                            <calendar-month-view 
                                .date=${this.currentDate} 
                                .events=${y}
                                .createAllowed=${this.canCreateEvent}
                                .weekStart=${this.getFirstDayOfWeek()}
                                .compact=${this.isMobile}
                                @create-event=${e=>this.openCreateModal(e.detail.date,e.detail.allDay)}
                                @show-day-events=${e=>this.navigate(`agenda`,e.detail.date)}
                                @edit-event=${e=>this.openEditModal(e.detail.event)}
                                @delete-event=${e=>this.askDeleteEvent(e.detail.event)}
                            ></calendar-month-view>
                        `:``}
                        ${this.viewMode===`week`?D`
                            <calendar-week-view 
                                .date=${this.currentDate} 
                                .events=${y}
                                .createAllowed=${this.canCreateEvent}
                                .weekStart=${this.getFirstDayOfWeek()}
                                @create-event=${e=>this.openCreateModal(e.detail.date,e.detail.allDay)}
                                @edit-event=${e=>this.openEditModal(e.detail.event)}
                                @delete-event=${e=>this.askDeleteEvent(e.detail.event)}
                            ></calendar-week-view>
                        `:``}
                            ${this.viewMode===`day`?D`
                                <calendar-day-view 
                                    .date=${this.currentDate} 
                                    .events=${y}
                                    .createAllowed=${this.canCreateEvent}
                                    @create-event=${e=>this.openCreateModal(e.detail.date,e.detail.allDay)}
                                    @edit-event=${e=>this.openEditModal(e.detail.event)}
                                    @delete-event=${e=>this.askDeleteEvent(e.detail.event)}
                                ></calendar-day-view>
                            `:``}
                        `}
                    </div>
                    ${this.isMobile?D`
                        <div class="mobile-bottom-header">
                            <div class="mobile-bottom-actions">
                                <alps-toggle 
                                    full-width
                                    label=${this.i18nStore?.t(`calendar.view`)}
                                    .options=${_}
                                    .value=${this.viewMode}
                                    @change=${e=>this.setViewMode(e.detail.value)}
                                ></alps-toggle>
                            </div>
                        </div>
                    `:``}
                </div>
            </div>

            <task-modal
                .open=${this.taskModalOpen}
                .task=${this.editingTask}
                .scheduling=${this.scheduling}
                @close=${this.closeTaskModal}
                @saved=${()=>{this.closeTaskModal(),this.fetchData()}}
                @conflict=${this.fetchData}
                @delete=${e=>{this.closeTaskModal(),this.eventToDelete={...e.detail.task,task:e.detail.task}}}
            ></task-modal>

            <calendar-event-modal
                .open=${!!S||this.modalOpen}
                .event=${C?w:w?.seriesMaster??w}
                .editingSeries=${!C&&!!w?.seriesMaster}
                .editingOccurrence=${C}
                .editingFollowing=${ie}
                .initialDate=${this.initialDate}
                .initialAllDay=${this.initialAllDay}
                .calendars=${this.calendars}
                .defaultEventCalendar=${x}
                .scheduling=${this.scheduling}
                @close=${this.handleModalClose}
                @saved=${this.handleModalSaved}
                @conflict=${this.fetchData}
            ></calendar-event-modal>

            ${this.eventToMove?this.renderMoveDialog(this.eventToMove):``}

            ${this.eventLink&&!S?this.renderEventLink():``}

            ${r?D`
                <ui-confirm
                    .heading=${this.i18nStore?.t(r.heading)??``}
                    .message=${a?``:this.i18nStore?.t(`calendar.chooseOccurrenceScope`)??``}
                    .confirmText=${this.i18nStore?.t(a?r.series:o?r.following:r.occurrence)??``}
                    .secondaryText=${a?void 0:this.i18nStore?.t(r.series)}
                    .isDanger=${i}
                    @confirm=${()=>this.chooseScope(!a,o)}
                    @secondary=${()=>this.chooseScope(!1)}
                    @cancel=${()=>this.scopeChoice=void 0}
                >
                    ${s&&r.following?D`
                        <alps-button slot="extra-action" variant="text" @click=${()=>this.chooseScope(!0,!0)}>
                            ${this.i18nStore?.t(r.following)}
                        </alps-button>
                    `:``}
                </ui-confirm>
            `:``}

            ${this.jumpDateFields?D`
                <ui-prompt
                    .heading=${this.i18nStore?.t(`calendar.jumpToDate`)}
                    .confirmText=${this.i18nStore?.t(`calendar.jumpToDate`)}
                    .fields=${this.jumpDateFields}
                    @submit=${this.submitJumpDate}
                    @cancel=${()=>this.jumpDateFields=void 0}
                ></ui-prompt>
            `:``}

            ${this.searchDateFields?D`
                <ui-prompt
                    .heading=${this.i18nStore?.t(`calendar.searchDates`)}
                    .confirmText=${this.i18nStore?.t(`calendar.applySearchDates`)}
                    .fields=${this.searchDateFields}
                    @submit=${this.applySearchDates}
                    @cancel=${()=>this.searchDateFields=void 0}
                ></ui-prompt>
            `:``}

            ${this.importTarget?D`
                <calendar-import-modal .calendar=${this.importTarget}
                    @close-import=${()=>{this.importTarget=void 0}}
                    @events-imported=${()=>{this.fetchData()}}
                ></calendar-import-modal>
            `:``}

            ${this.promptOpen?D`
                <ui-prompt 
                    heading=${this.i18nStore?.t(f)}
                    .fields=${this.promptFields}
                    .busy=${this.promptBusy}
                    .errors=${this.promptErrors}
                    @submit=${this.handlePromptSubmit} 
                    @cancel=${this.handlePromptCancel}
                ></ui-prompt>
            `:``}

            ${this.calendarToDelete?D`
                <ui-confirm
                    heading="${this.i18nStore?.t(`calendar.deleteCalendar`)}"
                    .message=${this.i18nStore?.t(`calendar.deleteCalendarConfirm`,{name:this.calendarToDelete.name})??``}
                    confirmText="${this.i18nStore?.t(`calendar.delete`)}"
                    isDanger
                    @confirm=${this._executeDeleteCalendar}
                    @cancel=${()=>this.calendarToDelete=null}
                ></ui-confirm>
            `:``}

            ${l&&(l.task?pe(l.task,this.scheduling):p(l,this.scheduling))?D`
                <ui-confirm
                    class="delete-meeting"
                    heading="${this.i18nStore?.t(u)}"
                    message="${this.i18nStore?.t(l.task?l.task.role===`organizer`?`tasks.deleteTellAssignees`:`tasks.deleteTellAssigner`:l.role===`organizer`?`invitations.deleteTellGuests`:`invitations.deleteTellOrganizer`)}"
                    confirmText="${this.i18nStore?.t(`invitations.deleteAndTell`)}"
                    secondaryText="${this.i18nStore?.t(`invitations.deleteOnly`)}"
                    isDanger
                    @confirm=${()=>this._executeDeleteEvent(!0)}
                    @secondary=${()=>this._executeDeleteEvent(!1)}
                    @cancel=${()=>this.eventToDelete=null}
                ></ui-confirm>
            `:l?D`
                <ui-confirm
                    heading="${this.i18nStore?.t(u)}"
                    .message=${this.i18nStore?.t(l.task?`tasks.deleteTaskConfirm`:c?`calendar.deleteSeriesConfirm`:`calendar.deleteEventConfirm`)??``}
                    confirmText="${this.i18nStore?.t(`calendar.delete`)}"
                    isDanger
                    @confirm=${()=>this._executeDeleteEvent()}
                    @cancel=${()=>this.eventToDelete=null}
                ></ui-confirm>
            `:``}
        `}renderMoveDialog(e){let t=e=>this.i18nStore?.t(e)??``,n=h(e.seriesMaster??e,this.calendars),r=t(`calendar.calendar`);return D`<ui-modal class="move-event-modal" heading=${t(e.seriesMaster?`calendar.moveSeries`:`calendar.moveEvent`)}
            ?dismissible=${!this.moving} @cancel=${()=>{this.eventToMove=void 0}}>
            <label for="event-move-calendar">${r}</label>
            <alps-select id="event-move-calendar" label=${r} .value=${this.moveCalendarPath}
                .options=${[{value:``,label:t(`calendar.chooseMoveCalendar`),disabled:!0},...n.map(e=>({value:e.path,label:e.name}))]}
                @change=${e=>{this.moveCalendarPath=e.target.value}}
                ?disabled=${this.moving}
            ></alps-select>
            ${this.moveError?D`<p role="alert">${t(this.moveError)}</p>`:``}
            <div slot="actions">
                <alps-button variant="text" ?disabled=${this.moving} @click=${()=>{this.eventToMove=void 0}}>${t(`general.cancel`)}</alps-button>
                <alps-button variant="primary" ?disabled=${this.moving||!n.some(e=>e.path===this.moveCalendarPath)}
                    ?spinning=${this.moving} @click=${this.moveEvent}>${t(`calendar.move`)}</alps-button>
            </div>
        </ui-modal>`}renderEventLink(){let e=this.linkedEvent,t=e=>this.i18nStore?.t(e)??``,n=this.hashFor(this.viewMode,this.currentDate,this.searchQuery,this.searchDates);return D`<ui-modal class="event-link-modal" heading=${t(`calendar.eventDetails`)} @cancel=${()=>this.closeEventLink()}>
            ${e?D`
                <calendar-event-preview .event=${e} .showActions=${!1}></calendar-event-preview>
                ${e.readOnly?D`<p>${t(`calendar.readOnly`)}</p>`:``}
            `:this.eventLinkFailed?D`<p role="alert">${t(`calendar.eventLinkUnavailable`)}</p>`:D`<p role="status">${t(`calendar.loadingEventLink`)}</p>`}
            <div slot="actions">
                <alps-button variant="text" @click=${()=>this.closeEventLink()}>${t(`calendar.backToCalendar`)}</alps-button>
                ${e&&!e.readOnly?D`
                    <alps-button variant="primary" @click=${()=>{window.location.hash=je(n,Me(e,!0))}}>${t(`calendar.editEvent`)}</alps-button>
                `:``}
            </div>
        </ui-modal>`}};F([A({context:N})],$.prototype,`i18nStore`,void 0),F([A({context:Te})],$.prototype,`settingsStore`,void 0),F([j()],$.prototype,`calendars`,void 0),F([j()],$.prototype,`calendarHomeQuota`,void 0),F([j()],$.prototype,`savingCalendarOrder`,void 0),F([j()],$.prototype,`savingCalendarFreeBusy`,void 0),F([j()],$.prototype,`calendarOrderAnnouncement`,void 0),F([j()],$.prototype,`importTarget`,void 0),F([j()],$.prototype,`events`,void 0),F([_e({context:s}),j()],$.prototype,`displayZone`,void 0),F([j()],$.prototype,`currentDate`,void 0),F([j()],$.prototype,`viewMode`,void 0),F([j()],$.prototype,`loading`,void 0),F([j()],$.prototype,`isSpinning`,void 0),F([j()],$.prototype,`modalOpen`,void 0),F([j()],$.prototype,`selectedEvent`,void 0),F([j()],$.prototype,`eventToMove`,void 0),F([j()],$.prototype,`moveCalendarPath`,void 0),F([j()],$.prototype,`moveError`,void 0),F([j()],$.prototype,`moving`,void 0),F([j()],$.prototype,`eventLink`,void 0),F([j()],$.prototype,`linkedEvent`,void 0),F([j()],$.prototype,`eventLinkFailed`,void 0),F([j()],$.prototype,`editingOccurrence`,void 0),F([j()],$.prototype,`editingFollowing`,void 0),F([j()],$.prototype,`scopeChoice`,void 0),F([j()],$.prototype,`initialDate`,void 0),F([j()],$.prototype,`initialAllDay`,void 0),F([j()],$.prototype,`hiddenCalendarPaths`,void 0),F([j()],$.prototype,`showTasks`,void 0),F([j()],$.prototype,`taskModalOpen`,void 0),F([j()],$.prototype,`editingTask`,void 0),F([j()],$.prototype,`searchQuery`,void 0),F([j()],$.prototype,`searchDates`,void 0),F([j()],$.prototype,`searchDateFields`,void 0),F([j()],$.prototype,`sidebarWidth`,void 0),F([j()],$.prototype,`sidebarCollapsed`,void 0),F([j()],$.prototype,`isMobile`,void 0),F([j()],$.prototype,`mobileSidebarOpen`,void 0),F([j()],$.prototype,`promptOpen`,void 0),F([j()],$.prototype,`jumpDateFields`,void 0),F([j()],$.prototype,`promptFields`,void 0),F([j()],$.prototype,`promptBusy`,void 0),F([j()],$.prototype,`promptErrors`,void 0),F([j()],$.prototype,`promptMode`,void 0),F([j()],$.prototype,`promptTarget`,void 0),F([j()],$.prototype,`calendarToDelete`,void 0),F([j()],$.prototype,`eventToDelete`,void 0),F([j()],$.prototype,`scheduling`,void 0),F([j()],$.prototype,`activeKebabMenu`,void 0),F([j()],$.prototype,`isSidebarDragging`,void 0),F([j()],$.prototype,`notConfigured`,void 0),$=F([k(`calendar-page`)],$);export{$ as CalendarPage};