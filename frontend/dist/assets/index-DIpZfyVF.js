const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/calendar-temporal-CpOgUwLh.js","assets/rolldown-runtime-XKyaHtl9.js","assets/dav-connection-settings-iKXkFnz0.js","assets/lit-B0-dox5c.js","assets/alps-loader-B8o3Vn8Y.js","assets/settings-store-BV0bbpuA.js","assets/signature-CMhADMZm.js","assets/vendor-DE3Qn94J.js","assets/vendor-CFC-TXhq.css","assets/fetch-utils-CfVwqJia.js","assets/alps-input-DoeEVXrf.js","assets/label-focus-CD9cNhhf.js","assets/field-styles-BbJBiBdj.js","assets/alps-button-B7LDpVQ4.js","assets/ui-confirm-ZDJeq0kv.js","assets/calendar-page-D9dj8ODd.js","assets/task-panel-BEhxu7wy.js","assets/alps-textarea-BSOoCfl-.js","assets/alps-address-input-DrnZqhbh.js","assets/flags-BRQYUJjy.js","assets/plugin-registry-CQVOJVYV.js","assets/alps-detail-panel-CHenQHQP.js","assets/calendar-invitations-page-CyB9bISJ.js","assets/tasks-page-I4FBK6u0.js","assets/contacts-page-BIJmubmW.js","assets/alps-public-key-CcEEf4SJ.js","assets/openpgp-7ptK92FR.js","assets/gpg-settings-XVlMaDKa.js","assets/managesieve-page-DyVSbVrM.js","assets/unsaved-CSR6vZs8.js","assets/auto-reply-page-BeRyOWdJ.js","assets/password-settings-DbGZq29Q.js","assets/alps-rich-signature-B8rAloLF.js","assets/editor-CIvQYt-t.js","assets/inline-image-view-DBRysZrm.js","assets/signature-tools-DYgZ1BRT.js","assets/alps-html-signature-DZSg7MNy.js","assets/alps-floating-composer-9k2nfAo7.js","assets/emoji-DEpkJxIb.js"])))=>i.map(i=>d[i]);
import{n as e}from"./rolldown-runtime-XKyaHtl9.js";import{C as t,S as n,T as r,_ as i,a,b as o,c as s,d as c,f as l,g as u,h as d,i as f,o as p,s as m,u as h,v as g,w as _,x as v,y}from"./lit-B0-dox5c.js";import{a as b,i as x,n as ee,r as te,t as S}from"./plugin-registry-CQVOJVYV.js";import{A as ne,B as C,C as re,D as ie,L as ae,M as oe,N as se,O as ce,R as le,S as ue,T as de,V as fe,_ as w,a as pe,b as me,f as he,g as ge,h as _e,i as ve,j as ye,k as be,m as xe,p as Se,r as Ce,u as we,v as Te,w as Ee,x as De,y as Oe,z as ke}from"./settings-store-BV0bbpuA.js";import{A as Ae,B as je,D as T,E as Me,F as E,G as Ne,H as Pe,I as Fe,J as D,K as Ie,L as Le,M as Re,N as ze,O as Be,P as Ve,R as He,S as Ue,T as We,U as Ge,V as Ke,W as qe,_ as Je,a as O,b as Ye,d as Xe,g as Ze,h as Qe,i as $e,j as et,k as tt,l as nt,m as rt,n as k,o as A,q as it,r as at,s as j,t as M,v as ot,w as st,x as N,y as ct,z as lt}from"./alps-loader-B8o3Vn8Y.js";import{a as ut,c as dt,d as ft,f as pt,g as mt,h as ht,i as P,l as gt,m as _t,n as F,o as vt,p as yt,r as I,t as bt,u as xt}from"./fetch-utils-CfVwqJia.js";import"./alps-button-B7LDpVQ4.js";import{t as St}from"./label-focus-CD9cNhhf.js";import{_ as Ct,a as L,c as wt,d as Tt,f as Et,g as Dt,h as Ot,l as kt,m as At,n as jt,o as Mt,p as Nt,r as R,s as Pt,u as Ft,v as It}from"./flags-BRQYUJjy.js";import{n as Lt}from"./vendor-DE3Qn94J.js";import{C as Rt,E as zt,S as Bt,_ as Vt,b as Ht,d as Ut,h as Wt,i as Gt,k as Kt,l as qt,n as Jt,p as Yt,r as Xt,u as Zt,w as Qt,x as $t,y as en}from"./signature-CMhADMZm.js";import{t as tn}from"./draft-flush-error-6rCcZRPj.js";import{a as nn,n as rn,o as an,t as on}from"./alps-input-DoeEVXrf.js";import"./alps-textarea-BSOoCfl-.js";import{i as sn,n as cn,r as ln,t as un}from"./ui-confirm-ZDJeq0kv.js";import{t as dn}from"./field-styles-BbJBiBdj.js";(function(){let e=document.createElement(`link`).relList;if(e&&e.supports&&e.supports(`modulepreload`))return;for(let e of document.querySelectorAll(`link[rel="modulepreload"]`))n(e);new MutationObserver(e=>{for(let t of e)if(t.type===`childList`)for(let e of t.addedNodes)e.tagName===`LINK`&&e.rel===`modulepreload`&&n(e)}).observe(document,{childList:!0,subtree:!0});function t(e){let t={};return e.integrity&&(t.integrity=e.integrity),e.referrerPolicy&&(t.referrerPolicy=e.referrerPolicy),t.credentials=e.crossOrigin===`use-credentials`?`include`:e.crossOrigin===`anonymous`?`omit`:`same-origin`,t}function n(e){if(e.ep)return;e.ep=!0;let n=t(e);fetch(e.href,n)}})();var fn=class{constructor(e){this.changed=()=>this.host.requestUpdate(),this.host=e,e.addController(this),new i(e,{context:_e,subscribe:!0,callback:t=>{this.store=t,this.listen(),e.requestUpdate()}})}get hour12(){return Ue(this.store?.getState().hourFormat)===`12`}listen(){this.listening!==this.store&&this.host.isConnected&&(this.listening?.removeEventListener(`change`,this.changed),this.listening=this.store,this.listening?.addEventListener(`change`,this.changed))}hostConnected(){this.listen()}hostDisconnected(){this.listening?.removeEventListener(`change`,this.changed),this.listening=void 0}},pn=class extends y{constructor(...e){super(...e),this.value=``,this.options=[],this.label=``,this.disabled=!1,this.plain=!1,this.stopLabelWatch=null}static{this.styles=[k,r`
		:host {
			display: block;
			position: relative;
		}

		.select-wrapper {
			position: relative;
			display: flex;
			align-items: center;
			width: 100%;
		}

		select {
			width: 100%;
			height: 36px;
			padding-block: 0;
			padding-inline: 12px 36px; /* Room at the inline end for the custom caret */
			background: var(--alps-input-bg, var(--bg-primary, #ffffff));
			border: var(--input-border-width, 1px) solid var(--input-border-color, var(--border-color, #e5e7eb));
			border-radius: var(--input-radius, 6px);
			color: var(--text-primary, #111827);
			font-family: var(--font-base, 'Inter', sans-serif);
			font-size: var(--input-font-size, 14px);
			transition: all 0.2s ease;
			box-sizing: border-box;
			outline: none;
			appearance: none;
			-webkit-appearance: none;
			-moz-appearance: none;
			cursor: pointer;
		}

		/* The transparent outline paints nothing here; forced colors, which drop
		   the border colour and the shadow, give it a system colour. */
		select:focus {
			border-color: var(--accent-color, #005A9E);
			box-shadow: 0 0 0 2px rgba(0, 90, 158, 0.2);
			outline: 2px solid transparent;
		}

		select:disabled {
			background: var(--bg-tertiary, #f3f4f6);
			cursor: not-allowed;
			opacity: 0.7;
		}

		:host([plain]) select,
		:host([plain]) select:focus,
		:host([plain]) select:disabled {
			height: auto;
			padding-block: 8px;
			padding-inline: 0 var(--select-caret-width, 24px);
			transition: none;
			background: transparent;
			border: none;
			border-radius: 0;
			box-shadow: none;
			outline: none;
		}

		:host([plain]) .caret {
			inset-inline-end: 0;
			width: var(--select-caret-width, 16px);
			height: 100%;
		}

		:host([plain]) select:focus-visible + .caret {
			color: var(--accent-color, #005A9E);
			outline: var(--select-caret-focus-outline, none);
			outline-offset: -2px;
			border-radius: var(--radius-sm, 4px);
		}

		.caret {
			position: absolute;
			inset-inline-end: 12px;
			display: flex;
			align-items: center;
			justify-content: center;
			width: 16px;
			height: 16px;
			color: var(--text-muted, #9ca3af);
			pointer-events: none;
		}

		.caret svg {
			width: 16px;
			height: 16px;
		}
	`]}focus(e){let t=this.shadowRoot?.querySelector(`select`);t?t.focus(e):this.updateComplete.then(()=>this.shadowRoot?.querySelector(`select`)?.focus(e))}connectedCallback(){super.connectedCallback(),this.stopLabelWatch=St(this)}disconnectedCallback(){super.disconnectedCallback(),this.stopLabelWatch?.(),this.stopLabelWatch=null}handleChange(e){let t=e.target;this.value=t.value,this.dispatchEvent(new Event(`change`,{bubbles:!0,composed:!0}))}updated(e){if(!e.has(`value`)&&!e.has(`options`))return;let t=this.shadowRoot?.querySelector(`select`);t&&t.value!==this.value&&this.options.some(e=>e.value===this.value)&&(t.value=this.value)}render(){return n`
			<div class="select-wrapper">
				<select part="control" .value=${this.value} aria-label=${this.label||o} ?disabled=${this.disabled} @change=${this.handleChange}>
					${this.options.map(e=>n`<option value=${e.value} lang=${e.lang??o} ?selected=${e.value===this.value} ?disabled=${e.disabled}>${e.label}</option>`)}
				</select>
				<span class="caret">
					${N(`caret-down`)}
				</span>
			</div>
		`}};M([c({type:String})],pn.prototype,`value`,void 0),M([c({type:Array})],pn.prototype,`options`,void 0),M([c({type:String})],pn.prototype,`label`,void 0),M([c({type:Boolean})],pn.prototype,`disabled`,void 0),M([c({type:Boolean,reflect:!0})],pn.prototype,`plain`,void 0),pn=M([l(`alps-select`)],pn);async function mn(e,t){let n=await e.json().catch(()=>({}));return new F(e.status,n.error||t)}function hn(e){return e instanceof F&&e.status===409&&e.message===`caldav_not_configured`}var gn={accepted:`accepted`,tentative:`tentative`,declined:`declined`,"needs-action":`needsAction`,delegated:`delegated`,completed:`completed`,"in-process":`inProcess`};function _n(e){return gn[e??``]??`needsAction`}function vn(e,t){if(!e?.sent&&!e?.sendFailed)return;let n=e.sendFailed?e.sent?`invitations.mailSubmissionPartial`:`invitations.mailSubmissionUnconfirmed`:`invitations.mailSubmissionAccepted`;window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:t(n),type:e.sendFailed?`error`:`info`,duration:8e3}}))}function yn(e){return e.filter(e=>e.canRespond).length}function bn(e){if(!e||typeof e!=`object`)return!1;if(Array.isArray(e.Children))return e.Children.some(e=>bn(e));let t=`${e.Type||``}/${e.Subtype||``}`.toLowerCase();if(t===`text/calendar`||t===`application/ics`)return!0;let n=e.Extended?.Disposition?.Params?.filename||e.Params?.name||``;return typeof n==`string`&&n.toLowerCase().endsWith(`.ics`)}var xn=new class{fetchInbox({useRecent:e=!1}={}){let t=ve();if(!t)return this.readInbox();let n=this.inbox;if(n?.account===t&&(!n.validUntil||e&&n.validUntil>Date.now()))return n.result;let r={account:t,validUntil:0,result:this.readInbox()};return this.inbox=r,r.result.then(()=>{r.validUntil=Date.now()+6e4},()=>{this.inbox===r&&this.invalidateInbox()}),r.result}invalidateInbox(){this.inbox=void 0}async readInbox(){let e=await P(`/calendar/invitation-inbox`);if(!e.ok)throw await mn(e,`Failed to read the invitation inbox`);return e.json()}async fetchInvitation(e,t){let n=new URLSearchParams({mailbox:e,uid:t}),r=await P(`/calendar/invitation?${n.toString()}`);if(r.status===404)return null;if(!r.ok)throw new F(r.status,`Failed to read the invitation`);return r.json()}async respond(e){return this.post(`/calendar/invitation/respond`,e,`Failed to answer the invitation`)}async apply(e){return this.post(`/calendar/invitation/apply`,e,`Failed to update the calendar`)}async post(e,t,n){let r=await P(e,{method:`POST`,headers:{"Content-Type":`application/json`},body:JSON.stringify(t)});if(!r.ok)throw new F(r.status,n);return this.invalidateInbox(),r.json()}};function Sn(e,t,n){let r=new Date(0);return r.setFullYear(e,t-1,n),r.setHours(0,0,0,0),r}var Cn=class{constructor(e,t){this.name=e,this.temporal=t}zoned(e){if(Number.isFinite(+e)&&this.name)return this.temporal?.Instant.fromEpochMilliseconds(+e).toZonedDateTimeISO(this.name)}date(e){let t=this.zoned(e);return t?Sn(t.year,t.month,t.day):e}minutes(e){let t=this.zoned(e);return t?t.hour*60+t.minute:e.getHours()*60+e.getMinutes()}clockMilliseconds(e){let t=this.zoned(e);return t?((t.hour*60+t.minute)*60+t.second)*1e3+t.millisecond:((e.getHours()*60+e.getMinutes())*60+e.getSeconds())*1e3+e.getMilliseconds()}startOfDay(e){if(!this.temporal||!this.name)return Sn(e.getFullYear(),e.getMonth()+1,e.getDate());let t=this.temporal.PlainDate.from({year:e.getFullYear(),month:e.getMonth()+1,day:e.getDate()});return new Date(t.toZonedDateTime(this.name).epochMilliseconds)}atTime(e,t,n,r=0,i=0){if(!this.temporal||!this.name){let a=this.startOfDay(e);return a.setHours(t,n,r,i),a}let a=this.temporal.PlainDateTime.from({year:e.getFullYear(),month:e.getMonth()+1,day:e.getDate(),hour:t,minute:n,second:r,millisecond:i});return new Date(a.toZonedDateTime(this.name,{disambiguation:`compatible`}).epochMilliseconds)}parseEventTime(e,t){if(!t||!this.temporal||!this.name)return new Date(e);try{let t=this.temporal.PlainDateTime.from(e);return new Date(t.toZonedDateTime(this.name,{disambiguation:`compatible`}).epochMilliseconds)}catch{return new Date(e)}}},wn=new Cn,Tn=g(`calendar-display-zone`);async function En(e){return e?new Cn(e,globalThis.Temporal??(await j(async()=>{let{Temporal:e}=await import(`./calendar-temporal-CpOgUwLh.js`).then(e=>e.t);return{Temporal:e}},__vite__mapDeps([0,1]))).Temporal):wn}function Dn(e){return Sn(e.getFullYear(),e.getMonth()+1,e.getDate()+1)}var On={"needs-action":`tasks.statuses.needsAction`,"in-process":`tasks.statuses.inProcess`,completed:`tasks.statuses.completed`,cancelled:`tasks.statuses.cancelled`};function kn(e){return e.status===`completed`||e.status===`cancelled`}function An(e){if(!e.due)return null;let t=new Date(e.due);return Number.isNaN(t.getTime())?null:e.allDay?new Date(t.getUTCFullYear(),t.getUTCMonth(),t.getUTCDate()):t}var jn=[`overdue`,`today`,`week`,`undated`,`later`,`completed`];function Mn(e,t=new Date){if(kn(e))return`completed`;let n=An(e);if(!n)return`undated`;let r=new Date(t.getFullYear(),t.getMonth(),t.getDate()),i=new Date(t.getFullYear(),t.getMonth(),t.getDate()+1),a=new Date(t.getFullYear(),t.getMonth(),t.getDate()+7);return n<r?`overdue`:n<i?`today`:n<a?`week`:`later`}function Nn(e){return e.priority&&e.priority>0?e.priority:10}function Pn(e,t){let n=An(e)?.getTime()??1/0,r=An(t)?.getTime()??1/0;if(n!==r)return n-r;let i=Nn(e)-Nn(t);return i===0?e.title.localeCompare(t.title):i}function Fn(e,t){let n=An(e)?.getTime(),r=An(t)?.getTime();return n===r?e.title.localeCompare(t.title):n===void 0?1:r===void 0?-1:r-n}function In(e){return!e||e<1?null:e<=4?`high`:e===5?`medium`:`low`}function Ln(e,t,n,r,i){let a=An(e);if(!a)return``;let o=a.getFullYear()===t.getFullYear()&&a.getMonth()===t.getMonth()&&a.getDate()===t.getDate(),s={hour:`2-digit`,minute:`2-digit`,hour12:Ue(i)===`12`},c={month:`short`,day:`numeric`,...a.getFullYear()===t.getFullYear()?{}:{year:`numeric`}};return o?e.allDay?n:a.toLocaleTimeString(r,s):e.allDay?a.toLocaleDateString(r,c):a.toLocaleString(r,{...c,...s})}function Rn(e){return e===`completed`?`closed`:`active`}function zn(e,t,n=new Date){let r=Mn(e,n);switch(t){case`today`:return r===`overdue`||r===`today`;case`upcoming`:return r===`week`||r===`later`;case`undated`:return r===`undated`;case`completed`:return r===`completed`;default:return r!==`completed`}}function Bn(e){return{title:e.title,description:e.description??``,due:e.due??``,allDay:e.allDay,status:e.status,percentComplete:e.percentComplete??0,priority:e.priority??0,rrule:e.rrule??``,calendarPath:e.calendarPath,etag:e.etag}}var Vn=new class{async fetchTasks(e){let t=await P(e?`/calendar/tasks?scope=${e}`:`/calendar/tasks`);if(!t.ok)throw await mn(t,`tasks_unavailable`);let n=await t.json();return{tasks:n.tasks??[],calendars:n.calendars??[],failedCalendars:n.failedCalendars??0,scheduling:n.scheduling}}createTask(e){return this.send(`/calendar/tasks`,e,`Failed to create task`)}updateTask(e,t){return this.send(`/calendar/tasks/${I(e)}/edit`,t,`Failed to update task`)}completeTask(e,t,n){return this.send(`/calendar/tasks/${I(e)}/complete`,{done:t,lang:n},`Failed to update task`)}async deleteTask(e,t={}){let n=new URLSearchParams;t.notify===!1&&n.set(`notify`,`0`),t.lang&&n.set(`lang`,t.lang);let r=n.toString()?`?${n.toString()}`:``,i=await P(`/calendar/tasks/${I(e)}${r}`,{method:`DELETE`});if(!i.ok)throw new F(i.status,`Failed to delete task`);return i.json().catch(()=>({}))}async send(e,t,n){let r=await P(e,{method:`POST`,headers:{"Content-Type":`application/json`},body:JSON.stringify(t)});if(!r.ok)throw new F(r.status,n);return r.json()}},Hn=`calendar_series_notify_unavailable`,Un=`calendar_split_copy_changed`;function Wn(e){return!e.components?.length||e.components.some(e=>e.toUpperCase()===`VEVENT`)}function Gn(e){return!e.components?.length||e.components.some(e=>e.toUpperCase()===`VTODO`)}function Kn(e){return/(?:^|\/)default\/?$/.test(e)}function qn(e){return e.filter(e=>!e.readOnly)}function Jn(e,t){return qn(t).filter(t=>t.path!==e.calendarPath&&Wn(t))}function Yn(e,t){return new Date(t?`${e.slice(0,10)}T00:00:00`:e)}function Xn(e){if(e&&/^https?:\/\//i.test(e))try{let t=new URL(e);return t.hostname&&!t.username&&!t.password?t.href:void 0}catch{return}}var Zn=new Map([[``,`calendar.classificationOptions.default`],[`PUBLIC`,`calendar.classificationOptions.public`],[`PRIVATE`,`calendar.classificationOptions.private`],[`CONFIDENTIAL`,`calendar.classificationOptions.confidential`]]),Qn=class extends F{},$n=class extends F{};function er(e){let t=e.trim(),n=/^(.*)<([^<>\s]+@[^<>\s]+)>$/.exec(t);if(n){let{name:e}=Ct(t);return e?{email:n[2],name:e}:{email:n[2]}}return/^[^\s@<>]+@[^\s@<>]+$/.test(t)?{email:t}:null}function tr(e){let t=e.name?.replace(/"/g,``).trim();return t?`"${t.replace(/\\/g,`\\\\`)}" <${e.email}>`:e.email}function nr(e,t){return!!e&&rr({role:e.role,attendees:e.attendees,status:e.answer},t)}function rr(e,t){return!e||t===`server`||e.ended?!1:e.role===`organizer`?(e.attendees?.length??0)>0:e.role===`attendee`&&e.status!==`declined`}var ir=[`#2563eb`,`#16a34a`,`#d97706`,`#dc2626`,`#9333ea`,`#0891b2`,`#db2777`,`#ea580c`];function ar(e){let t=0;for(let n=0;n<e.length;n++)t=e.charCodeAt(n)+((t<<5)-t);return ir[Math.abs(t)%ir.length]}function or(e){let t=new Map;for(let n of e)n.color&&t.set(n.path,n.color);return e=>t.get(e)??ar(e)}function sr(e){return Ft(e??``)}function cr(e){return e.allDay===!0}var lr=class{async fetchLinkedEvent(e,t){let n=new URLSearchParams({path:e.path,uid:e.uid});e.occurrence&&n.set(`occurrence`,e.occurrence);let r=await P(`/calendar/linked-event?${n}`,{signal:t,cache:`no-store`});if(!r.ok)throw new F(r.status,`Failed to open the event link`);let{event:i,seriesMaster:a}=await r.json();return{...i,seriesMaster:a}}async checkAvailability(e,t){let n=await P(`/calendar/availability`,{method:`POST`,headers:{"Content-Type":`application/json`},body:JSON.stringify(e),signal:t});if(!n.ok)throw new F(n.status,`Failed to check guest availability`);return n.json()}async directorySuggestions(e){let t=await P(`/calendar/directory?query=${encodeURIComponent(e)}&resources=1`,{},25e3,{background:!0});if(!t.ok)return[];let{people:n}=await t.json();return Array.isArray(n)?n:[]}async fetchCalendarSharing(e){let t=await P(`/calendar/calendars/${I(e)}/sharing`,{cache:`no-store`},void 0,{background:!0});if(!t.ok)throw new F(t.status,`Calendar sharing is unavailable`);return t.json()}async changeCalendarSharing(e,t){let n=await P(`/calendar/calendars/${I(e)}/sharing`,{method:`PUT`,headers:{"Content-Type":`application/json`},body:JSON.stringify(t)});if(!n.ok)throw new F(n.status,`Calendar sharing change failed`);return n.json()}async fetchCalendars(){let e=await P(`/calendar/calendars`);if(!e.ok)throw await mn(e,`calendars_unavailable`);return e.json()}async fetchStorageItems(e,t){let n=t?`?${new URLSearchParams({calendar:t})}`:``,r=await P(`/calendar/storage/items${n}`,{signal:e,cache:`no-store`});if(!r.ok)throw new F(r.status,`Failed to read calendar storage`);return r.json()}async exportCalendar(e){let t=await P(`/calendar/calendars/${I(e)}/export`);if(!t.ok)throw await mn(t,`calendar_export_failed`);return t.blob()}async importCalendar(e,t,n){let r=`application/x-ndjson`,i=await P(`/calendar/calendars/${I(e)}/import`,{method:`POST`,headers:{"Content-Type":`text/calendar`,Accept:r},body:t},135e3,{background:!0});if(!i.ok)throw new F(i.status,`Calendar import failed`);if(!i.headers.get(`Content-Type`)?.startsWith(r)){let e=await i.json(),t=e.issues.filter(e=>e.reason===`duplicate`||e.reason===`unsupported`).length;return{...e,skipped:e.skipped??t,failed:e.failed??e.issues.length-t}}if(!i.body)throw Error(`Missing calendar import response`);let a=i.body.pipeThrough(new TextDecoderStream).getReader(),o=``;try{for(;;){let{done:e,value:t}=await a.read();if(e)break;o+=t;let r=o.split(`
`);o=r.pop()??``;for(let e of r){let t=JSON.parse(e);if(t.result)return t.result;n(t)}}}finally{await a.cancel().catch(()=>{}),a.releaseLock()}throw Error(`Calendar import ended without a result`)}async fetchShareInvitations(e){let t=new AbortController,n=()=>t.abort();e?.addEventListener(`abort`,n,{once:!0}),e?.aborted&&t.abort();let r=setTimeout(()=>t.abort(),25e3);try{let e=await fetch(`/calendar/share-invitations`,{cache:`no-store`,headers:{"X-Alps-Background":`1`},signal:t.signal});if(!e.ok)throw await mn(e,`calendar_share_invitations_unavailable`);let n=await e.json();return Array.isArray(n?.invitations)?n.invitations:[]}finally{clearTimeout(r),e?.removeEventListener(`abort`,n)}}async respondToShare(e,t){let n=await P(`/calendar/share-invitations/${I(e)}/respond`,{method:`POST`,headers:{"Content-Type":`application/json`},body:JSON.stringify({action:t})});if(!n.ok)throw await mn(n,`calendar_share_response_failed`);return n.json()}async fetchEvents(e,t,n,r){let{searchWindow:i,wallWindow:a,allDatesZone:o}=r??{},s=new URLSearchParams;s.append(`start`,e.toISOString()),s.append(`end`,t.toISOString()),s.append(`instances`,`1`),n&&(s.append(`query`,n),o?(s.append(`search_all`,`1`),s.append(`search_tz`,o)):i&&(s.append(`search_start`,i.start.toISOString()),s.append(`search_end`,i.end.toISOString())));let c=o?void 0:a??(n?i:{start:e,end:t});c&&(s.append(`wall_start`,`${ur(c.start)}T00:00:00`),s.append(`wall_end`,`${ur(c.end)}T00:00:00`));let l=await P(`/calendar/events?${s.toString()}`);if(!l.ok)throw await mn(l,`events_unavailable`);return l.json()}async createCalendar(e,t){let n=await P(`/calendar/calendars`,{method:`POST`,headers:{"Content-Type":`application/json`},body:JSON.stringify(t?{name:e,components:t}:{name:e})});if(!n.ok)throw new F(n.status,`Failed to create calendar`);return n.json()}async renameCalendar(e,t){return this.updateCalendar(e,{name:t})}async updateCalendar(e,t){let n=I(e),r=await P(`/calendar/calendars/${n}`,{method:`PATCH`,headers:{"Content-Type":`application/json`},body:JSON.stringify(t)});if(!r.ok)throw new F(r.status,`Failed to update calendar`);return r.json()}async reorderCalendars(e){let t=await P(`/calendar/calendars/order`,{method:`PUT`,headers:{"Content-Type":`application/json`},body:JSON.stringify({paths:e})});if(!t.ok)throw new F(t.status,`Failed to reorder calendars`);return t.json()}async setCalendarFreeBusy(e,t){let n=await P(`/calendar/calendars/${I(e)}/free-busy`,{method:`PUT`,headers:{"Content-Type":`application/json`},body:JSON.stringify({includeInFreeBusy:t})});if(!n.ok)throw new F(n.status,`Failed to save calendar free/busy`);return n.json()}async deleteCalendar(e){let t=I(e),n=await P(`/calendar/calendars/${t}`,{method:`DELETE`});if(!n.ok)throw Error(`Failed to delete calendar`);return n.json()}async createEvent(e){let t=await P(`/calendar/events`,{method:`POST`,headers:{"Content-Type":`application/json`},body:JSON.stringify(e)});if(!t.ok){if(e.timeZone&&t.status===400){let e=await t.json().catch(()=>null);if(e?.error===`calendar_invalid_repeat_wall_time`)throw new Qn(t.status,e.error)}throw new F(t.status,`Failed to create event`)}return t.json()}async fetchEvent(e,t){let n=t?`?${new URLSearchParams({recurrenceId:t})}`:``,r=await P(`/calendar/events/${I(e)}${n}`,{cache:`no-store`});if(!r.ok)throw new F(r.status,`Failed to read the event`);return r.json()}async updateEvent(e,t){let n=I(e),r=await P(`/calendar/events/${n}/edit`,{method:`POST`,headers:{"Content-Type":`application/json`},body:JSON.stringify(t)});if(!r.ok){let e=r.status===409?await r.json().catch(()=>null):null,n=t.replaceRepeat&&e?.error===`calendar_repeat_unconfirmed`||e?.error===`calendar_series_notify_unavailable`||e?.error===`calendar_split_copy_changed`?e.error:`Failed to update event`;throw new F(r.status,n)}return r.json()}async convertSeriesZone(e,t,n){let r=await P(`/calendar/events/${I(e)}/convert-time-zone`,{method:`POST`,headers:{"Content-Type":`application/json`},body:JSON.stringify({...t,apply:n})});if(!r.ok){let e=await r.json().catch(()=>null);throw e?.error===`calendar_invalid_repeat_wall_time`?new Qn(r.status,e.error):e?.error===`calendar_repeat_zone_unsupported`?new $n(r.status,e.error):new F(r.status,`Failed to convert the series time zone`)}return r.json()}async moveEvent(e,t,n,r){let i=await P(`/calendar/events/${I(e)}/move`,{method:`POST`,headers:{"Content-Type":`application/json`},body:JSON.stringify({calendarPath:t,etag:n,recurrenceId:r})});if(!i.ok){let e=i.status===409?await i.json().catch(()=>null):null;throw new F(i.status,e?.error===`calendar_move_unconfirmed`||e?.error===`calendar_split_copy_changed`?e.error:`Failed to move the event`)}}async respondToEvent(e,t,n,r){let i=e.task?`tasks`:`events`,a=await P(`/calendar/${i}/${I(e.path)}/respond`,{method:`POST`,headers:{"Content-Type":`application/json`},body:JSON.stringify({status:t,etag:e.etag,lang:n,recurrenceId:r})});if(!a.ok)throw new F(a.status,`Failed to answer the invitation`);return xn.invalidateInbox(),a.json()}async resendInvitation(e,t,n){let r=await P(`/calendar/events/${I(e)}/resend`,{method:`POST`,headers:{"Content-Type":`application/json`},body:JSON.stringify({recipient:n,etag:t})});if(!r.ok)throw new F(r.status,`Failed to request an invitation resend`)}async deleteEvent(e,t={}){let n=I(e),r=new URLSearchParams;t.following&&r.set(`following`,`1`),t.notify===!1&&r.set(`notify`,`0`),t.lang&&r.set(`lang`,t.lang),t.recurrenceId!==void 0&&r.set(`recurrenceId`,t.recurrenceId),t.following&&r.set(`following`,`1`),t.etag&&r.set(`etag`,t.etag);let i=r.toString()?`?${r.toString()}`:``,a=await P(`/calendar/events/${n}${i}`,{method:`DELETE`});if(!a.ok)throw new F(a.status,`Failed to delete event`);return a.json()}};function ur(e){return`${String(e.getFullYear()).padStart(4,`0`)}-${String(e.getMonth()+1).padStart(2,`0`)}-${String(e.getDate()).padStart(2,`0`)}`}function dr(e,t,n){n.stopPropagation();let[r,i]=t.task?[`open-task`,{task:t.task}]:[`open-event`,{event:t}];e.dispatchEvent(new CustomEvent(r,{detail:i,bubbles:!0,composed:!0}))}function fr(e,t={}){let{zone:n=wn,includeCompleted:r=!1}=t,i=[];for(let t of e){let e=An(t);if(!e||t.status===`cancelled`||t.status===`completed`&&!r)continue;let a=t.allDay?e:n.date(e),o=new Date(a.getFullYear(),a.getMonth(),a.getDate()+1);i.push({uid:t.uid,summary:t.title,start:`${ur(a)}T00:00:00Z`,end:`${ur(o)}T00:00:00Z`,allDay:!0,path:t.path,calendarPath:t.calendarPath,readOnly:t.readOnly,task:t})}return i}function pr(e,t,n){let r=n.startOfDay(e),i=n.startOfDay(t),a=wn.startOfDay(e),o=wn.startOfDay(t);return e=>{let t=cr(e),s=t?a:r,c=t?o:i,l=t?Yn(e.start,!0):n.parseEventTime(e.start,e.floating),u=t?Yn(e.end,!0):n.parseEventTime(e.end,e.floating);return l<c&&(u>s||l>=s&&+l==+u)}}function mr(e,t=1){let n=new Date(e),r=(n.getDay()-t+7)%7;return n.setDate(n.getDate()-r),n.setHours(0,0,0,0),n}function hr(e){let t=new Date(0);t.setUTCFullYear(e.getFullYear(),e.getMonth(),e.getDate()+(4-e.getDay()+7)%7);let n=new Date(0);return n.setUTCFullYear(t.getUTCFullYear(),0,1),Math.floor((t.getTime()-n.getTime())/6048e5)+1}var gr=new lr,_r={update:`update`,outdated:`outdated`,organizer:`organizer`,"not-invited":`notInvited`,cancel:`cancel`,cancelled:`cancelled`,reply:`reply`,replied:`replied`,unknown:`unknown`,add:`add`,added:`added`,unsupported:`unsupported`},vr=class extends y{constructor(...e){super(...e),this.clock=new fn(this),this.mailbox=``,this.uid=``,this.inbox=!1,this.view=null,this.busy=!1,this.notice=null,this.calendarPath=``,this.inspectionStatus=`messageList.loading`,this.loadSeq=0,this.visit=0,this.autoApplied=new Set}static{this.styles=r`
        :host {
            display: block;
            margin: 12px 16px 0;
        }
        :host([inbox]) {
            margin: .625rem 0 0;
        }
        .card {
            display: flex;
            gap: 12px;
            padding: 12px 16px;
            border: 1px solid var(--border-color, #e5e7eb);
            border-radius: var(--radius-lg, 8px);
            background: var(--bg-secondary, #f9fafb);
            color: var(--text-primary, #111827);
            font-size: 13px;
        }
        .icon svg {
            width: 22px;
            height: 22px;
            fill: currentColor;
            color: var(--accent-color, #2563eb);
        }
        .body {
            flex: 1;
            min-width: 0;
            display: flex;
            flex-direction: column;
            gap: 4px;
        }
        .eyebrow {
            font-size: 11px;
            font-weight: 600;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            color: var(--text-muted, #6b7280);
        }
        .title {
            font-size: 15px;
            font-weight: 600;
            word-break: break-word;
        }
        .title.struck {
            text-decoration: line-through;
        }
        .muted {
            color: var(--text-secondary, #4b5563);
        }
        .clash {
            color: var(--warning-text, #b45309);
        }
        .warning, .notice.error {
            color: var(--error, #b91c1c);
        }
        .actions {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: 8px;
            margin-top: 6px;
        }
        .actions:empty {
            display: none;
        }
        .destination {
            display: grid;
            gap: 4px;
            min-width: 140px;
        }
    `}willUpdate(e){(e.has(`mailbox`)||e.has(`uid`))&&(this.visit++,this.view=null,this.notice=null,this.busy=!1,this.load())}isCurrent(e){return e===this.visit}t(e,t){return this.i18nStore?.t(e,t)??e}canWrite(e){let t=e.copy;return t?!t.readOnly&&!e.calendars.some(e=>e.path===t.calendarPath&&e.readOnly):e.calendars.some(e=>!e.readOnly)}async load(){let e=++this.loadSeq,{mailbox:t,uid:n}=this;if(!t||!n)return;this.inspectionStatus=`messageList.loading`;let r;try{r=await xn.fetchInvitation(t,n)}catch(t){console.error(`Failed to read the invitation`,t),e===this.loadSeq&&(this.view=null,this.inspectionStatus=`invitations.inboxFailed`);return}if(e!==this.loadSeq)return;if(this.view=r,!r){this.inspectionStatus=`invitations.inboxChanged`;return}let i=qn(r.calendars);(r.copy||!i.some(e=>e.path===this.calendarPath))&&(this.calendarPath=r.copy?.calendarPath||i[0]?.path||``);let a=JSON.stringify([t,n]);!this.inbox&&r.autoApply&&this.canWrite(r)&&!this.autoApplied.has(a)&&(this.autoApplied.add(a),await this.apply())}reportSaved(e,t=`info`){this.inbox?this.dispatchEvent(new CustomEvent(`invitation-saved`,{detail:e})):this.notice={key:e,tone:t}}async respond(e){let t=this.view;if(!t||this.busy||!this.canWrite(t))return;let n=this.visit;this.busy=!0,this.notice=null;try{let r=await xn.respond({mailbox:this.mailbox,uid:this.uid,status:e,calendarPath:t.copy?void 0:this.calendarPath,lang:this.i18nStore?.getLanguage?.()});if(!this.isCurrent(n))return;let i=r.sendFailed?`invitations.sendFailed`:r.sent?`invitations.sent`:`invitations.saved`;this.reportSaved(i,r.sendFailed?`error`:`info`)}catch(e){if(console.error(`Failed to answer the invitation`,e),!this.isCurrent(n))return;this.notice={key:dt(e)?`invitations.changedElsewhere`:`invitations.answerFailed`,tone:`error`}}finally{this.isCurrent(n)&&(this.busy=!1)}await this.load()}async apply(){let e=this.view;if(!e||this.busy||!this.canWrite(e))return;let t=this.visit;this.busy=!0,this.notice=null;try{let n=await xn.apply({mailbox:this.mailbox,uid:this.uid,calendarPath:this.calendarPath});if(!this.isCurrent(t))return;let r=n.removed?`invitations.removed`:e.state===`add`?`invitations.added`:`invitations.updated`;this.reportSaved(r)}catch(e){if(console.error(`Failed to update the calendar`,e),!this.isCurrent(t))return;this.notice={key:dt(e)?`invitations.changedElsewhere`:`invitations.applyFailed`,tone:`error`}}finally{this.isCurrent(t)&&(this.busy=!1)}await this.load()}kindKey(e){switch(e.method){case`cancel`:return`cancelled`;case`reply`:return`reply`;case`request`:return e.kind===`task`?`task`:e.state===`update`?`updated`:`invitation`}return e.kind===`task`?`task`:`event`}when(e){let t=this.i18nStore?.getIntlLanguage?.()||void 0,n=new Intl.DateTimeFormat(t,{weekday:`short`,year:`numeric`,month:`short`,day:`numeric`}),r=e=>new Date(`${e.slice(0,10)}T00:00:00`);if(e.kind===`task`&&!e.start){if(!e.end)return``;let i=e.allDay?n.format(r(e.end)):new Intl.DateTimeFormat(t,{dateStyle:`medium`,timeStyle:`short`,hour12:this.clock.hour12}).format(new Date(e.end));return this.t(`invitations.dueOn`,{date:i})}if(!e.start)return``;if(e.allDay){let t=r(e.start);if(!e.end)return n.format(t);let i=r(e.end);return i.setDate(i.getDate()-1),i>t?`${n.format(t)} - ${n.format(i)}`:n.format(t)}let i=new Date(e.start),a=e.end?new Date(e.end):i,o=new Intl.DateTimeFormat(t,{weekday:`short`,year:`numeric`,month:`short`,day:`numeric`,hour:`numeric`,minute:`2-digit`,hour12:this.clock.hour12}),s=o.formatRange;return a>i&&s?s.call(o,i,a):o.format(i)}answerLine(e){return this.t(`invitations.yourAnswerIs`,{status:this.t(`invitations.statuses.${_n(e)}`)})}renderStateLine(e){if(e.ended)return n`
                <div class="muted state ended">${this.t(`invitations.states.ended`)}</div>
                ${e.status&&e.status!==`needs-action`?n`<div class="muted answer">${this.answerLine(e.status)}</div>`:o}
            `;if(e.state===`answer`)return!e.status||e.status===`needs-action`?o:n`<div class="muted answer">${this.answerLine(e.status)}</div>`;let t=_r[e.state];return t?n`<div class="muted state">${this.t(`invitations.states.${t}`)}</div>`:o}renderClashes(e){if(e.ended||e.kind!==`event`||e.method!==`request`||e.state!==`answer`&&e.state!==`update`||e.status===`declined`)return o;if(!e.clashes.length)return n`<div class="muted clashes">${this.t(`invitations.noConflicts`)}</div>`;let t=n`${e.clashes.map((e,t)=>n`${t?`, `:``}<bdi>${e.summary||this.t(`calendar.noTitle`)}</bdi>`)}`;return n`<div class="clash clashes">${ye(this.i18nStore,`invitations.conflictsWith`,{names:t})}</div>`}renderSender(e){if(e.ended||e.senderVerified||!e.sender||![`answer`,`update`,`cancel`,`reply`].includes(e.state))return o;let t=e.method===`reply`?`invitations.unverifiedReply`:`invitations.unverified`;return n`<div class="warning sender">${ye(this.i18nStore,t,{sender:ce(e.sender)})}</div>`}renderPicker(e){let t=qn(e.calendars);return e.copy||t.length<2?o:n`
            <label class="destination">${this.t(`invitations.calendar`)}
                <alps-select
                    .value=${this.calendarPath}
                    .options=${t.map(e=>({value:e.path,label:e.name}))}
                    label=${this.t(`invitations.calendar`)}
                    ?disabled=${this.busy}
                    @change=${e=>{this.calendarPath=e.target.value}}
                ></alps-select>
            </label>
        `}renderActions(e){if(e.ended||!this.canWrite(e))return o;if(e.method===`request`&&[`answer`,`update`,`outdated`].includes(e.state)&&e.me){let t=(t,r)=>n`
                <alps-button
                    class="answer-${t}"
                    variant=${e.status===t?`primary`:`normal`}
                    aria-pressed=${e.status===t?`true`:`false`}
                    ?disabled=${this.busy}
                    @click=${()=>this.respond(t)}
                >${this.t(r)}</alps-button>
            `;return n`
                ${this.renderPicker(e)}
                ${t(`accepted`,`invitations.accept`)}
                ${t(`tentative`,`invitations.maybe`)}
                ${t(`declined`,`invitations.decline`)}
                ${e.state===`update`?this.applyButton(`invitations.updateCalendar`):o}
            `}switch(e.state){case`update`:return this.applyButton(`invitations.updateCalendar`);case`cancel`:return this.applyButton(`invitations.removeFromCalendar`);case`reply`:return this.applyButton(`invitations.recordAnswer`);case`add`:return n`${this.renderPicker(e)}${this.applyButton(`invitations.addToCalendar`)}`}return o}applyButton(e){return n`<alps-button class="apply" variant="normal" ?disabled=${this.busy} @click=${()=>this.apply()}>${this.t(e)}</alps-button>`}render(){let e=this.view;if(!e)return this.inbox?n`<div role="status">${this.t(this.inspectionStatus)}</div>`:o;let t=e.method===`cancel`,r=this.t(`invitations.kinds.${this.kindKey(e)}`),i=this.when(e);return n`
            <div class="card" role="region" aria-label=${this.inbox&&e.summary?e.summary:r}>
                ${this.inbox?o:n`<div class="icon">${N(e.kind===`task`?`checkCircle`:`calendar`)}</div>`}
                <div class="body">
                    ${this.inbox?o:n`
                        <div class="eyebrow">${r}</div>
                        <div class="title ${t?`struck`:``}"><bdi>${e.summary||this.t(`calendar.noTitle`)}</bdi></div>
                    `}
                    ${i?n`<div class="when">${i}${e.rrule?n`, ${this.t(`invitations.repeats`)}`:o}</div>`:o}
                    ${e.location?n`<div class="muted where">${e.location}</div>`:o}
                    ${e.method===`reply`&&e.replier?n`<div class="replier">${ye(this.i18nStore,`invitations.answered.${_n(e.replier.status)}`,{name:ie(e.replier.name,e.replier.email)})}</div>`:e.organizer?n`<div class="muted organizer">${ye(this.i18nStore,`invitations.organizerIs`,{name:ie(e.organizer.name,e.organizer.email)})}</div>`:o}
                    ${this.renderClashes(e)}
                    ${this.renderStateLine(e)}
                    ${e.copy&&!this.canWrite(e)?n`<div class="muted">${this.t(`calendar.readOnly`)}</div>`:o}
                    ${this.renderSender(e)}
                    ${this.notice?n`<div class="notice ${this.notice.tone}" role="status">${this.t(this.notice.key)}</div>`:o}
                    <div class="actions">${this.renderActions(e)}</div>
                </div>
            </div>
        `}};M([d({context:O})],vr.prototype,`i18nStore`,void 0),M([c()],vr.prototype,`mailbox`,void 0),M([c()],vr.prototype,`uid`,void 0),M([c({type:Boolean,reflect:!0})],vr.prototype,`inbox`,void 0),M([h()],vr.prototype,`view`,void 0),M([h()],vr.prototype,`busy`,void 0),M([h()],vr.prototype,`notice`,void 0),M([h()],vr.prototype,`calendarPath`,void 0),M([h()],vr.prototype,`inspectionStatus`,void 0),vr=M([l(`calendar-invitation-banner`)],vr);var yr=e({});x.registerSettingsTab({id:`caldav`,pluginId:`caldav`,labelKey:`navigation.calendar`,icon:`calendar`,component:`alps-caldav-settings`,load:()=>j(()=>import(`./dav-connection-settings-iKXkFnz0.js`),__vite__mapDeps([2,3,4,1,5,6,7,8,9,10,11,12,13,14]))}),x.registerRoute({path:`/calendar/*`,component:`calendar-page`,pluginId:`caldav`,load:()=>j(()=>import(`./calendar-page-D9dj8ODd.js`),__vite__mapDeps([15,3,16,4,1,5,6,7,8,9,13,10,11,12,17,14,18,19,20,21]))}),x.registerRoute({path:`/calendar/invitations`,component:`calendar-invitations-page`,pluginId:`caldav`,load:()=>j(()=>import(`./calendar-invitations-page-CyB9bISJ.js`),__vite__mapDeps([22,3,13,4,1,5,6,7,8,9]))}),x.registerNavTab({id:`calendar`,pluginId:`caldav`,labelKey:`navigation.calendar`,icon:`calendar`,order:20}),x.registerRoute({path:`/tasks/*`,component:`tasks-page`,pluginId:`caldav`,load:()=>j(()=>import(`./tasks-page-I4FBK6u0.js`),__vite__mapDeps([23,16,3,4,1,5,6,7,8,9,13,10,11,12,17,14,18,19,20,21]))}),x.registerNavTab({id:`tasks`,pluginId:`caldav`,labelKey:`navigation.tasks`,icon:`checkCircle`,order:30}),x.registerHook(`reader:content`,e=>{let t=e?.message;if(!t||!bn(t.BodyStructure))return;let r=e.mailbox||t.Mailbox;r&&t.UID!==void 0&&(e.banners=e.banners||[],e.banners.push(n`<calendar-invitation-banner .mailbox=${r} .uid=${String(t.UID)}></calendar-invitation-banner>`))},`caldav`);var br=[`street`,`extended`,`po_box`,`locality`,`region`,`postal_code`,`country`];function xr(e,t){return br.every(n=>(e?.[n]||``).trim()===(t?.[n]||``).trim())}function Sr(e){let t=0,n=0;for(let r of e)r.status===`rejected`&&(t+=1,gt(r.reason)&&(n+=1),vt(r.reason)||console.error(`Bulk contact operation failed for one item`,r.reason));return{total:e.length,done:e.length-t,failed:t,uncertain:n}}function Cr(e){return e instanceof F&&e.status===409&&[`no_address_book`,`carddav_not_configured`].includes(e.message)}var wr=new class{async fetchContactGroups(e){let t=await P(`/contacts/group-suggestions?query=${encodeURIComponent(e)}`);if(!t.ok){let e=await t.json().catch(()=>({}));throw new F(t.status,e.error||`contacts_unavailable`)}return t.json()}async fetchContacts(e=``,t=3e5){let n=e?`/contacts?query=${encodeURIComponent(e)}`:`/contacts`,r=await P(n,{},t);if(!r.ok){let e=await r.json().catch(()=>({}));throw new F(r.status,e.error||`contacts_unavailable`)}return r.json()}async fetchContact(e){let t=await P(`/contacts/${I(e)}`);if(!t.ok)throw new F(t.status,`Failed to fetch contact: ${t.statusText}`);return t.json()}async createContact(e){let t=await P(`/contacts/create`,{method:`POST`,headers:{"Content-Type":`application/json`},body:JSON.stringify(e)});if(!t.ok){let e=await t.json().catch(()=>({}));throw new F(t.status,e.error||`contacts_unavailable`)}return t.json()}async updateContact(e,t){let n=await P(`/contacts/${I(e)}/edit`,{method:`POST`,headers:{"Content-Type":`application/json`},body:JSON.stringify(t)});if(!n.ok)throw new F(n.status,`Failed to update contact: ${n.statusText}`);return n.json()}async updateCategories(e,t){let n=await P(`/contacts/${I(e)}/categories`,{method:`POST`,headers:{"Content-Type":`application/json`},body:JSON.stringify({categories:t})});if(!n.ok)throw new F(n.status,`Failed to update contact: ${n.statusText}`);return n.json()}async deleteContact(e){let t=await P(`/contacts/${I(e)}`,{method:`DELETE`});if(!t.ok)throw new F(t.status,`Failed to delete contact: ${t.statusText}`)}async bulkUpdateCategories(e){let t=e.filter(e=>e.path),n=await Promise.allSettled(t.map(e=>this.updateCategories(e.path,e.categories??[]))),r={};n.forEach((e,n)=>{e.status===`fulfilled`&&e.value?.etag&&(r[t[n].path]=e.value.etag)});let i=t.filter((e,t)=>n[t].status===`rejected`&&vt(n[t].reason)).map(e=>e.path);return{...Sr(n),etags:r,...i.length>0&&{gonePaths:i}}}async bulkDeleteContacts(e){let t=await Promise.allSettled(e.map(e=>this.deleteContact(e))),n=e.filter((e,n)=>t[n].status===`fulfilled`);return{...Sr(t),deletedPaths:n}}};function Tr(e,t){let n=e=>String(e??``).trim();for(let r of[`name`,`email`,`phone`,`organization`,`title`,`birthday`,`note`,`url`,`nickname`,`public_key`])if(!(r===`email`&&Array.isArray(t.emails)||r===`phone`&&Array.isArray(t.phones))&&Object.hasOwn(t,r)&&n(e[r])!==n(t[r]))return!1;if(t.address_parts){if(!xr(e.address_parts,t.address_parts))return!1}else if(Object.hasOwn(t,`address`)&&n(e.address)!==n(t.address))return!1;for(let r of[`emails`,`phones`]){if(!Array.isArray(t[r]))continue;let i=e=>e.filter(e=>n(e.value)).map(e=>[n(e.value),n(e.type).toLowerCase()]);if(JSON.stringify(i(e[r]||[]))!==JSON.stringify(i(t[r])))return!1}return!0}var Er=e({});x.registerSettingsTab({id:`carddav`,pluginId:`carddav`,labelKey:`navigation.contacts`,icon:`users`,component:`alps-carddav-settings`,load:()=>j(()=>import(`./dav-connection-settings-iKXkFnz0.js`),__vite__mapDeps([2,3,4,1,5,6,7,8,9,10,11,12,13,14]))}),x.registerRoute({path:`/contacts/*`,component:`contacts-page`,pluginId:`carddav`,load:()=>j(()=>import(`./contacts-page-BIJmubmW.js`),__vite__mapDeps([24,3,4,1,5,6,7,8,9,10,11,12,13,17,21,14,25,19]))}),x.registerNavTab({id:`contacts`,pluginId:`carddav`,labelKey:`navigation.contacts`,icon:`users`,order:10}),x.registerHook(`composer:send`,async({recipients:e})=>{if(e&&Array.isArray(e))for(let t of e){let{name:e,email:n}=Ct(t);try{await wr.createContact({name:e,email:n})}catch(e){if(Cr(e))return;console.error(`Failed to auto-save contact`,e)}}},`carddav`),x.registerHook(`composer:suggest`,async({query:e,contactGroups:t})=>{try{let n=(await wr.fetchContacts(e)).contacts||[],r=[],i=new Set;for(let e of n){if(t&&e.group)continue;let n=e.name||``,a=e.emails&&e.emails.length>0?e.emails:e.email?[{value:e.email}]:[];for(let e of a){let t=e.value?.trim();t&&!i.has(t.toLowerCase())&&(i.add(t.toLowerCase()),r.push({name:n,address:t}))}}if(t&&n.some(e=>e.group))try{r.push(...await wr.fetchContactGroups(e))}catch{}return r}catch(e){return Cr(e)||console.error(`Failed to fetch contact suggestions`,e),[]}},`carddav`);function Dr(e){return Lt.parse(e)}function Or(e){return(e??[]).flatMap(e=>e.group??[e]).map(e=>({name:e.name,email:e.address}))}async function kr(e){let t=await new Lt().parse(e),n=`default`,r=t.headers?.find(e=>e.key.toLowerCase()===`bimi-selector`);if(r){let e=r.value.match(/s=([^;\s]+)/i);e&&(n=e[1].trim())}let i=t.from?.address||``,a={messageId:t.messageId||``,date:t.date||``,from:Or(t.from?[t.from]:[]),fromAddress:i,to:Or(t.to),subject:t.subject||``,spf:`none`,spfDetail:``,dkim:`none`,dkimDetail:``,dmarc:`none`,dmarcDetail:``,bimiSelector:n,hasBimiPotential:!1},o=t.headers?.filter(e=>e.key.toLowerCase()===`authentication-results`)||[];if(o.length>0){let e=o[0].value.replace(/\s+/g,` `),t=e.toLowerCase(),n=``,r=t.match(/smtp\.(?:remote|client)-ip=([0-9a-f\.:]+)/)||t.match(/designates ([0-9a-f\.:]+) as permitted sender/);r&&(n=r[1]);let i=e.split(`;`);for(let e of i){let t=e.trim().toLowerCase();if(t.startsWith(`spf=`)){if(a.spf=t.split(`=`)[1].split(` `)[0],n)a.spfDetail=`with IP address ${n}`;else{let e=t.match(/smtp\.mailfrom=([^ \t]+)/)||t.match(/smtp\.helo=([^ \t]+)/);e&&(a.spfDetail=`with ${e[1]}`)}}else if(t.startsWith(`dkim=`)){a.dkim=t.split(`=`)[1].split(` `)[0];let e=t.match(/header\.d=([^ \t]+)/);e&&(a.dkimDetail=`with domain ${e[1]}`)}else if(t.startsWith(`dmarc=`)){a.dmarc=t.split(`=`)[1].split(` `)[0];let e=t.match(/header\.from=([^ \t]+)/);e&&(a.dmarcDetail=`with domain ${e[1]}`)}}}return a.hasBimiPotential=a.dmarc===`pass`&&!!a.fromAddress,a}function Ar(e,t,n){if(!e||t===void 0||t===``||!n)return``;let r=Array.isArray(n.Path)?n.Path.join(`.`):String(n.Path??``);return r?`/mailboxes/${E(e)}/messages/${t}/raw?part=${r}`:``}var jr=[`image/png`,`image/jpeg`,`image/gif`,`image/webp`,`image/avif`,`image/bmp`];function Mr(e){let t=Array.from(e?.files||[]);return(t.length?t:Array.from(e?.items||[]).filter(e=>e.kind===`file`).map(e=>e.getAsFile()).filter(e=>!!e)).filter(e=>jr.includes(e.type))}var Nr=`Attachments exceed the maximum allowed size.`,Pr=new Map;function Fr(){return globalThis.crypto?.randomUUID?.()??`${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`}function Ir(e){let t=Pr.get(e);t&&(t.abort(),Pr.delete(e))}function Lr(e){for(let t of e)t.uploading&&t._tempId&&Ir(t._tempId)}async function Rr(e){try{await fetch(`/attachments/${e}`,{method:`DELETE`,headers:{"X-Requested-With":`XMLHttpRequest`}})}catch(e){D.error(`Failed to delete attachment from server:`,e)}}function zr(e,t){let n=document.createElement(`input`);n.type=`file`,n.accept=e,n.onchange=()=>{let e=Array.from(n.files??[]);e.length&&t(e)},n.click()}function Br(e,t,n,r,i,a,o,s){let c=document.createElement(`input`);c.type=`file`,c.multiple=!0,c.onchange=c=>{let l=Array.from(c.target.files||[]);l.length!==0&&Vr(l,e,t,n,r,i,a,o,s)},c.click()}function Vr(e,t,n,r,i,a,o,s,c){let l=0;for(let t of e)l+=t.size;if(n>=0&&r+l>n)window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:c||Nr,type:`error`,duration:5e3}}));else for(let n of e){let e=Fr();i(e,n);let r=new FormData;r.append(`attachments`,n);let c=new XMLHttpRequest;Pr.set(e,c),c.open(`POST`,`/attachments?composer_id=${encodeURIComponent(t)}`,!0),c.setRequestHeader(`X-Requested-With`,`XMLHttpRequest`),c.upload.onprogress=t=>{if(t.lengthComputable){let n=Math.round(t.loaded/t.total*100);a(e,n)}},c.onload=()=>{if(Pr.delete(e),c.status>=200&&c.status<300)try{let t=JSON.parse(c.responseText),n=Array.isArray(t)?t:t.uuids||[];n.length>0?o(e,n):s(e,Error(`No UUID returned from server`))}catch(t){s(e,t)}else try{let t=JSON.parse(c.responseText);s(e,Error(t.error||`Unknown error`))}catch{s(e,Error(`Upload failed with status `+c.status))}},c.onerror=()=>{Pr.delete(e),s(e,Error(`Network error during upload`))},c.onabort=()=>{Pr.delete(e)},c.send(r)}}function Hr(e,t){return new Promise((n,r)=>Vr([e],t,-1,0,()=>{},()=>{},(e,t)=>n(t[0]),(e,t)=>r(t)))}function Ur(e){let t=e-2*Math.floor(e/78);return t%4!=0&&(t=Math.max(0,e-2*Math.ceil(e/78))),Math.floor(t*3/4)}function Wr(e,t){let n=Ht(t),r=[],i=(e,t)=>{if(!e)return;let a=String(e.Extended?.Disposition?.Value??``).toLowerCase()===`inline`;if(e.ID&&(a||n.has(String(e.ID).replace(/^<|>$/g,``)))){let n=Number(e.Size)||0;r.push({name:e.Extended?.Disposition?.Params?.filename||e.Params?.name||`image`,size:String(e.Encoding).toLowerCase()===`base64`?Ur(n):n,type:e.Type&&e.Subtype?`${e.Type}/${e.Subtype}`.toLowerCase():`application/octet-stream`,partPath:t||`1`,inline:!0,contentId:String(e.ID).replace(/^<|>$/g,``)})}Array.isArray(e.Children)&&e.Children.forEach((e,n)=>i(e,t?`${t}.${n+1}`:`${n+1}`))};return i(e,``),r}function Gr(e,t,n){let r=Wr(t,n),i=e.map(e=>{let t=e.Path?e.Path.join(`.`):void 0,n=r.find(e=>e.partPath===t)?.contentId;return{name:e.Filename||`attachment`,size:e.Size||0,type:e.MIMEType||`application/octet-stream`,partPath:t,...n&&{contentId:n}}});return[...i,...r.filter(e=>!i.some(t=>t.partPath===e.partPath))]}function z(e,t){return`${e??``}\0${String(t)}`}function Kr(e){let t=e.indexOf(`\0`);return t===-1?{mailbox:``,uid:e}:{mailbox:e.slice(0,t),uid:e.slice(t+1)}}function qr(e){let t=new Map;for(let n of e){let{mailbox:e,uid:r}=Kr(n),i=t.get(e);i?i.push(r):t.set(e,[r])}return t}function Jr(e,t){return typeof e?.Mailbox==`string`&&e.Mailbox?e.Mailbox:t}var Yr=`alps-mail-poll`,Xr=`alps-mail-poll-counts`,Zr=6e4,Qr=6e5,$r=3,ei=55e3,ti=30,ni=.1,ri=18e5;function ii(e,t,n){let r=Math.min(e*2**t,Math.max(e,ri));return Math.round(r*(1+ni*(2*n-1)))}var ai=class extends EventTarget{constructor(){super(),this.interval=null,this.pollFailures=0,this.timerGeneration=0,this.currentMailbox=T,this.currentPage=0,this.currentQuery=``,this.listed=!1,this.heard=null,this.shownCheck=null,this.pollMinutes=0,this.foldersPushed=!1,this.roundsPassed=0,this.peerPollSpacing=1,this.leading=!1,this.releaseLead=null,this.leadRequest=null,this.lockFailed=!1,this.pollGeneration=0,this.pollBusy=!1,this.channel=null,this.peerId=oi(),this.sessionEpoch=oi(),this.username=null,this.peers=new Map,this.listings=new Map,this.latestMailboxes=null,this.mailboxReadId=0,this.appliedMailboxReadId=0,this.newerCounts=new Map,this.latestMailboxesVersion=null,this.latestMailboxesUnlisted=null,this.listingSettingsKey=``,this.listingOut={folder:null,search:null},this.changes=[],this.changeSeq=0,this.listingsOut=0,this.watching=!1,this.handleShown=()=>{this.tellView(),!this.shownCheck&&!document.hidden&&this.listed&&this.heard&&(Date.now()-this.heard.at<Zr?this.checkPendingNews():(this.newsPending=!1,this.shownCheck=this.backgroundSync({announce:this.announces}).finally(()=>{this.shownCheck=null})))},this.handlePollMessage=e=>{let t=e.data;if(!(!t||this.pollMinutes<=0)){if(t.type===`leader`||t.type===`hello`)this.tellView();else if(t.type===`leave`)this.peers.delete(t.peer);else if(t.type===`watch`&&(this.leading||!navigator.locks||this.lockFailed)){if(typeof t.peer!=`string`||typeof t.epoch!=`string`||typeof t.mailbox!=`string`||t.username!==this.username)return;this.peers.set(t.peer,{...t,seen:Date.now()})}else t.type!==`counts`||this.leading||document.hidden||!this.listed||t.peer!==this.peerId||t.epoch!==this.sessionEpoch||t.username!==this.username||t.mailbox!==this.currentMailbox||(this.tellView(),this.backgroundSync({announce:!1,scheduled:!0,shared:{mailbox:ui(t.counts),inbox:ui(t.inbox)}}))}},this.writing=0,this.syncAsked=!1,this.refreshAsked=!1,this.unreadOf=new Set,this.unreadCheck=null,this.newsCheck=null,this.newsAgain=!1,this.newsPending=!1,this.newsOf=new Set,this.currentFetchId=0,this.currentLabelsId=0,window.addEventListener(`session-cleared`,()=>{this.resetPollSession(),this.currentFetchId++,this.currentLabelsId++,this.listed=!1,this.newsPending=!1,this.newsOf.clear(),this.heard=null,this.forgetListings(),this.latestMailboxes=null,this.latestMailboxesVersion=null}),window.addEventListener(`user-logged-in`,()=>{this.resetPollSession(),this.currentFetchId++,this.currentLabelsId++,this.listed=!1,this.newsPending=!1,this.newsOf.clear(),this.heard=null,this.forgetListings(),this.latestMailboxes=null,this.latestMailboxesVersion=null}),window.addEventListener(`external-message-flags-changed`,e=>{let{keys:t,flag:n,action:r}=e.detail??{};if(!Array.isArray(t)||typeof n!=`string`)return;let i=new Set(t);for(let e of this.listings.values())mi(e,i,n,r);this.noteChange(e=>mi(e,i,n,r))}),window.addEventListener(`draft-autosaved`,e=>{let{mailbox:t,oldMailbox:n}=e.detail??{};this.forgetListings(e=>e===t||e===n||e===`*`),this.noteChange()})}rowsTakenOut(e){e.length>0&&this.forgetListings();let t=new Set(e);return this.noteChange(e=>hi(e,t)),()=>t.clear()}noteChange(e){this.listingsOut!==0&&this.changes.push({seq:++this.changeSeq,replay:e})}listingSent(){return this.listingsOut++,this.changeSeq}listingDone(){this.listingsOut--,this.listingsOut===0&&(this.changes=[])}replayChanges(e,t){let n=!1;for(let r of this.changes)r.seq<=t||(n=!0,r.replay?.(e));return n}setListingSettings(e){e!==this.listingSettingsKey&&(this.listingSettingsKey=e,this.forgetListings(),this.noteChange())}listingKey(e,t,n){return[e,t,n].join(`\0`)}keptListing(e,t,n){let r=this.listingKey(e,t,n),i=this.listings.get(r);if(!i)return;this.listings.delete(r),this.listings.set(r,i);let a=JSON.parse(JSON.stringify(i));return this.latestMailboxes&&this.withHeldMailboxes(a),a}keepListing(e,t,n,r){let i=JSON.parse(JSON.stringify(r));delete i.Mailboxes,delete i.MailboxesUnlisted;let a=this.listingKey(e,t,n);for(this.listings.delete(a),this.listings.set(a,i);this.listings.size>ti;)this.listings.delete(this.listings.keys().next().value)}withHeldMailboxes(e){e.Mailboxes=this.latestMailboxes??void 0,this.latestMailboxesUnlisted?e.MailboxesUnlisted=[...this.latestMailboxesUnlisted]:delete e.MailboxesUnlisted}listingURL(e,t,n,r){let i=`/mailboxes/${E(e)}?page=${t}`;return n&&(i+=`&query=${encodeURIComponent(n)}`),r?i+=`&refresh=true`:this.latestMailboxesVersion&&(i+=`&mailboxes=${encodeURIComponent(this.latestMailboxesVersion)}`),i}applyMailboxes(e,t){if(t<this.appliedMailboxReadId)return delete e.Mailboxes,delete e.MailboxesVersion,delete e.MailboxesUnlisted,!1;this.appliedMailboxReadId=t;for(let[e,n]of this.newerCounts)n.readId<=t&&this.newerCounts.delete(e);return e.Mailboxes&&this.newerCounts.size&&(e.Mailboxes=e.Mailboxes.map(t=>{let n=this.newerCounts.get(si(String(t?.Name??t?.Mailbox)));return n?(delete e.MailboxesVersion,{...t,Total:n.counts.total,Unseen:n.counts.unseen}):t})),e.Mailboxes?(this.latestMailboxes=e.Mailboxes,this.latestMailboxesVersion=e.MailboxesVersion??null,this.latestMailboxesUnlisted=e.MailboxesUnlisted?.length?[...e.MailboxesUnlisted]:null):this.latestMailboxes&&e.MailboxesVersion&&e.MailboxesVersion===this.latestMailboxesVersion&&this.withHeldMailboxes(e),!!e.Mailboxes}forgetListings(e){if(!e)this.listings.clear();else for(let[t,n]of[...this.listings])e(n.ListedMailbox??``)&&this.listings.delete(t)}setContext(e,t,n=``){this.currentMailbox=e,this.currentPage=t,this.currentQuery=n,this.tellView()}start(e=5){if(this.stop(),this.pollMinutes=e,this.lockFailed=!1,e<=0)return;this.watchShown(!0);try{typeof window.BroadcastChannel==`function`&&(this.channel=new window.BroadcastChannel(Xr),this.channel.onmessage=this.handlePollMessage)}catch(e){D.error(`Failed to share poll counts`,e)}this.tellView(),this.postPoll({type:`hello`});let t=typeof navigator<`u`?navigator.locks:void 0;if(!t){this.startTimer();return}this.channel||this.startTimer();let n=this.pollGeneration,r=this.leadRequest=new AbortController;t.request(Yr,{signal:r.signal},()=>new Promise(e=>{this.pollMinutes<=0||n!==this.pollGeneration?e():(this.leading=!0,this.releaseLead=()=>{this.leading=!1,this.releaseLead=null,e()},this.postPoll({type:`leader`}),this.startTimer())})).catch(e=>{r.signal.aborted||n!==this.pollGeneration||(D.error(`Failed to take the poll lock`,e),this.lockFailed=!0,this.postPoll({type:`hello`}),this.tellView(),this.pollMinutes>0&&!this.leading&&this.startTimer())})}stop(){this.pollMinutes=0,this.pollGeneration++,this.leadRequest?.abort(),this.leadRequest=null,this.postPoll({type:`leave`,peer:this.peerId}),this.channel?.close(),this.channel=null,this.peers.clear(),this.stopTimer(),this.giveUpLead(),this.watchShown(!1)}startTimer(){this.stopTimer(),this.roundsPassed=0,this.pollFailures=0,this.scheduleNextPoll()}scheduleNextPoll(){let e=this.timerGeneration;this.interval=setTimeout(async()=>{if(e!==this.timerGeneration||(this.scheduleNextPoll(),this.foldersPushed&&++this.roundsPassed<$r))return;this.roundsPassed=0;let t=await this.poll();if(e!==this.timerGeneration||t===null)return;t&&(this.peerPollSpacing=this.foldersPushed?$r:1);let n=this.pollFailures;this.pollFailures=t?0:n+1,t&&n===0||(this.interval&&clearTimeout(this.interval),this.scheduleNextPoll())},ii(this.pollMinutes*60*1e3,this.pollFailures,Math.random()))}get pollEveryMinutes(){return this.pollMinutes*(this.foldersPushed?$r:1)}stopTimer(){this.timerGeneration++,this.interval&&=(clearTimeout(this.interval),null)}giveUpLead(){this.releaseLead?.()}get announces(){return this.pollMinutes<=0||this.leading?!0:navigator.locks&&!this.lockFailed?!1:[...this.peers.values()].every(e=>e.username!==this.username||Date.now()-e.seen>Math.max(this.pollEveryMinutes*3*6e4,18e4)||e.peer>this.peerId)}watchShown(e){e!==this.watching&&typeof document<`u`&&(this.watching=e,e?(document.addEventListener(`visibilitychange`,this.handleShown),window.addEventListener(`focus`,this.handleShown)):(document.removeEventListener(`visibilitychange`,this.handleShown),window.removeEventListener(`focus`,this.handleShown)))}postPoll(e){try{this.channel?.postMessage(e)}catch(e){D.error(`Failed to share poll counts`,e),this.channel?.close(),this.channel=null,this.pollMinutes>0&&this.startTimer()}}tellView(){!this.username||this.pollMinutes<=0||this.postPoll({type:`watch`,peer:this.peerId,epoch:this.sessionEpoch,username:this.username,mailbox:this.currentMailbox,visible:!document.hidden})}resetPollSession(){this.appliedMailboxReadId=++this.mailboxReadId,this.newerCounts.clear(),this.unreadOf.clear();let e=this.pollMinutes;this.stop(),this.sessionEpoch=oi(),this.username=null,e>0&&this.start(e)}async poll(){if(this.pollBusy||this.pollMinutes<=0)return null;this.pollBusy=!0;try{if(!this.leading||!this.channel||!this.username)return!this.leading&&navigator.locks&&!this.lockFailed&&document.hidden?null:(this.tellView(),await this.backgroundSync({announce:this.announces,scheduled:!0}));let e=this.pollGeneration,t=this.username,n=this.pollFailures>0?ii(this.pollMinutes*6e4,this.pollFailures,1):this.pollMinutes*6e4,r=[...this.peers.values()].filter(e=>e.visible&&e.username===t&&Date.now()-e.seen<=Math.max(n*this.peerPollSpacing*3,18e4)),i=this.currentMailbox,a=this.currentFetchId,o=[...new Set([i,T,...r.map(e=>e.mailbox)])].filter(e=>e!==`*`),s=await this.askStatuses(o).catch(()=>new Map);if(!this.leading||e!==this.pollGeneration)return null;for(let e of r)this.postPoll({type:`counts`,peer:e.peer,epoch:e.epoch,username:t,mailbox:e.mailbox,counts:s.get(e.mailbox),inbox:s.get(T)});return i!==this.currentMailbox||a!==this.currentFetchId?null:await this.backgroundSync({announce:!0,scheduled:!0,shared:{mailbox:s.get(i)??null,inbox:s.get(`INBOX`)??null}})}finally{this.pollBusy=!1}}mailboxRenamed(e,t){if(this.forgetListings(),this.currentMailbox===e)this.currentMailbox=t;else if(this.currentMailbox.startsWith(e)){let n=this.currentMailbox.slice(e.length);/^[^A-Za-z0-9]/.test(n)&&(this.currentMailbox=t+n)}}mailboxDeleted(e){this.forgetListings(),(this.currentMailbox===e||Le(this.currentMailbox,e))&&(this.currentMailbox=T,this.currentPage=0,this.listed=!1)}sync({refresh:e=!1}={}){this.writing>0?(this.syncAsked=!0,this.refreshAsked||=e):(this.forgetListings(),this.fetch(this.currentMailbox,this.currentPage,this.currentQuery,e,!0,{probe:!e}))}async afterWrites(e){this.writing++;try{return await e()}finally{if(this.writing--,this.writing===0&&this.syncAsked){let e=this.refreshAsked;this.syncAsked=!1,this.refreshAsked=!1,this.sync({refresh:e})}this.writing===0&&this.takeUnread()}}unreadChanged(e){this.unreadOf.add(si(e)),this.writing===0&&this.takeUnread()}takeUnread(){if(this.writing>0||this.unreadCheck||this.unreadOf.size===0)return;let e=[...this.unreadOf];this.unreadOf.clear();let t=++this.mailboxReadId;this.unreadCheck=(async()=>{let n=await this.askStatuses(e,{priority:`low`,background:!0});for(let r of e)this.applyCounts(r,n.get(r)??null,t)})().catch(e=>{D.error(`Failed to read the counts after a write`,e)}).finally(()=>{this.unreadCheck=null,this.takeUnread()})}syncIfViewing(e){this.currentMailbox===e&&this.sync()}async syncLabels(){let e=++this.currentLabelsId,t=++this.mailboxReadId;try{let n=await P(`/mailboxes`);if(this.currentLabelsId!==e)return;if(n.status===401){window.dispatchEvent(new CustomEvent(`auth-error`));return}if(!n.ok)throw Error(`HTTP ${n.status}`);let r=await n.json();if(this.currentLabelsId!==e||!r.Mailboxes||!this.applyMailboxes(r,t))return;this.dispatchEvent(new CustomEvent(`labels-success`,{detail:{mailboxes:r.Mailboxes,unlisted:r.MailboxesUnlisted??[]}}))}catch(e){D.error(`Failed to refresh folder list`,e)}}inboxChanged(){this.forgetListings(e=>e===`INBOX`||e===`*`),this.newsOf.add(T),this.takeNews()}folderChanged(e){e.toUpperCase()===`INBOX`?this.inboxChanged():(this.forgetListings(t=>t===e||t===`*`),this.newsOf.add(e),this.takeNews())}foldersWatched(e){this.foldersPushed=e,e&&(this.peerPollSpacing=$r),e&&this.currentMailbox!==`INBOX`&&this.currentMailbox!==`*`&&this.folderChanged(this.currentMailbox)}takeNews(){if(!this.listed||typeof document<`u`&&document.hidden&&!this.announces){this.newsPending=!0;return}if(this.newsPending=!1,this.newsCheck){this.newsAgain=!0;return}let e=this.newsOf;this.newsOf=new Set,this.newsCheck=this.checkNews(e).finally(()=>{this.newsCheck=null,this.newsAgain&&(this.newsAgain=!1,this.takeNews())})}checkPendingNews(){this.newsPending&&this.takeNews()}async checkNews(e){if(e.size===0)return;let t=this.currentQuery?null:this.currentMailbox;t!==null&&e.has(t)&&(await this.backgroundSync({announce:this.announces})||this.dispatchEvent(new CustomEvent(`sync-error`,{detail:{error:null,background:!0}})),e.delete(t),e.delete(T));for(let t of e)await this.checkCounts(t)}async checkCounts(e){let t=++this.mailboxReadId,n=await this.askCounts(e).catch(()=>null);this.applyCounts(e,n,t)}applyCounts(e,t,n){if(!t||n<this.appliedMailboxReadId||n<(this.newerCounts.get(e)?.readId??0))return;this.newerCounts.set(e,{readId:n,counts:t});let r=e===T,i=this.heard,a=t=>si(String(t?.Name??t?.Mailbox))===e;if(r){if(i&&pi(t,i.inbox))return;i&&(i.inbox=t)}else{let e=this.latestMailboxes?.find(a);if(!e||e.Total===t.total&&e.Unseen===t.unseen)return}this.latestMailboxes&&(this.latestMailboxes=this.latestMailboxes.map(e=>a(e)?{...e,Total:t.total,Unseen:t.unseen}:e),this.latestMailboxesVersion=null),r?this.dispatchEvent(new CustomEvent(`inbox-counts`,{detail:{counts:t,announce:this.announces}})):this.dispatchEvent(new CustomEvent(`folder-counts`,{detail:{mailbox:e,counts:t,announce:this.announces}}))}async fetch(e,t,n=``,r=!1,i=!1,{probe:a=!1}={}){this.setContext(e,t,n),this.listed=!1;let o=++this.currentFetchId,s=r?void 0:this.keptListing(e,t,n);s&&(i=!0),this.dispatchEvent(new CustomEvent(`sync-start`,{detail:{background:!1,quiet:i}})),s&&(s.ListedMailbox=e,this.dispatchEvent(new CustomEvent(`sync-success`,{detail:{data:s,background:!1,quiet:i,kept:!0}})));let c=Date.now(),l=async()=>{if(i)return;let e=Date.now()-c;e<200&&await new Promise(t=>setTimeout(t,200-e))},u=null;try{let s=e===`*`?`search`:`folder`;for(;this.listingOut[s];)if(await this.listingOut[s],this.currentFetchId!==o)return;if(a){let t=li([e,T].filter(e=>e!==`*`));if(t&&await P(t).catch(()=>{}),this.currentFetchId!==o)return}let c=this.listingURL(e,t,n,r),d=++this.mailboxReadId,f=fi(c,e),p=f.then(()=>{},()=>{});this.listingOut[s]=p,u=this.listingSent();let m;try{m=await f}finally{this.listingOut[s]===p&&(this.listingOut[s]=null)}if(this.currentFetchId!==o)return;if(m.status===401){window.dispatchEvent(new CustomEvent(`auth-error`));return}if(m.status===404){this.forgetListings(t=>t===e),this.dispatchEvent(new CustomEvent(`mailbox-not-found`));return}if(!m.ok)throw new F(m.status,`HTTP ${m.status}`);let h=await m.json();if(this.currentFetchId!==o||(await l(),this.currentFetchId!==o))return;this.applyMailboxes(h,d),this.listed=!0,h.ListedMailbox=e,this.hear(e,t,n,h);let g=this.replayChanges(h,u);m.ok&&!g&&this.keepListing(e,t,n,h),this.dispatchEvent(new CustomEvent(`sync-success`,{detail:{data:h,background:!1,quiet:i}})),this.checkPendingNews()}catch(e){if(this.currentFetchId!==o||(D.error(`Failed to fetch mailbox data`,e),await l(),this.currentFetchId!==o))return;this.dispatchEvent(new CustomEvent(`sync-error`,{detail:{error:e,background:!1,quiet:i}}))}finally{u!==null&&this.listingDone()}}viewKey(e,t,n){return[e,t,n].join(`\0`)}hear(e,t,n,r){let i=Date.now();typeof r.Username==`string`&&r.Username!==this.username&&(this.username=r.Username,this.leading&&this.postPoll({type:`leader`}),this.tellView(),this.postPoll({type:`hello`})),this.heard={view:this.viewKey(e,t,n),inbox:this.newerCounts.get(`INBOX`)?.counts??ci(r.Inbox),mailbox:ci(r.Mailbox),read:i,at:i}}relistDue(e,t,n){let r=n?Math.max(this.pollMinutes,0)*60*1e3/2:0;return t-e>=Qr-r}async askStatuses(e,{priority:t,background:n=!1}={}){let r=[...new Set(e)],i=new Map(r.map(e=>[e,null])),a=li(r);if(!a)return i;let[o,...s]=r,c=await P(a,t?{priority:t}:{},void 0,{background:n});if(!c.ok)return i;let l=await c.json().catch(()=>null);i.set(o,ui(l));for(let e of s)i.set(e,ui(l?.with?.[e]));return i}async askCounts(e){let t=await P(`/mailboxes/${E(e)}/status`,{priority:`low`},void 0,{background:!0});if(!t.ok)return null;let n=await t.json().catch(()=>null);return typeof n?.total!=`number`||typeof n?.unseen!=`number`?null:ui(n)}async check(e,t,n=``){if(!(this.listed&&t===0&&this.currentPage===0&&e===this.currentMailbox&&n===this.currentQuery))return this.fetch(e,t,n,!0);this.dispatchEvent(new CustomEvent(`sync-start`,{detail:{background:!0}})),await this.backgroundSync({announce:this.announces})||this.dispatchEvent(new CustomEvent(`sync-error`,{detail:{error:null,background:!0}}))}async backgroundSync({announce:e=!0,scheduled:t=!1,shared:n}={}){if(t&&this.currentMailbox===`*`&&this.listingOut.search)return!0;let r=++this.currentFetchId,i=this.pollGeneration,a=()=>this.currentFetchId!==r||t&&i!==this.pollGeneration,o=this.currentMailbox,s=this.currentPage,c=this.currentQuery,l=Date.now(),u=null;try{let r=n?.inbox??null,i=n?.mailbox??null;if(!n){let e=await this.askStatuses([o,T].filter(e=>e!==`*`)).catch(()=>new Map);o!==`INBOX`&&(r=e.get(`INBOX`)??null),i=o===`*`?null:e.get(o)??null}if(a())return!0;let d=this.heard,f=d!==null&&this.listed&&d.view===this.viewKey(o,s,c)&&pi(i,d.mailbox)&&(o===`INBOX`||pi(r,d.inbox));if(d&&f&&!this.relistDue(d.read,l,t))return d.at=Date.now(),this.dispatchEvent(new CustomEvent(`sync-unchanged`,{detail:{background:!0}})),!0;let p=this.listingURL(o,s,c,f),m=o===`*`?`search`:`folder`;for(;this.listingOut[m];)if(await this.listingOut[m],a())return!0;u=this.listingSent();let h=++this.mailboxReadId,g=fi(p,o),_=g.then(()=>{},()=>{});this.listingOut[m]=_;let v;try{v=await g}finally{this.listingOut[m]===_&&(this.listingOut[m]=null)}if(a())return!0;if(v.status===401)return window.dispatchEvent(new CustomEvent(`auth-error`)),!0;if(v.status===404)return this.forgetListings(e=>e===o),this.dispatchEvent(new CustomEvent(`mailbox-not-found`)),!0;if(!v.ok)throw Error(`HTTP ${v.status}`);let y=await v.json();if(a())return!0;this.applyMailboxes(y,h),this.listed=!0,y.ListedMailbox=o,this.hear(o,s,c,y);let b=this.replayChanges(y,u);return v.ok&&!b&&this.keepListing(o,s,c,y),this.dispatchEvent(new CustomEvent(`sync-success`,{detail:{data:y,background:!0,announce:e&&this.announces}})),this.checkPendingNews(),!0}catch(e){return a()?!0:(D.error(`Background sync failed`,e),!1)}finally{u!==null&&this.listingDone()}}};function oi(){return globalThis.crypto?.randomUUID?.()??`${Date.now()}-${Math.random()}-${Math.random()}`}function si(e){return e.toUpperCase()===`INBOX`?T:e}function ci(e){return typeof e?.NumMessages!=`number`||typeof e?.NumUnseen!=`number`?null:{total:e.NumMessages,unseen:e.NumUnseen,uidnext:e.UIDNext,uidvalidity:e.UIDValidity,highestmodseq:di(e.HighestModSeq)}}function li(e){let[t,...n]=[...new Set(e)];if(t===void 0)return null;let r=`/mailboxes/${E(t)}/status`;return n.length>0?r+`?`+n.map(e=>`with=${encodeURIComponent(e)}`).join(`&`):r}function ui(e){return typeof e?.total!=`number`||typeof e?.unseen!=`number`?null:{total:e.total,unseen:e.unseen,uidnext:typeof e.uidnext==`number`?e.uidnext:void 0,uidvalidity:typeof e.uidvalidity==`number`?e.uidvalidity:void 0,highestmodseq:di(e.highestmodseq)}}function di(e){if(e!==void 0&&e!==0&&e!==`0`)return typeof e==`number`?Number.isSafeInteger(e)&&e>0?String(e):null:typeof e==`string`&&/^[1-9]\d{0,18}$/.test(e)&&(e.length<19||e<=`9223372036854775807`)?e:null}function fi(e,t){return P(e,{},t===`*`?ei:void 0)}function pi(e,t){return!!e&&!!t&&e.highestmodseq!==null&&t.highestmodseq!==null&&e.total===t.total&&e.unseen===t.unseen&&e.uidnext===t.uidnext&&e.uidvalidity===t.uidvalidity&&e.highestmodseq===t.highestmodseq}function mi(e,t,n,r){let i=e.ListedMailbox??``,a=e=>{if(!t.has(z(Jr(e,i),e?.UID)))return;let a=Array.isArray(e.Flags)?e.Flags:[];r===`add`&&!a.includes(n)&&(e.Flags=[...a,n]),r===`remove`&&(e.Flags=a.filter(e=>e!==n))};for(let t of e.Messages??[])a(t),(t?.SubMessages??[]).forEach(a)}function hi(e,t){if(t.size===0||!e.Messages)return;let n=e.ListedMailbox??``,r=e=>z(Jr(e,n),e?.UID),i=0;e.Messages=e.Messages.flatMap(e=>{let n=e?.SubMessages??[],a=n.filter(e=>!t.has(r(e)));return t.has(r(e))&&a.length===0?(i++,[]):[a.length===n.length?e:{...e,SubMessages:a}]}),i>0&&typeof e.Total==`number`&&(e.Total=Math.max(0,e.Total-i))}var B=new ai;function gi(e){let t=[];for(let n=0;n<e.length;n+=500)t.push(e.slice(n,n+500));return t}async function _i(e){try{return await e.json()??{}}catch{return{}}}var vi=class extends Error{constructor(){super(`account_changed`),this.name=`ComposeAccountChangedError`}};function yi(e,t){let n=0;for(let t of e.values())n+=typeof t==`string`?t.length:t.size;return P(`/messages`,{method:`POST`,headers:{"X-Alps-Account":encodeURIComponent(t??``)},body:e},25e3+Math.round(n/125))}var bi=class extends Error{constructor(){super(`message_too_large`),this.name=`MessageTooLargeError`}};function xi(e,t){return e.status===413||t.code===`message_too_large`||t.error===`message_too_large`}var Si=class extends Error{constructor(e){super(`unable to retrieve message attachment ${e.join(`, `)}`),this.name=`MissingUploadsError`,this.uuids=e}},Ci=class extends Error{constructor(e){super(e),this.name=`SenderNotAllowedError`}};function wi(e,t){let n=t.missing_attachments;return e.status!==409||!Array.isArray(n)||n.length===0?null:new Si(n.map(String))}var V=new class{isAuthError(e){return e.status===401&&(window.dispatchEvent(new CustomEvent(`auth-error`)),!0)}async setFlag(e,t,n,r){if(!t||t.length===0)return{ok:!1,reason:`empty`};let i=0;try{for(let a of gi(t)){let t=await P(`/mailboxes/${E(e)}/messages/flag`,{method:`PUT`,headers:{"Content-Type":`application/json`},body:JSON.stringify({uids:a,flags:n,action:r})});if(this.isAuthError(t))return{ok:!1,reason:`auth`,applied:i};if(!t.ok){let e=await _i(t),n=e.error===`unsupported_flags`?`unsupported`:`failed`;return D.error(`Failed to set flag`,t.status,e),{ok:!1,reason:n,applied:i,rejected:e.rejected}}i+=a.length}return{ok:!0,applied:i}}catch(e){return D.error(`Failed to set flag`,e),{ok:!1,reason:`failed`,applied:i}}finally{i>0&&(r===`set`||n.some(e=>e.toLowerCase()===`\\seen`))&&B.unreadChanged(e)}}matchingBody(e,t={}){return JSON.stringify({all:!0,query:e.query||``,except:e.except??[],...t})}countOf(e){return typeof e.count==`number`?e.count:0}async setFlagMatching(e,t,n,r){try{let i=await P(`/mailboxes/${E(e)}/messages/flag`,{method:`PUT`,headers:{"Content-Type":`application/json`},body:this.matchingBody(t,{flags:n,action:r})});if(this.isAuthError(i))return{ok:!1,reason:`auth`};let a=await _i(i);if(!i.ok){let e=a.error===`unsupported_flags`?`unsupported`:`failed`;return D.error(`Failed to set a flag on a folder`,i.status,a),{ok:!1,reason:e,rejected:a.rejected}}return B.sync(),{ok:!0,applied:this.countOf(a)}}catch(e){return D.error(`Failed to set a flag on a folder`,e),{ok:!1,reason:`failed`}}}async moveMatching(e,t,n){return this.fileMatching(`move`,e,t,n)}async copyMatching(e,t,n){return this.fileMatching(`copy`,e,t,n)}async fileMatching(e,t,n,r){try{let i=await P(`/mailboxes/${E(t)}/messages/${e}`,{method:`PUT`,headers:{"Content-Type":`application/json`},body:this.matchingBody(n,{to:r})});if(this.isAuthError(i))return{success:!1,reason:`auth`};let a=await _i(i);return i.ok?(B.sync(),{success:!0,uidMapping:a.uidMapping??{},count:this.countOf(a)}):(D.error(`Failed to ${e} a folder's messages`,i.status,a),{success:!1,reason:`failed`})}catch(t){return D.error(`Failed to ${e} a folder's messages`,t),{success:!1,reason:`failed`}}}async deleteMatchingResult(e,t){try{let n=await P(`/mailboxes/${E(e)}/messages`,{method:`DELETE`,headers:{"Content-Type":`application/json`},body:this.matchingBody(t)});if(this.isAuthError(n))return{ok:!1,reason:`auth`};let r=await _i(n);return n.ok?(B.sync(),{ok:!0,count:this.countOf(r)}):(D.error(`Failed to delete a folder's messages`,n.status,r),{ok:!1,reason:`failed`})}catch(e){return D.error(`Failed to delete a folder's messages`,e),{ok:!1,reason:`failed`}}}async markAsRead(e,t){let n=t?.UID;if(!n||t.Flags?.includes(`\\Seen`))return t;let{ok:r}=await this.setFlag(e,[String(n)],[L],`add`);if(r){let e={...t};return e.Flags=[...e.Flags||[],L],e}return t}async deleteMessagesResult(e,t){if(!t||t.length===0)return{ok:!1,reason:`empty`};let n=0;try{for(let r of gi(t)){let t=await P(`/mailboxes/${E(e)}/messages`,{method:`DELETE`,headers:{"Content-Type":`application/json`},body:JSON.stringify({uids:r})});if(this.isAuthError(t))return{ok:!1,reason:`auth`};if(!t.ok)return D.error(`Failed to delete messages`,t.status,await _i(t)),n>0&&B.sync({refresh:!0}),{ok:!1,reason:`failed`};n+=r.length}return B.sync(),{ok:!0}}catch(e){return D.error(`Failed to delete messages`,e),n>0&&B.sync({refresh:!0}),{ok:!1,reason:`failed`}}}async deleteMessages(e,t){return(await this.deleteMessagesResult(e,t)).ok}async moveMessages(e,t,n){if(!t||t.length===0)return{success:!1,reason:`empty`};let r=0,i={};try{for(let a of gi(t)){let t=await P(`/mailboxes/${E(e)}/messages/move`,{method:`PUT`,headers:{"Content-Type":`application/json`},body:JSON.stringify({uids:a,to:n})});if(this.isAuthError(t))return{success:!1,reason:`auth`};if(!t.ok)return D.error(`Failed to move messages`,t.status,await _i(t)),r>0&&B.sync({refresh:!0}),{success:!1,reason:`failed`};let o=await _i(t);Object.assign(i,o.uidMapping??{}),r+=a.length}return B.sync(),{success:!0,uidMapping:i}}catch(e){return D.error(`Failed to move messages`,e),r>0&&B.sync({refresh:!0}),{success:!1,reason:`failed`}}}async copyMessages(e,t,n){if(!t||t.length===0)return{success:!1,reason:`empty`};let r=0;try{for(let i of gi(t)){let t=await P(`/mailboxes/${E(e)}/messages/copy`,{method:`PUT`,headers:{"Content-Type":`application/json`},body:JSON.stringify({uids:i,to:n})});if(this.isAuthError(t))return{success:!1,reason:`auth`};if(!t.ok)return D.error(`Failed to copy messages`,t.status,await _i(t)),r>0&&B.sync({refresh:!0}),{success:!1,reason:`failed`};r+=i.length}return B.sync(),{success:!0}}catch(e){return D.error(`Failed to copy messages`,e),r>0&&B.sync({refresh:!0}),{success:!1,reason:`failed`}}}async markMessagesAsRead(e,t){if(!t||t.length===0)return!1;let{ok:n}=await this.setFlag(e,t,[L],`add`);return n}async markMessagesAsUnread(e,t){if(!t||t.length===0)return!1;let{ok:n}=await this.setFlag(e,t,[L],`remove`);return n}async saveDraft(e,t){try{let n=await yi(e,t);if(n.status===401)return window.dispatchEvent(new CustomEvent(`auth-error`)),null;if(n.ok){let e=await n.json();return{uid:e.draft_uid,mailbox:e.draft_mailbox,size:e.draft_size,attachments:e.attachments,...e.draft_structure?{structure:e.draft_structure}:{},...Array.isArray(e.draft_bcc)?{bcc:e.draft_bcc.map(e=>It(e.Name,e.Address))}:{}}}let r=await _i(n);if(n.status===409&&r.code===`account_changed`)throw new vi;if(xi(n,r))throw new bi;let i=wi(n,r);if(i)throw i;return D.error(`Failed to save draft:`,n.status,r),null}catch(e){if(e instanceof vi||e instanceof Si||e instanceof bi)throw e;return D.error(`Failed to save draft:`,e),null}}async sendDraft(e,t){try{let n=await yi(e,t);if(n.status===401)return window.dispatchEvent(new CustomEvent(`auth-error`)),!1;if(n.ok){let e=await n.json().catch(()=>({})),t={not_filed_in_sent:`composer.sentNotFiled`,draft_not_removed:`composer.sentDraftNotRemoved`,not_filed_in_sent_and_draft_not_removed:`composer.sentNotFiledDraftKept`}[e.warning];return t&&window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{i18nKey:t,type:`warning`,duration:0}})),B.sync(),!t||{sent:!0,warning:e.warning,draftRemoved:e.warning===`not_filed_in_sent`}}let r=await _i(n);throw n.status===409&&r.code===`account_changed`?new vi:xi(n,r)?new bi:n.status===403&&r.code===`sender_not_allowed`?new Ci(r.error||`sender not allowed`):wi(n,r)||Error(r.error||`Failed to send message (${n.status})`)}catch(e){throw e instanceof vi||D.error(`Failed to send message:`,e),e}}};function Ti(e,t){let n={},r=e?.Envelope?.MessageID||e?.Envelope?.MessageId;return r&&(n.inReplyTo=r,n.references=Array.isArray(e.References)?[...e.References]:[]),e?.UID!==void 0&&e?.UID!==null&&t&&(n.replyMailbox=t,n.replyUid=String(e.UID)),n}function Ei(e,t){t.inReplyTo&&e.append(`in_reply_to`,t.inReplyTo),t.references?.length&&e.append(`references`,t.references.join(` `)),t.replyMailbox&&t.replyUid&&(e.append(`reply_mailbox`,t.replyMailbox),e.append(`reply_uid`,t.replyUid)),t.quoteSource?.mailbox&&t.quoteSource.uid&&(e.append(`source_mailbox`,t.quoteSource.mailbox),e.append(`source_uid`,t.quoteSource.uid))}var Di=e=>`alps_compose_drafts_${e}`,Oi=`alps_compose_drafts`,ki=e=>{let t=e.trim();if(t.endsWith(`>`)){let e=t.lastIndexOf(`<`);e!==-1&&(t=t.substring(e+1,t.length-1))}return t.trim().toLowerCase()},Ai=e=>(e||[]).map(At).join(`, `),ji=e=>JSON.stringify([e.from,e.customFrom,e.subject,e.to,e.cc,e.bcc,e.text,e.format,e.html,!!e.encryptGpg,(e.attachments||[]).map(e=>[e._tempId,e.uuid,e.partPath,e.enclosed,e.filename])]);function Mi(e){return e.customFrom!==void 0&&!De(e.customFrom)}function Ni(e,t){if(e.customFrom!==void 0){let n=De(e.customFrom);if(!n)throw Error(`Incomplete custom sender`);return Ee(n,Se(t))?void 0:n}return(me(t.identities,e.from)??ge(t))?.address}function Pi(e,t,n){let r=Ni(t,n);r&&e.append(`from`,r),(!r||Ee(r,ge(n)?.address??``))&&n.replyTo&&e.append(`reply_to`,n.replyTo)}function Fi(e,t){let n=[...e.bcc||[]];if(!t.bccMyself)return n;let r=Se(t),i=r.includes(`@`)?r:Ni(e,t);return i&&!n.some(e=>ki(e)===ki(i))&&n.push(i),n}var Ii=e=>{let t={...e,missing:!0};return delete t.uuid,t},Li=Symbol(`localFile`),Ri=e=>e.signatureCID?`signature:${e.signatureCID}`:e.uuid?`uuid:${e.uuid}`:e.partPath?`part:${e.partPath}`:void 0,zi=(e,t,n)=>{let r=new Set(t.map(Ri)),i=new Map;for(let{source:e,...t}of n){let n=e&&Ri(e);n&&i.set(n,t)}return e.map(e=>{let t=Ri(e),n=t&&r.has(t)&&i.get(t);return n?{...n,...e.contentId&&{contentId:e.contentId},...e.inserted&&{inserted:!0}}:e})},Bi=(e,t,n)=>e.flatMap(e=>{let r=Ri(e),i=t.find(t=>t===e||r!==void 0&&Ri(t)===r),a=i&&n.get(i);if(!a)return i&&(i.uuid||i.partPath)?[]:[e];if(e.enclosed===a.id&&e[Li]===a.file)return[e];let{uuid:o,partPath:s,...c}=e;return[{...c,enclosed:a.id,[Li]:a.file}]}),Vi=e=>e.replace(/^<|>$/g,``),Hi=e=>{let t=e.attachments||[];if(e.format!==`html`)return t.filter(e=>!e.inline);let n=e=>Vi(String(e.contentId)),r=t.filter(e=>e.inline&&e.contentId);if(!r.length)return t;let i=Ht(e.html||``);if(r.every(e=>i.has(n(e))))return t;let a=Ht(e.initialHtml||``);return t.filter(e=>!r.includes(e)||i.has(n(e))||!e.inserted&&!a.has(n(e)))},Ui=e=>{let t=Hi(e);return(e.attachments||[]).filter(e=>!t.includes(e))};function Wi(e,t){let n=new Set(t?String(t.get(`attachment-uuids`)??``).split(`,`):Hi(e).map(e=>e.uuid));for(let t of e.attachments||[])t.uuid&&!n.has(t.uuid)&&Rr(t.uuid)}function Gi(e,t){if(t?.signatureImage&&Ut(t.signatureImage))return t.signatureImage;if(t?.[Li])return t[Li];let n=e.draftUid?{mailbox:e.draftMailbox,uid:e.draftUid}:e.quoteSource;return Ar(n?.mailbox||``,n?.uid,{Path:t?.partPath})||void 0}var Ki=(e,t)=>{let n=Ui(t);return n.length?e.filter(e=>!n.includes(e)):e},qi=(e,t,n={})=>{let r=Ui(t);if(!r.length)return{};let i=new Set(r.map(e=>e.contentId).filter(Boolean).map(Vi));if(r.some(e=>!e.contentId)){if(n.structure){let e=new Set(Wr(n.structure,t.html||``).map(e=>e.contentId));for(let n of Ht(t.html||``))e.has(n)||i.add(n)}else if(!t.draftUid||t.quoteSource?.uid===t.draftUid&&t.quoteSource?.mailbox===t.draftMailbox){let e=new Set(r.filter(e=>!e.contentId).map(e=>e.partPath));for(let n of Wr(t.quoteSource?.structure,t.html||``))e.has(n.partPath)&&n.contentId&&i.add(n.contentId)}}return Ji(e,i)};function Ji(e,t,n=!1){return t.size?{html:zt(e.html||``,t,n),discardedInlineIds:[...new Set([...(e.discardedInlineIds||[]).map(Vi),...t])]}:{}}function Yi(e,t){let n=new Set;return{attachments:t.map(e=>!e.missing||!e.inline?e:(n.add(e.contentId),{filename:e.filename,size:e.size,missing:!0})),...Ji(e,n,!0)}}var Xi=(e,t)=>{let n=e.quoteSource;if(n&&e.draftUid&&n.uid===e.draftUid&&n.mailbox===e.draftMailbox)return{mailbox:t.mailbox,uid:t.uid,structure:t.structure??n.structure}},Zi=e=>e.filter(e=>e.inline&&e.partPath).map(e=>e.partPath).join(`,`);function Qi(e,t){let n=Hi(t),r=n.filter(e=>e.signatureCID&&e.signatureImage);r.length&&e.append(`signature_images`,JSON.stringify(Object.fromEntries(r.map(e=>[e.signatureCID,e.signatureImage]))));let i=n.map(e=>e.uuid).filter(Boolean).join(`,`);i&&e.append(`attachment-uuids`,i);let a=n.map(e=>e.partPath).filter(Boolean).join(`,`);a&&e.append(`prev_attachments`,a);let o=Zi(n);o&&e.append(`inline_attachments`,o);for(let t of n)t.uuid&&t.inline&&t.contentId&&e.append(`inline_upload_${t.uuid}`,t.contentId)}var $i=class extends Error{constructor(e){super(`The draft was not saved.`),this.name=`DraftRefusedError`,this.said=e}};async function ea(e,t,{ask:n,i18nStore:r}){let i={formData:e,instance:t,ask:n,i18nStore:r},{results:a,failed:o}=await x.invokeHookSettled(`composer:presave`,i);if(a.includes(!1))throw new $i(!0);if(o>0||!i.enclosed&&ta(t))throw new $i(!1);for(let t of a)t instanceof FormData&&(e=t);return{form:e,enclosed:i.enclosed}}var ta=e=>Hi(e).some(e=>e.enclosed),na=e=>{let t=ki(e);return t.startsWith(`noreply`)||t.startsWith(`no-reply`)||t.startsWith(`mailer-daemon`)},ra=e=>e&&e.filter(e=>!na(e)),ia=3,aa=class extends EventTarget{get account(){return this.username}constructor(){super(),this.state={activeComposers:[]},this.saveTimeout=null,this.username=null,this.switchingAccount=!1,this.keepDraftsOnSignOut=!1,this.flushOnPageHide=()=>{this.saveTimeout!==null&&(window.clearTimeout(this.saveTimeout),this.saveTimeout=null,this.saveDrafts())},this.adoptSession=e=>{let t=e?.detail?.username??ve();if(t===this.username)return;this.username&&this.flushOnPageHide();let n=this.username===null?this.state.activeComposers:[];this.username=t;let r=t?this.loadDrafts(t):[];this.state.activeComposers=t?[...r,...n]:[],this.notify()},this.handleSessionCleared=e=>{this.saveTimeout!==null&&(window.clearTimeout(this.saveTimeout),this.saveTimeout=null);let t=e?.detail?.reason===`expired`;t&&this.saveDrafts();let n=t||this.keepDraftsOnSignOut;this.keepDraftsOnSignOut=!1;let r=this.username&&!n?Di(this.username):null;this.username=null;for(let e of this.state.activeComposers)Lr(e.attachments||[]);if(this.state.activeComposers=[],this.notify(),r)try{localStorage.removeItem(r)}catch(e){D.error(`Failed to clear compose drafts`,e)}};try{localStorage.removeItem(Oi)}catch{}window.addEventListener(`session-cleared`,this.handleSessionCleared),window.addEventListener(`user-logged-in`,this.adoptSession),window.addEventListener(`alps-active-user-changed`,this.adoptSession),window.addEventListener(`pagehide`,this.flushOnPageHide),this.adoptSession()}loadDrafts(e){try{let t=localStorage.getItem(Di(e));if(t)return JSON.parse(t).map(e=>{let t=e.isSending;return{...e,...Yi(e,(e.attachments||[]).map(e=>e.uploading&&e._replaces?e._replaces:e).filter(e=>e.inline||!e.uploading&&(e.uuid||e.partPath||e.enclosed||e.missing)).map(e=>e.uuid||e.uploading?Ii(e):e)),isSending:!1,isSaving:!1,closing:!1,minimized:!t&&e.minimized}})}catch(e){D.error(`Failed to parse compose drafts from localStorage`,e)}return[]}saveDrafts(){if(!this.username)return this.state.activeComposers.length===0;try{return localStorage.setItem(Di(this.username),JSON.stringify(this.state.activeComposers)),!0}catch(e){return D.error(`Failed to save compose drafts to localStorage`,e),!1}}debouncedSaveDrafts(){this.saveTimeout!==null&&window.clearTimeout(this.saveTimeout),this.saveTimeout=window.setTimeout(()=>{this.saveDrafts(),this.saveTimeout=null},500)}persistNow(){return this.saveTimeout!==null&&(window.clearTimeout(this.saveTimeout),this.saveTimeout=null),this.state.activeComposers.length===0||this.saveDrafts()}notify(){this.dispatchEvent(new CustomEvent(`change`))}get stateCopy(){return{...this.state}}getComposer(e){return this.state.activeComposers.find(t=>t.id===e)}getState(){return this.state}showComposer(e){if(this.bringComposerToFront(e.id),!e.isSending){for(let t of this.state.activeComposers)t.id!==e.id&&t.expanded&&!t.minimized&&this.updateComposer(t.id,{expanded:!1});(e.minimized||e.closing)&&this.updateComposer(e.id,{minimized:!1,closing:!1})}}refuseComposer(e){let t=this.state.activeComposers.filter(e=>!e.isSending&&!e.closing).sort((e,t)=>(t.zIndex??0)-(e.zIndex??0))[0];t&&(this.showComposer(t),e&&this.dispatchEvent(new CustomEvent(`focus-composer`,{detail:{id:t.id}}))),this.dispatchEvent(new CustomEvent(`composer-limit`))}openComposer(e,t={}){if(e?.draftUid){let t=this.state.activeComposers.find(t=>t.draftUid===e.draftUid);if(t){this.showComposer(t);return}}let n=window.innerWidth<=768,r=this.state.activeComposers.filter(e=>!e.closing);if(n&&r.length>=1){let e=r[0];this.bringComposerToFront(e.id),e.minimized&&!e.isSending&&this.updateComposer(e.id,{minimized:!1});return}if(!n&&r.length>=ia){this.refuseComposer(!e);return}let i=`composer_`+Date.now()+`_`+Math.random().toString(36).substr(2,5),a=`html`,o=xe(this.username);o.composeFormat===`text`&&(a=`text`);let s=o.signature,c=e?.text||``,l=e?.html||``,u=[...e?.attachments??[]];if(s&&!e?.draftUid&&t.signature!==`none`){let e=Wt(s),n=e=>{let t=Fr()+`@alps`;return u.push({inline:!0,inserted:!0,contentId:t,signatureCID:t,signatureImage:e,filename:e.startsWith(`data:image/png;`)?`signature.png`:`signature.jpg`,size:atob(e.split(`,`)[1]).length}),`cid:`+t},r=typeof s!=`string`&&Zt(s.html),i=r?Xt(s.html,e=>Ut(e)?n(e):Gt(e)?e:null):Yt(s,n),a=`<div class="alps-signature"${r?` ${Jt}=""`:``}>-- <br>${i}</div>`;t.signature===`below`?(e&&(c+=`\n\n-- \n${e}`),i&&(l+=`<br><br>${a}`)):(e&&(c=`\n\n-- \n${e}\n${c}`),i&&(l=`<br><br>${a}${l}`))}let d=this.rankComposers(this.state.activeComposers).map(e=>e.expanded&&!e.minimized?{...e,expanded:!1}:e),f={id:i,minimized:!1,expanded:!n&&!!o.composeMaximized,dirty:!1,subject:``,format:e?.format||a,zIndex:1e3+d.length,...e,attachments:u,to:ra(e?.to)||[],cc:ra(e?.cc)||[],bcc:ra(e?.bcc)||[],text:c,html:l,initialText:c,initialHtml:l};this.state={...this.state,activeComposers:[...d,f]},this.saveDrafts(),this.notify()}updateComposer(e,t,{edit:n=!0}={}){t.to&&=ra(t.to),t.cc&&=ra(t.cc),t.bcc&&=ra(t.bcc);let r=this.state.activeComposers.map(r=>{if(r.id!==e)return t.expanded===!0&&r.expanded&&!r.minimized?{...r,expanded:!1}:r;let i=!1;`from`in t&&(t.from||``)!==(r.from||``)&&(i=!0),`customFrom`in t&&t.customFrom!==r.customFrom&&(i=!0),`subject`in t&&t.subject!==r.subject&&(i=!0),`to`in t&&JSON.stringify(t.to||[])!==JSON.stringify(r.to||[])&&(i=!0),`cc`in t&&JSON.stringify(t.cc||[])!==JSON.stringify(r.cc||[])&&(i=!0),`bcc`in t&&JSON.stringify(t.bcc||[])!==JSON.stringify(r.bcc||[])&&(i=!0),`attachments`in t&&t.attachments!==r.attachments&&(i=!0);let a=!r.dirty&&!r.draftUid;`text`in t&&(t.text||``)!==(r.text||``)&&!(a&&(t.text||``).trim()===(r.initialText||``).trim())&&(i=!0),`format`in t&&t.format!==r.format&&(i=!0),(t.format??r.format)===`html`&&`html`in t&&(t.html||``)!==(r.html||``)&&(i=!0),`encryptGpg`in t&&!!t.encryptGpg!=!!r.encryptGpg&&!a&&(i=!0);let o=`dirty`in t?t.dirty:n&&i?!0:r.dirty,s=!n&&(r.text||``)===(r.initialText||``)?{...`text`in t&&{initialText:t.text},...`html`in t&&{initialHtml:t.html}}:{};return{...r,...t,...s,dirty:o}});this.state={...this.state,activeComposers:r},this.debouncedSaveDrafts(),this.notify()}closeComposer(e){this.state={...this.state,activeComposers:this.state.activeComposers.filter(t=>t.id!==e)},this.saveDrafts(),this.notify()}clearAllComposers({forgetAccount:e=!1}={}){this.saveTimeout!==null&&this.persistNow(),e&&(this.username=null),this.state.activeComposers.length!==0&&(this.state={...this.state,activeComposers:[]},this.notify())}async saveAllDirtyDrafts(){this.keepDraftsOnSignOut=!1;let e=this.username,t=!1;try{for(let n of this.state.activeComposers.map(e=>e.id)){if(this.username!==e)throw new tn;let r=this.getComposer(n);if(!r)continue;if(Mi(r)||r.isSending||r.isSaving||r.closing||r.attachments?.some(e=>e.uploading||e.missing)){t=!0;continue}if(!r.dirty){this.closeComposer(n);continue}let i=(r.to?.length||0)>0||(r.cc?.length||0)>0||(r.bcc?.length||0)>0,a=r.text?.trim()!==r.initialText?.trim()||(r.subject?.trim().length||0)>0;if(!r.draftUid&&!i&&!a&&!r.attachments?.some(e=>!e.signatureImage)){this.closeComposer(n);continue}let o=ji(r);this.updateComposer(n,{isSaving:!0});try{let i,a=this.draftForm(r),s;try{if({form:a,enclosed:s}=await ea(a,r,{ask:!1}),this.username!==e)throw new tn;i=await V.saveDraft(a,e)}catch(e){if(e instanceof $i){t=!0;continue}if(!(e instanceof Si))throw e;let r=new Set(e.uuids),a=this.getComposer(n);a&&this.updateComposer(n,Yi(a,(a.attachments||[]).map(e=>e.uuid&&r.has(e.uuid)?Ii(e):e))),i=null}if(this.username!==e)throw new tn;if(!i){t=!0;continue}Wi(r,a);let c=this.getComposer(n);if(c&&ji(c)!==o){let e=s?Bi(c.attachments||[],r.attachments||[],s):i.attachments?zi(c.attachments||[],r.attachments||[],i.attachments):c.attachments;e&&=Ki(e,r);let a=Xi(r,i);this.updateComposer(n,{draftUid:i.uid,draftMailbox:i.mailbox,...e!==c.attachments&&{attachments:e},...a&&{quoteSource:a},...qi(c,r,s?{}:i)}),t=!0;continue}this.closeComposer(n)}finally{this.getComposer(n)&&this.updateComposer(n,{isSaving:!1})}}if(t||this.state.activeComposers.length>0)throw new tn}catch(t){throw t instanceof tn||D.error(`Failed to save drafts before signing out`,t),this.saveDrafts(),new tn(this.username===e&&e!==null?()=>this.retainDraftsForSignOut(e):void 0)}}retainDraftsForSignOut(e){this.username===e&&(this.saveTimeout!==null&&(window.clearTimeout(this.saveTimeout),this.saveTimeout=null),this.saveDrafts(),this.keepDraftsOnSignOut=!0)}draftForm(e){let t=new FormData,n=xe(this.username);return Pi(t,e,n),t.append(`to`,Ai(e.to)),t.append(`cc`,Ai(e.cc)),t.append(`bcc`,Ai(Fi(e,n))),t.append(`subject`,(e.subject||``).trim()),t.append(`text`,e.text||``),e.html&&e.format===`html`&&t.append(`html`,e.html),t.append(`save_as_draft`,`1`),Qi(t,e),e.draftMailbox&&t.append(`draft_mailbox`,e.draftMailbox),e.draftUid&&t.append(`draft_uid`,e.draftUid),Ei(t,e),t}rankComposers(e,t){let n=[...e].sort((e,t)=>(e.zIndex??0)-(t.zIndex??0)),r=t?[...n.filter(e=>e.id!==t),...n.filter(e=>e.id===t)]:n,i=new Map(r.map((e,t)=>[e.id,1e3+t]));return e.map(e=>{let t=i.get(e.id);return e.zIndex===t?e:{...e,zIndex:t}})}bringComposerToFront(e){let t=this.getComposer(e);if(!t)return;let n=1e3+this.state.activeComposers.length-1,r=t.zIndex??0;r>=1e3&&r<=n&&this.state.activeComposers.every(t=>t.id===e||(t.zIndex??0)<r)||(this.state={...this.state,activeComposers:this.rankComposers(this.state.activeComposers,e)},this.debouncedSaveDrafts(),this.notify())}},oa=g(`compose-store`),sa=class extends y{constructor(...e){super(...e),this.heading=`Prompt`,this.fields=[],this.message=``,this.confirmText=``,this.cancelText=``,this.busy=!1,this.errors={},this.isDanger=!1,this.values={},this.fieldErrors={},this.seededFrom=null,this.submitted=!1}static{this.styles=[k,r`
      .prompt-message {
        margin: 0 0 16px;
        color: var(--text-secondary, #4b5563);
      }
      .field-group {
        margin-bottom: 16px;
      }
      .field-group:last-child {
        margin-bottom: 0;
      }
      .field-label {
        display: block;
        margin-bottom: 8px;
        font-weight: 500;
        color: var(--text-primary, #111827);
      }
      .field-input {
        margin-top: 8px;
      }
      .field-error {
        margin-top: 6px;
        font-size: 13px;
        color: var(--error, #ef4444);
      }
    `]}willUpdate(e){if(e.has(`fields`)){let e=this.fields.map(e=>`${e.id}\u0000${e.value??``}`).join(``);if(e!==this.seededFrom){this.seededFrom=e;let t={};for(let e of this.fields)t[e.id]=e.value||``;this.values=t}}e.has(`errors`)&&(this.fieldErrors={...this.fieldErrors,...this.errors||{}})}firstUpdated(){setTimeout(()=>{(this.renderRoot.querySelector(`alps-input[autofocus], alps-textarea[autofocus]`)??this.renderRoot.querySelector(`alps-input, alps-textarea`))?.focus()},50)}_handleInput(e,t){let n=e.target;this.values={...this.values,[t]:n.value},this.fieldErrors[t]&&(this.fieldErrors={...this.fieldErrors,[t]:``})}_focusField(e){Array.from(this.shadowRoot?.querySelectorAll(`alps-input`)??[]).find(t=>t.inputId===e)?.focus()}_handleKeyDown(e){e.key===`Enter`&&!nn(e)&&(e.preventDefault(),this._handleSubmit())}_handleCancel(){this.busy||this.dispatchEvent(new CustomEvent(`cancel`,{bubbles:!0,composed:!0}))}_handleSubmit(){if(this.busy||this.submitted)return;let e={};for(let t of this.fields){let n=t.validate?.(this.values[t.id]||``,this.values);n&&(e[t.id]=n)}Object.keys(e).length>0?this.fieldErrors={...this.fieldErrors,...e}:(this.submitted=!0,this.dispatchEvent(new CustomEvent(`submit`,{detail:this.values,bubbles:!0,composed:!0})))}updated(e){(e.has(`busy`)&&!this.busy||e.has(`errors`))&&(this.submitted=!1)}render(){return n`
      <ui-modal 
        .heading=${this.heading}
        .isDanger=${this.isDanger}
        .dismissible=${!this.busy}
        .bodyDescribes=${!!this.message}
        @cancel=${this._handleCancel}>

        ${this.message?n`<p class="prompt-message">${this.message}</p>`:``}
        <div class="prompt-form">
          ${this.fields.map(e=>n`
            <div class="field-group">
              ${e.multiline?n`
                <label class="field-label" for=${e.id}>${e.label}</label>
                <alps-textarea
                  class="field-input"
                  id=${e.id}
                  label=${e.label}
                  rows="4"
                  placeholder=${e.placeholder||``}
                  .value=${this.values[e.id]||``}
                  ?autofocus=${e.autofocus}
                  ?readonly=${this.busy}
                  @input=${t=>this._handleInput(t,e.id)}
                ></alps-textarea>
              `:n`
                <label class="field-label" @click=${()=>this._focusField(e.id)}>${e.label}</label>
                <alps-input
                  inputId=${e.id}
                  label=${e.label}
                  class="field-input"
                  type=${e.type||`text`}
                  placeholder=${e.placeholder||``}
                  autocomplete=${e.autocomplete||``}
                  .value=${this.values[e.id]||``}
                  ?autofocus=${e.autofocus}
                  ?disabled=${this.busy&&e.type===`color`}
                  @input=${t=>this._handleInput(t,e.id)}
                  @keydown=${e.type===`color`?void 0:this._handleKeyDown}
                ></alps-input>
              `}
              ${this.fieldErrors[e.id]?n`<div id=${`${e.id}-error`} class="field-error" role="alert">${this.fieldErrors[e.id]}</div>`:``}
            </div>
          `)}
        </div>
        
        <alps-button slot="actions" variant="text" ?disabled=${this.busy} @click=${this._handleCancel}>${this.cancelText||this.i18nStore?.t(`general.cancel`)||`Cancel`}</alps-button>
        <alps-button slot="actions" variant=${this.isDanger?`danger`:`normal`} ?disabled=${this.busy||this.submitted} @click=${this._handleSubmit}>${this.confirmText||this.i18nStore?.t(`general.save`)||`Save`}</alps-button>
      </ui-modal>
    `}};M([d({context:O})],sa.prototype,`i18nStore`,void 0),M([c({type:String})],sa.prototype,`heading`,void 0),M([c({type:Array})],sa.prototype,`fields`,void 0),M([c({type:String})],sa.prototype,`message`,void 0),M([c({type:String})],sa.prototype,`confirmText`,void 0),M([c({type:String})],sa.prototype,`cancelText`,void 0),M([c({type:Boolean})],sa.prototype,`busy`,void 0),M([c({type:Object})],sa.prototype,`errors`,void 0),M([c({type:Boolean})],sa.prototype,`isDanger`,void 0),M([h()],sa.prototype,`values`,void 0),M([h()],sa.prototype,`fieldErrors`,void 0),M([h()],sa.prototype,`submitted`,void 0),sa=M([l(`ui-prompt`)],sa);var ca=`alps-encrypted-body`,la=`alps-encrypted-related`,ua=`alps-encrypted-mixed`;function da(e){let t=[];for(let n=0;n<e.length;n+=57)t.push(btoa(String.fromCharCode(...e.subarray(n,n+57))));return t}function fa(e,t){return[...e,`Content-Transfer-Encoding: base64`,``,...da(t),``].join(`\r
`)}function pa(e,t){return fa([`Content-Type: ${e}; charset=utf-8`],new TextEncoder().encode(t.replace(/\r\n|\r|\n/g,`\r
`)))}function ma(e){return/^[\x20-\x7e]*$/.test(e)?`filename="${e.replace(/["\\]/g,`\\$&`)}"`:`filename*=UTF-8''${Array.from(new TextEncoder().encode(e),e=>{let t=String.fromCharCode(e);return/[\w.-]/.test(t)?t:`%${e.toString(16).toUpperCase().padStart(2,`0`)}`}).join(``)}`}function ha(e,{contentId:t,type:n,filename:r,content:i}){let a=[`Content-Type: ${/^(?!multipart\/)[\w.+-]+\/[\w.+-]+(?:; ?charset="?[\w.:-]+"?)?$/i.test(n)?n:`application/octet-stream`}`,`Content-Disposition: ${e};\r\n ${ma(r)}`];return/^[\x21-\x7e]{1,900}$/.test(t)&&!/[<>]/.test(t)&&a.push(`Content-ID: <${t}>`),fa(a,i)}function ga(e,t,n){return[`Content-Type: ${e}; boundary="${t}"`,``,...n.flatMap(e=>[`--${t}`,e]),`--${t}--`,``].join(`\r
`)}function _a(e,t,n=[],r=[]){let i=pa(`text/plain`,e);return t&&(i=ga(`multipart/alternative`,ca,[i,pa(`text/html`,t)])),t&&n.length&&(i=ga(`multipart/related; type="multipart/alternative"`,la,[i,...n.map(e=>ha(`inline`,e))])),r.length&&(i=ga(`multipart/mixed`,ua,[i,...r.map(e=>ha(`attachment`,e))])),new TextEncoder().encode(i)}var va=524288,ya=5;function ba(e,t){let n=e.toLowerCase();return n===`application/pgp-keys`||/\.asc$/i.test(t??``)&&n!==`application/pgp-signature`&&n!==`application/pgp-encrypted`}function xa(e,t,n){let r=[],i=(n,a)=>{if(!n)return;let o=`${n.Type||``}/${n.Subtype||``}`.toLowerCase();if(Array.isArray(n.Children)){o!==`multipart/encrypted`&&n.Children.forEach((e,t)=>i(e,[...a,t+1]));return}if(!ba(o,n.Extended?.Disposition?.Params?.filename||n.Params?.name)||Number(n.Size)>524288)return;let s=Ar(e,t,{Path:a.length?a:[1]});s&&r.push({url:s})};return i(n,[]),r.slice(0,ya)}function Sa(e){return e.filter(e=>ba(e.mimeType,e.filename)).map(({content:e})=>({content:typeof e==`string`?new TextEncoder().encode(e):new Uint8Array(e)})).filter(({content:e})=>e.length<=va).slice(0,ya)}function Ca(e,t){return new Promise(n=>{let r=document.createElement(`ui-prompt`);r.heading=t?.t(`gpg.passphraseRequired`),r.confirmText=t?.t(`gpg.unlock`),r.cancelText=t?.t(`general.cancel`);let i=t?.t(`gpg.passphrasePrompt`);e&&(i+=` ${e}`),r.fields=[{id:`passphrase`,label:i,type:`password`,placeholder:t?.t(`gpg.passphrase`),autofocus:!0}];let a=()=>{r.parentNode&&r.parentNode.removeChild(r)};r.addEventListener(`submit`,e=>{n(e.detail.passphrase),a()}),r.addEventListener(`cancel`,()=>{n(null),a()}),document.body.appendChild(r)})}var wa=null,Ta=null,Ea=0,Da=0;function Oa(){Ea++,wa=null,Ta=null;try{sessionStorage.removeItem(`gpg_private_key`)}catch{}}window.addEventListener(`session-cleared`,()=>{Da++,Oa()});function ka(e,t){return t===Ea&&(wa=e),e}var H=class extends Error{constructor(e,t){super(e,t),this.translationKey=e,this.params=t?.params}};async function Aa(e){let t=Ea,n;try{let r=await P(`/gpg/keys`);if(!r.ok)throw Error(`Keyring read failed: ${r.status}`);if(n=await r.json(),t!==Ea)throw Error(`The keyring changed.`);if(!n.encrypted_private_key)throw new H(`gpg.noPrivateKey`);return await e.readPrivateKey({armoredKey:n.encrypted_private_key})}catch(e){throw e instanceof H?e:(console.error(`GPG keyring read failed:`,e),new H(`gpg.keyringUnreadable`))}}async function ja(e){if(wa)return wa.toPublic();if(Ta)return Ta;let t=Ea,n=(await Aa(e)).toPublic();return t===Ea&&(Ta=n),n}async function Ma(e,t,n=!0){if(wa)return wa;if(!n)throw new H(`gpg.keyLocked`);let r=Ea,i=await Aa(e);if(i.isDecrypted())return ka(i,r);{let n,a=await Ca(n,t);for(;a!==null;)try{return ka(await e.decryptKey({privateKey:i,passphrase:a}),r)}catch(e){console.error(`GPG key unlock failed:`,e),n=t?.t(`gpg.importIncorrectPassphrase`),a=await Ca(n,t)}throw new H(`gpg.passphraseCancelled`)}}function Na(e,t){let n=e=>(Ct(e).email||e).trim().toLowerCase(),r=n(t);return[e.email,...(e.emails??[]).map(e=>e.value)].some(e=>!!e&&n(e)===r)}async function Pa(e,t){let n=e.users.find(e=>e.userID?.email?.toLowerCase()===t.toLowerCase())?.userID?.email;if(!n)return;let r={email:n};return await e.getPrimaryUser(void 0,r),r}async function Fa(e,t){let n=await Pa(e,t);return n&&await e.getEncryptionKey(void 0,void 0,n),n}async function Ia(e,t,n){return La(e,(await wr.fetchContacts(t,n===`verify`?5e3:void 0)).contacts??[],t,n)}async function La(e,t,n,r){let i;for(let a of t)if(a.public_key&&Na(a,n))try{let t=await e.readKey({armoredKey:a.public_key});if(t.isPrivate())continue;let o=await(r===`encrypt`?Fa:Pa)(t,n);if(!o)continue;if(r===`verify`&&await t.verifyPrimaryKey(void 0,o),i&&i.key.getFingerprint()!==t.getFingerprint())return null;i={key:t,user:o}}catch{}return i}function Ra(e){if(e?.length!==1||!e[0]?.Mailbox||!e[0]?.Host)return;let t=e[0].Mailbox+`@`+e[0].Host;return/^[^<>@\s]+@[^<>@\s]+$/.test(t)?t:void 0}function za(e,t){let r=e.message?.Envelope?.From,i=Ra(r);t.length&&i&&x.activePlugins?.has(`carddav`)&&(Ee(i,Se(xe()))||(e.banners??=[],e.banners.push(n`<gpg-key-notice .address=${i} .name=${r[0].Name??``} .files=${t}></gpg-key-notice>`)))}function Ba(e){let t=e?.message;t&&za(e,xa(e.mailbox||t.Mailbox,t.UID,t.BodyStructure))}async function Va(e,t,n){let r=Ra(n);if(!r)return{};try{if(r.toLowerCase()===Se(xe()).trim().toLowerCase()){let e=t.toPublic(),n=await Pa(e,r);return n?(await e.verifyPrimaryKey(void 0,n),{key:e}):{}}if(x.activePlugins?.has(`carddav`)){let t=await Ia(e,r,`verify`);return{key:t?.key,missing:t===void 0}}}catch{}return{}}var Ha=e=>String(e??``).replace(/^<|>$/g,``),Ua=e=>e.filename||e.name||``;function Wa(e,t){return!!e.inline||t.has(Ha(e.contentId))&&/^image\//i.test(e.type??``)}async function Ga(e,t,n,r){let i,a=()=>i??=P(`/mailboxes/${E(e.draftMailbox)}/messages/${e.draftUid}?view=html`).then(e=>{if(!e.ok)throw Error(`The server answered ${e.status} for the draft.`);return e.json()}),o;return Promise.all(t.map(async t=>{try{if(t.enclosed&&!t[Li])return Ja(await(o??=qa(e,r)),t);if(t.inline&&!Ha(t.contentId))throw Error(`Nothing says where the text shows this part.`);let i=e.draftUid&&t.partPath?Ka(await a(),t,n):t.partPath;return await Za(e,{...t,partPath:i})}catch(e){throw e instanceof H?e:(console.error(`Reading an attachment to encrypt failed:`,e),t.inline&&(t.inserted||/^image\//i.test(t.type??``))?new H(`gpg.imageUnreadable`,{cause:e,params:{name:Ua(t)||`image`}}):new H(`gpg.fileUnreadable`,{cause:e,params:{name:Ua(t)||`attachment`}}))}}))}function Ka(e,t,n){let r=Ha(t.contentId),i=r&&Wr(e.Message?.BodyStructure,n).find(e=>e.contentId===r)?.partPath;if(!i&&!t.inline){let n=(e.Attachments??[]).filter(e=>(e.Filename||`attachment`)===(Ua(t)||`attachment`)).map(e=>(e.Path??[]).join(`.`));i=n.find(e=>e===t.partPath)??(n.length===1?n[0]:void 0)}if(!i)throw Error(`The draft does not hold an attachment the message lists.`);return i}async function qa(e,t){let n=e.draftUid?{mailbox:e.draftMailbox,uid:e.draftUid}:e.quoteSource;if(!n)throw Error(`No message holds the enclosed files.`);return go(n.mailbox,n.uid,t)}function Ja(e,t){let n=e=>e.length===1?e[0]:void 0,r=n(e.attachments.filter(e=>Ha(e.contentId)===t.enclosed))??n(e.attachments.filter(e=>e.filename===Ua(t)));if(!r)throw new H(`gpg.draftFileUnreadable`,{params:{name:Ua(t)||`attachment`}});return{contentId:Ha(t.contentId),type:r.mimeType,filename:Ua(t)||(t.inline?`image`:`attachment`),content:Ya(r)}}function Ya(e){return typeof e.content==`string`?new TextEncoder().encode(e.content):new Uint8Array(e.content)}function Xa(e,t,n){let r=Ha(e.contentId),i=t.has(r)&&/^image\//i.test(e.mimeType),a=e.filename||n?.t(`messageReader.unknownAttachment`)||`attachment`,o=new File([Ya(e)],a,{type:e.mimeType});return{filename:a,size:o.size,type:e.mimeType,...i&&{inline:i,contentId:r},enclosed:r||`${Fr()}@alps`,[Li]:o}}async function Za(e,t){let n=Gi(e,t);if(!n)throw Error(`Neither this page nor a draft holds an attachment.`);let r={contentId:Ha(t.contentId),filename:Ua(t)||(t.inline?`image`:`attachment`)};if(typeof n!=`string`)return{...r,type:n.type||t.type||``,content:new Uint8Array(await n.arrayBuffer())};let[,i,a]=/^data:([^;,]+);base64,(.*)$/.exec(n)??[];if(a)return{...r,type:i,content:Uint8Array.from(atob(a),e=>e.charCodeAt(0))};let o=await P(n);if(!o.ok)throw Error(`The server answered ${o.status} for an attachment.`);return{...r,type:o.headers.get(`Content-Type`)||t.type||``,content:new Uint8Array(await o.arrayBuffer())}}async function Qa(e,t,n){let r=Ht(t),i=Hi(e).filter(e=>!e.inline||!Ha(e.contentId)||r.has(Ha(e.contentId))),a=await Ga(e,i,t,n);return i.map((e,t)=>({attachment:e,part:a[t],inText:Wa(e,r)}))}function $a(e,t){e.set(`text`,t),e.set(`html`,``);for(let t of new Set(e.keys()))to.test(t)&&e.delete(t);return e.set(`pgp_mime`,`1`),e}async function eo(e){let{instance:t,formData:n,composer:r}=e;if(!t.encryptGpg)return n;try{let e=await j(()=>import(`./openpgp-7ptK92FR.js`).then(e=>e.t),__vite__mapDeps([26,1])),i=t.to||[],a=t.cc||[],o=t.bcc||[],s=[...i,...a,...o],c=[],l=[],u=[],d=Se(xe(r?.composeStore?.account)).trim().toLowerCase();for(let t of s){let n=Ct(t).email||t.trim();if(d&&d===n.toLowerCase())continue;let r=await Ia(e,n,`encrypt`);r?(c.push(r.key),l.push(r.user)):u.push(t)}if(u.length>0){let e=r.i18nStore?.t(`gpg.missingPublicKeys`),t=u.join(`
`);return alert(e?e.replace(`{keys}`,t):`Cannot encrypt: Missing public keys for:\n${t}`),!1}let f=n.get(`html`)||``,p=await Qa(t,f,{i18nStore:r.i18nStore}),m=p.filter(({inText:e})=>e).map(({part:e})=>e),h=p.filter(({inText:e})=>!e).map(({part:e})=>e),g=await Ma(e,r.i18nStore),_=g.toPublic();c.push(_),l.push({});let v=_a(n.get(`text`)||``,f,m,h),y=await e.createMessage({binary:v});return $a(n,await e.encrypt({message:y,encryptionKeys:c,encryptionUserIDs:l,signingKeys:g,format:`armored`}))}catch(e){return e instanceof H&&e.translationKey===`gpg.passphraseCancelled`||(console.error(`GPG encryption failed:`,e),alert(r?.i18nStore?.t(e instanceof H?e.translationKey:`gpg.encryptionFailed`,e instanceof H?e.params:void 0))),!1}}var to=/^(?:signature_images|attachment-uuids|prev_attachments|inline_attachments|inline_upload_.*)$/,no=`-----BEGIN PGP MESSAGE-----`,ro=`-----END PGP MESSAGE-----`,io=/^\s*<(?:!doctype\s+html|(?:html|head|body|div|p|h[1-6]|ul|ol|blockquote|pre|table|hr|br)(?=[\s/>]))[^>]*>/i;function ao(e){return io.test(e)&&e.trimEnd().endsWith(`>`)}function oo(e,t){let n=e.indexOf(no);if(n<0)return;let r=e.indexOf(ro,n);if(r<0)return;let i=r+25;if(!t||co(e,n,i))return{start:n,end:i}}var so=`a, button, select, option, datalist, textarea, title, style, script, template, noscript, iframe, object, noembed, noframes, xmp, svg, math`;function co(e,t,n){let r=`alps-block`;for(;e.includes(r);)r=`alps-${Math.random().toString(36).slice(2)}`;let i=new DOMParser().parseFromString(e.slice(0,t)+r+e.slice(n),`text/html`),a=i.createTreeWalker(i,NodeFilter.SHOW_TEXT);for(;a.nextNode();)if(a.currentNode.nodeValue.includes(r))return!a.currentNode.parentElement?.closest(so);return!1}function lo(e){return $t(e).replace(/\r?\n/g,`<br/>`)}function uo(e,t){if(!e||typeof e!=`object`)return;let n=t.toLowerCase();for(let[t,r]of Object.entries(e))if(t.toLowerCase()===n&&typeof r==`string`)return r}function fo(e){let t=e?.Children,n=uo(e?.Extended?.Params,`protocol`);return e?.Subtype?.toLowerCase()===`encrypted`&&(!n||n.toLowerCase()===`application/pgp-encrypted`)&&Array.isArray(t)&&t.length===2&&t[0]?.Type?.toLowerCase()===`application`&&t[0]?.Subtype?.toLowerCase()===`pgp-encrypted`&&t[1]?.Type?.toLowerCase()===`application`&&t[1]?.Subtype?.toLowerCase()===`octet-stream`}async function po(e,t){let n=Ar(e,t,{Path:[2]});if(!n)throw new H(`gpg.messageUnreadable`);let r=await P(n);if(!r.ok)throw new H(`gpg.messageUnreadable`);let i=new Uint8Array(await r.arrayBuffer()),a=new TextDecoder;return a.decode(i.subarray(0,128)).trimStart().startsWith(no)?{armoredMessage:a.decode(i).trim()}:{binaryMessage:i}}async function mo(e,t){try{return await e.readMessage(await t)}catch{throw new H(`gpg.messageUnreadable`)}}function ho(e,t){let n=e.getEncryptionKeyIDs?.().map(e=>e.toHex())??[],r=t.getKeyIDs?.().map(e=>e.toHex())??[];if(n.length&&r.length&&!n.some(e=>/^0+$/.test(e)||r.includes(e)))throw new H(`gpg.noMatchingKey`)}async function go(e,t,{ask:n=!0,i18nStore:r}){let i=Da,a=await j(()=>import(`./openpgp-7ptK92FR.js`).then(e=>e.t),__vite__mapDeps([26,1])),o=await Ma(a,r,n),s=await mo(a,po(e,t));ho(s,o);let c;try{({data:c}=await a.decrypt({message:s,decryptionKeys:o,format:`binary`}))}catch(e){throw new H(`gpg.decryptionFailed`,{cause:e})}let l=await Dr(c);if(i!==Da)throw new H(`gpg.passphraseCancelled`);return l}function _o(e,t){let n=t instanceof Uint8Array?new Uint8Array(t):t,r=URL.createObjectURL(new Blob([n],{type:`application/octet-stream`})),i=document.createElement(`a`);i.download=e,i.href=r,i.click(),setTimeout(()=>URL.revokeObjectURL(r),1e3)}var vo=/^image\/(?:png|jpe?g|gif|webp|avif|bmp|svg\+xml)$/i;async function yo(e,t){let r=await Dr(e),i=!!r.html&&(t.preferredView!==`text`||!r.text),a=i?en(r.html):new Set,o=new Map,s=r.attachments.filter(e=>{let t=Ha(e.contentId);return!a.has(t)||!vo.test(e.mimeType)||(o.set(t,`data:${e.mimeType.toLowerCase()};base64,${da(Ya(e)).join(``)}`),!1)}).map(e=>{let r=e.filename||t.i18nStore?.t(`messageReader.unknownAttachment`);return n`<alps-button icon="downloadSimple" title=${t.i18nStore?.t(`attachment.download`)}
            @click=${()=>_o(r,e.content)}><bdi>${r}</bdi></alps-button>`}),c=r.text??``,l=i?r.html:lo(c),u=i?Ht(r.html):new Set;return{body:l,downloads:s,inlineParts:o,quote:i?{html:r.html,attachments:r.attachments.filter(e=>u.has(Ha(e.contentId))).map(e=>Xa(e,u,t.i18nStore)).filter(({inline:e})=>e)}:{text:c.replace(/\r\n/g,`
`).trimEnd()},keyFiles:Sa(r.attachments)}}async function bo(e){let t=e.content;if(typeof t!=`string`)return t;let r=oo(t,!!e.isHtml);if(!r&&!fo(e.message?.BodyStructure))return t;let i=Ea,a=Da;e.banners??=[];try{if(e.quiet&&!wa)throw new H(`gpg.keyLocked`);let o=await j(()=>import(`./openpgp-7ptK92FR.js`).then(e=>e.t),__vite__mapDeps([26,1]));if(i!==Ea)return t;let s=await mo(o,r?{armoredMessage:t.slice(r.start,r.end)}:po(e.mailbox,e.message.UID));if(i!==Ea)return t;let c=await Ma(o,e.i18nStore,!e.quiet);if(a!==Da)return t;ho(s,c);let{key:l,missing:u}=await Va(o,c,e.message?.Envelope?.From);if(a!==Da)return t;let{data:d,signatures:f=[]}=await o.decrypt({message:s,decryptionKeys:c,verificationKeys:l?[l]:[],format:r?`utf8`:`binary`}),p=await Promise.allSettled(f.map(e=>e.verified));if(a!==Da)return t;let m=l&&p.length>0&&p.every(e=>e.status===`fulfilled`&&e.value===!0),h=p.length?m?`gpg.signatureVerified`:u?`gpg.signatureNoKey`:`gpg.signatureUnverified`:`gpg.unsigned`,g,_=[],v=[];if(r){let n=String(d),i=t.slice(0,r.start),a=t.slice(r.end);g=(e.isHtml?i:lo(i))+(ao(n)?n:lo(n))+(e.isHtml?a:lo(a.trimEnd()))}else{let n=await yo(d,e);if(a!==Da)return t;({body:g,downloads:_,keyFiles:v}=n),e.inlineParts=n.inlineParts,e.quote=n.quote}return e.banners.push(n`
          <alps-banner boxed variant=${h===`gpg.signatureUnverified`?`warning`:`info`} icon="lock">
            <span>${e.i18nStore?.t(`gpg.decryptedSuccess`)}
              ${e.i18nStore?.t(h)}
              ${m?oe(l.getFingerprint()):``}
            </span>
          </alps-banner>
          ${_.length?n`<div class="gpg-downloads">${_}</div>`:``}
        `),za(e,v),e.isHtml=!0,e.blockRemoteContent=!0,e.replyWith={encryptGpg:!0,...e.quote&&{quotesEncrypted:!0}},g}catch(r){return r instanceof H&&r.translationKey===`gpg.keyLocked`||console.error(`Decryption failed:`,r),e.banners.push(n`
          <alps-banner variant="error" icon="lock">
            <span>${e.i18nStore?.t(r instanceof H?r.translationKey:`gpg.decryptionFailed`)}</span>
          </alps-banner>
        `),t}}var xo=new Map;function So(e){window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{type:`error`,...e}}))}function Co(e,t,{ask:n,i18nStore:r}){let i=t instanceof H?t:new H(`gpg.encryptionFailed`);if(i.translationKey===`gpg.passphraseCancelled`||!r||!n&&xo.get(e)===i.translationKey)return;if(xo.set(e,i.translationKey),i.translationKey===`gpg.keyLocked`){So({message:r.t(`gpg.draftKeyLocked`),duration:0,actionLabel:r.t(`gpg.unlock`),actionFn:()=>{j(()=>import(`./openpgp-7ptK92FR.js`).then(e=>e.t).then(e=>Ma(e,r)),__vite__mapDeps([26,1])).catch(t=>{xo.delete(e),t instanceof H||console.error(`Unlocking the GPG key failed:`,t)})}});return}let a=[`gpg.fileUnreadable`,`gpg.imageUnreadable`].includes(i.translationKey);So({message:`${r.t(`gpg.draftNotSaved`)} ${r.t(a?`gpg.draftFileUnreadable`:i.translationKey,i.params)}`,duration:n?8e3:0})}async function wo(e){let{formData:t,ask:n,i18nStore:r}=e,i=e.instance;if(i.encryptGpg)try{let a=await j(()=>import(`./openpgp-7ptK92FR.js`).then(e=>e.t),__vite__mapDeps([26,1])),o=await ja(a),s=t.get(`html`)||``,c=new Map,l=[],u=[];for(let{attachment:e,part:t,inText:a}of await Qa(i,s,{ask:n,i18nStore:r})){let n=a?t.contentId:e.enclosed||`${Fr()}@alps`;(a?l:u).push({...t,contentId:n}),e.signatureImage||c.set(e,{id:n,file:e[Li]??To(t)})}let d=await a.encrypt({message:await a.createMessage({binary:_a(t.get(`text`)||``,s,l,u)}),encryptionKeys:[o],format:`armored`});return e.enclosed=c,xo.delete(i.id),$a(t,d)}catch(e){return e instanceof H||console.error(`Encrypting a draft failed:`,e),Co(i.id,e,{ask:n,i18nStore:r}),!1}}function To({content:e,filename:t,type:n}){return new File([new Uint8Array(e)],t,{type:n})}async function Eo({message:e,mailbox:t,i18nStore:n}){if(fo(e?.BodyStructure))try{let r=await go(t,String(e.UID),{i18nStore:n}),{text:i=``,html:a=``}=r,o=Ht(a);return{text:i,...a&&{html:a},encryptGpg:!0,...e.Envelope?.InReplyTo?.length&&{quotesEncrypted:!0},attachments:r.attachments.map(e=>Xa(e,o,n))}}catch(e){e instanceof H||console.error(`Opening an encrypted draft failed:`,e);let t=e instanceof H?e.translationKey:`gpg.decryptionFailed`;return t!==`gpg.passphraseCancelled`&&So({message:n?.t(t),duration:8e3}),!1}}var Do=new Set,Oo=e=>Do.has(e);function ko(e){return new Promise(t=>{let n=document.createElement(`ui-confirm`);n.heading=e?.t(`gpg.replyUnlockTitle`),n.message=e?.t(`gpg.replyUnlockConfirm`),n.confirmText=e?.t(`gpg.replyUnlock`),n.cancelText=e?.t(`general.cancel`),n.isDanger=!0,n.dismissible=!0;let r=e=>()=>{window.removeEventListener(`session-cleared`,i),n.remove(),t(e)},i=r(!1);window.addEventListener(`session-cleared`,i,{once:!0}),n.addEventListener(`confirm`,r(!0),{once:!0}),n.addEventListener(`cancel`,r(!1),{once:!0}),document.body.appendChild(n)})}async function Ao(e,t){let{composeStore:n,i18nStore:r}=e;if(Do.has(t))return;let i=e=>!!e.isSaving&&(e.attachments??[]).some(e=>e.uuid||e.partPath||e.enclosed),a=e=>(e.attachments??[]).filter(e=>e.enclosed),o=n.getComposer(t);if(o?.encryptGpg&&o.quotesEncrypted){Do.add(t),e.requestUpdate();let i=await ko(r);if(Do.delete(t),e.requestUpdate(),o=n.getComposer(t),!i||!o?.encryptGpg||o.isSending)return}if(!o)return;if(!o.encryptGpg||!i(o)&&!a(o).length){n.updateComposer(t,{encryptGpg:!o.encryptGpg});return}let s=new Map;Do.add(t),e.requestUpdate();try{for(;;){let e=n.getComposer(t);if(!e||e.isSending)return;if(i(e)){await new Promise(e=>n.addEventListener(`change`,e,{once:!0}));continue}let o=a(e).filter(e=>!s.has(e.enclosed));if(!o.length){n.updateComposer(t,{encryptGpg:!1,attachments:(e.attachments??[]).map(e=>{let t=s.get(e.enclosed);if(!t)return e;s.delete(e.enclosed);let{enclosed:n,...r}=e;return{...r,uuid:t.uuid,[Li]:t.file}})});return}let c;for(let n of o){let i=n[Li]??To(Ja(c??=await qa(e,{i18nStore:r}),n));s.set(n.enclosed,{uuid:await Hr(i,t),file:i})}}}catch(e){e instanceof H?e.translationKey!==`gpg.passphraseCancelled`&&So({message:r?.t(e.translationKey,e.params),duration:8e3}):(console.error(`Uploading the files of an encrypted draft failed:`,e),So({message:r?.t(`floatingComposer.uploadFailed`,{error:e?.message}),duration:6e3}))}finally{Do.delete(t);for(let{uuid:e}of s.values())Rr(e);e.requestUpdate()}}var jo=class extends y{constructor(...e){super(...e),this.variant=`info`,this.icon=``,this.boxed=!1,this.wraps=!1,this.hasActions=!1}static{this.styles=r`
    :host {
      display: block;
      position: sticky;
      top: 0;
      z-index: 10;
    }

    .banner {
      padding: 6px 16px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      min-height: 38px;
      box-sizing: border-box;
      font-size: 13px;
      border-bottom: 1px solid var(--border-color);
      background: var(--bg-primary, #ffffff);
      color: var(--text-primary, #111827);
      box-shadow: var(--edge-shadow-color, rgba(95, 95, 95, 0.1)) 0 4px var(--edge-shadow-blur, 4px) -2px;
    }

    .banner.privacy {
      background: color-mix(in oklab, light-dark(#facc15, var(--warning, #f59e0b)) 22%, var(--bg-primary, #ffffff));
    }

    .banner.encryption {
      background: color-mix(in oklab, var(--accent-color, #2563eb) 22%, var(--bg-primary, #ffffff));
    }

    .banner.privacy ::slotted(alps-button),
    .banner.encryption ::slotted(alps-button),
    .banner.warning ::slotted(alps-button) {
      --btn-normal-bg: var(--bg-primary, #ffffff);
    }

    /* Towards the error colour: a dark theme's warning alone is the tint of
       the privacy bar, which can be right below. */
    .banner.warning {
      background: color-mix(in oklab, color-mix(in oklab, var(--warning, #f59e0b) 50%, var(--error, #ef4444)) 22%, var(--bg-primary, #ffffff));
    }

    .banner.success {
      background: color-mix(in oklab, var(--success, #16a34a) 22%, var(--bg-primary, #ffffff));
    }

    .banner.error {
      background: var(--error-surface, color-mix(in oklab, var(--error, #ef4444) 12%, var(--bg-primary, #ffffff)));
      border-color: var(--error-border, var(--error, #ef4444));
      color: var(--error-text, color-mix(in oklab, var(--error, #ef4444) 55%, var(--text-primary, #111827)));
    }

    :host([boxed]) {
      position: static;
      z-index: auto;
    }

    :host([boxed]) .banner {
      min-height: 0;
      padding: 8px 12px;
      border: 1px solid var(--border-color, #e5e7eb);
      border-radius: var(--radius-md, 6px);
      background: var(--bg-tertiary, rgba(0, 0, 0, 0.04));
      color: var(--text-secondary, #4b5563);
      box-shadow: none;
      font-size: 14px;
    }

    :host([boxed]) .banner.warning {
      background: color-mix(in oklab, var(--warning, #8f4f00) 12%, transparent);
      border-color: color-mix(in oklab, var(--warning, #8f4f00) 30%, transparent);
      color: var(--warning, #8f4f00);
    }

    :host([boxed]) .banner.success {
      background: color-mix(in oklab, var(--success, #16a34a) 12%, transparent);
      border-color: color-mix(in oklab, var(--success, #16a34a) 30%, transparent);
      color: var(--success, #16a34a);
    }

    :host([boxed]) .banner.error {
      background: var(--error-surface, color-mix(in oklab, var(--error, #ef4444) 12%, var(--bg-primary, #ffffff)));
      border-color: color-mix(in oklab, var(--error-border, var(--error, #ef4444)) 30%, transparent);
      color: var(--error-text, color-mix(in oklab, var(--error, #ef4444) 55%, var(--text-primary, #111827)));
    }

    /* On a narrow screen too: a box is read, where a bar is a line to glance at,
       unless it says otherwise. */
    :host([boxed]) .content,
    :host([wraps]) .content {
      display: flex;
      white-space: normal;
      overflow: visible;
    }

    .content {
      display: flex;
      align-items: center;
      flex: 1;
      min-width: 0;
    }

    .content .icon {
      flex: none;
      width: 16px;
      height: 16px;
      margin-inline-end: 8px;
      vertical-align: middle;
      fill: currentColor;
    }

    .actions {
      margin-inline-start: 16px;
      flex-shrink: 0;
      display: flex;
      gap: 8px;
    }

    .actions[hidden] {
      display: none;
    }

    ::slotted(alps-button) {
      --btn-padding: 4px 10px;
      --btn-font-size: 12px;
      /* At work, it keeps its size, and the bar with it. */
      --btn-spinner-position: absolute;
      --btn-busy-text: transparent;
    }

    @media (max-width: 768px) {
      .banner {
        font-size: 11px;
        padding: 6px 12px;
      }
      .content {
        display: block;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .actions {
        margin-inline-start: 8px;
      }
    }
  `}render(){return n`
      <div class="banner ${this.variant}">
        <div class="content">
          ${this.icon?N(this.icon):o}
          <slot></slot>
        </div>
        <div class="actions" ?hidden=${!this.hasActions}>
          <slot name="action" @slotchange=${e=>{this.hasActions=e.target.assignedElements().length>0}}></slot>
        </div>
      </div>
    `}};M([c({type:String,reflect:!0})],jo.prototype,`variant`,void 0),M([c({type:String})],jo.prototype,`icon`,void 0),M([c({type:Boolean,reflect:!0})],jo.prototype,`boxed`,void 0),M([c({type:Boolean,reflect:!0})],jo.prototype,`wraps`,void 0),M([h()],jo.prototype,`hasActions`,void 0),jo=M([l(`alps-banner`)],jo);async function Mo(e){if(`content`in e)return e.content;let t=await P(e.url,bt);if(!t.ok)throw Error(`Attached key not read: ${t.status}`);return new Uint8Array(await t.arrayBuffer())}async function No(e,t){let n=await j(()=>import(`./openpgp-7ptK92FR.js`).then(e=>e.t),__vite__mapDeps([26,1]));for(let r of t){let t;try{t=await Mo(r)}catch(e){console.error(`Reading an attached key failed:`,e);continue}if(t.length>524288)continue;let i;try{let e=new TextDecoder().decode(t);i=await(e.includes(`-----BEGIN PGP `)?n.readKeys({armoredKeys:e}):n.readKeys({binaryKeys:t}))}catch{continue}for(let t of i)try{if(!t.isPrivate()&&await Fa(t,e))return t}catch{}}}var Po=class extends y{constructor(...e){super(...e),this.address=``,this.name=``,this.files=[],this.offer=null,this.outcome=null,this.busy=!1,this.confirming=!1,this.visit=0}static{this.styles=r`
        :host {
            display: block;
        }
        /* In one piece, to be read out and compared: after the text where there
           is room, or else on a line of its own. */
        .fingerprint {
            display: inline-block;
        }
    `}willUpdate(e){(e.has(`files`)||e.has(`address`))&&(this.visit++,this.offer=null,this.outcome=null,this.busy=!1,this.confirming=!1,this.load())}async load(){let e=this.visit;try{let t=await No(this.address,this.files),n=t&&await this.offerOf(t);e===this.visit&&(this.offer=n??null)}catch(e){console.error(`Looking up the contact for an attached key failed:`,e)}}async offerOf(e){let{address:t}=this,n=await j(()=>import(`./openpgp-7ptK92FR.js`).then(e=>e.t),__vite__mapDeps([26,1])),r=async r=>(await La(n,r,t,`encrypt`))?.key.getFingerprint()===e.getFingerprint(),{contacts:i}=await wr.fetchContacts(t),a=(i??[]).filter(e=>!e.group&&Na(e,t));if(await r(a))return null;let o=[];for(let e of a)e.public_key&&!await r([e])&&o.push(e);return{key:e,cards:o.length?o:a.slice(0,1),replaces:o.length>0}}async save(){let{offer:e,visit:t,address:n,name:r}=this;if(!e||this.busy)return;this.confirming=!1,this.busy=!0,this.outcome=null;let i=e;try{let t=e.key.armor();e.cards.length||await wr.createContact({name:r||n,email:n,public_key:t});for(let{avatar:n,categories:r,...i}of e.cards)await wr.updateContact(i.path,{...i,public_key:t,changed_fields:[`public_key`],changed_from:{public_key:i.public_key??``}})}catch(e){console.error(`Saving an attached key failed:`,e)}try{i=await this.offerOf(e.key)}catch(e){console.error(`Looking up a saved key failed:`,e)}t===this.visit&&(this.busy=!1,this.offer=i??e,this.outcome=i?`failed`:`saved`)}t(e){return this.i18nStore?.t(e)??e}sentence(e){return ye(this.i18nStore,e,{address:ce(this.address)})}render(){let{offer:e}=this;return e?this.outcome===`saved`?n`<alps-banner wraps variant="success" role="status"><span>${this.sentence(`gpg.keySaved`)}</span></alps-banner>`:n`
            <alps-banner wraps variant=${e.replaces?`warning`:`encryption`}>
                <span>${this.t(e.replaces?`gpg.attachedKeyDiffers`:`gpg.attachedKey`)}
                    <span class="fingerprint">${oe(e.key.getFingerprint())}</span></span>
                <alps-button slot="action" variant="normal" ?busy=${this.busy}
                    @click=${()=>{e.replaces?this.confirming=!0:this.save()}}>
                    ${this.t(e.replaces?`gpg.replaceKey`:`gpg.saveKey`)}</alps-button>
            </alps-banner>
            ${this.outcome===`failed`?n`
                <alps-banner wraps variant="error" role="alert"><span>${this.t(`gpg.keySaveFailed`)}</span></alps-banner>`:o}
            ${this.confirming?n`
                <ui-confirm dismissible isDanger .heading=${this.t(`gpg.replaceKeyTitle`)} .confirmText=${this.t(`gpg.replaceKey`)}
                    @cancel=${()=>{this.confirming=!1}} @confirm=${()=>this.save()}>
                    ${this.sentence(`gpg.replaceKeyConfirm`)}
                </ui-confirm>`:o}
        `:o}};M([d({context:O})],Po.prototype,`i18nStore`,void 0),M([c()],Po.prototype,`address`,void 0),M([c()],Po.prototype,`name`,void 0),M([c({attribute:!1})],Po.prototype,`files`,void 0),M([h()],Po.prototype,`offer`,void 0),M([h()],Po.prototype,`outcome`,void 0),M([h()],Po.prototype,`busy`,void 0),M([h()],Po.prototype,`confirming`,void 0),Po=M([l(`gpg-key-notice`)],Po);var Fo=e({});x.registerSettingsTab({id:`gpg`,labelKey:`settings.gpg`,icon:`key`,component:`alps-gpg-settings`,load:()=>j(()=>import(`./gpg-settings-XVlMaDKa.js`),__vite__mapDeps([27,3,9,4,1,13,10,11,12,17,25,5,6,7,8,14]))}),x.registerHook(`composer:toolbar`,e=>{let t=e.instance,r=e.composer,i=t.encryptGpg||!1;return n`
        <alps-icon-btn 
            title="${r.i18nStore?.t(`gpg.toggleEncryption`)}" 
            icon="lock"
            ?active=${i}
            .pressed=${i}
            ?disabled=${Oo(t.id)}
            @click=${()=>Ao(r,t.id)}>
        </alps-icon-btn>
    `},`gpg`),x.registerHook(`composer:presave`,wo,`gpg`),x.registerHook(`composer:presend`,eo,`gpg`),x.registerHook(`reader:draft`,Eo,`gpg`),x.registerHook(`reader:content`,bo,`gpg`),x.registerHook(`reader:content`,Ba,`gpg`);var Io=e({});x.registerSettingsTab({id:`managesieve`,labelKey:`settings.categories.filters`,icon:`sieve`,component:`alps-managesieve-page`,load:()=>j(()=>import(`./managesieve-page-DyVSbVrM.js`),__vite__mapDeps([28,3,4,1,29,9,13,10,11,12,14]))}),x.registerSettingsTab({id:`autoreply`,pluginId:`managesieve`,labelKey:`settings.categories.autoReply`,icon:`arrowBendUpLeft`,component:`alps-auto-reply-page`,load:()=>j(()=>import(`./auto-reply-page-BeRyOWdJ.js`),__vite__mapDeps([30,3,4,1,5,6,7,8,9,13,10,11,12,17,29]))});var Lo=e({});x.registerSettingsTab({id:`password`,labelKey:`settings.categories.password`,icon:`password`,component:`alps-password-settings`,load:()=>j(()=>import(`./password-settings-DbGZq29Q.js`),__vite__mapDeps([31,9,4,1,3,13]))});function Ro(e=document,t=navigator){if(!(/iPad|iPhone|iPod/.test(t.userAgent)||t.platform===`MacIntel`&&t.maxTouchPoints>1))return;let n=e.querySelector(`meta[name="viewport"]`);n&&!/maximum-scale/.test(n.content)&&(n.content+=`, maximum-scale=1`)}var zo=class{constructor(e,t){this.container=document.createElement(`div`),this.relocate=()=>{if(!this.host.isConnected)return;let e=sn()??this.host.renderRoot;this.container.parentNode!==e&&e.appendChild(this.container)},this.host=e,this.content=t,this.container.style.display=`contents`,e.addController(this)}hostConnected(){window.addEventListener(un,this.relocate)}hostUpdated(){v(this.content(),this.container,{host:this.host}),this.relocate()}hostDisconnected(){window.removeEventListener(un,this.relocate),v(o,this.container),this.container.remove()}},Bo=class{get currentPath(){return this.getHashPath()}constructor(e,t,n){this.routes=e,this.fallback=t,this.onHashChange=e=>n(e)}hostConnected(){window.addEventListener(`hashchange`,this.onHashChange),this.onHashChange()}hostDisconnected(){window.removeEventListener(`hashchange`,this.onHashChange)}getHashPath(){let e=window.location.hash;return!e||e===`#`?`/`:e.substring(1).split(`?`)[0]}navigate(e){window.location.hash=e}setRoutes(e){this.routes=e}render(e=this.currentPath){let t=this.matchKey(e);return t===null?this.fallback():this.routes[t]()}matchKey(e){if(this.routes[e])return e;for(let t in this.routes){if(!t.endsWith(`/*`))continue;let n=t.slice(0,-2);if(e===n||e.startsWith(`${n}/`))return t}return null}},Vo=class extends y{constructor(...e){super(...e),this.persistFailed=!1,this._handleI18nChange=()=>this.requestUpdate()}static{this.styles=r`
    :host {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 16px;
      box-sizing: border-box;
      height: 100%;
      min-height: 240px;
      padding: 24px;
      text-align: center;
      color: var(--text-primary);
      background: var(--bg-primary);
    }

    .title {
      margin: 0;
      font-size: 16px;
      font-weight: 600;
    }

    .hint {
      margin: 4px 0 0;
      color: var(--text-muted);
      font-size: 14px;
    }

    .actions {
      display: flex;
      align-items: center;
      gap: 16px;
    }

    .persist-error {
      margin: 0;
      color: var(--error, #ef4444);
    }

    a {
      color: var(--accent-color);
      font-size: 14px;
    }
  `}connectedCallback(){super.connectedCallback(),this.i18nStore?.addEventListener(`change`,this._handleI18nChange)}disconnectedCallback(){super.disconnectedCallback(),this.i18nStore?.removeEventListener(`change`,this._handleI18nChange)}_reload(){this.persistFailed=this.composeStore?.persistNow()===!1,this.persistFailed||_t()}render(){return n`
      <div role="alert">
        <h2 class="title">${this.i18nStore?.t(`general.pageLoadFailed`)}</h2>
        <p class="hint">${this.i18nStore?.t(`general.pageLoadFailedHint`)}</p>
      </div>
      ${this.persistFailed?n`<p class="persist-error" role="alert">${this.i18nStore?.t(`composer.draftSaveFailedKeepOpen`)}</p>`:``}
      <div class="actions">
        <alps-button variant="primary" @click=${this._reload}>${this.i18nStore?.t(`update.reload`)}</alps-button>
        <a href="#/mailbox/INBOX">${this.i18nStore?.t(`navigation.messages`)}</a>
      </div>
    `}};M([d({context:O})],Vo.prototype,`i18nStore`,void 0),M([d({context:oa})],Vo.prototype,`composeStore`,void 0),M([h()],Vo.prototype,`persistFailed`,void 0),Vo=M([l(`alps-page-load-error`)],Vo);var Ho=`alps-login-notice`;function Uo(e){try{sessionStorage.setItem(Ho,e)}catch{}}function Wo(){try{let e=sessionStorage.getItem(Ho);return e&&sessionStorage.removeItem(Ho),e||null}catch{return null}}function Go(e){return e.replace(/^[\s\u0085]+|[\s\u0085]+$/gu,``)}function Ko(e){return/[\s\p{Cc}]/u.test(e)}var qo=class extends y{constructor(...e){super(...e),this.icon=``,this.branded=!1,this.title=``,this.subtitle=``}static{this.styles=[C,r`
    :host {
      display: flex;
      justify-content: center;
      align-items: center;
      height: 100vh;
      width: 100vw;
      background: var(--bg-secondary, #f9fafb);
      position: relative;
    }

    .card {
      position: relative;
      z-index: 1;
      background: var(--bg-primary, #ffffff);
      border: var(--raised-border-width, 1px) solid var(--raised-border-color, var(--border-color, #e5e7eb));
      padding: 32px;
      border-radius: var(--raised-radius, var(--radius-lg, 8px));
      box-shadow: var(--raised-shadow, rgba(95, 95, 95, 0.15) 0 4px 12px 0px);
      width: 100%;
      max-width: 360px;
      color: var(--text-primary, #111827);
    }

    .logo-container {
      display: flex;
      justify-content: center;
      margin-bottom: 12px;
    }

    .logo-container svg,
    .logo-container img.logo {
      width: var(--auth-card-icon-size, 40px);
      height: var(--auth-card-icon-size, 40px);
      fill: var(--auth-card-icon-color, currentColor);
    }

    h1 {
      margin-top: 0;
      margin-bottom: 4px;
      text-align: center;
      font-family: var(--font-heading, 'Inter', sans-serif);
      font-size: 28px;
      font-weight: 700;
      color: var(--text-primary, #111827);
    }

    p.subtitle {
      text-align: center;
      color: var(--text-secondary, #4b5563);
      margin-bottom: 24px;
      font-size: 14px;
      line-height: 1.5;
    }

    @media (max-width: 640px) {
      :host {
        background: var(--bg-primary, #ffffff);
      }
      
      .card {
        border: none;
        box-shadow: none;
      }
    }
  `]}render(){return n`
      <div class="card">
        ${this.branded||this.icon?n`
          <div class="logo-container">
            ${this.branded?fe():N(this.icon)}
          </div>
        `:``}
        ${this.title?n`<h1>${this.title}</h1>`:``}
        ${this.subtitle?n`<p class="subtitle">${this.subtitle}</p>`:``}
        
        <slot></slot>
      </div>
    `}};M([c({type:String})],qo.prototype,`icon`,void 0),M([c({type:Boolean})],qo.prototype,`branded`,void 0),M([c({type:String})],qo.prototype,`title`,void 0),M([c({type:String})],qo.prototype,`subtitle`,void 0),qo=M([l(`alps-auth-card`)],qo);var Jo=class extends y{constructor(...e){super(...e),this.icon=``,this.title=``,this.disabled=!1,this.active=!1,this.spinning=!1}focus(e){this.renderRoot.querySelector(`button`)?.focus(e)}static{this.styles=[k,r`
    :host {
      display: inline-flex;
      line-height: 0;
    }

    button {
      background: transparent;
      border: none;
      color: inherit;
      cursor: pointer;
      padding: var(--btn-icon-padding, 6px);
      border-radius: var(--btn-radius, 4px);
      corner-shape: var(--btn-corner-shape, round);
      display: flex;
      align-items: center;
      justify-content: center;
      transition: all 0.2s;
      margin: 0;
      line-height: 0;
      aspect-ratio: 1 / 1;
      box-sizing: border-box;
    }

    button:focus-visible {
      outline: 2px solid var(--accent-color, #005A9E);
      outline-offset: 2px;
    }

    button:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    @media (hover: hover) {
      button:hover:not(:disabled) {
        background: var(--btn-hover-bg, var(--hover-color, rgba(0, 0, 0, 0.05)));
      }
      button:hover:not(:disabled) .icon {
        color: var(--text-primary);
      }
    }

    :host([active]) button {
      background: var(--btn-hover-bg, var(--hover-color, rgba(0, 0, 0, 0.05)));
    }
    :host([active]) .icon {
      color: var(--text-primary);
    }

    @media (forced-colors: active) {
      :host([active]) button {
        forced-color-adjust: none;
        background: Highlight;
        color: HighlightText;
      }
      :host([active]) .icon {
        color: HighlightText;
      }
    }

    .icon {
      width: var(--btn-icon-size, 18px);
      height: var(--btn-icon-size, 18px);
      fill: currentColor;
      color: var(--btn-color, var(--text-muted));
      transition: color 0.2s;
    }

    .spinning .icon {
      animation: spin 1s linear infinite;
    }

    @keyframes spin {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }
  `]}_handleAnimationIteration(){this.dispatchEvent(new Event(`animationiteration`,{bubbles:!0,composed:!0}))}render(){return n`
      <button 
        type="button"
        title=${this.title}
        aria-label=${this.icon&&this.title?this.title:o}
        aria-expanded=${this.expanded===void 0?o:String(this.expanded)}
        aria-pressed=${this.pressed===void 0?o:String(this.pressed)}
        ?disabled=${this.disabled}
        class=${this.spinning?`spinning`:``}
        part="button"
        @animationiteration=${this._handleAnimationIteration}
      >
        ${this.icon?N(this.icon):n`<slot></slot>`}
      </button>
    `}};M([c({type:String})],Jo.prototype,`icon`,void 0),M([c({type:String})],Jo.prototype,`title`,void 0),M([c({type:Boolean})],Jo.prototype,`disabled`,void 0),M([c({type:Boolean,reflect:!0})],Jo.prototype,`active`,void 0),M([c({type:Boolean})],Jo.prototype,`spinning`,void 0),M([c({attribute:!1})],Jo.prototype,`expanded`,void 0),M([c({attribute:!1})],Jo.prototype,`pressed`,void 0),Jo=M([l(`alps-icon-btn`)],Jo);async function Yo(e,t={}){let n,r=new Headers(t.headers);r.has(`X-Requested-With`)||r.set(`X-Requested-With`,`XMLHttpRequest`);try{n=await fetch(e,{...t,headers:r,method:`POST`})}catch{return null}let i=null;try{i=await n.json()}catch{i=null}return{ok:n.ok,status:n.status,body:i}}var Xo=e=>e.status>=500||e.ok&&e.body===null,Zo=`#/login/webauthn`,Qo=`#/login/totp`,$o=e=>e?.second_factor===`totp`?Qo:Zo;function es(){try{sessionStorage.removeItem(`pending_2fa_username`),sessionStorage.removeItem(`pending_2fa_is_switch`)}catch{}Uo(`secondFactorExpired`)}function ts(e,t){let n=!1;try{n=sessionStorage.getItem(`pending_2fa_is_switch`)===`1`,sessionStorage.removeItem(`pending_2fa_is_switch`)}catch{}let r=e?.username;if(r)try{sessionStorage.removeItem(`pending_2fa_username`)}catch{}else try{r=sessionStorage.getItem(`pending_2fa_username`)||``,sessionStorage.removeItem(`pending_2fa_username`)}catch{}return setTimeout(()=>{if(t()&&(window.dispatchEvent(new CustomEvent(`user-logged-in`,{detail:{username:r}})),window.location.hash=`/mailbox/INBOX`,n&&typeof window.location.reload==`function`))try{window.location.reload()}catch{}},500)}var ns=r`
  :where(input[type='checkbox']) {
    appearance: var(--checkbox-appearance, auto);
    inline-size: var(--checkbox-size, auto);
    block-size: var(--checkbox-size, auto);
    flex: none;
    box-sizing: border-box;
    border: var(--input-border-width, 1px) solid var(--input-border-color, var(--border-color, #e5e7eb));
    border-radius: var(--checkbox-radius, var(--radius-xs, 2px));
    background: var(--alps-input-bg, var(--bg-primary, #ffffff)) center / 100% 100% no-repeat;
  }

  :where(input[type='checkbox']:checked) {
    background-color: var(--accent-fill, var(--accent-color, #005A9E));
    background-image: var(--checkbox-tick, url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M5 12.5l4.5 4.5L19 7.5' fill='none' stroke='%23ffffff' stroke-width='3'/%3E%3C/svg%3E"));
  }

  :where(input[type='checkbox']:disabled) {
    opacity: var(--checkbox-disabled-opacity, 1);
  }

  @media (forced-colors: active) {
    :where(input[type='checkbox']) {
      appearance: auto;
    }
  }
`,rs=class extends y{constructor(...e){super(...e),this.notice=null,this.username=``,this.nameRefused=!1,this.password=``,this.rememberMe=!1,this.error=``,this.isSubmitting=!1,this.retryAfter=0,this.isRateLimited=!1,this._handleI18nChange=()=>{this.requestUpdate()}}static{this.styles=[k,ns,dn,r`
    .form-group {
      margin-bottom: 16px;
      position: relative;
    }

    .input-wrapper {
      position: relative;
      display: flex;
      align-items: center;
      width: 100%;
    }

    /* Native, for the browser and the password managers that fill a form's
       own fields; drawn as alps-input's field is, from fieldStyles. */
    .native-input {
      width: 100%;
      height: 36px;
      padding: 0 12px;
    }

    .has-left-icon .native-input {
      padding-left: 36px;
    }

    /* The address and the password are written left to right in every
       language, but the icon follows the interface: in a right-to-left one it
       sits on the right, and the room for it moves there with it. Physical
       sides, because the input's own direction is not the interface's. */
    :host(:dir(rtl)) .has-left-icon .native-input {
      padding-left: 12px;
      padding-right: 36px;
    }

    :host(:dir(rtl)) .native-input:placeholder-shown {
      text-align: right;
    }

    .icon-left {
      position: absolute;
      inset-inline-start: 10px;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 16px;
      height: 16px;
      color: var(--text-muted, #9ca3af);
      pointer-events: none;
    }

    .icon-left svg {
      width: 100%;
      height: 100%;
      fill: currentColor;
    }

    .checkbox-group {
      display: flex;
      align-items: center;
      margin-bottom: 20px;
    }

    /* The label wraps on a phone in most languages ("Stay signed in after
       closing the browser"), so the box sits on the FIRST line rather than
       centred on the block, and never shrinks to make room for the text. */
    .checkbox-group label {
      display: flex;
      align-items: flex-start;
      cursor: pointer;
      font-size: 14px;
      line-height: 20px;
      color: var(--text-secondary, #4b5563);
      user-select: none;
    }

    .checkbox-group input[type="checkbox"] {
      flex-shrink: 0;
      width: 16px;
      height: 16px;
      margin: 0;
      margin-top: 2px;
      margin-inline-end: 8px;
      cursor: pointer;
      accent-color: var(--accent-color, #2563eb);
    }

    alps-banner {
      margin-bottom: 24px;
    }

    .error-container {
      animation: shake 0.5s cubic-bezier(.36,.07,.19,.97) both;
    }

    /* Centred, as the card is. */
    .error-text,
    .notice-text {
      flex: 1;
      margin: 0;
      text-align: center;
    }

    @keyframes shake {
      10%, 90% { transform: translate3d(-1px, 0, 0); }
      20%, 80% { transform: translate3d(2px, 0, 0); }
      30%, 50%, 70% { transform: translate3d(-4px, 0, 0); }
      40%, 60% { transform: translate3d(4px, 0, 0); }
    }

    .submit-btn {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 100%;
      height: 36px;
      margin-top: 4px;
      gap: 8px;
      background-color: var(--accent-fill, #3b82f6);
      color: #ffffff;
      border: var(--btn-border-width, 1px) solid var(--accent-fill-border, transparent);
      border-radius: var(--btn-radius, 4px);
      corner-shape: var(--btn-corner-shape, round);
      box-shadow: var(--btn-shadow, none);
      font-family: inherit;
      font-size: var(--btn-font-size, 14px);
      font-weight: 500;
      cursor: pointer;
      transition: all 0.2s ease;
      box-sizing: border-box;
      outline: none;
    }

    .submit-btn alps-loader {
      --loader-size: 16px;
    }

    .submit-btn:focus-visible {
      outline: 2px solid var(--accent-color, #005A9E);
      outline-offset: 2px;
    }

    .submit-btn:hover:not(:disabled) {
      background-color: var(--accent-fill-hover, #2563eb);
    }

    .submit-btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
      box-shadow: none;
    }

    .submit-btn:active:not(:disabled) {
      transform: var(--btn-pressed, scale(0.98));
      box-shadow: none;
    }
  `]}connectedCallback(){super.connectedCallback(),this.notice=Wo(),this.updateComplete.then(()=>{this.i18nStore?.addEventListener(`change`,this._handleI18nChange)}),this.composeStore&&this.composeStore.clearAllComposers()}disconnectedCallback(){super.disconnectedCallback(),this.i18nStore?.removeEventListener(`change`,this._handleI18nChange),this.retryCountdownInterval&&clearInterval(this.retryCountdownInterval)}async firstUpdated(){await this.renderRoot.querySelector(`alps-auth-card`)?.updateComplete,this.renderRoot.querySelector(`#username`)?.focus()}startRetryCountdown(e){this.retryAfter=e,this.isRateLimited=!0,this.retryCountdownInterval&&clearInterval(this.retryCountdownInterval),this.retryCountdownInterval=setInterval(()=>{this.retryAfter--,this.retryAfter<=0&&(this.isRateLimited=!1,this.retryCountdownInterval&&=(clearInterval(this.retryCountdownInterval),void 0))},1e3)}formatRetryTime(e){let t=e>=60;return new Intl.NumberFormat(this.i18nStore?.getIntlLanguage?.(),{style:`unit`,unit:t?`minute`:`second`,unitDisplay:`long`}).format(t?Math.ceil(e/60):e)}refuseName(){this.error=this.i18nStore?.t(`login.addressHasSpaces`),this.nameRefused=!0}handleNameInput(e){this.username=e.target.value,this.nameRefused=!1}async handleSubmit(e){if(e.preventDefault(),this.isSubmitting)return;this.username=Go(this.username);let t=this.shadowRoot?.querySelector(`#username`);t&&(t.value=this.username);let n=this.shadowRoot?.querySelector(`form`);if(n&&!n.checkValidity())n.reportValidity();else if(Ko(this.username))this.refuseName();else{this.error=``,this.isSubmitting=!0;try{await new Promise(e=>setTimeout(e,600));let e={username:this.username,password:this.password,"remember-me":this.rememberMe?`on`:``},t=await fetch(`/session`,{method:`POST`,headers:{"Content-Type":`application/json`},body:JSON.stringify(e)}),n={};try{n=await t.json()??{}}catch{n={}}if(t.ok){if(n.requires_2fa){try{sessionStorage.setItem(`pending_2fa_username`,this.username)}catch{}window.location.hash=$o(n),this.isSubmitting=!1}else window.dispatchEvent(new CustomEvent(`user-logged-in`,{detail:{username:this.username}})),window.location.hash=`/mailbox/INBOX`}else{if(t.status===429){this.error=n.code===`server_busy`?this.i18nStore?.t(`login.serviceUnavailable`):this.i18nStore?.t(`login.tooManyAttempts`);let e=Number(n.retry_after)||Number(t.headers.get(`Retry-After`))||60;this.startRetryCountdown(e)}else if(n.error===`connection_limit`)this.error=this.i18nStore?.t(`login.tooManyConnections`),this.isRateLimited=!1;else if(n.code===`invalid_login_name`)this.refuseName(),this.isRateLimited=!1;else if(t.status>=500){this.error=this.i18nStore?.t(`login.serviceUnavailable`);let e=Number(t.headers.get(`Retry-After`));e>0?this.startRetryCountdown(e):this.isRateLimited=!1}else this.error=this.i18nStore?.t(`login.loginFailed`),this.isRateLimited=!1;this.isSubmitting=!1}}catch{this.error=this.i18nStore?.t(`login.networkError`),this.isSubmitting=!1,this.isRateLimited=!1}}}render(){return n`
      <alps-auth-card
        branded
        subtitle="${this.i18nStore?.t(`login.subtitle`)}">

        ${this.notice&&!this.error?n`
          <alps-banner boxed>
            <p class="notice-text">${this.i18nStore?.t(`login.${this.notice}`)}</p>
          </alps-banner>
        `:``}

        ${this.error?n`
          <alps-banner boxed variant="error" class="error-container">
            <p class="error-text">
              ${this.error}
              ${this.isRateLimited&&this.retryAfter>0?n`
                <br><strong>${this.i18nStore?.t(`login.pleaseWait`)} ${this.formatRetryTime(this.retryAfter)}</strong>
              `:``}
            </p>
          </alps-banner>
        `:``}

        <!-- Native fields, not alps-input: a browser or a password manager
             fills and saves the fields that belong to a form, and the input
             inside an alps-input is in a shadow root of its own, outside this
             one. -->
        <form @submit=${this.handleSubmit}>
          <div class="form-group">
            <div class="input-wrapper has-left-icon">
              <span class="icon-left">${N(`at`)}</span>
              <input 
                type="text" 
                dir="ltr"
                id="username" 
                name="username"
                class="native-input field"
                placeholder="${this.i18nStore?.t(`login.emailPlaceholder`)}"
                .value=${this.username}
                @input=${this.handleNameInput}
                aria-invalid=${this.nameRefused?`true`:`false`}
                required
                autocomplete="username"
              />
            </div>
          </div>
          <div class="form-group">
            <div class="input-wrapper has-left-icon">
              <span class="icon-left">${N(`key`)}</span>
              <input 
                type="password" 
                dir="ltr"
                id="password" 
                name="password"
                class="native-input field"
                placeholder="${this.i18nStore?.t(`login.passwordPlaceholder`)}"
                .value=${this.password}
                @input=${e=>this.password=e.target.value}
                required
                autocomplete="current-password"
              />
            </div>
          </div>
          <div class="checkbox-group">
            <label>
              <input 
                type="checkbox" 
                .checked=${this.rememberMe}
                @change=${e=>this.rememberMe=e.target.checked}
              />
              ${this.i18nStore?.t(`login.keepMeSignedIn`)}
            </label>
          </div>
          <button 
            type="submit" 
            class="submit-btn"
            ?disabled=${this.isSubmitting||this.isRateLimited}>
            ${this.isSubmitting?n`<alps-loader></alps-loader>`:``}
            <span>${this.isRateLimited?`${this.i18nStore?.t(`login.wait`)} ${this.formatRetryTime(this.retryAfter)}`:this.i18nStore?.t(`login.signIn`)}</span>
          </button>
        </form>
      </alps-auth-card>
    `}};M([d({context:O})],rs.prototype,`i18nStore`,void 0),M([h()],rs.prototype,`notice`,void 0),M([h()],rs.prototype,`username`,void 0),M([h()],rs.prototype,`nameRefused`,void 0),M([h()],rs.prototype,`password`,void 0),M([h()],rs.prototype,`rememberMe`,void 0),M([h()],rs.prototype,`error`,void 0),M([h()],rs.prototype,`isSubmitting`,void 0),M([h()],rs.prototype,`retryAfter`,void 0),M([h()],rs.prototype,`isRateLimited`,void 0),M([d({context:oa,subscribe:!0})],rs.prototype,`composeStore`,void 0),rs=M([l(`login-page`)],rs);var is=[`read_only`,`read_write`,`full`],as=new Set([`invalid_identifier`,`self`,`invalid_level`,`unknown_identifier`,`not_found`,`forbidden`,`refused`,`not_supported`]);async function os(e){if(e.status===401)return`auth`;try{let t=await e.json();if(typeof t?.error==`string`&&as.has(t.error))return t.error}catch{}return`failed`}var ss=6e5,cs=new class{async classify(e,t){return e.status===401?(window.dispatchEvent(new CustomEvent(`auth-error`)),`failed`):e.ok?`ok`:e.status===409?`exists`:(D.error(`Failed to ${t}`,e.status),`failed`)}async createMailbox(e){try{let t=new URLSearchParams;t.append(`name`,e);let n=await P(`/mailboxes`,{method:`POST`,headers:{"Content-Type":`application/x-www-form-urlencoded`},body:t.toString()}),r=await this.classify(n,`create mailbox`);return r===`ok`&&B.syncLabels(),r}catch(e){return D.error(`Failed to create mailbox`,e),`failed`}}async renameMailbox(e,t){try{let n=await P(`/mailboxes/${E(e)}/rename`,{method:`PUT`,headers:{"Content-Type":`application/json`},body:JSON.stringify({new_name:t})}),r=await this.classify(n,`rename mailbox`);return r===`ok`&&(B.mailboxRenamed(e,t),B.syncLabels()),r}catch(e){return D.error(`Failed to rename mailbox`,e),`failed`}}deleted(e){B.mailboxDeleted(e),B.sync()}async deleteMailboxIfEmpty(e){try{let t=await P(`/mailboxes/${E(e)}/delete-if-empty`,{method:`POST`});if(t.status===401)return window.dispatchEvent(new CustomEvent(`auth-error`)),`auth`;if(await this.classify(t,`delete empty mailbox`)!==`ok`)return`failed`;let{deleted:n}=await t.json();return n===!1?`kept`:n===!0?(this.deleted(e),`deleted`):`failed`}catch(e){return D.error(`Failed to delete empty mailbox`,e),`failed`}}async deleteMailbox(e){try{let t=await P(`/mailboxes/${E(e)}`,{method:`DELETE`}),n=await this.classify(t,`delete mailbox`);return n===`ok`&&this.deleted(e),n===`ok`}catch(e){return D.error(`Failed to delete mailbox`,e),!1}}async emptyMailbox(e){try{let t=await P(`/mailboxes/${E(e)}/empty`,{method:`POST`},ss);if(t.status===401)return{ok:!1,reason:`auth`};if(t.ok){let e;try{let n=await t.json();typeof n?.discarded==`number`&&(e=n.discarded)}catch{}return B.sync(),{ok:!0,discarded:e}}return D.error(`Failed to empty mailbox`,t.status),{ok:!1,reason:t.status===403?`not_discardable`:`failed`}}catch(e){return D.error(`Failed to empty mailbox`,e),e?.name===`AbortError`?(B.sync({refresh:!0}),{ok:!1,reason:`timeout`}):{ok:!1,reason:`failed`}}}async setSubscribed(e,t){let n=t?`subscribe`:`unsubscribe`;try{let t=await P(`/mailboxes/${E(e)}/${n}`,{method:`PUT`});return t.status===401?(window.dispatchEvent(new CustomEvent(`auth-error`)),{ok:!1,reason:`auth`}):t.ok?(B.syncLabels(),{ok:!0}):(D.error(`Failed to ${n} mailbox`,t.status),{ok:!1,reason:`failed`})}catch(e){return D.error(`Failed to ${n} mailbox`,e),{ok:!1,reason:`failed`}}}async readSharing(e){try{let t=await P(`/mailboxes/${E(e)}/sharing`);if(!t.ok)return D.warn(`Could not read who has access to a folder`,t.status),{ok:!1,reason:await os(t)};let n=await t.json(),r=Array.isArray(n?.entries)?n.entries.filter(e=>typeof e?.identifier==`string`).map(e=>({identifier:e.identifier,rights:typeof e.rights==`string`?e.rights:``,level:is.includes(e.level)?e.level:``})):[];return{ok:!0,rights:typeof n?.rights==`string`?n.rights:``,entries:r}}catch(e){return D.error(`Failed to read who has access to a folder`,e),{ok:!1,reason:`failed`}}}async shareMailbox(e,t,n){return this.changeSharing(e,t,{method:`PUT`,headers:{"Content-Type":`application/json`},body:JSON.stringify({level:n})})}async unshareMailbox(e,t){return this.changeSharing(e,t,{method:`DELETE`})}async changeSharing(e,t,n){try{let r=await P(`/mailboxes/${E(e)}/sharing/${E(t)}`,n);return r.ok?{ok:!0}:(D.warn(`Could not change who has access to a folder`,r.status),{ok:!1,reason:await os(r)})}catch(e){return D.error(`Failed to change who has access to a folder`,e),{ok:!1,reason:`failed`}}}},ls=`application/x-alps-messages`;function us(e){return!!e&&Array.from(e.types??[]).includes(`application/x-alps-messages`)}function ds(e){if(!us(e))return null;let t;try{t=JSON.parse(e.getData(ls))}catch{return null}let n=t;return!n||!Array.isArray(n.keys)||!n.keys.every(e=>typeof e==`string`)?null:{keys:n.keys,selection:n.selection===!0}}function fs(e){return e.altKey||e.ctrlKey}var ps=new TextEncoder;function ms(e){let t=[],n=new Set,r=0;for(let i=e.length-1;i>=0&&t.length<200;i--){let a=e[i];if(typeof a!=`string`||!a||n.has(a))continue;let o=ps.encode(a).length;r+o>16384||(n.add(a),r+=o,t.push(a))}return t.reverse()}function hs(e,t){return ms([...e.filter(e=>e!==t),t])}function gs(e,t){return e.filter(e=>e!==t)}function _s(e,t,n){return e.filter(e=>!He(e,t,n))}function vs(e,t,n,r){return ms(e.map(e=>He(e,t,r)?n+e.slice(t.length):e))}var ys=e=>e?.Name||e?.Mailbox||``;function bs(e,t){if(e.size!==0)for(let n of t||[]){let t=ys(n);e.has(t)&&n.Subscribed!==!0&&e.delete(t)}}function xs(e,t,n){let r=new Set;for(let e of t||[])e?.Subscribed===!0&&r.add(ys(e));return e.filter(e=>n.has(e)||!r.has(e))}var Ss=class extends y{constructor(...e){super(...e),this.scrolled=!1}static{this.styles=[k,r`
    :host {
      display: flex;
      align-items: center;
      height: 57px;
      box-sizing: border-box;
      flex-shrink: 0;
      border-bottom: 1px solid var(--border-color);
      transition: box-shadow 0.2s ease;
      position: relative;
      overflow: visible;
    }

    :host([scrolled]) {
      box-shadow: var(--edge-shadow-color, rgba(95, 95, 95, 0.1)) 0 4px var(--edge-shadow-blur, 4px) -2px;
    }
  `]}render(){return n`<slot></slot>`}};M([c({type:Boolean,reflect:!0})],Ss.prototype,`scrolled`,void 0),Ss=M([l(`alps-toolbar`)],Ss);var Cs,ws=r`
  .dropdown-header {
    padding: 12px 16px 8px;
    font-size: 12px;
    font-weight: 600;
    color: var(--text-muted, #6b7280);
    margin-bottom: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .dropdown-item {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    padding: 8px 16px;
    /* A button takes the browser's font, not the page's, unless told. */
    font-family: inherit;
    font-size: 14px;
    color: var(--text-primary, #111827);
    background: none;
    border: none;
    cursor: pointer;
    text-align: start;
    transition: background-color 0.2s;
    white-space: nowrap;
    position: relative;
  }

  .dropdown-item:focus,
  .dropdown-item:focus-visible {
    z-index: 10;
  }

  .dropdown-item:hover:not(:disabled, [aria-disabled="true"]) {
    background-color: var(--bg-tertiary, #f3f4f6);
  }

  /* Dimmed, as a disabled item is. One marked with aria-disabled keeps its
     place in the keys' order, as the ARIA menu pattern has it. */
  .dropdown-item:disabled,
  .dropdown-item[aria-disabled="true"] {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .dropdown-item:first-of-type {
    border-start-start-radius: var(--raised-radius, 4px);
    border-start-end-radius: var(--raised-radius, 4px);
  }

  .dropdown-item:last-of-type {
    border-end-start-radius: var(--raised-radius, 4px);
    border-end-end-radius: var(--raised-radius, 4px);
  }

  .dropdown-item.active {
    color: var(--text-primary, #111827);
    background-color: var(--bg-tertiary, #f3f4f6);
    font-weight: 600;
  }

  .dropdown-item.active svg {
    color: var(--text-primary, #111827);
  }

  .dropdown-item svg {
    width: 16px;
    height: 16px;
    fill: currentColor;
    color: var(--text-secondary, #4b5563);
    flex-shrink: 0;
  }

  /* An item that opens a submenu ends with a caret, as desktop menus mark
     one; directional, it points the other way in a right-to-left language. */
  .dropdown-item .submenu-caret {
    display: flex;
    flex: none;
    margin-inline-start: auto;
    color: var(--text-muted, #6b7280);
  }

  .dropdown-item .submenu-caret svg {
    width: 12px;
    height: 12px;
    color: inherit;
  }

  .item-text {
    flex: 1;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .dropdown-divider {
    height: 1px;
    background: var(--border-color, #e5e7eb);
    margin: 4px 0;
    border: 0;
    align-self: stretch;
  }
`,Ts=()=>Object.hasOwn(HTMLElement.prototype,`popover`),Es=class extends y{static{Cs=this}constructor(...e){super(...e),this.align=`end`,this.position=`bottom`,this.triggerOn=`click`,this.openState=!1,this._openAtPointerDown=null,this._handleTriggerPointerDown=()=>{this._openAtPointerDown=this.openState},this._shown=!1,this._handleToggle=e=>{e.newState===`closed`&&(this._shown=!1,this.openState&&(this._closedByPopover=!0,this.close()))},this._returnFocus=null,this._closedByPopover=!1,this._handleOutsidePointer=e=>{this.openState&&!e.composedPath().includes(this)&&this.close()},this._syncExpanded=()=>{for(let e of this._triggerElements())`expanded`in e?e.expanded=this.openState:(e instanceof HTMLButtonElement||e.getAttribute(`role`)===`button`)&&e.setAttribute(`aria-expanded`,String(this.openState))},this._handleKeydown=e=>{if(!this.openState||e.defaultPrevented)return;let t=e.composedPath();if(t.find(e=>e instanceof Cs&&e.openState)!==this)return;let n=t.findIndex(e=>e instanceof HTMLDialogElement&&e.open);n!==-1&&n<t.indexOf(this)||this._handleMenuKey(e,t.includes(this._content))},this._handleWindowKeydown=e=>{this.openState&&!e.defaultPrevented&&sn()===this._content&&(e.composedPath().some(e=>e instanceof Cs&&e.openState)||this._handleMenuKey(e,!1))},this._triggerRect=null,this._frame=0,this._closeTimeout=null,this._directionObserver=new MutationObserver(()=>{this.openState&&this._updatePosition()}),this._handleMouseEnter=()=>{this.triggerOn===`hover`&&(this._closeTimeout&&=(clearTimeout(this._closeTimeout),null),this.open())},this._handleMouseLeave=()=>{this.triggerOn===`hover`&&(this._closeTimeout&&clearTimeout(this._closeTimeout),this._closeTimeout=setTimeout(()=>{this.close(),this._closeTimeout=null},300))},this._handleResize=()=>{this.openState&&this._updatePosition()}}static{this.styles=[k,r`
    :host {
      display: inline-block;
      position: relative;
    }

    /* A popover's own box. The user-agent sheet centres a popover in the
       viewport and gives it a frame and a canvas; _updatePosition places it
       beside its trigger in viewport coordinates instead. Without the Popover
       API it is drawn in place, fixed above the page. */
    .popup-content {
      position: fixed;
      inset: auto;
      margin: 0;
      overflow: visible;
      /* What the dialog it was in gave it, and a popover gives it too. */
      color: CanvasText;
      z-index: 40010;
      min-width: var(--popup-min-width, 160px);
      width: var(--popup-width, auto);
      max-width: var(--popup-max-width, 320px);
      background: var(--bg-primary, #ffffff);
      border: var(--raised-border-width, 1px) solid var(--raised-border-color, var(--border-color, #e5e7eb));
      border-radius: var(--raised-radius, 6px);
      box-shadow: var(--raised-shadow, rgba(95, 95, 95, 0.15) 0 4px 12px 0px);
      padding: 4px 0;
      display: none;
      flex-direction: column;
    }

    /* Shown by the popover's own state where there is one, so a light dismiss
       hides it at once rather than when this element next renders. */
    .popup-content:popover-open {
      display: flex;
    }

    @supports not selector(:popover-open) {
      .popup-content.is-open {
        display: flex;
      }
    }

    /* The arrow toward the trigger. A theme whose menus are plain boxes sets
       --raised-arrow: none. */
    .popup-content::before,
    .popup-content::after {
      content: '';
      display: var(--raised-arrow, block);
      position: absolute;
      width: 0;
      height: 0;
      border-style: solid;
      pointer-events: none;
    }

    /* Position classes and arrow offsets have already been resolved to
       physical viewport sides by _updatePosition. Do not mirror them again. */
    .popup-content.position-bottom.align-right::before {
      top: -6px;
      right: var(--arrow-right, 10px);
      border-width: 0 6px 6px 6px;
      border-color: transparent transparent var(--border-color, #e5e7eb) transparent;
    }

    .popup-content.position-bottom.align-right::after {
      top: -5px;
      right: calc(var(--arrow-right, 10px) + 1px);
      border-width: 0 5px 5px 5px;
      border-color: transparent transparent var(--bg-primary, #ffffff) transparent;
    }

    .popup-content.position-bottom.align-left::before {
      top: -6px;
      left: var(--arrow-left, 10px);
      border-width: 0 6px 6px 6px;
      border-color: transparent transparent var(--border-color, #e5e7eb) transparent;
    }

    .popup-content.position-bottom.align-left::after {
      top: -5px;
      left: calc(var(--arrow-left, 10px) + 1px);
      border-width: 0 5px 5px 5px;
      border-color: transparent transparent var(--bg-primary, #ffffff) transparent;
    }

    .popup-content.position-top.align-right::before {
      bottom: -6px;
      right: var(--arrow-right, 10px);
      border-width: 6px 6px 0 6px;
      border-color: var(--border-color, #e5e7eb) transparent transparent transparent;
    }

    .popup-content.position-top.align-right::after {
      bottom: -5px;
      right: calc(var(--arrow-right, 10px) + 1px);
      border-width: 5px 5px 0 5px;
      border-color: var(--bg-primary, #ffffff) transparent transparent transparent;
    }

    .popup-content.position-top.align-left::before {
      bottom: -6px;
      left: var(--arrow-left, 10px);
      border-width: 6px 6px 0 6px;
      border-color: var(--border-color, #e5e7eb) transparent transparent transparent;
    }

    .popup-content.position-top.align-left::after {
      bottom: -5px;
      left: calc(var(--arrow-left, 10px) + 1px);
      border-width: 5px 5px 0 5px;
      border-color: var(--bg-primary, #ffffff) transparent transparent transparent;
    }

    /* Horizontal Left Position Arrow (points right, on the right border of popup) */
    .popup-content.position-left::before {
      right: -6px;
      top: var(--arrow-top, 10px);
      border-width: 6px 0 6px 6px;
      border-color: transparent transparent transparent var(--border-color, #e5e7eb);
    }
    .popup-content.position-left::after {
      right: -5px;
      top: calc(var(--arrow-top, 10px) + 1px);
      border-width: 5px 0 5px 5px;
      border-color: transparent transparent transparent var(--bg-primary, #ffffff);
    }

    /* Horizontal Right Position Arrow (points left, on the left border of popup) */
    .popup-content.position-right::before {
      left: -6px;
      top: var(--arrow-top, 10px);
      border-width: 6px 6px 6px 0;
      border-color: transparent var(--border-color, #e5e7eb) transparent transparent;
    }
    .popup-content.position-right::after {
      left: -5px;
      top: calc(var(--arrow-top, 10px) + 1px);
      border-width: 5px 5px 5px 0;
      border-color: transparent var(--bg-primary, #ffffff) transparent transparent;
    }

  `]}open(){this.openState=!0,this.dispatchEvent(new CustomEvent(`popup-open`,{bubbles:!0,composed:!0}))}close(){this.openState=!1,this.dispatchEvent(new CustomEvent(`popup-close`,{bubbles:!0,composed:!0}))}toggle(e){if(this.triggerOn===`hover`){e.stopPropagation();return}let t=e instanceof MouseEvent&&e.detail>0?this._openAtPointerDown??this.openState:this.openState;this._openAtPointerDown=null,t?this.openState&&this.close():this.open()}get _content(){return this.shadowRoot?.querySelector(`.popup-content`)??null}_holds(e){for(let t=e;t;t=t.parentNode??(t instanceof ShadowRoot?t.host:null))if(t===this)return!0;return!1}_giveFocusBack(){let e=this._returnFocus,t=this._closedByPopover;if(this._returnFocus=null,this._closedByPopover=!1,!e||t||!e.isConnected)return;let n=this._getActiveElement();(!n||n===document.body||this._holds(n))&&e.focus()}_showContent(e){if(this._returnFocus=this.triggerOn===`hover`?this._triggerElements().find(e=>e instanceof HTMLElement)??null:this._getActiveElement(),Ts())try{e.showPopover({source:this.shadowRoot?.querySelector(`.trigger`)??void 0})}catch{return}else document.addEventListener(`pointerdown`,this._handleOutsidePointer,!0);this._shown=!0,this.triggerOn===`click`&&ln(e)}_hideContent(e){if(cn(e),document.removeEventListener(`pointerdown`,this._handleOutsidePointer,!0),this._shown&&(this._shown=!1,e&&Ts()))try{e.hidePopover()}catch{}}_nestedPopups(){return((this.shadowRoot?.querySelector(`slot:not([name])`))?.assignedElements({flatten:!0})??[]).flatMap(e=>[...e instanceof Cs?[e]:[],...Array.from(e.querySelectorAll(`alps-popup`))])}_triggerElements(){return(this.shadowRoot?.querySelector(`slot[name="trigger"]`))?.assignedElements({flatten:!0})??[]}_getActiveElement(){let e=document.activeElement;for(;e?.shadowRoot&&e.shadowRoot.activeElement;)e=e.shadowRoot.activeElement;return e}_getFocusableElements(){let e=this.shadowRoot?.querySelector(`slot:not([name])`);if(!e)return[];let t=e.assignedElements({flatten:!0}),n=[],r=`button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])`;return t.forEach(e=>{if(e instanceof HTMLElement){e.matches(r)&&n.push(e);let t=Array.from(e.querySelectorAll(r));n.push(...t)}}),n}_handleMenuKey(e,t){if(!nn(e)){if(e.key===`Escape`)e.preventDefault(),this.close();else if(e.key===`ArrowDown`||e.key===`ArrowUp`){if(an(this._getActiveElement()))return;e.preventDefault();let t=this._getFocusableElements();if(t.length===0)return;let n=this._getActiveElement(),r=t.findIndex(e=>e===n);r=e.key===`ArrowDown`?r===-1?0:(r+1)%t.length:r===-1?t.length-1:(r-1+t.length)%t.length,t[r].focus()}else if(t&&(e.key===`Enter`||e.key===` `)){let t=this._getActiveElement();if(e.key===` `?on(t):an(t))return;t&&typeof t.click==`function`&&(e.preventDefault(),t.click())}}}updated(e){if(super.updated(e),e.has(`openState`)){let t=this._content;if(t?.classList.toggle(`is-open`,this.openState),this.openState)t&&!this._shown&&this._showContent(t),window.addEventListener(`keydown`,this._handleWindowKeydown,!0),this._updatePosition(),this._followTrigger();else if(e.get(`openState`)===!0){window.removeEventListener(`keydown`,this._handleWindowKeydown,!0),this._stopFollowing();for(let e of this._nestedPopups())e.openState&&e.close();this._hideContent(t),this._giveFocusBack();let e=this.shadowRoot?.querySelector(`slot[name="trigger"]`),n=this._getActiveElement();e?.assignedElements({flatten:!0}).some(e=>e===n||e.matches(`:focus-within`))&&n&&!n.matches(`:focus-visible`)&&n.blur()}this._syncExpanded()}}_followTrigger(){if(this._frame||typeof requestAnimationFrame!=`function`)return;let e=()=>{if(this._frame=0,!this.openState)return;let t=this.shadowRoot?.querySelector(`.trigger`)?.getBoundingClientRect(),n=this._triggerRect;t&&n&&(t.top!==n.top||t.left!==n.left||t.width!==n.width||t.height!==n.height)&&this._updatePosition(),this._frame=requestAnimationFrame(e)};this._frame=requestAnimationFrame(e)}_stopFollowing(){this._frame&&cancelAnimationFrame(this._frame),this._frame=0}_updatePosition(){let e=this.shadowRoot?.querySelector(`.trigger`),t=this.shadowRoot?.querySelector(`.popup-content`);if(!e||!t)return;let n=e.getBoundingClientRect();this._triggerRect=n;let r=t.getBoundingClientRect(),i=getComputedStyle(this).direction===`rtl`,a=this.position===`inline-start`?i?`right`:`left`:this.position===`inline-end`?i?`left`:`right`:this.position,o=this.align===`start`?i?`right`:`left`:this.align===`end`?i?`left`:`right`:this.align,s=a,c=o;if(t.style.top=``,t.style.bottom=``,t.style.left=``,t.style.right=``,t.style.removeProperty(`--arrow-right`),t.style.removeProperty(`--arrow-left`),t.style.removeProperty(`--arrow-top`),t.style.removeProperty(`--arrow-bottom`),a===`left`||a===`right`){a===`right`?n.right+6+r.width>window.innerWidth&&n.left-6-r.width>=0&&(s=`left`):n.left-6-r.width<0&&n.right+6+r.width<=window.innerWidth&&(s=`right`),o===`top`?n.top+r.height>window.innerHeight&&n.bottom-r.height>=0&&(c=`bottom`):n.bottom-r.height<0&&n.top+r.height<=window.innerHeight&&(c=`top`),s===`right`?(t.style.left=`${n.right+6}px`,t.style.right=`auto`):(t.style.right=`${window.innerWidth-n.left+6}px`,t.style.left=`auto`);let e=n.top+n.height/2;if(c===`top`){let i=n.top-4;i+r.height>window.innerHeight&&(i=window.innerHeight-r.height-8),i=Math.max(8,i),t.style.top=`${i}px`,t.style.bottom=`auto`;let a=e-i-6;t.style.setProperty(`--arrow-top`,`${Math.max(10,Math.min(r.height-20,a))}px`)}else{let i=window.innerHeight-n.bottom-4;i+r.height>window.innerHeight&&(i=window.innerHeight-r.height-8),i=Math.max(8,i),t.style.bottom=`${i}px`,t.style.top=`auto`;let a=e-(window.innerHeight-i-r.height)-6;t.style.setProperty(`--arrow-top`,`${Math.max(10,Math.min(r.height-20,a))}px`)}}else if(a===`bottom`?n.bottom+8+r.height>window.innerHeight&&n.top-8-r.height>=0&&(s=`top`):n.top-8-r.height<0&&n.bottom+8+r.height<=window.innerHeight&&(s=`bottom`),o===`right`?n.right-r.width<0&&n.left+r.width<=window.innerWidth&&(c=`left`):n.left+r.width>window.innerWidth&&n.right-r.width>=0&&(c=`right`),s===`bottom`?(t.style.top=`${n.bottom+8}px`,t.style.bottom=`auto`):(t.style.bottom=`${window.innerHeight-n.top+8}px`,t.style.top=`auto`),c===`right`){let e=window.innerWidth-n.right;e+r.width>window.innerWidth&&(e=window.innerWidth-r.width-8),e=Math.max(8,e),t.style.right=`${e}px`,t.style.left=`auto`;let i=n.left+n.width/2,a=window.innerWidth-e-i-6;t.style.setProperty(`--arrow-right`,`${Math.max(10,Math.min(r.width-20,a))}px`)}else{let e=n.left;e+r.width>window.innerWidth&&(e=window.innerWidth-r.width-8),e=Math.max(8,e),t.style.left=`${e}px`,t.style.right=`auto`;let i=n.left+n.width/2-e-6;t.style.setProperty(`--arrow-left`,`${Math.max(10,Math.min(r.width-20,i))}px`)}t.classList.remove(`position-top`,`position-bottom`,`position-left`,`position-right`,`align-left`,`align-right`,`align-top`,`align-bottom`),t.classList.add(`position-${s}`,`align-${c}`)}connectedCallback(){super.connectedCallback(),window.addEventListener(`resize`,this._handleResize,{passive:!0}),this._directionObserver.observe(document.documentElement,{attributes:!0,attributeFilter:[`dir`]}),this.addEventListener(`mouseenter`,this._handleMouseEnter),this.addEventListener(`mouseleave`,this._handleMouseLeave),this.addEventListener(`keydown`,this._handleKeydown)}disconnectedCallback(){super.disconnectedCallback(),window.removeEventListener(`resize`,this._handleResize),window.removeEventListener(`keydown`,this._handleWindowKeydown,!0),this._directionObserver.disconnect(),this.removeEventListener(`mouseenter`,this._handleMouseEnter),this.removeEventListener(`mouseleave`,this._handleMouseLeave),this.removeEventListener(`keydown`,this._handleKeydown),this._stopFollowing(),this._closeTimeout&&=(clearTimeout(this._closeTimeout),null),this._hideContent(this._content),this._returnFocus=null,this.openState=!1}render(){return n`
      <div class="trigger" part="trigger" @click=${this.toggle} @pointerdown=${this._handleTriggerPointerDown}>
        <slot name="trigger" @slotchange=${this._syncExpanded}></slot>
      </div>

      <div class="popup-content align-${this.align} position-${this.position}"
        popover=${this.triggerOn===`hover`?`manual`:`auto`}
        @toggle=${this._handleToggle}>
        <slot></slot>
      </div>
    `}};M([c({type:String})],Es.prototype,`align`,void 0),M([c({type:String})],Es.prototype,`position`,void 0),M([c({type:String,reflect:!0})],Es.prototype,`triggerOn`,void 0),M([c({type:Boolean,reflect:!0,attribute:`open`})],Es.prototype,`openState`,void 0),Es=Cs=M([l(`alps-popup`)],Es);var Ds=g(`sidebar-strip`),Os=class extends _{constructor(...e){super(...e),this.strip=!1}createRenderRoot(){return this}update(e){super.update(e),this.follow(this.strip)}};M([d({context:Ds,subscribe:!0}),c({attribute:!1})],Os.prototype,`strip`,void 0);var ks=class extends Os{follow(e){this.classList.toggle(`collapsed`,e)}};ks=M([l(`alps-sidebar-frame`)],ks);var As=class extends Os{follow(e){this.toggleAttribute(`strip`,e),this.toggleAttribute(`inert`,e)}};As=M([l(`alps-sidebar-content`)],As);var js=class extends y{constructor(...e){super(...e),this.collapsed=!1,this.icon=`plus`,this.text=``,this.disabled=!1,this.title=``}static{this.styles=[k,r`
    :host {
      display: block;
      width: 100%;
    }

    .create-btn {
      width: 100%;
      height: 36px;
      font-size: 14px;
      /* Clipped while the sidebar folds, but not the focus ring (2px out, 2px
         wide) or a theme's shadow, which reach past the button's edge. */
      overflow: clip;
      overflow-clip-margin: 4px;
      --btn-padding: 8px 16px;
      --btn-gap: 8px;
      transition: all 0.2s ease;
    }

    .create-btn::part(button) {
      width: 100%;
      height: 100%;
      border-color: var(--create-btn-border, var(--accent-fill-border, transparent));
    }

    :host([collapsed]) .create-btn {
      --btn-padding: 8px;
      --btn-gap: 0px;
    }

    .create-text {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      transition: max-width 0.2s ease, opacity 0.2s ease, margin 0.2s ease;
      max-width: 150px;
      opacity: 1;
      display: inline-block;
    }

    :host([collapsed]) .create-text {
      transition: max-width 0.15s ease, opacity 0.1s ease, margin 0.15s ease;
      max-width: 0;
      opacity: 0;
      margin-inline-start: 0;
    }
  `]}render(){return n`
      <alps-button 
        variant="primary"
        icon="${this.icon}"
        class="create-btn"
        ?disabled=${this.disabled}
        title="${this.title}"
        @click=${()=>{}}
      >
        <span class="create-text"><slot>${this.text}</slot></span>
      </alps-button>
    `}};M([d({context:Ds,subscribe:!0}),c({type:Boolean,reflect:!0})],js.prototype,`collapsed`,void 0),M([c({type:String})],js.prototype,`icon`,void 0),M([c({type:String})],js.prototype,`text`,void 0),M([c({type:Boolean})],js.prototype,`disabled`,void 0),M([c({type:String})],js.prototype,`title`,void 0),js=M([l(`alps-create-button`)],js);var Ms=r`
  .app-container {
    display: flex;
    flex: 1;
    overflow: hidden;
    position: relative;
  }
  .app-container.collapsed {
    --sidebar-width: 64px;
  }
  alps-sidebar.desktop-sidebar {
    width: var(--sidebar-width, 250px);
    flex-shrink: 0;
    transition: width 0.2s, z-index 0s 0.2s;
    position: relative;
    z-index: 20;
  }
  alps-sidebar.desktop-sidebar[collapsed][peeking] {
    transition: width 0.2s, z-index 0s 0s;
  }
  .app-container.dragging alps-sidebar.desktop-sidebar {
    transition: none;
  }
  .sidebar-wrapper {
    width: var(--sidebar-frame-width, 100%);
    flex: 1;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    background-color: transparent;
  }
  alps-sidebar-content {
    display: block;
    transition: opacity 0.2s ease;
  }
  alps-sidebar-content[strip] {
    opacity: 0.5;
    overflow-y: hidden;
    pointer-events: none;
  }
  .sidebar-header {
    padding: 0 12px;
    gap: 8px;
    background-color: transparent;
    z-index: 10;
    transition: padding 0.2s ease;
  }
  .sidebar-wrapper.collapsed .sidebar-header {
    padding: 0 14px !important;
    justify-content: flex-start;
  }
  .sidebar-scroll-content {
    width: 100%;
    min-width: 0;
  }
  alps-sidebar-content[strip] alps-sidebar-heading {
    display: none;
  }
`;function Ns(e){e?.querySelector(`alps-sidebar`)?.closePeek()}var Ps=class extends y{static{this.styles=[k,r`
    :host {
      display: block;
      position: relative;
      height: 100%;
      z-index: 10;
      transition: z-index 0s 0.2s;
    }

    :host([collapsed][peeking]) {
      z-index: 30 !important;
      transition: z-index 0s 0s;
    }

    :host {
      /* The shadow falls past the sidebar's inline end, and a closed mobile
         sidebar waits beyond its inline start: both mirror in a
         right-to-left interface. */
      --sidebar-edge-offset: 4px;
      --sidebar-closed-offset: -100%;
    }

    :host(:dir(rtl)) {
      --sidebar-edge-offset: -4px;
      --sidebar-closed-offset: 100%;
    }

    .sidebar {
      background-color: var(--chrome-bg, var(--bg-secondary, #f3f4f6));
      display: flex;
      flex-direction: column;
      height: 100%;
      width: 100%;
      position: relative;
      z-index: 10;
      box-sizing: border-box;
      border-inline-end: var(--pane-border-width, 1px) solid var(--border-color, #e5e7eb);
      box-shadow: rgba(95, 95, 95, 0) var(--sidebar-edge-offset) 0 var(--edge-shadow-blur, 4px) -2px;
      transition: width 0.2s, box-shadow 0.2s, z-index 0s 0.2s;
    }

    .sidebar.dragging {
      transition: none !important;
    }

    :host(:not([collapsed])) .sidebar {
      width: var(--sidebar-width-expanded, 250px);
    }

    :host([collapsed]:not([peeking])) .sidebar {
      border-inline-end: none;
      width: var(--sidebar-width, 64px);
      position: absolute;
      top: 0;
      inset-inline-start: 0;
      bottom: 0;
      box-shadow: rgba(95, 95, 95, 0) var(--sidebar-edge-offset) 0 var(--edge-shadow-blur, 4px) -2px;
    }

    :host([collapsed][peeking]) .sidebar {
      width: var(--sidebar-width-expanded, 250px);
      box-shadow: var(--edge-shadow-color, rgba(95, 95, 95, 0.1)) var(--sidebar-edge-offset) 0 var(--edge-shadow-blur, 4px) -2px;
      z-index: 30;
      transition: width 0.2s, box-shadow 0.2s, z-index 0s 0s;
      position: absolute;
      top: 0;
      inset-inline-start: 0;
      bottom: 0;
    }

    .sidebar-content {
      flex: 1;
      display: flex;
      flex-direction: column;
      min-height: 0;
      overflow: hidden;
    }

    /* Clip the frame as the edge animates. Rows lay out once at their
       destination width, so icons stay centered and labels do not reflow. */
    :host(.desktop-sidebar) .sidebar-content {
      --sidebar-frame-width: calc(var(--sidebar-width-expanded) - var(--pane-border-width, 1px));
    }
    :host([collapsed]:not([peeking])) .sidebar-content {
      --sidebar-frame-width: 100%;
    }

    /* Mobile overrides */
    :host(.mobile-sidebar) {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      pointer-events: none;
      z-index: 100;
    }
    
    :host(.mobile-sidebar) .sidebar {
      position: absolute;
      top: 0;
      inset-inline-start: 0;
      bottom: 0;
      width: 280px;
      z-index: 100;
      pointer-events: auto;
      transform: translateX(var(--sidebar-closed-offset));
      transition: transform 0.25s cubic-bezier(0, 0, 0.2, 1);
      box-shadow: var(--edge-shadow-color, rgba(95, 95, 95, 0.1)) var(--sidebar-edge-offset) 0 var(--edge-shadow-blur, 4px) -2px;
    }

    :host(.mobile-sidebar.open) .sidebar {
      transform: translateX(0);
    }

    .mobile-backdrop {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: transparent;
      z-index: 99;
      pointer-events: none;
    }

    :host(.mobile-sidebar.open) .mobile-backdrop {
      pointer-events: auto;
    }

    .sidebar-resizer {
      position: absolute;
      top: 0;
      inset-inline-end: -3px;
      bottom: 0;
      width: 6px;
      cursor: col-resize;
      z-index: 50;
    }
    .sidebar-resizer::after {
      content: '';
      position: absolute;
      background: transparent;
      transition: background 0.2s;
      width: 3px;
      top: 0;
      bottom: 0;
      inset-inline-start: 1px;
    }
    .sidebar-resizer:hover::after, .sidebar-resizer.dragging::after {
      background: var(--accent-color, #005A9E);
    }

    /* Do not show resizer on mobile or when collapsed */
    :host([collapsed]) .sidebar-resizer,
    :host(.mobile-sidebar) .sidebar-resizer {
      display: none;
    }

    .sidebar-footer {
      padding: 0 17px;
      height: 57px;
      box-sizing: border-box;
      flex-shrink: 0;
      border-top: 1px solid var(--border-color, #e5e7eb);
      display: flex;
      align-items: center;
      justify-content: flex-start;
      gap: 8px;
      overflow: hidden;
      background: var(--chrome-bg, var(--bg-secondary, #f9fafb));
    }
    .footer-actions {
      display: flex;
      flex: 1;
      justify-content: flex-start;
    }
    .footer-divider {
      width: 1px;
      height: 20px;
      background: var(--border-color, #e5e7eb);
      margin: 0 4px;
      flex-shrink: 0;
    }

    :host([collapsed]:not([peeking])) .footer-divider,
    :host([collapsed]:not([peeking])) .footer-actions {
      display: none;
    }

    .mobile-return-btn {
      --btn-padding: 8px;
      --btn-gap: 6px;
    }
  `]}constructor(){super(),this.isMobile=!1,this.isOpen=!1,this.collapsed=!1,this.peeking=!1,this.strip=!1,this.width=250,this.hideFooterDivider=!1,this.showMobileBack=!1,this.isDragging=!1,this.openTimer=null,this.closeTimer=null,this.stopResize=null,this.pointerInside=!1,this.focusHeld=!1,this.onPointerEnter=()=>{this.pointerInside=!0,this.closeTimer!==null&&(clearTimeout(this.closeTimer),this.closeTimer=null),this.peeking||!this.collapsed||this.isMobile||this.isDragging||(this.openTimer??=setTimeout(()=>{this.openTimer=null,this.peeking=!0},300))},this.onPointerLeave=()=>{this.pointerInside=!1,this.openTimer!==null&&(clearTimeout(this.openTimer),this.openTimer=null),this.peeking&&!this.focusHeld&&(this.closeTimer??=setTimeout(()=>{this.closeTimer=null,this.peeking=!1},300))},this.onFocusIn=e=>{if(!this.collapsed||this.isMobile)return;let t=e.relatedTarget;if(t instanceof Node&&this.contains(t))return;let n=e.composedPath()[0];n instanceof Element&&n.matches(`:focus-visible`)&&(this.clearPeekTimers(),this.focusHeld=!0,this.peeking=!0)},this.onFocusOut=e=>{if(!this.focusHeld)return;let t=e.relatedTarget;(t instanceof Node?this.contains(t):this.focusPlace()!==`outside`)||(this.focusHeld=!1,this.pointerInside||(this.clearPeekTimers(),this.peeking=!1))},this.onKeyDown=e=>{e.key===`Escape`&&!e.defaultPrevented&&this.peeking&&(e.composedPath().some(e=>e instanceof HTMLDialogElement)||(e.preventDefault(),this.shutPeek(!0)))},this.addEventListener(`mouseenter`,this.onPointerEnter),this.addEventListener(`mouseleave`,this.onPointerLeave),this.addEventListener(`focusin`,this.onFocusIn),this.addEventListener(`focusout`,this.onFocusOut),this.addEventListener(`keydown`,this.onKeyDown)}disconnectedCallback(){super.disconnectedCallback(),this.clearPeekTimers(),this.stopResize?.()}closePeek(){this.shutPeek(this.focusHeld)}shutPeek(e){this.clearPeekTimers(),e&&this.peeking&&this.focusPlace()===`hidden`&&this.renderRoot.querySelector(`.collapse-btn`)?.shadowRoot?.querySelector(`button`)?.focus(),this.focusHeld=!1,this.peeking=!1}willUpdate(e){(e.has(`collapsed`)||e.has(`isMobile`))&&(this.clearPeekTimers(),this.focusHeld=!1,this.peeking=!1),this.strip=this.collapsed&&!this.peeking&&!this.isMobile}focusPlace(){let e=!1;for(let t=rn();t;t=t.parentNode??(t instanceof ShadowRoot?t.host:null)){if(t===this)return e?`hidden`:`kept`;(t instanceof As||t instanceof Element&&t.parentNode===this&&t.slot===`footer-actions`)&&(e=!0)}return`outside`}clearPeekTimers(){this.openTimer!==null&&clearTimeout(this.openTimer),this.closeTimer!==null&&clearTimeout(this.closeTimer),this.openTimer=null,this.closeTimer=null}startResize(e){if(this.isMobile||this.collapsed)return;e.preventDefault(),this.stopResize?.(),this.isDragging=!0,this.dispatchEvent(new CustomEvent(`drag-start`));let t=e.clientX,n=this.width,r=getComputedStyle(this).direction===`rtl`?-1:1,i=e=>{let i=(e.clientX-t)*r,a=n+i;this.dispatchEvent(new CustomEvent(`sidebar-resize`,{detail:{newWidth:a,clientX:e.clientX}}))},a=()=>{this.stopResize=null,this.isDragging=!1,window.removeEventListener(`mousemove`,i),window.removeEventListener(`mouseup`,a),this.dispatchEvent(new CustomEvent(`drag-end`))};this.stopResize=a,window.addEventListener(`mousemove`,i),window.addEventListener(`mouseup`,a)}render(){return n`
      <div class="mobile-backdrop" @click=${()=>this.dispatchEvent(new CustomEvent(`close-sidebar`))}></div>
      <aside class="sidebar ${this.isDragging?`dragging`:``}" part="sidebar" style="--sidebar-width-expanded: ${this.width}px">
        <div class="sidebar-content">
          <slot></slot>
        </div>
        <div class="sidebar-footer">
          ${this.isMobile&&this.showMobileBack?n`
            <alps-button class="mobile-return-btn" variant="text" icon="arrowLeft" @click=${()=>window.location.hash=``}>${this.i18nStore?.t(`messageReader.back`)||`Back`}</alps-button>
          `:this.isMobile?``:n`
            <alps-icon-btn 
              class="collapse-btn"
              icon="sidebar"
              ?active=${!this.collapsed}
              .expanded=${!this.collapsed}
              title=${this.collapsed?this.i18nStore?.t(`folderList.expandSidebar`):this.i18nStore?.t(`folderList.collapseSidebar`)}
              @click=${()=>this.dispatchEvent(new CustomEvent(`toggle-collapse`))}
            ></alps-icon-btn>
          `}
          ${!this.hideFooterDivider&&(!this.isMobile||this.showMobileBack)?n`<div class="footer-divider"></div>`:``}
          <div class="footer-actions">
            <slot name="footer-actions"></slot>
          </div>
        </div>
      </aside>
      <div class="sidebar-resizer ${this.isDragging?`dragging`:``}" @mousedown=${this.startResize}></div>
    `}};M([d({context:O})],Ps.prototype,`i18nStore`,void 0),M([c({type:Boolean})],Ps.prototype,`isMobile`,void 0),M([c({type:Boolean})],Ps.prototype,`isOpen`,void 0),M([c({type:Boolean,reflect:!0})],Ps.prototype,`collapsed`,void 0),M([c({type:Boolean,reflect:!0})],Ps.prototype,`peeking`,void 0),M([u({context:Ds})],Ps.prototype,`strip`,void 0),M([c({type:Number})],Ps.prototype,`width`,void 0),M([c({type:Boolean})],Ps.prototype,`hideFooterDivider`,void 0),M([c({type:Boolean})],Ps.prototype,`showMobileBack`,void 0),M([h()],Ps.prototype,`isDragging`,void 0),Ps=M([l(`alps-sidebar`)],Ps);var Fs=class extends y{constructor(...e){super(...e),this.heading=``}createRenderRoot(){return this}render(){return n`<h3 class="section-heading">${this.heading}</h3>`}};M([c({type:String})],Fs.prototype,`heading`,void 0),Fs=M([l(`alps-sidebar-heading`)],Fs);var Is=r`
  alps-sidebar-heading {
    display: block;
  }
  /* 32px, the text centred, and 8px in, as the rows below pad theirs. */
  .section-heading {
    display: flex;
    align-items: center;
    min-height: 32px;
    margin: 0;
    padding: 0 8px;
    font-family: var(--font-label);
    font-size: 12px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--text-muted, #6b7280);
  }
`,U=class extends y{constructor(...e){super(...e),this.mailbox=``,this.folderName=``,this.entries=[],this.loading=!0,this.listFailed=!1,this.address=``,this.level=`read_only`,this.busy=!1,this.changing=null,this.confirmingRevoke=null,this.error=null}static{this.styles=[k,r`
    .intro {
      margin: 0 0 16px;
      color: var(--text-muted, #6b7280);
      font-size: 13px;
      line-height: 1.5;
    }
    .add {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: flex-end;
    }
    .add .address {
      flex: 1 1 200px;
      min-width: 0;
    }
    .add .level {
      flex: 0 1 190px;
      min-width: 0;
    }
    .field-label {
      display: block;
      margin-bottom: 6px;
      font-size: 13px;
      font-weight: 500;
      color: var(--text-primary, #111827);
    }
    .error {
      margin: 10px 0 0;
      color: var(--error, #ef4444);
      font-size: 13px;
    }
    .access {
      margin-top: 20px;
      padding-top: 14px;
      border-top: 1px solid var(--border-color, #e5e7eb);
    }
    .access h4 {
      margin: 0 0 8px;
      font-size: 12px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--text-muted, #6b7280);
    }
    .access ul {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .share-row {
      display: flex;
      align-items: center;
      gap: 8px;
      min-height: 40px;
    }
    .share-who {
      flex: 1 1 auto;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: 13px;
      color: var(--text-primary, #111827);
    }
    .share-row alps-select {
      flex: 0 1 190px;
      min-width: 0;
    }
    .note {
      color: var(--text-muted, #6b7280);
      font-size: 13px;
      padding: 4px 0;
    }
  `]}t(e,t){return this.i18nStore?.t(e,t)??e}connectedCallback(){super.connectedCallback(),this.load()}firstUpdated(){setTimeout(()=>this.addressInput?.focus(),50)}async load(){let e=await cs.readSharing(this.mailbox);this.loading=!1,e.ok?(this.entries=e.entries,this.listFailed=!1):(this.listFailed=!0,e.reason!==`auth`&&e.reason!==`failed`&&(this.error=this.describe(e.reason)))}levels(){return is.map(e=>({value:e,label:this.levelLabel(e)}))}levelLabel(e){switch(e){case`read_only`:return this.t(`folderShare.levelRead`);case`read_write`:return this.t(`folderShare.levelOrganise`);case`full`:return this.t(`folderShare.levelFull`);default:return this.t(`folderShare.levelCustom`)}}describe(e){switch(e){case`invalid_identifier`:return this.t(`folderShare.errorInvalidAddress`);case`self`:return this.t(`folderShare.errorSelf`);case`unknown_identifier`:return this.t(`folderShare.errorUnknown`);case`not_found`:return this.t(`folderShare.errorGone`);case`forbidden`:return this.t(`folderShare.errorForbidden`);case`refused`:case`invalid_level`:return this.t(`folderShare.errorRefused`);default:return this.t(`folderShare.errorGeneric`)}}close(){this.pending||this.dispatchEvent(new CustomEvent(`close`,{bubbles:!0,composed:!0}))}get pending(){return this.busy||this.changing!==null}async grant(){let e=this.address.trim();if(!e||this.pending)return;if(!/^[^\s@,;<>]+@[^\s@,;<>]+$/.test(e)){this.error=this.t(`folderShare.errorInvalidAddress`);return}let t=this.entries.find(t=>t.identifier.toLowerCase()===e.toLowerCase())?.identifier??e,n=this.level;this.busy=!0,this.error=null;try{let e=await cs.shareMailbox(this.mailbox,t,n);e.ok?this.address=``:e.reason!==`auth`&&(this.error=this.describe(e.reason)),await this.load()}finally{this.busy=!1}}async changeLevel(e,t){if(!(t===e.level||this.pending)){this.changing=e.identifier,this.error=null;try{let n=await cs.shareMailbox(this.mailbox,e.identifier,t);!n.ok&&n.reason!==`auth`&&(this.error=this.describe(n.reason)),await this.load()}finally{this.changing=null}}}async revoke(e){if(!this.pending){this.changing=e.identifier,this.error=null;try{let t=await cs.unshareMailbox(this.mailbox,e.identifier);!t.ok&&t.reason!==`auth`&&(this.error=this.describe(t.reason)),await this.load()}finally{this.changing=null,await this.updateComplete,this.addressInput?.focus()}}}renderEntries(){return this.loading?n`<alps-loader class="note" .text=${this.t(`folderShare.loading`)}></alps-loader>`:this.listFailed?n`<div class="note error" role="alert">${this.t(`folderShare.listFailed`)}</div>`:this.entries.length===0?n`<div class="note">${this.t(`folderShare.noneYet`)}</div>`:n`
      <ul>
        ${this.entries.map(e=>{let t=e.level===``?[{value:``,label:this.levelLabel(``),disabled:!0},...this.levels()]:this.levels();return n`
            <li class="share-row">
              <div class="share-who" title=${e.identifier}><bdi dir="ltr">${e.identifier}</bdi></div>
              <alps-select
                label=${this.t(`folderShare.levelFor`,{who:e.identifier})}
                .value=${a(e.level)}
                .options=${t}
                ?disabled=${this.pending}
                @change=${t=>this.changeLevel(e,t.target.value)}
              ></alps-select>
              <alps-icon-btn
                class="revoke"
                icon="trash"
                title=${this.t(`folderShare.revokeFor`,{who:e.identifier})}
                ?disabled=${this.pending}
                @click=${()=>{this.confirmingRevoke=e}}
              ></alps-icon-btn>
            </li>
          `})}
      </ul>
    `}render(){return n`
      <ui-modal
        .heading=${this.t(`folderShare.title`,{folder:this.folderName||this.mailbox})}
        .dismissible=${!this.pending}
        width="520px"
        @cancel=${()=>this.close()}
      >
        <p class="intro">${this.t(`folderShare.intro`)}</p>
        <div class="add">
          <div class="address">
            <label class="field-label" for="share-address">${this.t(`folderShare.address`)}</label>
            <alps-input
              id="share-address"
              type="email"
              input-dir="ltr"
              autocomplete="email"
              label=${this.t(`folderShare.address`)}
              .value=${this.address}
              @input=${e=>{this.address=e.target.value,this.error=null}}
              @keydown=${e=>{e.key!==`Enter`||nn(e)||(e.preventDefault(),this.grant())}}
            ></alps-input>
          </div>
          <div class="level">
            <label class="field-label" for="share-level">${this.t(`folderShare.level`)}</label>
            <alps-select
              id="share-level"
              label=${this.t(`folderShare.level`)}
              .value=${this.level}
              .options=${this.levels()}
              @change=${e=>{this.level=e.target.value}}
            ></alps-select>
          </div>
          <alps-button
            class="grant"
            variant="primary"
            ?disabled=${this.pending||this.address.trim()===``}
            ?spinning=${this.busy}
            @click=${()=>this.grant()}
          >${this.t(`folderShare.grant`)}</alps-button>
        </div>
        ${this.error?n`<p class="error" role="alert">${this.error}</p>`:o}

        <section class="access" aria-labelledby="access-heading">
          <h4 id="access-heading">${this.t(`folderShare.currentAccess`)}</h4>
          ${this.renderEntries()}
        </section>

        <alps-button slot="actions" variant="normal" ?disabled=${this.pending} @click=${()=>this.close()}>${this.t(`folderShare.done`)}</alps-button>
      </ui-modal>

      ${this.confirmingRevoke?n`
        <ui-confirm
          heading=${this.t(`folderShare.revokeTitle`)}
          message=${this.t(`folderShare.revokeMessage`,{who:this.confirmingRevoke.identifier,folder:this.folderName||this.mailbox})}
          confirmText=${this.t(`folderShare.revoke`)}
          .isDanger=${!0}
          @confirm=${()=>{let e=this.confirmingRevoke;this.confirmingRevoke=null,this.revoke(e)}}
          @cancel=${()=>{this.confirmingRevoke=null}}
        ></ui-confirm>
      `:o}
    `}};M([d({context:O,subscribe:!0}),c({attribute:!1})],U.prototype,`i18nStore`,void 0),M([c({type:String})],U.prototype,`mailbox`,void 0),M([c({type:String})],U.prototype,`folderName`,void 0),M([h()],U.prototype,`entries`,void 0),M([h()],U.prototype,`loading`,void 0),M([h()],U.prototype,`listFailed`,void 0),M([h()],U.prototype,`address`,void 0),M([h()],U.prototype,`level`,void 0),M([h()],U.prototype,`busy`,void 0),M([h()],U.prototype,`changing`,void 0),M([h()],U.prototype,`confirmingRevoke`,void 0),M([h()],U.prototype,`error`,void 0),M([s(`alps-input`)],U.prototype,`addressInput`,void 0),U=M([l(`alps-folder-share-dialog`)],U);var Ls=500,Rs=20480,zs=21981,Bs=new TextEncoder;function Vs(e){return Bs.encode(JSON.stringify(e)).length+5*(e.match(/[<>&]/g)?.length??0)+3*(e.match(/[\u2028\u2029]/g)?.length??0)}function Hs(e,t,n,r){let i=new Set(n),a=e=>r.some(t=>e.startsWith(t)),o=[...new Set(e)].filter(e=>!i.has(e)&&(t.has(e)||a(e)));if(o.push(...n),r.length===0)return o;let s=o.filter(e=>t.has(e)),c=s.length,l=s.reduce((e,t)=>e+Bs.encode(t).length,0),u=s.reduce((e,t)=>e+Vs(t)+1,1);return o.filter(e=>{if(t.has(e))return!0;let n=Bs.encode(e).length,r=Vs(e)+1;return c>=Ls||l+n>Rs||u+r>zs?!1:(c++,l+=n,u+=r,!0)})}var W=class extends y{constructor(...e){super(...e),this.mailboxes=[],this.currentMailbox=``,this.expandedFolders=new Set,this.layoutMode=`vertical`,this.syncing=!1,this.unlistedNamespaces=[],this.strip=!1,this.isScrolled=!1,this.scrolledTo=0,this.showCreatePrompt=!1,this.promptBusy=!1,this.showRenamePrompt=!1,this.mailboxToRename=``,this.checkingEmpty=!1,this.showDeleteConfirm=!1,this.showMoveToTrashConfirm=!1,this.mailboxToDelete=``,this.parentForNewFolder=``,this.folderToShare=null,this.activeKebabMenu=null,this.dropTarget=null,this.dropCopy=!1,this.stopDropWatch=null,this.showUnsubscribed=!1,this.unconfirmedUnsubscribes=new Set,this.primaryFullNames=new Set,this._handleStoreChange=()=>{this.requestUpdate()},this.handleScroll=e=>{if(this.strip)return;let t=e.target;this.scrolledTo=t.scrollTop,this.isScrolled=t.scrollTop>0}}willUpdate(e){super.willUpdate(e)}updated(e){if(super.updated(e),this.settleUnsubscribed(),e.has(`strip`)&&!this.strip&&this.scrolledTo>0){let e=this.renderRoot.querySelector(`alps-sidebar-content`);e&&e.updateComplete.then(()=>{this.strip||(e.scrollTop=this.scrolledTo)})}}get unsubscribedHere(){return this.settingsStore?.getState()?.unsubscribedFolders??[]}saveUnsubscribedHere(e){let t=this.unsubscribedHere;e.length===t.length&&e.every((e,n)=>e===t[n])||this.settingsStore?.updateSettings({unsubscribedFolders:e})}settleUnsubscribed(){this.settingsStore?.recordRead&&this.mailboxes.length!==0&&(this.unsubscribedHere.length!==0||this.unconfirmedUnsubscribes.size!==0)&&(bs(this.unconfirmedUnsubscribes,this.mailboxes),this.saveUnsubscribedHere(xs(this.unsubscribedHere,this.mailboxes,this.unconfirmedUnsubscribes)))}subscriptionChanged(e,t){t?(this.unconfirmedUnsubscribes.delete(e),this.saveUnsubscribedHere(gs(this.unsubscribedHere,e))):(this.unconfirmedUnsubscribes.add(e),this.saveUnsubscribedHere(hs(this.unsubscribedHere,e)))}renamedHere(e,t,n){for(let r of[...this.unconfirmedUnsubscribes])He(r,e,n)&&(this.unconfirmedUnsubscribes.delete(r),this.unconfirmedUnsubscribes.add(t+r.slice(e.length)));this.saveUnsubscribedHere(vs(this.unsubscribedHere,e,t,n))}goneHere(e,t){for(let n of[...this.unconfirmedUnsubscribes])He(n,e,t)&&this.unconfirmedUnsubscribes.delete(n);this.saveUnsubscribedHere(_s(this.unsubscribedHere,e,t))}connectedCallback(){super.connectedCallback(),this.updateComplete.then(()=>{if(!this.isConnected)return;this.i18nStore&&this.i18nStore.addEventListener(`change`,this._handleStoreChange),this.settingsStore&&this.settingsStore.addEventListener(`change`,this._handleStoreChange);let e=this.renderRoot.querySelector(`.sidebar-content`);e&&this.scrolledTo>0&&(e.scrollTop=this.scrolledTo)})}disconnectedCallback(){super.disconnectedCallback(),this.i18nStore?.removeEventListener(`change`,this._handleStoreChange),this.settingsStore?.removeEventListener(`change`,this._handleStoreChange),this.clearDropTarget()}static{this.styles=[k,ws,Ms,Is,r`
    :host {
      display: flex;
      flex-direction: column;
      flex: 1;
      width: 100%;
      min-height: 0;
      box-sizing: border-box;
    }

    .sidebar-wrapper {
      background-color: var(--chrome-bg, var(--bg-secondary));
    }

    .sidebar-header {
      background-color: var(--chrome-bg, var(--bg-secondary));
    }

    .sidebar-content {
      flex: 1;
      overflow-y: auto;
      overflow-x: hidden;
      padding: 12px 8px;
    }

    .folder-strip .folder-item {
      justify-content: flex-start;
      padding-inline: 15px;
    }
    .folder-strip .unread::after {
      content: '';
      position: absolute;
      inset-block-start: 5px;
      inset-inline-start: 35px;
      inline-size: 6px;
      block-size: 6px;
      border-radius: var(--round-radius, 50%);
      background: var(--accent-color);
    }
    @media (forced-colors: active) {
      .folder-strip .unread::after {
        background-color: CanvasText;
      }
      .folder-strip .folder-item.active {
        forced-color-adjust: none;
        background: Highlight;
        color: HighlightText;
      }
      .folder-strip .folder-item.active .icon {
        color: HighlightText;
      }
    }

    .folder-item {
      display: flex;
      align-items: center;
      position: relative;
      height: 36px;
      padding: 0 4px;
      box-sizing: border-box;
      border-radius: var(--radius-md, 6px);
      cursor: pointer;
      color: var(--text-color);
      margin-bottom: 2px;
      user-select: none;
      gap: 4px;
    }

    /* The fade belongs to the hover only. On the base rule it also eased the
       row that lost .active down over 150ms while the new one came up, so a
       folder switch showed two rows lit at once, the old one reading as still
       selected. A transition is taken from the state being entered, so the
       base and .active have none, and only entering :hover animates. */
    @media (hover: hover) {
      .folder-item:hover {
        background: var(--hover-color);
        transition: background 0.15s;
      }

      .folder-item.active:hover {
        transition: none;
      }
    }

    .folder-item.active {
      background: var(--bg-selected);
      color: var(--accent-hover);
      font-weight: 600;
    }

    /* The folder a drop would file into. Dashed for a move, and in another
       colour for a copy, so the modifier can be seen to have been taken. */
    .folder-item.drop-target {
      background: var(--hover-color);
      outline: 2px dashed var(--accent-color);
      outline-offset: -2px;
    }

    .folder-item.drop-target.drop-copy {
      outline-color: var(--success);
    }

    /* The More row: a button, so the keyboard reaches it, drawn as a row. */
    button.more-row {
      width: 100%;
      border: none;
      background: none;
      font: inherit;
      color: var(--text-muted);
      text-align: start;
    }

    .more-caret {
      display: flex;
      padding: 2px;
    }

    .folder-item .icon {
      color: var(--text-muted);
    }
    
    .folder-name {
      flex: 1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    
    .folder-badge {
      background: rgba(0,0,0,0.08);
      padding: 2px 8px;
      border-radius: var(--pill-radius, 12px);
      corner-shape: var(--pill-corner-shape, round);
      font-size: 11px;
      font-weight: 600;
    }
    
    .folder-item.active .folder-badge {
      background: rgba(255,255,255,0.2);
    }

    .folder-children {
      margin-inline-start: 12px;
    }

    .folder-actions {
      display: none;
      align-items: center;
      padding-inline-start: 8px;
      margin-inline-start: auto;      
    }

    .folder-item.active .folder-actions {
      display: none; /* Only show on hover for desktop */
    }

    @media (hover: hover) {
      .folder-item:hover .folder-actions {
        display: flex;
      }
      .folder-item.has-actions:hover .folder-badge {
        display: none;
      }
    }

    .folder-actions:focus-within,
    .folder-actions.popup-open {
      display: flex;
    }

    /* The lock-up guard, keyed on the menu's own state. A click-triggered
       alps-popup opens with dialog.showModal(), which makes the whole document
       inert until it closes. If the container of that still-open dialog is then
       display: none, the user gets an INVISIBLE modal: nothing on screen, every
       click dead, only Escape gets out. Two routes reached it:

       1. Specificity. .folder-item.active .folder-actions is (0,3,0) and
          .folder-actions.popup-open is (0,2,0), so on the SELECTED folder the
          open rule lost. Hover held the container open until the modal opened,
          but hover does not reach a modal dialog's ancestors.
       2. A desynced marker. .popup-open mirrors activeKebabMenu, and the nested
          Order submenu's popup-close bubbled (composed) to the outer kebab's
          handler and cleared it while the outer menu was still open.

       :has() reads the popup's reflected open attribute, which cannot desync,
       and (0,3,1) outranks every display: none above. */
    .folder-item .folder-actions:has(alps-popup[open]) {
      display: flex;
    }

    .folder-actions:focus-within ~ .folder-badge,
    .folder-actions.popup-open ~ .folder-badge {
      display: none;
    }

    /* The menu is shown while the keyboard is in its row, so that Tab
       reaches it from the folder's name: a button inside display: none is no
       Tab stop, and so it could never take the focus that shows it. Not
       while a click has put the focus on the name, or on the expander, whose
       button a click focuses too: a click leaves the row as it was. Keyed on
       :focus-within, which holds while the focus moves from the name to the
       menu; keyed on the name's :focus-visible alone, the menu was hidden
       again before Tab reached it. */
    /* Kept in the row, so that every folder name starts at its depth. */
    .folder-toggle-btn.leaf {
      visibility: hidden;
    }

    .folder-item:focus-within:not(:has(.folder-name:focus:not(:focus-visible), .folder-toggle-btn:focus)) .folder-actions {
      display: flex;
    }

    .folder-item.has-actions:focus-within:not(:has(.folder-name:focus:not(:focus-visible), .folder-toggle-btn:focus)) .folder-badge {
      display: none;
    }

    @media (max-width: 768px) {
      .folder-item.active .folder-actions {
        display: flex;
        position: static;
        transform: none;
        background: transparent;
      }
      .folder-item.active .folder-badge {
        display: block; /* keep badge visible alongside actions on mobile */
      }
    }

    .folder-separator {
      height: 1px;
      background: var(--border-color);
      margin: 8px 12px;
    }

    .icon-btn {
      background: transparent;
      border: none;
      color: var(--text-muted);
      cursor: pointer;
      padding: 4px;
      display: flex;
      align-items: center;
      border-radius: var(--radius-sm, 4px);
    }
    
    .icon-btn:hover {
      background: var(--hover-color);
      color: var(--text-color);
    }

    .icon {
      width: 18px;
      height: 18px;
      fill: currentColor;
    }

    .folder-icon {
      margin-inline-end: 10px;
      font-size: 16px;
      display: flex;
      align-items: center;
    }

    /* Submenu trigger styling inside popup trigger slot */
    .dropdown-item.submenu-trigger {
      display: flex;
      align-items: center;
      justify-content: space-between;
      width: 100%;
      padding: 8px 16px;
      box-sizing: border-box;
    }
    .dropdown-item.submenu-trigger .trigger-label {
      display: flex;
      align-items: center;
      gap: 8px;
      flex: 1;
    }
  `]}toggleFolder(e,t){e&&e.stopPropagation(),this.dispatchEvent(new CustomEvent(`toggle-folder`,{detail:{folderName:t}}))}selectMailbox(e){this.dispatchEvent(new CustomEvent(`select-mailbox`,{detail:{name:e}}))}triggerCreateFolder(){this.parentForNewFolder=``,this.showCreatePrompt=!0}async handleCreateSubmit(e){let t=e.detail.name;this.promptBusy=!0;try{if(t){if(this.parentForNewFolder){let e=this.mailboxes.find(e=>(e.Name||e.Mailbox)===this.parentForNewFolder),n=Ve(e)||`.`;t=`${this.parentForNewFolder}${n}${t}`,this.dispatchEvent(new CustomEvent(`expand-folder`,{detail:{folderName:this.parentForNewFolder}}))}let e=await cs.createMailbox(t);e===`ok`?this.saveUnsubscribedHere(gs(this.unsubscribedHere,t)):e===`exists`?this.toast(this.i18nStore?.t(`toast.folderExists`),`A folder with that name already exists`,{type:`error`}):e===`failed`&&this.toast(this.i18nStore?.t(`toast.folderCreateFailed`),`Could not create the folder`,{type:`error`})}}finally{this.promptBusy=!1,this.showCreatePrompt=!1,this.parentForNewFolder=``}}toast(e,t,n={}){this.dispatchEvent(new CustomEvent(`toast`,{detail:{message:e||t,duration:4e3,...n},bubbles:!0,composed:!0}))}async handleRenameSubmit(e){let t=e.detail.name;if(t&&this.mailboxToRename){let e=this.mailboxToRename,n=Ve(this.mailboxes.find(t=>(t.Name||t.Mailbox)===e));this.showRenamePrompt=!1,this.mailboxToRename=``;let r=await cs.renameMailbox(e,t);r===`exists`?this.toast(this.i18nStore?.t(`toast.folderExists`),`A folder with that name already exists`,{type:`error`}):r===`failed`?this.toast(this.i18nStore?.t(`toast.folderRenameFailed`),`Could not rename the folder`,{type:`error`}):(this.renamedHere(e,t,n),He(this.currentMailbox,e)&&this.selectMailbox(t+this.currentMailbox.slice(e.length)),this.dispatchEvent(new CustomEvent(`toast`,{detail:{message:this.i18nStore?.t(`toast.folderRenamed`),actionLabel:this.i18nStore?.t(`toast.undo`),actionFn:async()=>{await cs.renameMailbox(t,e)===`ok`?(this.renamedHere(t,e,n),He(this.currentMailbox,t)&&this.selectMailbox(e+this.currentMailbox.slice(t.length))):this.toast(this.i18nStore?.t(`toast.folderUndoFailed`),`Could not undo that`,{type:`error`})},duration:5e3},bubbles:!0,composed:!0})))}else this.showRenamePrompt=!1,this.mailboxToRename=``}folderDeleted(e,t){this.goneHere(e,t),He(this.currentMailbox,e,t)&&this.selectMailbox(T),this.toast(this.i18nStore?.t(`toast.folderPermanentlyDeleted`),`Folder permanently deleted`,{duration:3e3})}async deleteIfEmpty(e,t){if(this.checkingEmpty)return;this.checkingEmpty=!0;let n;try{n=await cs.deleteMailboxIfEmpty(e)}finally{this.checkingEmpty=!1}n===`kept`?(this.mailboxToDelete=e,this.showMoveToTrashConfirm=!0):n===`deleted`?this.folderDeleted(e,t):n===`failed`&&this.toast(this.i18nStore?.t(`toast.folderDeleteFailed`),`Could not delete the folder`,{type:`error`})}async handleDeleteConfirm(){let e=this.mailboxToDelete;if(this.showDeleteConfirm=!1,this.mailboxToDelete=``,!e)return;let t=Ve(this.mailboxes.find(t=>(t.Name||t.Mailbox)===e));await cs.deleteMailbox(e)?this.folderDeleted(e,t):this.toast(this.i18nStore?.t(`toast.folderDeleteFailed`),`Could not delete the folder`,{type:`error`})}async handleMoveToTrashConfirm(){if(this.mailboxToDelete){let e=this.mailboxes.find(e=>(e.Name||e.Mailbox)===this.mailboxToDelete),t=lt(this.mailboxToDelete,Ve(e,`.`)),n=t[t.length-1],r=Ve(e,`.`)||`.`,i=Fe(`trash`,this.mailboxes,`Trash`),a=`${i}${r}${n}`,o=1;for(;this.mailboxes.some(e=>(e.Name||e.Mailbox)===a);)a=`${i}${r}${n} (${o})`,o++;let s=a;if(await cs.renameMailbox(this.mailboxToDelete,s)!==`ok`)this.toast(this.i18nStore?.t(`toast.folderRenameFailed`),`Could not rename the folder`,{type:`error`});else{this.goneHere(this.mailboxToDelete,r),He(this.currentMailbox,this.mailboxToDelete,r)&&this.selectMailbox(T);let e=this.mailboxToDelete;this.dispatchEvent(new CustomEvent(`toast`,{detail:{message:this.i18nStore?.t(`toast.folderMovedToTrash`),actionLabel:this.i18nStore?.t(`toast.undo`),actionFn:async()=>{await cs.renameMailbox(s,e)!==`ok`&&this.toast(this.i18nStore?.t(`toast.folderUndoFailed`),`Could not undo that`,{type:`error`})},duration:5e3},bubbles:!0,composed:!0}))}}this.showMoveToTrashConfirm=!1,this.mailboxToDelete=``}moveFolder(e,t){console.log(`[moveFolder] Start:`,{folderName:e,direction:t});let n=this.mailboxes.find(t=>(t.Name||t.Mailbox)===e),r=Ve(n,`.`),i=lt(e,r),a=i.slice(0,-1).join(r),o=je(n)!==null,s=this.mailboxes.filter(e=>je(e)!==null===o).map(e=>e.Name||e.Mailbox||``).filter(e=>{if(this.primaryFullNames.has(e))return!1;let t=lt(e,r);return t.slice(0,-1).join(r)===a&&t.length===i.length});console.log(`[moveFolder] Sibling custom folders found:`,s);let c=[...this.settingsStore?.getState()?.customMailboxOrder||[]];s.sort((e,t)=>{let n=c.indexOf(e),r=c.indexOf(t);return n!==-1&&r!==-1?n-r:n===-1?r===-1?e.localeCompare(t):1:-1}),console.log(`[moveFolder] Sorted siblings:`,s);let l=s.indexOf(e);if(l===-1){console.error(`[moveFolder] Folder not found in siblings!`);return}let u=l;switch(t){case`top`:u=0;break;case`up`:u=Math.max(0,l-1);break;case`down`:u=Math.min(s.length-1,l+1);break;case`bottom`:u=s.length-1}if(console.log(`[moveFolder] Shifting indexes:`,{currentIndex:l,newIndex:u}),u===l){console.log(`[moveFolder] No index change needed.`);return}s.splice(l,1),s.splice(u,0,e),console.log(`[moveFolder] New siblings order:`,s);let d=Hs(c,new Set(this.mailboxes.map(e=>e.Name||e.Mailbox||``)),s,this.unlistedNamespaces);console.log(`[moveFolder] Final updated customMailboxOrder settings state:`,d),this.settingsStore?.updateSettings({customMailboxOrder:d})}takesDrop(e,t){return!this.strip&&us(e.dataTransfer)&&Re(t,this.mailboxes,this.currentMailbox)}handleDragOver(e,t,n){if(!this.takesDrop(e,n)){this.dropTarget===t&&this.clearDropTarget();return}e.preventDefault();let r=fs(e);e.dataTransfer.dropEffect=r?`copy`:`move`,this.dropTarget!==t&&(this.dropTarget=t),this.dropCopy!==r&&(this.dropCopy=r),this.watchDragEnd()}handleDragLeave(e,t){let n=e.currentTarget,r=e.relatedTarget;n&&r&&n.contains(r)||this.dropTarget===t&&this.clearDropTarget()}handleDrop(e,t,n){if(!this.takesDrop(e,n))return;e.preventDefault();let r=fs(e),i=ds(e.dataTransfer);this.clearDropTarget(),i&&i.keys.length!==0&&this.dispatchEvent(new CustomEvent(`drop-messages`,{detail:{folder:t,copy:r,keys:i.keys,selection:i.selection},bubbles:!0,composed:!0}))}watchDragEnd(){if(this.stopDropWatch)return;let e=()=>this.clearDropTarget(),t=t=>{t.key===`Escape`&&e()};window.addEventListener(`dragend`,e,!0),window.addEventListener(`drop`,e,!0),window.addEventListener(`keydown`,t,!0),this.stopDropWatch=()=>{window.removeEventListener(`dragend`,e,!0),window.removeEventListener(`drop`,e,!0),window.removeEventListener(`keydown`,t,!0)}}clearDropTarget(){this.stopDropWatch?.(),this.stopDropWatch=null,this.dropTarget=null,this.dropCopy=!1}render(){let e=[{role:`inbox`,names:[T],display:{icon:`tray`,label:this.i18nStore?.t(`folderList.inbox`)}},{role:`drafts`,names:[Me],display:{icon:`fileText`,label:this.i18nStore?.t(`folderList.drafts`)}},{role:`sent`,names:[tt],display:{icon:`paperPlaneTilt`,label:this.i18nStore?.t(`folderList.sent`)}},{role:`archive`,names:[st,We],display:{icon:`archiveBox`,label:this.i18nStore?.t(`folderList.archive`)}},{role:`junk`,names:[Be,Ae],display:{icon:`warningDiamond`,label:this.i18nStore?.t(`folderList.junk`)}},{role:`trash`,names:[et],display:{icon:`trash`,label:this.i18nStore?.t(`folderList.trash`)}}],t={[T]:{icon:`tray`,label:this.i18nStore?.t(`folderList.inbox`)},[Me]:{icon:`fileText`,label:this.i18nStore?.t(`folderList.drafts`)},[tt]:{icon:`paperPlaneTilt`,label:this.i18nStore?.t(`folderList.sent`)},[st]:{icon:`archiveBox`,label:this.i18nStore?.t(`folderList.archive`)},[We]:{icon:`archiveBox`,label:this.i18nStore?.t(`folderList.archive`)},[Ae]:{icon:`warningDiamond`,label:this.i18nStore?.t(`folderList.spam`)},[Be]:{icon:`warningDiamond`,label:this.i18nStore?.t(`folderList.junk`)},[et]:{icon:`trash`,label:this.i18nStore?.t(`folderList.trash`)}},r=()=>Object.create(null),i=(e,t)=>{let n=r();return e.forEach(e=>{let i=e.Name||e.Mailbox||``,a=Ve(e,`.`),o=t?qe(e):i;if(o===``)return;let s=lt(o,a),c=n,l=t?i.slice(0,i.length-o.length):``;for(let n=0;n<s.length;n++){let i=s[n];l=n===0?l+i:l+a+i;let o=t?l:i;c[o]||(c[o]={name:i,fullName:l,children:r()}),n===s.length-1&&(c[o].mb=e),c=c[o].children}}),n},a=i(this.mailboxes.filter(e=>je(e)===null),!1),s=i(this.mailboxes.filter(e=>je(e)!==null),!0),c=ze(this.mailboxes),l=new Map;e.forEach((e,t)=>{let n=it(e.role,this.mailboxes);n!==null&&l.set(n,t)});let u=()=>{let t=[],r=!1,i=!1;for(let a of this.mailboxes){let o=a.Name||a.Mailbox,s=l.get(o);if(s===void 0){if(!qe(a)||a.Attrs?.some(e=>/^\\(noselect|nonexistent)$/i.test(e)))continue;r=!0,o===this.currentMailbox&&(i=!0);continue}let{role:c,display:u}=e[s];t[s]=n`
          <div class="folder-item ${o===this.currentMailbox?`active`:``} ${c===`inbox`&&a.Unseen>0?`unread`:``}"
            data-role=${c}>${N(u.icon)}</div>
        `}let a=t.filter(Boolean);return n`
        <div class="folder-strip" aria-hidden="true">
          ${a}
          ${r?n`
            ${a.length?n`<div class="folder-separator"></div>`:o}
            <div class="folder-item ${i?`active`:``}" data-role="custom">${N(`folder`)}</div>
          `:o}
        </div>
      `},d=new Map,f=[];Object.values(a).forEach(e=>{let t=e.mb?l.get(e.fullName):void 0;t===void 0?f.push(e):d.set(t,e)});let p=(n,r)=>e[r].names.includes(n.name)&&t[n.name]||e[r].display,m=[];for(let t=0;t<e.length;t++){let e=d.get(t);e&&(e.primary=p(e,t),m.push(e))}this.primaryFullNames=new Set(m.map(e=>e.fullName));let h=new Map([...l].filter(([,e])=>!d.has(e))),g=this.settingsStore?.getState()?.customMailboxOrder||[],_=(e,t)=>{let n=g.indexOf(e.fullName),r=g.indexOf(t.fullName);return n!==-1&&r!==-1?n-r:n===-1?r===-1?e.name.localeCompare(t.name):1:-1};f.sort(_);let v=Object.values(s).sort(_),y=new Set(this.unsubscribedHere),b=e=>Ke(e.mb,c)!==null||Object.values(e.children).some(b),x=Ne(this.mailboxes)?f.filter(e=>!!e.mb&&e.mb.Subscribed!==!0&&y.has(e.fullName)&&!b(e)):[],ee=f.filter(e=>!x.includes(e)),te=x.some(e=>He(this.currentMailbox,e.fullName,Ve(e.mb))),S=this.showUnsubscribed||te,ne=(e,t=0,r=!1)=>e.map(e=>{let i=Object.keys(e.children).length>0,a=this.expandedFolders.has(e.fullName),s=this.currentMailbox===e.fullName,c=t=>r?!!e.mb&&Ge(e.mb,t):Ge(e.mb,t),l=!!e.mb?.Shareable,u=t>0||!e.primary,d=u||l,f=c(`k`),m=c(`x`),g=!1,y=!1;if(u){let t=Ve(e.mb,`.`),n=lt(e.fullName,t),i=n.slice(0,-1).join(t),a=this.mailboxes.filter(e=>je(e)!==null===r).map(e=>e.Name||e.Mailbox||``).filter(e=>{if(this.primaryFullNames.has(e))return!1;let r=lt(e,t);return r.slice(0,-1).join(t)===i&&r.length===n.length}),o=this.settingsStore?.getState()?.customMailboxOrder||[];a.sort((e,t)=>{let n=o.indexOf(e),r=o.indexOf(t);return n!==-1&&r!==-1?n-r:n===-1?r===-1?e.localeCompare(t):1:-1});let s=a.indexOf(e.fullName);g=s<=0,y=s===-1||s===a.length-1}let b=h.get(e.fullName),x=e.primary??(b===void 0?void 0:p(e,b)),ee=N(r?`folderUser`:`folder`),te=e.name;r&&t===0&&v.some(t=>t!==e&&t.name===e.name)&&(te=e.fullName),x&&(ee=N(x.icon),te=x.label);let S=e.mb?.Unseen||0,C=(e.mb?.Attrs||[]).some(e=>typeof e==`string`&&e.toLowerCase()===`\\noselect`),re=this.dropTarget===e.fullName,ie=t=>{C?i&&this.toggleFolder(t,e.fullName):this.selectMailbox(e.fullName)},ae=!C||i;return n`
          <div 
            class="folder-item ${s?`active`:``} ${C?`no-select`:``} ${d?`has-actions`:``} ${re?`drop-target`:``} ${re&&this.dropCopy?`drop-copy`:``}"
            title=${te}
            @click=${ie}
            @dragenter=${t=>this.handleDragOver(t,e.fullName,e.mb)}
            @dragover=${t=>this.handleDragOver(t,e.fullName,e.mb)}
            @dragleave=${t=>this.handleDragLeave(t,e.fullName)}
            @drop=${t=>this.handleDrop(t,e.fullName,e.mb)}
          >
            <alps-icon-btn 
              class="folder-toggle-btn ${i?``:`leaf`}"
              title=${this.i18nStore?.t(a?`general.collapse`:`general.expand`)}
              icon=${a?`caretDown`:`caretRight`}
              @click=${t=>{t.stopPropagation(),i&&this.toggleFolder(t,e.fullName)}}
            ></alps-icon-btn>
            
            <div class="folder-icon">${ee}</div>
            <div class="folder-name"
              role=${ae?`button`:o}
              tabindex=${ae?`0`:o}
              aria-current=${s?`true`:o}
              aria-expanded=${C&&i?String(a):o}
              @keydown=${ae?e=>{(e.key===`Enter`||e.key===` `)&&(e.preventDefault(),e.key===` `&&e.repeat||ie(e))}:o}
            ><bdi>${te}</bdi></div>
            
            ${d?n`
              <div class="folder-actions ${this.activeKebabMenu===e.fullName?`popup-open`:``}" @click=${e=>e.stopPropagation()}>
                <alps-popup 
                  align="end" 
                  position="bottom"
                  @popup-open=${()=>{this.activeKebabMenu=e.fullName}}
                  @popup-close=${()=>{this.activeKebabMenu===e.fullName&&(this.activeKebabMenu=null)}}
                >
                  <alps-icon-btn slot="trigger" class="kebab-btn" icon="dotsThreeCircleVertical" title=${this.i18nStore?.t(`general.moreOptions`)}></alps-icon-btn>
                  ${u?n`
                  ${f?n`
                  <button class="dropdown-item" @click=${t=>{let n=t.target.closest(`alps-popup`);n&&n.close(),this.parentForNewFolder=e.fullName,this.showCreatePrompt=!0}}>
                    ${N(`folderPlus`)} <span class="item-text">${this.i18nStore?.t(`folderList.createSubfolder`)}</span>
                  </button>
                  `:``}
                  ${m?n`
                  <button class="dropdown-item" @click=${t=>{let n=t.target.closest(`alps-popup`);n&&n.close(),this.mailboxToRename=e.fullName,this.showRenamePrompt=!0}}>
                    ${N(`pen`)} <span class="item-text">${this.i18nStore?.t(`folderList.rename`)}</span>
                  </button>
                  `:``}
                  <button class="dropdown-item" @click=${t=>{let n=t.target.closest(`alps-popup`);n&&n.close();let r=!e.mb?.Subscribed;cs.setSubscribed(e.fullName,r).then(t=>{t.ok&&this.subscriptionChanged(e.fullName,r),t.ok||t.reason===`auth`||(r?this.toast(this.i18nStore?.t(`toast.subscribeFailed`),`Could not subscribe`,{type:`error`}):this.toast(this.i18nStore?.t(`toast.unsubscribeFailed`),`Could not unsubscribe`,{type:`error`}))})}}>
                    ${N(e.mb?.Subscribed?`eyeSlash`:`eye`)} <span class="item-text">${e.mb?.Subscribed?this.i18nStore?.t(`folderList.unsubscribe`):this.i18nStore?.t(`folderList.subscribe`)}</span>
                  </button>
                  <div class="dropdown-divider"></div>
                  
                  <!-- Natively nested Order submenu via extended alps-popup -->
                  <!--
                    Open and close are stopped as well as the click: they are
                    dispatched {bubbles, composed}, so this submenu's popup-close
                    reached the OUTER kebab's @popup-close and cleared
                    activeKebabMenu while the outer menu was still open.
                  -->
                  <alps-popup
                    position="inline-end"
                    align="top"
                    triggerOn="hover"
                    @click=${e=>e.stopPropagation()}
                    @popup-open=${e=>e.stopPropagation()}
                    @popup-close=${e=>e.stopPropagation()}
                  >
                    <button slot="trigger" class="dropdown-item submenu-trigger">
                      <div class="trigger-label">
                        ${N(`sortAscending`)} <span class="item-text">${this.i18nStore?.t(`folderList.order`)}</span>
                      </div>
                      <span class="submenu-caret">${N(`caretRight`)}</span>
                    </button>
                    
                    <button class="dropdown-item" ?disabled=${g} @click=${t=>{let n=t.target.closest(`alps-popup`);n&&n.close();let r=t.target.closest(`.folder-actions`)?.querySelector(`alps-popup`);r&&r.close(),this.moveFolder(e.fullName,`top`)}}>
                      ${N(`caretDoubleUp`)} <span class="item-text">${this.i18nStore?.t(`folderList.moveToTop`)}</span>
                    </button>
                    <button class="dropdown-item" ?disabled=${g} @click=${t=>{let n=t.target.closest(`alps-popup`);n&&n.close();let r=t.target.closest(`.folder-actions`)?.querySelector(`alps-popup`);r&&r.close(),this.moveFolder(e.fullName,`up`)}}>
                      ${N(`caretUp`)} <span class="item-text">${this.i18nStore?.t(`folderList.moveUp`)}</span>
                    </button>
                    <button class="dropdown-item" ?disabled=${y} @click=${t=>{let n=t.target.closest(`alps-popup`);n&&n.close();let r=t.target.closest(`.folder-actions`)?.querySelector(`alps-popup`);r&&r.close(),this.moveFolder(e.fullName,`down`)}}>
                      ${N(`caretDown`)} <span class="item-text">${this.i18nStore?.t(`folderList.moveDown`)}</span>
                    </button>
                    <button class="dropdown-item" ?disabled=${y} @click=${t=>{let n=t.target.closest(`alps-popup`);n&&n.close();let r=t.target.closest(`.folder-actions`)?.querySelector(`alps-popup`);r&&r.close(),this.moveFolder(e.fullName,`bottom`)}}>
                      ${N(`caretDoubleDown`)} <span class="item-text">${this.i18nStore?.t(`folderList.moveToBottom`)}</span>
                    </button>
                  </alps-popup>


                  ${m?n`
                  <div class="dropdown-divider"></div>
                  <button class="dropdown-item" ?disabled=${this.checkingEmpty} @click=${t=>{let n=t.target.closest(`alps-popup`);n&&n.close();let a=Fe(`trash`,this.mailboxes,et),o=Ve(e.mb);r||Pe(e.fullName,this.mailboxes)===`trash`||He(e.fullName,a,o)?(this.mailboxToDelete=e.fullName,this.showDeleteConfirm=!0):i?(this.mailboxToDelete=e.fullName,this.showMoveToTrashConfirm=!0):this.deleteIfEmpty(e.fullName,o)}}>
                    ${N(`trash`)} <span class="item-text">${this.i18nStore?.t(`folderList.delete`)}</span>
                  </button>
                  `:``}
                  `:``}
                  ${l?n`
                  ${u?n`<div class="dropdown-divider"></div>`:``}
                  <button class="dropdown-item share-item" @click=${t=>{let n=t.target.closest(`alps-popup`);n&&n.close(),this.folderToShare={name:e.fullName,label:te}}}>
                    ${N(`userPlus`)} <span class="item-text">${this.i18nStore?.t(`folderList.share`)}</span>
                  </button>
                  `:``}
                </alps-popup>
              </div>
            `:``}

            ${S>0?n`<div class="folder-badge">${S}</div>`:``}
          </div>
          
          ${i&&a?n`
            <div class="folder-children">
              ${ne(Object.values(e.children).sort(_),t+1,r)}
            </div>
          `:``}
        `});return n`
      <alps-sidebar-frame class="sidebar-wrapper">
        <alps-toolbar class="sidebar-header" ?scrolled=${!this.strip&&this.isScrolled}>
          <alps-create-button 
            icon="pen"
            title=${this.i18nStore?.t(`folderList.compose`)}
            @click=${()=>this.dispatchEvent(new CustomEvent(`compose`))}
          >${this.i18nStore?.t(`folderList.compose`)}</alps-create-button>
        </alps-toolbar>
        <!-- A navigation landmark named for what it lists, so a screen
             reader's landmark list says what it is and can jump to it. -->
        <alps-sidebar-content
          class="sidebar-content"
          role="navigation"
          aria-label=${this.i18nStore?.t(`folderList.title`)??`Folders`}
          @scroll=${this.handleScroll}
        >
          ${this.strip?u():o}
          <div class="sidebar-scroll-content" ?hidden=${this.strip}>
            ${ne(m)}
            ${m.length>0&&f.length>0?n`
              <div class="folder-separator"></div>
            `:``}
            <alps-sidebar-heading heading=${this.i18nStore?.t(`folderList.title`)??``}></alps-sidebar-heading>
            ${ne(ee)}
            ${x.length>0?n`
              <button
                type="button"
                class="folder-item more-row"
                aria-expanded=${S?`true`:`false`}
                title=${this.i18nStore?.t(`folderList.unsubscribedFolders`)}
                @click=${()=>{this.showUnsubscribed=!S}}
              >
                <div class="more-caret">${N(S?`caretDown`:`caretRight`)}</div>
                <div class="folder-icon">${N(`eyeSlash`)}</div>
                <div class="folder-name">${S?this.i18nStore?.t(`folderList.less`):this.i18nStore?.t(`folderList.more`)}</div>
              </button>
              ${S?ne(x):``}
            `:``}
            ${v.length>0?n`
              <div class="folder-separator"></div>
              <alps-sidebar-heading class="shared-heading" heading=${this.i18nStore?.t(`folderList.sharedFolders`)??``}></alps-sidebar-heading>
              ${ne(v,0,!0)}
            `:``}
          </div>
        </alps-sidebar-content>
      </alps-sidebar-frame>

      ${this.showCreatePrompt?n`
        <ui-prompt
          heading=${this.parentForNewFolder?this.i18nStore?.t(`folderList.createSubfolderUnder`,{folder:this.parentForNewFolder}):this.i18nStore?.t(`folderList.createFolder`)}
          confirmText=${this.i18nStore?.t(`folderList.createFolder`)}
          .busy=${this.promptBusy}
          .fields=${[{id:`name`,label:this.i18nStore?.t(`folderList.folderName`)||`Folder name`,autofocus:!0}]}
          @submit=${this.handleCreateSubmit}
          @cancel=${()=>{this.showCreatePrompt=!1,this.parentForNewFolder=``}}
        ></ui-prompt>
      `:``}

      ${this.showRenamePrompt?n`
        <ui-prompt
          heading="${this.i18nStore?.t(`folderList.renameFolder`)}"
          confirmText=${this.i18nStore?.t(`folderList.rename`)}
          .fields=${[{id:`name`,label:this.i18nStore?.t(`folderList.folderName`)||`Folder name`,autofocus:!0,value:this.mailboxToRename}]}
          @submit=${this.handleRenameSubmit}
          @cancel=${()=>this.showRenamePrompt=!1}
        ></ui-prompt>
      `:``}

      ${this.showMoveToTrashConfirm?n`
        <ui-confirm
          heading=${this.i18nStore?.t(`folderList.moveToTrash`)}
          message=${this.i18nStore?.t(`folderList.moveToTrashConfirm`,{folder:this.mailboxToDelete})}
          confirmText=${this.i18nStore?.t(`folderList.moveToTrash`)}
          isDanger=${!1}
          @confirm=${this.handleMoveToTrashConfirm}
          @cancel=${()=>this.showMoveToTrashConfirm=!1}
        ></ui-confirm>
      `:``}

      ${this.folderToShare?n`
        <alps-folder-share-dialog
          .mailbox=${this.folderToShare.name}
          .folderName=${this.folderToShare.label}
          @close=${()=>{this.folderToShare=null}}
        ></alps-folder-share-dialog>
      `:``}

      ${this.showDeleteConfirm?n`
        <ui-confirm
          heading="${this.i18nStore?.t(`folderList.deleteFolder`)}"
          message=${this.i18nStore?.t(`folderList.deleteFolderConfirm`,{folder:this.mailboxToDelete})}
          confirmText=${this.i18nStore?.t(`folderList.delete`)}
          isDanger=${!0}
          @confirm=${this.handleDeleteConfirm}
          @cancel=${()=>this.showDeleteConfirm=!1}
        ></ui-confirm>
      `:``}
    `}};M([d({context:O})],W.prototype,`i18nStore`,void 0),M([d({context:_e})],W.prototype,`settingsStore`,void 0),M([c({type:Array})],W.prototype,`mailboxes`,void 0),M([c({type:String})],W.prototype,`currentMailbox`,void 0),M([c({type:Object})],W.prototype,`expandedFolders`,void 0),M([c({type:String})],W.prototype,`layoutMode`,void 0),M([c({type:Boolean})],W.prototype,`syncing`,void 0),M([c({type:Array})],W.prototype,`unlistedNamespaces`,void 0),M([d({context:Ds,subscribe:!0}),h()],W.prototype,`strip`,void 0),M([h()],W.prototype,`isScrolled`,void 0),M([h()],W.prototype,`showCreatePrompt`,void 0),M([h()],W.prototype,`promptBusy`,void 0),M([h()],W.prototype,`showRenamePrompt`,void 0),M([h()],W.prototype,`mailboxToRename`,void 0),M([h()],W.prototype,`checkingEmpty`,void 0),M([h()],W.prototype,`showDeleteConfirm`,void 0),M([h()],W.prototype,`showMoveToTrashConfirm`,void 0),M([h()],W.prototype,`mailboxToDelete`,void 0),M([h()],W.prototype,`parentForNewFolder`,void 0),M([h()],W.prototype,`folderToShare`,void 0),M([h()],W.prototype,`activeKebabMenu`,void 0),M([h()],W.prototype,`dropTarget`,void 0),M([h()],W.prototype,`dropCopy`,void 0),M([h()],W.prototype,`showUnsubscribed`,void 0),W=M([l(`alps-folder-list`)],W);async function Us(e,t){let n=new Map,r=null;for(let i=0;i<t.length;i+=200){let a=t.slice(i,i+200).map(encodeURIComponent).join(`,`),o=await P(`/mailboxes/${E(e)}/verdicts?uids=${a}`,{},void 0,{background:!0});if(!o.ok)throw Error(`verdicts request failed: ${o.status}`);let s=await o.json(),c=typeof s?.Scope==`string`?s.Scope:``;if(r!==null&&c!==r)throw Error(`verdicts were answered under different scopes`);r=c;for(let[e,t]of Object.entries(s?.Verdicts??{})){let r=t??{};n.set(e,{HasBimiPotential:r.HasBimiPotential===!0,HasBimiFailed:r.HasBimiFailed===!0})}}return{verdicts:n,scope:r??``}}async function Ws(e,t){let n=t.map(encodeURIComponent).join(`,`),r=await P(`/mailboxes/${E(e)}/previews?uids=${n}`,{},void 0,{background:!0});if(!r.ok)throw Error(`previews request failed: ${r.status}`);let i=await r.json(),a=new Map;for(let[e,t]of Object.entries(i?.Previews??{}))typeof t==`string`&&a.set(e,t);return{previews:a,scope:typeof i?.Scope==`string`?i.Scope:``,supported:i?.Supported===!0}}var Gs=class extends y{constructor(...e){super(...e),this.name=``,this.email=``,this.accountUsername=``,this.src=``,this.size=40,this.imageError=!1,this._handleStoreChange=()=>{this.requestUpdate()}}willUpdate(e){e.has(`src`)&&(this.imageError=!1)}connectedCallback(){super.connectedCallback(),this.updateComplete.then(()=>{this.isConnected&&this.settingsStore?.addEventListener(`change`,this._handleStoreChange)})}disconnectedCallback(){super.disconnectedCallback(),this.settingsStore?.removeEventListener(`change`,this._handleStoreChange)}static{this.styles=r`
    :host {
      display: inline-block;
      flex-shrink: 0;
    }
    .avatar {
      width: var(--avatar-size);
      height: var(--avatar-size);
      font-size: var(--avatar-font-size);
      background-color: var(--avatar-color);
      border-radius: var(--round-radius, 50%);
      color: white;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 600;
      user-select: none;
      overflow: hidden; /* Ensure image doesn't overflow border-radius */
    }
    .avatar img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      background-color: white;
    }
  `}getInitials(e){if(!e)return`U`;let t=e.trim().split(/[\s.@]+/);return t.length>=2?(t[0][0]+t[1][0]).toUpperCase():e.substring(0,2).toUpperCase()}render(){let e=this.settingsStore?.getState(),t=e?.loginUsername||``,r=e?.name||``,i=this.accountUsername.trim().toLowerCase(),a=!i&&(t&&this.email?.toLowerCase()===t.toLowerCase()||r&&this.name?.toLowerCase()===r.toLowerCase()||t&&this.name?.toLowerCase()===t.toLowerCase())?r||t:``,o=i||a||this.email||this.name,s=a||this.name,c=Math.round(this.size/2.3);return n`
      <div class="avatar" style="--avatar-size: ${this.size}px; --avatar-font-size: ${c}px; --avatar-color: ${Ze(o)}">
        ${this.src&&!this.imageError?n`<img src="${this.src}" alt="${this.name}" @error="${()=>this.imageError=!0}" />`:this.getInitials(s)}
      </div>
    `}};M([d({context:_e})],Gs.prototype,`settingsStore`,void 0),M([c({type:String})],Gs.prototype,`name`,void 0),M([c({type:String})],Gs.prototype,`email`,void 0),M([c({type:String})],Gs.prototype,`accountUsername`,void 0),M([c({type:String})],Gs.prototype,`src`,void 0),M([c({type:Number})],Gs.prototype,`size`,void 0),M([h()],Gs.prototype,`imageError`,void 0),Gs=M([l(`alps-avatar`)],Gs);var Ks=class extends y{constructor(...e){super(...e),this.name=``,this.color=``}static{this.styles=r`
    :host {
      display: inline-flex;
    }

    .tag-pill {
      background-color: var(--tag-color);
      color: var(--tag-text);
      display: inline-flex;
      align-items: center;
      padding-block: 0;
      padding-inline: 6px 10px;
      height: 18px;
      border-radius: 0;
      border-start-start-radius: var(--radius-sm, 4px);
      border-end-start-radius: var(--radius-sm, 4px);
      font-size: 10px;
      font-weight: 600;
      white-space: nowrap;
      text-overflow: ellipsis;
      overflow: hidden;
      max-width: 80px;
      line-height: 1;
      clip-path: polygon(0 0, calc(100% - 6px) 0, 100% 50%, calc(100% - 6px) 100%, 0 100%);
    }

    /* The tag's point is on its inline end. */
    :host(:dir(rtl)) .tag-pill {
      clip-path: polygon(6px 0, 100% 0, 100% 100%, 6px 100%, 0 50%);
    }
  `}render(){return n`
      <div class="tag-pill" style="--tag-color: ${this.color}; --tag-text: ${Ft(this.color)}" title=${this.name}>
        ${this.name}
      </div>
    `}};M([c({type:String})],Ks.prototype,`name`,void 0),M([c({type:String})],Ks.prototype,`color`,void 0),Ks=M([l(`alps-tag`)],Ks);var qs=class extends y{constructor(...e){super(...e),this.currentPage=0,this.totalItems=0,this.itemsPerPage=50,this.currentCount=0,this.isSearch=!1,this.shrinks=!1,this._handleStoreChange=()=>{this.requestUpdate()}}connectedCallback(){super.connectedCallback(),this.updateComplete.then(()=>{this.isConnected&&this.i18nStore?.addEventListener(`change`,this._handleStoreChange)})}disconnectedCallback(){super.disconnectedCallback(),this.i18nStore?.removeEventListener(`change`,this._handleStoreChange)}static{this.styles=r`
    /* Sized by its content and pushed to the end of the toolbar, rather than
       stretched across whatever room is left. Stretched, the count sat in the
       middle of that space (margin: 0 auto) with the arrows far off at the
       right edge, so the two halves of one control read as unrelated. */
    :host {
      display: inline-flex;
      align-items: center;
      margin-inline-start: auto;
      flex-shrink: 0;
    }

    /* Both arrows, and the gaps beside them. */
    :host([shrinks]) {
      flex-shrink: 1;
      min-width: calc(2 * (var(--btn-icon-size, 18px) + 2 * var(--btn-icon-padding, 6px)) + 14px);
    }

    .pagination-container {
      min-width: 0;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 13px;
      color: var(--text-muted);
      user-select: none;
    }

    .pagination-controls {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      flex-shrink: 0;
    }

    .pagination-text {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }
  `}changePage(e){let t=this.currentPage+e;t>=0&&t<Math.ceil(this.totalItems/this.itemsPerPage)&&this.dispatchEvent(new CustomEvent(`change-page`,{detail:{page:t},bubbles:!0,composed:!0}))}get knownTotal(){return this.totalItems>0?this.totalItems:void 0}get hasPrev(){return this.currentPage>0}get hasNext(){let e=this.knownTotal;return e!==void 0&&(this.currentPage+1)*this.itemsPerPage<e}get rangeText(){let e=this.currentCount>0?this.currentCount:0;if(e===0)return this.i18nStore?.t(`pagination.zeroMessages`)||`0 messages`;if(!this.hasPrev&&!this.hasNext){let t=this.isSearch?e:this.knownTotal??e;return this.isSearch?this.i18nStore?.t(`pagination.searchResults`,{count:t})||`${t} results`:this.i18nStore?.t(`pagination.totalCount`,{total:t})||`${t} total`}let t=this.currentPage*this.itemsPerPage+1,n=t+e-1,r=this.knownTotal;return r===void 0?`${t}\u2013${n}`:(this.i18nStore?.t(`pagination.rangeOfTotal`)||`{start}–{end} of {total}`).replace(`{start}`,String(t)).replace(`{end}`,String(n)).replace(`{total}`,String(r))}render(){let e=this.rangeText;return n`
      <div class="pagination-container">
        <div class="pagination-text" title="${e}">${e}</div>
        <div class="pagination-controls">
          <alps-icon-btn 
            title=${this.i18nStore?.t(`pagination.previousPage`)} 
            ?disabled=${!this.hasPrev} 
            @click=${()=>this.changePage(-1)}
            icon="caretLeft"
          ></alps-icon-btn>
          <alps-icon-btn 
            title=${this.i18nStore?.t(`pagination.nextPage`)} 
            ?disabled=${!this.hasNext} 
            @click=${()=>this.changePage(1)}
            icon="caretRight"
          ></alps-icon-btn>
        </div>
      </div>
    `}};M([c({type:Number})],qs.prototype,`currentPage`,void 0),M([c({type:Number})],qs.prototype,`totalItems`,void 0),M([c({type:Number})],qs.prototype,`itemsPerPage`,void 0),M([c({type:Number})],qs.prototype,`currentCount`,void 0),M([c({type:Boolean})],qs.prototype,`isSearch`,void 0),M([c({type:Boolean,reflect:!0})],qs.prototype,`shrinks`,void 0),M([d({context:O})],qs.prototype,`i18nStore`,void 0),qs=M([l(`alps-pagination`)],qs);var Js=new Set([`is:starred`,`is:unread`]),Ys=5e3,G=0;typeof window<`u`&&(window.addEventListener(`session-cleared`,()=>{G++}),window.addEventListener(`user-logged-in`,()=>{G++}));var K=class extends y{constructor(...e){super(...e),this.messages=[],this.currentMailbox=``,this.mailboxes=[],this.currentMailboxRole=``,this.listedMailbox=``,this.listedUIDValidity=0,this.listedMailboxRole=``,this.loading=!1,this.selectedMessage=null,this.layoutMode=`vertical`,this.isMobile=!1,this.sidebarCollapsed=!1,this.currentPage=0,this.listedPage=0,this.totalMessages=0,this.messagesPerPage=50,this.filterQuery=``,this.sortOrder=`desc`,this.densityMode=`compact`,this.showSenderAvatars=!0,this.showMessagePreviews=!0,this.selectedMessages=new Set,this.selectAllMatching=!1,this.matchingCount=0,this.syncing=!1,this.loadFailed=!1,this.loadLimited=!1,this.isSpinning=!1,this.isScrolled=!1,this.isAtBottom=!1,this.scrolledTo=0,this.selectionScrollTimer=null,this.focusedIndex=-1,this.showEmptyConfirm=!1,this.emptying=!1,this.expandedThreads=new Set,this.memberDetails=new Map,this.membersAsked=new Set,this.membersSignIn=G,this.membersNeedRead=!1,this.draggingKeys=null,this.verdicts=new Map,this.verdictScopes=new Map,this.verdictsAsked=new Set,this.verdictsConfirmed=new Set,this.verdictsSignIn=G,this.verdictGeneration=0,this.verdictsRunning=!1,this.verdictsRerun=!1,this.previews=new Map,this.previewScopes=new Map,this.previewsAsked=new Set,this.previewsSignIn=G,this.previewGeneration=0,this.previewsRunning=!1,this.previewsRerun=!1,this.previewsUnsupported=!1,this._shouldScrollToTop=!1,this._uidsBeforeCheck=null,this._arrivedIndex=-1,this.ownAddresses=new Set,this.syncOwnAddresses=()=>{let e=this.settingsStore?.getState(),t=[Se(e),...(e?.identities??[]).map(e=>e.address)],n=new Set(t.filter(Boolean).map(Te));(n.size!==this.ownAddresses.size||[...n].some(e=>!this.ownAddresses.has(e)))&&(this.ownAddresses=n)},this._handleStoreChange=()=>{this.requestUpdate()},this.handleSyncStart=()=>{this.syncing=!0,this.isSpinning=!0},this.handleSyncEnd=()=>{this.syncing=!1},this.handleSpinIteration=()=>{this.syncing||(this.isSpinning=!1)},this.handleScroll=e=>{this.scrolledTo=e.target.scrollTop,this.checkScrollState(e.target)},this.endDrag=()=>{this.draggingKeys=null,window.removeEventListener(`drop`,this.endDrag,!0),window.removeEventListener(`dragend`,this.endDrag,!0)}}static{this.styles=[k,ns,Dt,r`
    :host {
      display: flex;
      flex-direction: column;
      height: 100%;
    }
    
    .list-header {
      padding: 0 12px;
      gap: 12px;
      background: var(--pane-bg, var(--bg-primary, #fff));
      overflow: hidden;
    }

    /* The bulk actions are more buttons than the list's own tools, so they
       stand closer together in a narrow list. */
    .list-header.has-bulk-actions {
      column-gap: clamp(4px, 2%, 12px);
    }

    .select-all-checkbox {
      cursor: pointer;
    }
    
    .current-mailbox-label {
      font-weight: 600;
      font-size: 14px;
      color: var(--text-color);
      margin-inline-start: 4px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .mailbox-badge {
      display: inline-flex;
      align-items: center;
      background: var(--bg-tertiary, #f3f4f6);
      color: var(--text-secondary, #4b5563);
      font-size: 10px;
      font-weight: 500;
      padding: 1px 6px;
      border-radius: var(--radius-sm, 4px);
      border: 1px solid var(--border-color, #e5e7eb);
      margin-inline-end: 6px;
      flex-shrink: 0;
      text-transform: capitalize;
    }
    
    .list-content {
      flex: 1;
      overflow-y: auto;
      margin-bottom: -1px;
      position: relative;
      z-index: 1;
    }

    .message-item {
      padding: 12px;
      border-bottom: 1px solid var(--border-color);
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 16px;
      transition: background 0.15s, padding 0.2s, gap 0.2s;
    }

    /* What a drag is carrying, left in place until the drop files it. */
    .message-item.is-dragging {
      opacity: 0.4;
    }

    /* Density: Loose */
    :host(.density-loose) .message-item {
      padding-block: 16px;
      padding-inline: 0 12px;
      gap: 16px;
    }
    :host(.density-loose) .message-preview {
      -webkit-line-clamp: 3;
    }
    :host(.density-loose) .checkbox-col {
      margin-top: -16px;
      margin-bottom: -16px;
    }

    /* Density: Compact */
    :host(.density-compact) .message-item {
      padding-block: 8px;
      padding-inline: 0 12px;
      gap: 12px;
    }
    :host(.density-compact) .message-header-row {
      margin-bottom: 2px;
    }
    :host(.density-compact) .message-subject {
      font-size: 13px;
      margin-bottom: 2px;
    }
    :host(.density-compact) .message-preview {
      font-size: 12px;
      -webkit-line-clamp: 1;
    }
    :host(.density-compact) .checkbox-col {
      margin-top: -8px;
      margin-bottom: -8px;
    }

    /* Density: Ultra-compact. Size the columns against the list pane,
       which can be narrow even on a wide screen. */
    :host(.density-ultra-compact) .message-item {
      padding-block: 4px;
      padding-inline: 0 12px;
      gap: clamp(4px, 1.25%, 12px);
    }
    :host(.density-ultra-compact) .star-btn {
      flex: none;
    }
    /* A share of the row, so the subjects start together, within limits that
       follow the size of the text. */
    :host(.density-ultra-compact) .message-sender {
      flex: 0 0 clamp(5em, 22%, 16em);
    }
    :host(.density-ultra-compact) .message-subject-row {
      flex: 1 1 0;
      min-width: 0;
      margin: 0;
      gap: 4px;
    }
    /* Reserve room beside the badges, then give the preview only what
       the subject leaves. A late preview never shortens the subject. */
    :host(.density-ultra-compact) .subject-and-preview {
      display: flex;
      align-items: center;
      flex: 1 1 0;
      font-size: 13px;
      min-width: min(50%, 8em);
    }
    :host(.density-ultra-compact) .message-subject {
      flex: 0 1 auto;
      font-size: 13px;
      min-width: 0;
      margin: 0;
    }
    :host(.density-ultra-compact) .preview-inline {
      container: preview-inline / inline-size;
      display: flex;
      align-items: center;
      gap: 4px;
      flex: 1 1 0;
      min-width: 0;
      overflow: hidden;
    }
    :host(.density-ultra-compact) .preview-sep {
      flex: none;
      margin-inline-start: 4px;
      color: var(--text-muted);
      font-size: 13px;
    }
    :host(.density-ultra-compact) .message-preview {
      display: block;
      -webkit-line-clamp: unset;
      flex: 1 1 0;
      min-width: 0;
      font-size: 13px;
      font-weight: 400;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      text-align: match-parent;
    }
    @container preview-inline (inline-size < 2.5em) {
      :host(.density-ultra-compact) .preview-sep,
      :host(.density-ultra-compact) .message-preview {
        display: none;
      }
    }
    :host(.density-ultra-compact) .indicators-wrapper,
    :host(.density-ultra-compact) .tag-pills,
    :host(.density-ultra-compact) .mailbox-badge {
      margin: 0;
    }
    :host(.density-ultra-compact) .tag-pills {
      flex-shrink: 1;
      min-width: 0;
      overflow: hidden;
    }
    :host(.density-ultra-compact) .mailbox-badge {
      display: block;
      flex-shrink: 1;
      min-width: 0;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    :host(.density-ultra-compact) .message-date {
      margin-inline-start: 0;
    }
    :host(.density-ultra-compact) .checkbox-col {
      margin-top: -4px;
      margin-bottom: -4px;
    }

    @media (max-width: 768px) {
      :host(.density-ultra-compact) .message-item {
        padding-block: 12px;
      }
      :host(.density-ultra-compact) .checkbox-col {
        margin-block: -12px;
      }
      :host(.density-compact) .message-item {
        padding: 12px;
      }
      :host(.density-loose) .message-item {
        padding: 16px 12px;
      }
    }

    .message-item:hover {
      background: var(--hover-color);
    }

    .message-item.unread {
      background: var(--bg-unread, rgba(234, 179, 8, 0.08));
    }

    .message-item.unread:hover {
      background: var(--bg-unread-hover, rgba(234, 179, 8, 0.12));
    }

    .message-item.starred .message-sender,
    .message-item.starred .message-subject {
      color: var(--accent-color);
      font-weight: 600;
    }

    .message-item.active {
      background: var(--bg-selected);
    }

    .message-item.active.unread {
      background: var(--bg-selected);
    }

    .message-item.active .message-preview,
    .message-item.active .message-date {
      color: var(--text-muted);
    }

    .list-content:focus {
      outline: none;
    }

    .list-content:focus-within .message-item.focused {
      outline: 2px solid var(--accent-color);
      outline-offset: -2px;
      z-index: 10;
      position: relative;
    }

    .message-item.unread .message-sender {
      font-weight: 700;
    }

    .message-item.unread .message-subject {
      font-weight: 700;
      color: var(--text-color);
    }

    .message-item.active.unread .message-subject {
      color: var(--text-color);
    }

    .message-details {
      flex: 1;
      min-width: 0;
    }

    .message-header-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 4px;
    }

    .message-sender {
      font-weight: 450;
      color: var(--text-sender-read, #202020);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      min-width: 0;
    }

    .message-date {
      font-family: var(--font-label);
      font-size: 12px;
      color: var(--text-muted);
      white-space: nowrap;
      margin-inline-start: 8px;
      text-align: end;
      flex-shrink: 0;
    }

    .message-size {
      font-family: var(--font-label);
      font-size: 11px;
      color: var(--text-muted);
      white-space: nowrap;
      margin-inline-start: 8px;
      text-align: end;
      flex-shrink: 0;
    }

    .avatar-stack {
      display: flex;
      align-items: center;
      position: relative;
      flex-shrink: 0;
    }
    
    /* The first sender on top, and each after it below. */
    .avatar-wrapper {
      z-index: var(--stack, auto);
      position: relative;
      border: 2px solid var(--pane-bg, var(--bg-primary, #fff));
      border-radius: var(--round-radius, 50%);
      background: var(--pane-bg, var(--bg-primary, #fff));
      display: flex;
      align-items: center;
      justify-content: center;
      transition: border-color 0.15s, background-color 0.15s;
    }

    .message-item.active .avatar-wrapper {
      border-color: var(--bg-selected);
      background: var(--bg-selected);
    }
    
    .message-item.active.unread .avatar-wrapper {
      border-color: var(--bg-selected);
      background: var(--bg-selected);
    }

    .message-item.unread .avatar-wrapper {
      border-color: var(--bg-unread, rgba(234, 179, 8, 0.08));
      background: var(--bg-unread, rgba(234, 179, 8, 0.08));
    }

    .message-item:hover .avatar-wrapper {
      border-color: var(--hover-color);
      background: var(--hover-color);
    }

    .avatar-wrapper:not(:first-child) {
      margin-inline-start: -8px;
    }

    .extra-count {
      width: var(--avatar-size);
      height: var(--avatar-size);
      z-index: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      color: var(--text-muted);
      font-size: 11px;
      font-weight: 500;
      background: var(--bg-secondary, #f3f4f6) !important;
      border-radius: var(--round-radius, 50%);
      box-sizing: content-box;
    }

    .attachment-col {
      width: 20px;
      display: flex;
      justify-content: center;
      align-items: center;
      flex-shrink: 0;
    }

    .message-subject {
      font-size: 14px;
      margin-bottom: 4px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .message-preview {
      font-size: 13px;
      color: var(--text-muted);
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }

    .empty-state {
      display: flex;
      align-items: center;
      justify-content: center;
      height: 100%;
      color: var(--text-muted);
    }

    .empty-state.load-error {
      flex-direction: column;
      gap: 12px;
    }

    .loading-state {
      display: flex;
      align-items: center;
      justify-content: center;
      height: 100%;
      gap: 12px;
      color: var(--text-muted);
    }

    .header-divider {
      width: 1px;
      height: 20px;
      background: var(--border-color);
      margin: 0 4px;
    }

    .icon {
      width: 18px;
      height: 18px;
      fill: currentColor;
    }



    .message-checkbox, .select-all-checkbox {
      cursor: pointer;
      opacity: 0.4;
      transition: opacity 0.2s;
    }

    .checkbox-col {
      display: flex;
      align-items: center;
      justify-content: center;
      padding-inline-start: 12px;
      padding-inline-end: 6px;
      align-self: stretch;
      cursor: pointer;
    }

    .message-item:hover .message-checkbox,
    .message-checkbox:checked,
    .select-all-checkbox:hover,
    .select-all-checkbox:checked {
      opacity: 1;
    }

    .star-btn {
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: all 0.2s;
      opacity: 0.3;
      color: var(--text-muted);
    }
    .star-btn:hover,    
    .star-btn.starred {
      opacity: 1;
    }
    .star-btn.starred {
      color: var(--accent-color);
    }
    .star-btn:hover {
      transform: scale(1.1);
    }
    
    .indicator-icon {
      display: flex;
      color: var(--text-muted);
    }
    .indicator-icon svg {
      width: 18px;
      height: 18px;
    }

    .message-indicators {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
    }

    .message-header-inner {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
      flex: 1;
      margin-inline-end: 12px;
    }

    .message-header-inner .star-btn {
      flex-shrink: 0;
    }

    .message-subject-row {
      display: flex;
      align-items: center;
      margin-bottom: 4px;
      overflow: hidden;
    }

    .message-subject-row .message-subject {
      margin-bottom: 0;
      flex: 1;
    }

    .indicators-wrapper {
      display: flex;
      align-items: center;
      gap: 4px;
      margin-inline-end: 6px;
      flex-shrink: 0;
    }

    .tag-pills {
      display: flex;
      flex-wrap: nowrap;
      gap: 4px;
      margin-inline-end: 6px;
      overflow: hidden;
      flex-shrink: 0;
      align-items: center;
    }

    .mobile-bottom-header {
      height: 57px;
      box-sizing: border-box;
      padding: 0 12px;
      border-top: 1px solid var(--border-color);
      display: flex;
      align-items: center;
      justify-content: space-between;
      background: var(--bg-primary);
      flex-shrink: 0;
      position: relative;
      z-index: 10;
      box-shadow: var(--edge-shadow-color, rgba(95, 95, 95, 0.1)) 0 -4px var(--edge-shadow-blur, 4px) -2px;
      transition: box-shadow 0.2s ease;
    }

    .mobile-bottom-header.at-bottom {
      box-shadow: none;
    }

    .mobile-bottom-actions {
      display: flex;
      gap: 8px;
      align-items: center;
    }

    .loading-overlay {
      opacity: 0.5;
      pointer-events: none;
      transition: opacity 0.2s ease-in-out;
    }

    .thread-count-caret-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: var(--border-color, #e5e7eb);
      color: var(--text-muted, #4b5563);
      font-size: 10px;
      font-weight: 700;
      padding: 1px 5px;
      border-radius: var(--radius-lg, 8px);
      line-height: 1;
      flex-shrink: 0;
    }
    
    .message-item.unread .thread-count-caret-badge {
      background: var(--accent-fill, #eab308);
      color: #fff;
    }

    .caret-col {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      width: 44px;
      height: 100%;
      cursor: pointer;
      color: var(--text-muted);
      opacity: 0.6;
      transition: opacity 0.2s, color 0.2s;
      flex-shrink: 0;
    }
    .caret-col:hover {
      opacity: 1;
      color: var(--text-color);
    }
    .caret-col.empty {
      cursor: default;
      opacity: 0;
      pointer-events: none;
    }
    .caret-col svg {
      width: 14px;
      height: 14px;
    }

    .message-item.sub-message-item {
      background: var(--bg-secondary, #fafafa);
    }
    .message-item.sub-message-item.first-sub-item {
      box-shadow: inset var(--edge-shadow-color, rgba(95, 95, 95, 0.1)) 0 4px var(--edge-shadow-blur, 4px) -2px;
    }
    .message-item.sub-message-item.last-sub-item {
      box-shadow: inset var(--edge-shadow-color, rgba(95, 95, 95, 0.1)) 0 -4px var(--edge-shadow-blur, 4px) -2px;
    }
    .message-item.sub-message-item.first-sub-item.last-sub-item {
      box-shadow: inset var(--edge-shadow-color, rgba(95, 95, 95, 0.1)) 0 4px var(--edge-shadow-blur, 4px) -2px,
                  inset var(--edge-shadow-color, rgba(95, 95, 95, 0.1)) 0 -4px var(--edge-shadow-blur, 4px) -2px;
    }
    .message-item.sub-message-item:hover {
      background: var(--hover-color);
    }
    .message-item.sub-message-item.active {
      background: var(--bg-selected);
    }
  `]}get visibleMessages(){return this.visibleIn(this.messages)}visibleIn(e,t=this.expandedThreads){let n=[];for(let r of e||[])n.push(r),r.SubMessages&&r.SubMessages.length>0&&t.has(String(r.UID))&&n.push(...r.SubMessages);return n}leaveVerdicts(){this.verdictGeneration++,this.verdictsConfirmed=new Set,this.verdicts.size>Ys&&(this.verdicts=new Map,this.verdictScopes=new Map),this.verdictsAsked=new Set([...this.verdictsAsked].filter(e=>this.verdicts.has(e)))}forgetVerdicts(){this.verdictGeneration++,this.verdictsSignIn=G,this.verdicts=new Map,this.verdictScopes=new Map,this.verdictsAsked=new Set,this.verdictsConfirmed=new Set}mailboxOf(e){return Jr(e,this.currentMailbox)}keyOf(e){return z(this.mailboxOf(e),e?.UID)}async refreshVerdicts(){if(this.verdictsRunning)this.verdictsRerun=!0;else{this.verdictsRunning=!0;try{await this.askVerdicts()}finally{this.verdictsRunning=!1,this.verdictsRerun&&(this.verdictsRerun=!1,this.refreshVerdicts())}}}get drawsAvatars(){return this.showSenderAvatars&&this.densityMode!==`ultra-compact`}async askVerdicts(){let e=this.currentMailbox;if(!e||!this.drawsAvatars)return;let t=this.verdictGeneration,n=G,r=()=>e===this.currentMailbox&&t===this.verdictGeneration&&n===G,i=new Map,a=new Map,o=t=>{let n=t?.UID==null?``:String(t.UID),r=this.mailboxOf(t);if(!n||e!==`*`&&r!==e)return;let o=z(r,n);Ye(t)&&(this.verdictsAsked.has(o)?!this.verdictsConfirmed.has(r)&&this.verdicts.has(o)&&!a.has(r)&&a.set(r,n):(this.verdictsAsked.add(o),i.has(r)||i.set(r,[]),i.get(r).push(n)))};for(let e of this.messages||[])o(e),e?.SubMessages?.length&&this.isThreadExpanded(String(e.UID))&&e.SubMessages.forEach(o);for(let[e,t]of a)i.has(e)||i.set(e,[t]);let s=[];for(let[e,t]of i)for(let n of t)s.push({mailbox:e,uid:n});let c=e=>{for(let t of s.slice(e))this.verdictsAsked.delete(z(t.mailbox,t.uid))},l=0;for(;l<s.length;){if(await ut(),!r())return;if(this.loading){c(l);return}let e=s[l].mailbox,t=l;for(;t<s.length&&t-l<3&&s[t].mailbox===e;)t++;let n=s.slice(l,t).map(e=>e.uid),i;try{i=await Us(e,n)}catch{r()&&c(l);return}if(!r())return;let a=new Map(this.verdicts),o=this.verdictScopes.get(e),u=!1;if(i.scope&&o&&i.scope!==o){let r=z(e,``);for(let e of[...a.keys()])e.startsWith(r)&&a.delete(e);for(let e of[...this.verdictsAsked])e.startsWith(r)&&this.verdictsAsked.delete(e);for(let t of n)this.verdictsAsked.add(z(e,t));c(t),u=!0}i.scope&&this.verdictScopes.set(e,i.scope),this.verdictsConfirmed.add(e);for(let[t,n]of i.verdicts)a.set(z(e,t),n);if(this.verdicts=a,u){this.verdictsRerun=!0;return}l=t}}withVerdict(e){let t=this.mailboxOf(e);if(!this.verdictsConfirmed.has(t))return e;let n=this.verdicts.get(z(t,String(e?.UID)));return n?{...e,...n}:e}forgetPreviews(){this.previewGeneration++,this.previewsSignIn=G,this.previews=new Map,this.previewScopes=new Map,this.previewsAsked=new Set,this.previewsUnsupported=!1}previewScopeOf(e){return e?.PreviewScope||(this.currentMailbox!==`*`&&this.listedUIDValidity?String(this.listedUIDValidity):``)}async refreshPreviews(){if(this.previewsRunning)this.previewsRerun=!0;else{this.previewsRunning=!0;try{await this.askPreviews()}finally{this.previewsRunning=!1,this.previewsRerun&&(this.previewsRerun=!1,this.refreshPreviews())}}}async askPreviews(){let e=this.currentMailbox;if(!e||!this.showMessagePreviews||this.previewsUnsupported)return;let t=this.previewGeneration,n=G,r=()=>e===this.currentMailbox&&t===this.previewGeneration&&n===G,i=new Map;for(let t of this.messages||[]){let n=t?.UID==null?``:String(t.UID),r=this.mailboxOf(t);if(!n||!t.PreviewPending||e!==`*`&&r!==e)continue;let a=this.previewScopeOf(t);a&&this.previewScopes.set(r,a);let o=z(r,n);this.previewsAsked.has(o)||(this.previewsAsked.add(o),i.has(r)||i.set(r,[]),i.get(r).push(n))}let a=[];for(let[e,t]of i)for(let n of t)a.push({mailbox:e,uid:n});let o=e=>{for(let t of a.slice(e))this.previewsAsked.delete(z(t.mailbox,t.uid))},s=0;for(;s<a.length;){if(await ut(),!r())return;if(this.loading){o(s);return}let e=a[s].mailbox,t=s;for(;t<a.length&&t-s<5&&a[t].mailbox===e;)t++;let n=a.slice(s,t).map(e=>e.uid),i;try{i=await Ws(e,n)}catch{r()&&o(s);return}if(!r())return;if(!i.supported){this.previewsUnsupported=!0;return}let c=this.previewScopes.get(e);if(i.scope&&c&&i.scope!==c){let t=z(e,``);this.previews=new Map([...this.previews].filter(([e])=>!e.startsWith(t)));return}if(i.scope&&this.previewScopes.set(e,i.scope),i.previews.size>0){let t=new Map(this.previews);for(let[n,r]of i.previews)t.set(z(e,n),r);this.previews=t}s=t}}previewOf(e){return this.showMessagePreviews?typeof e?.Preview==`string`&&e.Preview?e.Preview:this.previews.get(this.keyOf(e))??``:``}renderPreview(e){let t=this.previewOf(e);return t?n`<div class="message-preview" dir="auto">${t}</div>`:o}isThreadExpanded(e){return this.expandedThreads.has(e)}toggleThreadCollapse(e,t){e.stopPropagation();let n=new Set(this.expandedThreads);n.has(t)?n.delete(t):(n.add(t),this.readMembers(t)),this.expandedThreads=n}forgetMembers(){this.memberDetails=new Map,this.membersAsked=new Set,this.membersSignIn=G,this.membersNeedRead=!0}async readMembers(e){if(!this.isConnected||!this.rowsAreCurrent||this.loading)return;this.membersSignIn!==G&&this.forgetMembers();let t=this.messages?.find(t=>String(t.UID)===e);if(!t?.SubMessages?.some(e=>!e.BodyStructure))return;let n=this.keyOf(t);if(this.membersAsked.has(n))return;let r=this.membersAsked,i=G;r.add(n);try{let e=await P(`/mailboxes/${E(this.mailboxOf(t))}/messages/${t.UID}/thread`);if(!e.ok)throw Error(`answered ${e.status}`);let n=await e.json();if(!this.isConnected||this.membersAsked!==r||G!==i)return;let a=new Map(this.memberDetails);for(let e of Array.isArray(n?.Messages)?n.Messages:[])a.set(this.keyOf(e),{HasAttachments:!!e.HasAttachments});this.memberDetails=a}catch{r.delete(n)}}rowKeys(e){let t=this.keyOf(e);return!e.SubMessages?.length||this.isThreadExpanded(String(e.UID))?[t]:[t,...e.SubMessages.map(e=>this.keyOf(e))]}rowMessages(e){return!e.SubMessages?.length||this.isThreadExpanded(String(e.UID))?[e]:[e,...e.SubMessages]}rowSelection(e){let t=this.rowKeys(e),n=t.filter(e=>this.selectedMessages.has(e)).length;return n===0?`none`:n===t.length?`all`:`some`}toggleRow(e){let t=this.rowKeys(e),n=this.rowSelection(e)===`all`,r=new Set(this.selectedMessages);for(let e of t)n?r.delete(e):r.add(e);this.setSelection(r)}get pageKeys(){let e=[];for(let t of this.messages||[]){e.push(this.keyOf(t));for(let n of t.SubMessages||[])e.push(this.keyOf(n))}return e}get showsBulkActions(){return this.layoutMode===`full`&&!this.isMobile&&(this.selectAllMatching||this.selectedMessages.size>0)}get allOnPageSelected(){let e=this.pageKeys;return e.length>0&&e.every(e=>this.selectedMessages.has(e))}get canSelectAllMatching(){return this.currentMailbox!==`*`&&this.totalMessages>this.pageKeys.length}handleSelectAll(e){let t=e.target.checked;!t&&this.selectAllMatching?this.dispatchEvent(new CustomEvent(`clear-selection`)):this.setSelection(t?new Set(this.pageKeys):new Set)}setSelection(e){this.selectedMessages=e,this.dispatchEvent(new CustomEvent(`selection-changed`,{detail:{selectedKeys:e}}))}isOpen(e){return!!this.selectedMessage&&this.keyOf(this.selectedMessage)===this.keyOf(e)}syncSettingsSubscription(){this.subscribedSettings!==this.settingsStore&&(this.subscribedSettings?.removeEventListener(`change`,this.syncOwnAddresses),this.subscribedSettings=this.settingsStore,this.subscribedSettings?.addEventListener(`change`,this.syncOwnAddresses),this.syncOwnAddresses())}connectedCallback(){super.connectedCallback(),this.syncSettingsSubscription(),this.syncOwnAddresses(),this.membersNeedRead&&this.requestUpdate(),B.addEventListener(`sync-start`,this.handleSyncStart),B.addEventListener(`sync-success`,this.handleSyncEnd),B.addEventListener(`sync-error`,this.handleSyncEnd),B.addEventListener(`sync-unchanged`,this.handleSyncEnd),this.updateComplete.then(()=>{if(!this.isConnected)return;this.i18nStore?.addEventListener(`change`,this._handleStoreChange);let e=this.renderRoot.querySelector(`.list-content`);e&&this.scrolledTo>0&&(e.scrollTop=this.scrolledTo)})}disconnectedCallback(){super.disconnectedCallback(),this.selectionScrollTimer!==null&&(clearTimeout(this.selectionScrollTimer),this.selectionScrollTimer=null),this.endDrag(),this.forgetMembers(),B.removeEventListener(`sync-start`,this.handleSyncStart),B.removeEventListener(`sync-success`,this.handleSyncEnd),B.removeEventListener(`sync-error`,this.handleSyncEnd),B.removeEventListener(`sync-unchanged`,this.handleSyncEnd),this.i18nStore?.removeEventListener(`change`,this._handleStoreChange),this.subscribedSettings?.removeEventListener(`change`,this.syncOwnAddresses),this.subscribedSettings=void 0}willUpdate(e){if(super.willUpdate(e),this.isConnected&&this.syncSettingsSubscription(),this.verdictsSignIn===G?e.has(`currentMailbox`)&&this.leaveVerdicts():this.forgetVerdicts(),(this.membersSignIn!==G||e.has(`currentMailbox`)||e.has(`listedUIDValidity`))&&this.forgetMembers(),(this.previewsSignIn!==G||e.has(`currentMailbox`)||e.has(`listedUIDValidity`)||e.has(`showMessagePreviews`)&&!this.showMessagePreviews||e.has(`messages`)&&this.messages.some(e=>{let t=this.previewScopes.get(this.mailboxOf(e)),n=this.previewScopeOf(e);return t&&n&&t!==n}))&&this.forgetPreviews(),this.isConnected&&(this.membersNeedRead||e.has(`messages`)||e.has(`loading`))){this.membersNeedRead=!1;for(let e of this.expandedThreads)this.readMembers(e)}(e.has(`currentMailbox`)||e.has(`currentPage`)||e.has(`filterQuery`)||e.has(`sortOrder`))&&(!this.selectAllMatching&&this.selectedMessages.size>0&&this.setSelection(new Set),this.focusedIndex=-1,this._shouldScrollToTop=!0,this._uidsBeforeCheck=null);let t=e.has(`messages`),n=t&&this.focusedIndex>=0?this.visibleIn(e.get(`messages`),e.get(`expandedThreads`))[this.focusedIndex]:void 0;if(this._uidsBeforeCheck&&e.has(`syncing`)&&!this.syncing){let t=this._uidsBeforeCheck;if(this._uidsBeforeCheck=null,e.has(`messages`)){let e=(this.messages||[]).findIndex(e=>Number(e.UID)>(t.get(this.mailboxOf(e))??0));e!==-1&&(this._arrivedIndex=this.visibleMessages.indexOf(this.messages[e]))}}if(e.has(`messages`)&&this.draggingKeys){let e=new Set(this.pageKeys);this.draggingKeys.some(t=>e.has(t))||this.endDrag()}if(e.has(`selectedMessage`)||t){if(t&&this.messages&&!this.selectAllMatching&&this.selectedMessages.size>0){let e=new Set(this.pageKeys),t=new Set([...this.selectedMessages].filter(t=>e.has(t)));t.size!==this.selectedMessages.size&&this.setSelection(t)}if(this.selectedMessage&&this.messages){let e=!1,t=new Set(this.expandedThreads);for(let n of this.messages)if(n.SubMessages&&n.SubMessages.some(e=>this.isOpen(e))){let r=String(n.UID);t.has(r)||(t.add(r),this.readMembers(r),e=!0)}e&&(this.expandedThreads=t)}let r=this.visibleMessages;if(n){let e=this.keyOf(n),t=r.findIndex(t=>this.keyOf(t)===e);t!==-1&&(this.focusedIndex=t)}if(this.selectedMessage){let n=e.get(`selectedMessage`),i=e.has(`selectedMessage`)&&!(n&&this.isOpen(n)),a=this.focusedIndex<0&&t;if((i||a)&&r.length>0){let e=r.findIndex(e=>this.isOpen(e));e!==-1&&(this.focusedIndex=e)}}t&&this.focusedIndex>=r.length&&(this.focusedIndex=r.length-1)}}checkScrollState(e){if(!e)return;let t=e.scrollTop>0;this.isScrolled!==t&&(this.isScrolled=t,this.dispatchEvent(new CustomEvent(`list-scrolled`,{detail:{scrolled:t}})));let n=e.scrollHeight<=e.clientHeight||Math.ceil(e.scrollTop+e.clientHeight)>=e.scrollHeight;this.isAtBottom!==n&&(this.isAtBottom=n)}updated(e){super.updated(e),(e.has(`messages`)||e.has(`expandedThreads`)||e.has(`currentMailbox`)||e.has(`showSenderAvatars`)||e.has(`densityMode`)||e.has(`loading`)&&!this.loading)&&this.refreshVerdicts(),(e.has(`messages`)||e.has(`currentMailbox`)||e.has(`densityMode`)||e.has(`showMessagePreviews`)||e.has(`loading`)&&!this.loading)&&this.refreshPreviews(),e.has(`densityMode`)&&(this.classList.remove(`density-loose`,`density-normal`,`density-compact`,`density-ultra-compact`),this.classList.add(`density-${this.densityMode}`)),e.has(`syncing`)&&this.syncing&&(this.isSpinning=!0);let t=e.get(`selectedMessage`);if(e.has(`selectedMessage`)&&this.selectedMessage&&!(t&&this.isOpen(t))&&(this.selectionScrollTimer!==null&&clearTimeout(this.selectionScrollTimer),this.selectionScrollTimer=setTimeout(()=>{if(this.selectionScrollTimer=null,!this.isConnected)return;let e=this.renderRoot.querySelector(`.list-content`)?.querySelector(`.message-item.active`);e&&e.scrollIntoView(at({behavior:`smooth`,block:`center`}))},50)),this._shouldScrollToTop&&(e.has(`messages`)||e.has(`loading`)&&!this.loading)){let e=this.renderRoot.querySelector(`.list-content`);e&&(e.scrollTop=0),this._shouldScrollToTop=!1}if(this._arrivedIndex!==-1){let e=this._arrivedIndex;this._arrivedIndex=-1;let t=this.renderRoot.querySelector(`.list-content`);e===0?t&&(t.scrollTop=0):t?.querySelectorAll(`.message-item`)[e]?.scrollIntoView({block:`nearest`})}let n=this.renderRoot.querySelector(`.list-content`);n&&requestAnimationFrame(()=>{this.checkScrollState(n)})}checkForNew(){let e=new Map;for(let t of this.messages||[]){let n=this.mailboxOf(t);e.set(n,Math.max(e.get(n)??0,Number(t.UID)||0))}this._uidsBeforeCheck=e,this.dispatchEvent(new CustomEvent(`refresh`))}selectMessage(e){this.selectedMessages.size>0&&this.setSelection(new Set),this.dispatchEvent(new CustomEvent(`select-message`,{detail:{message:e}}))}moveCursor(e){let t=this.visibleMessages;this.focusedIndex=e>0?Math.min(t.length-1,this.focusedIndex+1):Math.max(0,this.focusedIndex-1),this.scrollToFocused()}step(e){this.visibleMessages.length!==0&&(this.takeFocus(),this.moveCursor(e))}takeFocus(){this.renderRoot.querySelector(`.list-content`)?.focus({preventScroll:!0})}rowAfterRemoving(e,t){let n=this.visibleMessages,r=n.findIndex(e=>this.rowMessages(e).some(e=>this.isOpen(e)));if(r===-1)return null;let i=new Set(e);for(let e of[t,-t])for(let t=r+e;t>=0&&t<n.length;t+=e){let e=this.keyOf(n[t]);if(!i.has(e))return e}return null}get focusedStarRow(){let e=this.visibleMessages[this.focusedIndex];return e?{face:e,messages:this.rowMessages(e)}:void 0}get focusedRowKeys(){let e=this.visibleMessages[this.focusedIndex];return e?this.rowKeys(e):[]}handleKeyDown(e){let t=this.visibleMessages;t&&t.length!==0&&(e.key===`ArrowDown`?(e.preventDefault(),this.moveCursor(1)):e.key===`ArrowUp`?(e.preventDefault(),this.moveCursor(-1)):e.key===`Enter`?(e.preventDefault(),this.focusedIndex>=0&&this.focusedIndex<t.length&&this.selectMessage(t[this.focusedIndex])):e.key===` `&&(e.preventDefault(),this.focusedIndex>=0&&this.focusedIndex<t.length&&(this.toggleRow(t[this.focusedIndex]),this.focusedIndex=Math.min(t.length-1,this.focusedIndex+1),this.scrollToFocused())))}get countsConversations(){return this.messages.some(e=>(e?.ThreadCount??0)>0)}get folderTitle(){return ct(this.currentMailbox,this.i18nStore,this.mailboxes)}get emptyConfirmMessage(){let e=this.folderTitle,t=this.totalMessages,n=this.countsConversations?`messageList.emptyMailboxConfirmConversations`:`messageList.emptyMailboxConfirm`,r=this.i18nStore?.t(n,{folder:e,count:t})||(this.countsConversations?`Are you sure you want to permanently delete all ${t} conversations in ${e}, and every message in them? This action cannot be undone.`:`Are you sure you want to permanently delete all ${t} messages in ${e}? This action cannot be undone.`),i=this.selectedMessages.size;return i===0?r:`${r} ${this.i18nStore?.t(`messageList.emptyMailboxSelectionNote`,{count:i})||`This includes the ${i} messages you have checked.`}`}toast(e,t){this.dispatchEvent(new CustomEvent(`toast`,{detail:{type:e,message:t},bubbles:!0,composed:!0}))}async handleEmptyMailbox(){if(this.emptying)return;this.showEmptyConfirm=!1,this.emptying=!0;let e=this.currentMailbox,t=this.folderTitle;this.toast(`info`,this.i18nStore?.t(`messageList.emptyingMailbox`,{folder:t})||`Emptying ${t}...`);try{let n=await cs.emptyMailbox(e);n.ok&&n.discarded===0?this.toast(`info`,this.i18nStore?.t(`messageList.mailboxAlreadyEmpty`,{folder:t})||`${t} was already empty — nothing was deleted.`):n.ok?this.toast(`success`,this.i18nStore?.t(`messageList.mailboxEmptied`,{folder:t})||`${t} emptied.`):n.reason===`timeout`?this.toast(`error`,this.i18nStore?.t(`messageList.emptyMailboxSlow`,{folder:t})||`Still emptying ${t}. The server is working on it — check the folder again in a moment.`):n.reason!==`auth`&&this.toast(`error`,this.i18nStore?.t(`messageList.emptyMailboxFailed`,{folder:t})||`Failed to empty ${t}.`)}finally{this.emptying=!1}}scrollToFocused(){this.updateComplete.then(()=>{let e=this.renderRoot.querySelector(`.message-item.focused`);e&&e.scrollIntoView({block:`nearest`})})}get isDiscardableFolder(){let e=this.currentMailboxRole;return e!==`trash`&&e!==`junk`?!1:(it(e,this.mailboxes)??this.currentMailbox)===this.currentMailbox}get rowsAreCurrent(){return!this.listedMailbox||this.listedMailbox===this.currentMailbox}get rowMailbox(){return this.rowsAreCurrent?this.currentMailbox:this.listedMailbox}get rowRole(){return this.rowsAreCurrent?this.currentMailboxRole:this.listedMailboxRole}renderMessageItem(e,t,r=-1,i=0){let a=r>=0,s=r===0,c=a&&r===i-1,l=this.focusedIndex>=0&&this.visibleMessages[this.focusedIndex]===e;if(a){let t=this.memberDetails.get(this.keyOf(e));t&&(e={...e,...t})}let u=this.rowRole,d=u===`drafts`||u===`sent`,f=this.rowMailbox===`*`,p=[];d?(p=[...e.Envelope?.To||[],...e.Envelope?.Cc||[]],p.length||(p=e.Envelope?.From||[])):p=[...e.Envelope?.From||[],...e.Envelope?.To||[],...e.Envelope?.Cc||[]];let m=new Set,h=[];for(let e of p){let t=e.Mailbox&&e.Host?`${e.Mailbox}@${e.Host}`.toLowerCase():``,n=t?Te(t):``;if(n&&this.ownAddresses.has(n))continue;let r=n||e.Name||`unknown`;r!==`unknown`&&!m.has(r)?(m.add(r),h.push(e)):r===`unknown`&&h.push(e)}h.length||h.push(p[0]??{});let g=d?`messageReader.noRecipients`:`messageList.unknownSender`,_=h.map((e,t)=>{let r=e.Mailbox&&e.Host?`${e.Mailbox}@${e.Host}`:``,i=e.Name?n`<bdi>${e.Name}</bdi>${r&&Ot(r).warning?n` &lt;${Et(r)}&gt;`:``}`:r?Et(r):this.i18nStore?.t(g)||this.i18nStore?.t(`messageList.unknown`);return n`${t?`, `:``}<span title=${r||o}>${i}${Nt(r,this.i18nStore)}</span>`}),v=this.isMobile?1:3,y=h.slice(0,v),b=h.length-v,x=y.length+ +(b>0),ee=e.Envelope?.Subject||this.i18nStore?.t(`messageList.noSubject`),te=this.settingsStore?.getState()?.dateFormat||`auto`,S=String(this.settingsStore?.getState()?.hourFormat||`auto`),ne=e.Envelope?.Date?Xe(e.Envelope.Date,te,S):``,C=e.RFC822Size||e.Size,re=C?Qe(C,this.i18nStore):``,ie=e.SubMessages&&e.SubMessages.length>0,ae=this.isThreadExpanded(String(e.UID)),oe=this.rowSelection(e),se=e=>!e?.Flags||!e.Flags.includes(`\\Seen`),ce=se(e)||!a&&!!ie&&!ae&&e.SubMessages.some(se),le=this.rowMessages(e).some(e=>e.Flags?.includes(R)),ue=e.Flags&&e.Flags.includes(`\\Answered`),de=e.Flags&&e.Flags.includes(`$Forwarded`),fe=Mt(e.Flags,this.i18nStore),w=this.densityMode===`loose`?48:this.densityMode===`compact`?24:40;if(this.densityMode===`ultra-compact`){let r=this.previewOf(e);return n`
      <div class="message-item ${a?`sub-message-item`:``} ${s?`first-sub-item`:``} ${c?`last-sub-item`:``} ${this.selectedMessages.size===0&&this.isOpen(e)||oe!==`none`?`active`:``} ${ce?`unread`:``} ${le?`starred`:``} ${l?`focused`:``} ${this.isDragged(e)?`is-dragging`:``}"
        draggable=${this.isMobile?`false`:`true`}
        @dragstart=${t=>this.handleDragStart(t,e)}
        @dragend=${this.endDrag}
        @click=${()=>this.selectMessage(e)}>
        <div class="checkbox-col" @click=${t=>{t.stopPropagation(),this.toggleRow(e)}}>
          <input type="checkbox" class="message-checkbox" 
            .checked=${oe===`all`}
            .indeterminate=${oe===`some`}
            @click=${e=>e.stopPropagation()}
            @change=${t=>{t.stopPropagation(),this.toggleRow(e)}}>
        </div>

        <div @click=${t=>this.toggleStar(t,e)} class="star-btn ${le?`starred`:``}">
          ${N(le?`starFourFill`:`starFour`)}
        </div>

        <!-- Caret Toggle Button -->
        ${!a&&ie?n`
          <div class="caret-col" @click=${t=>this.toggleThreadCollapse(t,String(e.UID))}>
            ${N(ae?`caretDown`:`caretRight`)}
            <span class="thread-count-caret-badge" title="${e.ThreadCount} messages">${e.ThreadCount}</span>
          </div>
        `:t?n`<div class="caret-col empty"></div>`:``}

        <div class="message-sender">${_}</div>
        <div class="message-subject-row">
          <div class="subject-and-preview">
            <div class="message-subject" dir="auto">${ee}</div>
            ${r?n`
              <div class="preview-inline">
                <span class="preview-sep" aria-hidden="true">–</span>
                <div class="message-preview" dir="auto">${r}</div>
              </div>
            `:o}
          </div>
          ${ue||de?n`
            <div class="indicators-wrapper">
              ${ue?n`<div class="indicator-icon" title=${this.i18nStore?.t(`messageList.replied`)}>${N(`arrowBendUpLeft`)}</div>`:``}
              ${de?n`<div class="indicator-icon" title=${this.i18nStore?.t(`messageList.forwarded`)}>${N(`arrowBendUpRight`)}</div>`:``}
            </div>
          `:``}
          ${fe.length>0?n`
            <div class="tag-pills">
              ${fe.map(e=>n`
                <alps-tag .name=${e.name} .color=${e.color}></alps-tag>
              `)}
            </div>
          `:``}
          ${f&&e.Mailbox?n`
            <span class="mailbox-badge" title="Folder: ${e.Mailbox}">${e.Mailbox}</span>
          `:``}
        </div>
        <div class="message-indicators">
          <div class="attachment-col">
            ${e.HasAttachments?n`<div class="indicator-icon" title=${this.i18nStore?.t(`messageList.hasAttachments`)}>${N(`paperclipHorizontal`)}</div>`:``}
          </div>
          <div class="message-date"><bdi>${ne}</bdi></div>
        </div>
      </div>
      `}return n`
    <div class="message-item ${a?`sub-message-item`:``} ${s?`first-sub-item`:``} ${c?`last-sub-item`:``} ${this.selectedMessages.size===0&&this.isOpen(e)||oe!==`none`?`active`:``} ${ce?`unread`:``} ${le?`starred`:``} ${l?`focused`:``} ${this.isDragged(e)?`is-dragging`:``}"
        draggable=${this.isMobile?`false`:`true`}
        @dragstart=${t=>this.handleDragStart(t,e)}
        @dragend=${this.endDrag}
        @click=${()=>this.selectMessage(e)}>
      <div class="checkbox-col" @click=${t=>{t.stopPropagation(),this.toggleRow(e)}}>
        <input type="checkbox" class="message-checkbox" 
          .checked=${oe===`all`}
          .indeterminate=${oe===`some`}
          @click=${e=>e.stopPropagation()}
          @change=${t=>{t.stopPropagation(),this.toggleRow(e)}}>
      </div>

      <!-- Caret Toggle Button -->
      ${!a&&ie?n`
        <div class="caret-col" @click=${t=>this.toggleThreadCollapse(t,String(e.UID))}>
          ${N(ae?`caretDown`:`caretRight`)}
          <span class="thread-count-caret-badge" title="${e.ThreadCount} messages">${e.ThreadCount}</span>
        </div>
      `:a?n`<div class="caret-col empty"></div>`:``}

      ${this.showSenderAvatars?n`
        <div class="avatar-stack" style="--avatar-size: ${w}px">
          ${y.map((t,r)=>{let i=t.Mailbox&&t.Host?`${t.Mailbox}@${t.Host}`:``,a=t.Name||i||this.i18nStore?.t(g)||this.i18nStore?.t(`messageList.unknown`),o=nt(this.withVerdict(e),t);return n`
              <div class="avatar-wrapper" style="--stack: ${x-r}">
                <alps-avatar .name=${a} .email=${i} .size=${w} .src=${o}></alps-avatar>
              </div>
            `})}
          ${b>0?n`
            <div class="avatar-wrapper extra-count">
              +${b}
            </div>
          `:``}
        </div>
      `:``}
      <div class="message-details">
        <div class="message-header-row">
          <div class="message-header-inner">
            <div class="message-sender">${_}</div>
            <div @click=${t=>this.toggleStar(t,e)} class="star-btn ${le?`starred`:``}">
              ${N(le?`starFourFill`:`starFour`)}
            </div>
          </div>
          <div class="message-indicators">
            <div class="attachment-col">
              ${e.HasAttachments?n`<div class="indicator-icon" title=${this.i18nStore?.t(`messageList.hasAttachments`)}>${N(`paperclipHorizontal`)}</div>`:``}
            </div>
            <div class="message-date"><bdi>${ne}</bdi></div>
          </div>
        </div>
        <div class="message-subject-row">
          ${ue||de?n`
            <div class="indicators-wrapper">
              ${ue?n`<div class="indicator-icon" title=${this.i18nStore?.t(`messageList.replied`)}>${N(`arrowBendUpLeft`)}</div>`:``}
              ${de?n`<div class="indicator-icon" title=${this.i18nStore?.t(`messageList.forwarded`)}>${N(`arrowBendUpRight`)}</div>`:``}
            </div>
          `:``}
          ${fe.length>0?n`
            <div class="tag-pills">
              ${fe.map(e=>n`
                <alps-tag .name=${e.name} .color=${e.color}></alps-tag>
              `)}
            </div>
          `:``}
          ${f&&e.Mailbox?n`
            <span class="mailbox-badge" title="Folder: ${e.Mailbox}">${e.Mailbox}</span>
          `:``}
          <div class="message-subject" dir="auto">
            ${ee}
          </div>
          ${re?n`<div class="message-size"><bdi>${re}</bdi></div>`:``}
        </div>
        ${this.renderPreview(e)}
      </div>
    </div>
    `}handleDragStart(e,t){let n=e.dataTransfer;if(!n)return;let r=this.rowKeys(t),i=r.some(e=>this.selectedMessages.has(e)),a=i?[...this.selectedMessages]:r,o={keys:a,selection:i},s=i&&this.selectAllMatching?this.matchingCount:a.length,c=s>1?this.i18nStore?.t(`messageList.dragCount`,{count:s})||`${s}`:t.Envelope?.Subject||this.i18nStore?.t(`messageList.noSubject`)||``;n.setData(ls,JSON.stringify(o)),n.setData(`text/plain`,c),n.effectAllowed=`copyMove`,this.setDragImage(n,c),this.draggingKeys=a,window.addEventListener(`drop`,this.endDrag,!0),window.addEventListener(`dragend`,this.endDrag,!0)}setDragImage(e,t){if(typeof e.setDragImage!=`function`)return;let n=document.createElement(`div`);n.textContent=t,Object.assign(n.style,{position:`absolute`,top:`-1000px`,left:`-1000px`,maxWidth:`280px`,overflow:`hidden`,textOverflow:`ellipsis`,whiteSpace:`nowrap`,padding:`6px 12px`,borderRadius:`var(--pill-radius, 16px)`,background:`var(--accent-fill, #005A9E)`,color:`#fff`,font:`500 13px/1.4 var(--font-base, sans-serif)`,boxShadow:`var(--raised-shadow, 0 4px 12px rgba(0, 0, 0, 0.18))`,pointerEvents:`none`}),n.style.setProperty(`corner-shape`,`var(--pill-corner-shape, round)`),n.dir=`auto`,document.body.appendChild(n),e.setDragImage(n,15,15),setTimeout(()=>n.remove(),0)}isDragged(e){return!!this.draggingKeys&&this.rowKeys(e).some(e=>this.draggingKeys.includes(e))}toggleStar(e,t){e.stopPropagation(),this.dispatchEvent(new CustomEvent(`toggle-star-message`,{detail:{message:t,messages:this.rowMessages(t)}}))}get isTextSearch(){return this.filterQuery!==``&&!Js.has(this.filterQuery)}render(){let e=this.densityMode===`ultra-compact`&&this.messages.some(e=>e.SubMessages?.length);return n`
      ${this.isMobile?``:n`
        <alps-toolbar class="list-header ${this.showsBulkActions?`has-bulk-actions`:``}" ?scrolled=${this.isScrolled}>
          <input type="checkbox" class="select-all-checkbox" title=${this.i18nStore?.t(`messageList.selectAll`)}
            .checked=${this.allOnPageSelected}
            @change=${this.handleSelectAll}>
          <!-- The page puts the bulk actions here while rows are checked and no
               reading pane is beside the list to carry them. -->
          <slot name="bulk-actions">
            <alps-icon-btn 
              title=${this.i18nStore?.t(`messageList.checkNew`)}
              @click=${()=>this.checkForNew()}
              @animationiteration=${this.handleSpinIteration}
              ?spinning=${this.isSpinning}
              icon="arrowsClockwise"
            ></alps-icon-btn>
            <div class="header-divider"></div>
            <alps-icon-btn 
              title=${this.sortOrder===`asc`?this.i18nStore?.t(`messageList.sortDesc`):this.i18nStore?.t(`messageList.sortAsc`)}
              @click=${()=>this.dispatchEvent(new CustomEvent(`toggle-sort`))} 
              icon=${this.sortOrder===`asc`?`sortAscending`:`sortDescending`}
            ></alps-icon-btn>
            <alps-icon-btn 
              @click=${()=>this.dispatchEvent(new CustomEvent(`toggle-filter-starred`))} 
              title=${this.i18nStore?.t(`messageList.filterStarred`)}
              icon=${this.filterQuery===`is:starred`?`starFourFill`:`starFour`}
              ?active=${this.filterQuery===`is:starred`}
            ></alps-icon-btn>
            <alps-icon-btn 
              @click=${()=>this.dispatchEvent(new CustomEvent(`toggle-filter-unread`))} 
              title=${this.i18nStore?.t(`messageList.filterUnread`)}
              icon="envelopeUnread"
              ?active=${this.filterQuery===`is:unread`}
            ></alps-icon-btn>
            ${this.sidebarCollapsed?n`
              <div class="current-mailbox-label">
                ${this.folderTitle}
              </div>
            `:``}
          </slot>
          <alps-pagination 
            ?shrinks=${this.showsBulkActions}
            .currentPage=${this.listedPage} 
            .totalItems=${this.totalMessages} 
            .itemsPerPage=${this.messagesPerPage}
            .currentCount=${this.messages.length}
            .isSearch=${this.isTextSearch}>
          </alps-pagination>
        </alps-toolbar>
      `}
      <div class="list-content ${this.loading&&this.messages.length>0?`loading-overlay`:``}" tabindex="0" @scroll=${this.handleScroll} @keydown=${this.handleKeyDown}>
        ${this.filterQuery?n`
          <alps-banner>
            <span>${this.i18nStore?.t(`messageList.searchResultsFor`)} <strong>${this.filterQuery}</strong></span>
            ${this.currentMailbox!==`*`&&this.settingsStore?.getState()?.canSearchAllFolders?n`
              <alps-button slot="action" variant="normal" @click=${()=>this.dispatchEvent(new CustomEvent(`search-submit`,{detail:{value:this.filterQuery,global:!0},bubbles:!0,composed:!0}))}>
                ${this.i18nStore?.t(`messageList.searchAllMailboxes`)||`Search All Mailboxes`}
              </alps-button>
            `:``}
            <alps-button slot="action" variant="normal" @click=${()=>this.dispatchEvent(new CustomEvent(`clear-search`))}>
              ${this.i18nStore?.t(`messageList.clearSearch`)}
            </alps-button>
          </alps-banner>
        `:``}
        ${this.selectAllMatching?n`
          <alps-banner>
            <span>${this.i18nStore?.t(`messageList.allMatchingSelected`,{count:this.matchingCount,folder:this.folderTitle})}</span>
            <alps-button slot="action" variant="normal" @click=${()=>this.dispatchEvent(new CustomEvent(`clear-selection`))}>
              ${this.i18nStore?.t(`messageList.clearSelection`)}
            </alps-button>
          </alps-banner>
        `:this.selectedMessages.size>0&&this.allOnPageSelected&&this.canSelectAllMatching?n`
          <alps-banner>
            <span>${this.i18nStore?.t(`messageList.allOnPageSelected`,{count:this.pageKeys.length})}</span>
            <alps-button slot="action" variant="normal" @click=${()=>this.dispatchEvent(new CustomEvent(`select-all-matching`))}>
              ${this.i18nStore?.t(`messageList.selectAllMatching`,{count:this.totalMessages,folder:this.folderTitle})}
            </alps-button>
          </alps-banner>
        `:``}
        ${!this.filterQuery&&this.isDiscardableFolder&&this.totalMessages>0&&this.rowsAreCurrent?n`
          <alps-banner variant="warning">
            <span>${this.i18nStore?.t(this.countsConversations?`messageList.totalConversationsIn`:`messageList.totalMessagesIn`,{count:this.totalMessages,folder:this.folderTitle})||`${this.totalMessages} total ${this.countsConversations?`conversations`:`messages`} in ${this.folderTitle}`}</span>
            <alps-button slot="action" variant="normal"
              ?spinning=${this.emptying}
              @click=${()=>this.showEmptyConfirm=!0}>
              ${this.i18nStore?.t(`messageList.deleteAllNow`)||`Delete All Now`}
            </alps-button>
          </alps-banner>
        `:``}
        ${this.loading&&this.messages.length===0?n`
          <alps-loader full-height .text=${this.i18nStore?.t(`messageList.loading`)||`Loading...`}></alps-loader>
        `:this.messages.length===0&&this.loadFailed?n`<div class="empty-state load-error">
          <div>${this.i18nStore?.t(this.loadLimited?`messageList.searchLimited`:`messageList.loadError`)}</div>
          <alps-button variant="normal" @click=${()=>this.checkForNew()}>
            ${this.i18nStore?.t(`messageList.loadErrorRetry`)}
          </alps-button>
        </div>`:this.messages.length===0?n`<div class="empty-state">${this.i18nStore?.t(`messageList.noMessages`)}</div>`:m(this.messages,e=>this.keyOf(e),t=>n`
            ${this.renderMessageItem(t,e)}
            ${t.SubMessages&&t.SubMessages.length>0&&this.isThreadExpanded(String(t.UID))?t.SubMessages.map((n,r)=>this.renderMessageItem(n,e,r,t.SubMessages.length)):``}
          `)}
      </div>
      ${this.isMobile&&this.messages.length>0?n`
        <div class="mobile-bottom-header ${this.isAtBottom?`at-bottom`:``}">
          ${this.selectedMessages.size>0?n`
            <slot name="mobile-bulk-actions"></slot>
          `:n`
            <div class="mobile-bottom-actions">
              <input type="checkbox" class="select-all-checkbox" title=${this.i18nStore?.t(`messageList.selectAll`)}
                .checked=${this.allOnPageSelected}
                @change=${this.handleSelectAll}>
              <alps-icon-btn 
                title=${this.i18nStore?.t(`messageList.checkNew`)}
                @click=${()=>this.checkForNew()}
                @animationiteration=${this.handleSpinIteration}
                ?spinning=${this.isSpinning}
                icon="arrowsClockwise"
              ></alps-icon-btn>
              <div class="header-divider"></div>
              <alps-icon-btn 
                title=${this.sortOrder===`asc`?this.i18nStore?.t(`messageList.sortDesc`):this.i18nStore?.t(`messageList.sortAsc`)}
                @click=${()=>this.dispatchEvent(new CustomEvent(`toggle-sort`))} 
                icon=${this.sortOrder===`asc`?`sortAscending`:`sortDescending`}
              ></alps-icon-btn>
              <alps-icon-btn 
                @click=${()=>this.dispatchEvent(new CustomEvent(`toggle-filter-starred`))} 
                title=${this.i18nStore?.t(`messageList.filterStarred`)}
                icon=${this.filterQuery===`is:starred`?`starFourFill`:`starFour`}
                ?active=${this.filterQuery===`is:starred`}
              ></alps-icon-btn>
              <alps-icon-btn 
                @click=${()=>this.dispatchEvent(new CustomEvent(`toggle-filter-unread`))} 
                title=${this.i18nStore?.t(`messageList.filterUnread`)}
                icon="envelopeUnread"
                ?active=${this.filterQuery===`is:unread`}
              ></alps-icon-btn>
            </div>

            <alps-pagination 
              .currentPage=${this.listedPage} 
              .totalItems=${this.totalMessages} 
              .itemsPerPage=${this.messagesPerPage}
              .currentCount=${this.messages.length}
              .isSearch=${this.isTextSearch}>
            </alps-pagination>
          `}
        </div>
      `:``}
      ${this.showEmptyConfirm?n`
        <ui-confirm
          heading=${this.i18nStore?.t(`messageList.emptyMailboxTitle`,{folder:this.folderTitle})||`Empty ${this.folderTitle}`}
          message=${this.emptyConfirmMessage}
          confirmText=${this.i18nStore?.t(`messageList.deleteAllNow`)||`Delete All Now`}
          .isDanger=${!0}
          @confirm=${this.handleEmptyMailbox}
          @cancel=${()=>this.showEmptyConfirm=!1}
        ></ui-confirm>
      `:``}
    `}};M([d({context:_e})],K.prototype,`settingsStore`,void 0),M([d({context:O})],K.prototype,`i18nStore`,void 0),M([c({type:Array})],K.prototype,`messages`,void 0),M([c({type:String})],K.prototype,`currentMailbox`,void 0),M([c({type:Array})],K.prototype,`mailboxes`,void 0),M([c({type:String})],K.prototype,`currentMailboxRole`,void 0),M([c({type:String})],K.prototype,`listedMailbox`,void 0),M([c({type:Number})],K.prototype,`listedUIDValidity`,void 0),M([c({type:String})],K.prototype,`listedMailboxRole`,void 0),M([c({type:Boolean})],K.prototype,`loading`,void 0),M([c({type:Object})],K.prototype,`selectedMessage`,void 0),M([c({type:String})],K.prototype,`layoutMode`,void 0),M([c({type:Boolean})],K.prototype,`isMobile`,void 0),M([c({type:Boolean})],K.prototype,`sidebarCollapsed`,void 0),M([c({type:Number})],K.prototype,`currentPage`,void 0),M([c({type:Number})],K.prototype,`listedPage`,void 0),M([c({type:Number})],K.prototype,`totalMessages`,void 0),M([c({type:Number})],K.prototype,`messagesPerPage`,void 0),M([c({type:String})],K.prototype,`filterQuery`,void 0),M([c({type:String})],K.prototype,`sortOrder`,void 0),M([c({type:String})],K.prototype,`densityMode`,void 0),M([c({type:Boolean})],K.prototype,`showSenderAvatars`,void 0),M([c({type:Boolean})],K.prototype,`showMessagePreviews`,void 0),M([c({type:Object})],K.prototype,`selectedMessages`,void 0),M([c({type:Boolean})],K.prototype,`selectAllMatching`,void 0),M([c({type:Number})],K.prototype,`matchingCount`,void 0),M([c({type:Boolean})],K.prototype,`syncing`,void 0),M([c({type:Boolean})],K.prototype,`loadFailed`,void 0),M([c({type:Boolean})],K.prototype,`loadLimited`,void 0),M([h()],K.prototype,`isSpinning`,void 0),M([h()],K.prototype,`isScrolled`,void 0),M([h()],K.prototype,`isAtBottom`,void 0),M([h()],K.prototype,`focusedIndex`,void 0),M([h()],K.prototype,`showEmptyConfirm`,void 0),M([h()],K.prototype,`emptying`,void 0),M([h()],K.prototype,`expandedThreads`,void 0),M([h()],K.prototype,`memberDetails`,void 0),M([h()],K.prototype,`draggingKeys`,void 0),M([h()],K.prototype,`verdicts`,void 0),M([h()],K.prototype,`previews`,void 0),M([h()],K.prototype,`ownAddresses`,void 0),K=M([l(`alps-message-list`)],K);var Xs=class extends y{constructor(...e){super(...e),this.name=``,this.address=``,this._handleI18nChange=()=>this.requestUpdate()}connectedCallback(){super.connectedCallback(),this.i18nStore?.addEventListener(`change`,this._handleI18nChange)}disconnectedCallback(){super.disconnectedCallback(),this.i18nStore?.removeEventListener(`change`,this._handleI18nChange)}static{this.styles=[Dt,r`
    :host {
      display: inline;
    }
    
    .recipient-link {
      display: inline;
      color: var(--text-color);
      text-decoration: none;
      cursor: pointer;
    }

    .recipient-link:hover {
      text-decoration: underline;
    }

    .recipient-name {
      font-weight: 500;
    }

    .recipient-address {
      color: var(--text-muted);
    }
  `]}handleClick(){this.composeStore.openComposer({to:[this.address]})}render(){let e=this.name;e===this.address&&(e=``);let t=Et(this.address),r=Nt(this.address,this.i18nStore);return e?n`
        <a class="recipient-link" title="${this.address}" @click=${this.handleClick}>
          <bdi class="recipient-name">${e}</bdi>
          <span class="recipient-address">&lt;${t}&gt;</span>${r}
        </a>
      `:n`
        <a class="recipient-link" title="${this.address}" @click=${this.handleClick}>
          ${t}${r}
        </a>
      `}};M([d({context:oa})],Xs.prototype,`composeStore`,void 0),M([d({context:O})],Xs.prototype,`i18nStore`,void 0),M([c({type:String})],Xs.prototype,`name`,void 0),M([c({type:String})],Xs.prototype,`address`,void 0),Xs=M([l(`alps-recipient-pill`)],Xs);var Zs=new Set([`png`,`jpg`,`jpeg`,`gif`,`webp`,`svg`,`avif`,`bmp`,`ico`,`tiff`,`tif`,`heic`,`heif`]),Qs=new Set([`pdf`]),$s=new Set([`doc`,`docx`,`odt`,`rtf`,`pages`,`dotx`,`docm`]),ec=new Set([`xls`,`xlsx`,`csv`,`tsv`,`ods`,`numbers`,`xlsm`]),tc=new Set([`ppt`,`pptx`,`odp`,`key`,`potx`,`ppsx`]),nc=new Set([`zip`,`tar`,`gz`,`rar`,`7z`,`bz2`,`xz`,`tgz`,`iso`,`dmg`,`pkg`,`deb`,`rpm`]),rc=new Set(`js.mjs.cjs.ts.mts.cts.jsx.tsx.json.json5.html.htm.css.scss.sass.less.py.go.rs.c.cpp.h.hpp.java.kt.sh.bash.zsh.yml.yaml.sql.xml.md.markdown.toml.ini.env.diff.patch.php.rb.swift.graphql.gql.proto.vue.svelte.rust`.split(`.`)),ic=new Set([`txt`,`text`,`log`,`nfo`,`sub`,`srt`]),ac=new Set([`mp3`,`wav`,`ogg`,`m4a`,`flac`,`aac`,`wma`,`aiff`,`opus`,`mid`,`midi`]),oc=new Set([`mp4`,`webm`,`mov`,`mkv`,`avi`,`wmv`,`flv`,`m4v`,`3gp`,`ogv`]),sc=new Set([`ics`,`ical`,`ifb`]),cc=new Set([`vcf`,`vcard`]);function lc(e){if(!e)return``;let t=e.lastIndexOf(`.`);return t===-1||t===e.length-1?``:e.slice(t+1).toLowerCase()}function uc(e,t){let n=(e||``).toLowerCase().trim(),r=lc(t);if(n===`application/pdf`||Qs.has(r))return{category:`pdf`,icon:`filePdf`,themeClass:`type-pdf`,color:`#ef4444`,previewKind:`pdf`,isImage:!1,isPdf:!0,isAudio:!1,isVideo:!1,isPreviewable:!0};if(n.startsWith(`image/`)||Zs.has(r))return{category:`image`,icon:`image`,themeClass:`type-image`,color:`#10b981`,previewKind:`image`,isImage:!0,isPdf:!1,isAudio:!1,isVideo:!1,isPreviewable:!0};if(n.startsWith(`audio/`)||ac.has(r))return{category:`audio`,icon:`fileAudio`,themeClass:`type-audio`,color:`#f59e0b`,previewKind:`audio`,isImage:!1,isPdf:!1,isAudio:!0,isVideo:!1,isPreviewable:!0};if(n.startsWith(`video/`)||oc.has(r))return{category:`video`,icon:`fileVideo`,themeClass:`type-video`,color:`#f43f5e`,previewKind:`video`,isImage:!1,isPdf:!1,isAudio:!1,isVideo:!0,isPreviewable:!0};if(rc.has(r)||n===`application/json`||n===`application/ld+json`||n===`application/xml`||n===`application/javascript`||n===`text/javascript`||n===`text/css`||n===`text/html`||n===`text/markdown`||n===`text/x-python`||n===`text/x-shellscript`)return{category:`code`,icon:`fileCode`,themeClass:`type-code`,color:`#8b5cf6`,previewKind:`text`,isImage:!1,isPdf:!1,isAudio:!1,isVideo:!1,isPreviewable:!0};if(ec.has(r)||n.includes(`spreadsheet`)||n.includes(`excel`)||n===`text/csv`||n===`text/tab-separated-values`){let e=r===`csv`||r===`tsv`||n===`text/csv`||n===`text/tab-separated-values`;return{category:`spreadsheet`,icon:`fileXls`,themeClass:`type-spreadsheet`,color:`#059669`,previewKind:e?`text`:`none`,isImage:!1,isPdf:!1,isAudio:!1,isVideo:!1,isPreviewable:e}}return $s.has(r)||n.includes(`word`)||n.includes(`officedocument.wordprocessingml`)||n===`application/rtf`?{category:`document`,icon:`fileDoc`,themeClass:`type-document`,color:`#3b82f6`,previewKind:`none`,isImage:!1,isPdf:!1,isAudio:!1,isVideo:!1,isPreviewable:!1}:tc.has(r)||n.includes(`presentation`)||n.includes(`powerpoint`)?{category:`presentation`,icon:`filePpt`,themeClass:`type-presentation`,color:`#f59e0b`,previewKind:`none`,isImage:!1,isPdf:!1,isAudio:!1,isVideo:!1,isPreviewable:!1}:nc.has(r)||n.includes(`zip`)||n.includes(`tar`)||n.includes(`compressed`)||n.includes(`archive`)?{category:`archive`,icon:`fileArchive`,themeClass:`type-archive`,color:`#64748b`,previewKind:`none`,isImage:!1,isPdf:!1,isAudio:!1,isVideo:!1,isPreviewable:!1}:sc.has(r)||n===`text/calendar`?{category:`calendar`,icon:`calendarBlank`,themeClass:`type-calendar`,color:`#0ea5e9`,previewKind:`text`,isImage:!1,isPdf:!1,isAudio:!1,isVideo:!1,isPreviewable:!0}:cc.has(r)||n===`text/vcard`||n===`text/x-vcard`?{category:`contact`,icon:`user`,themeClass:`type-contact`,color:`#14b8a6`,previewKind:`text`,isImage:!1,isPdf:!1,isAudio:!1,isVideo:!1,isPreviewable:!0}:ic.has(r)||n.startsWith(`text/`)?{category:`text`,icon:`fileText`,themeClass:`type-text`,color:`#6b7280`,previewKind:`text`,isImage:!1,isPdf:!1,isAudio:!1,isVideo:!1,isPreviewable:!0}:{category:`generic`,icon:`file`,themeClass:`type-generic`,color:``,previewKind:`none`,isImage:!1,isPdf:!1,isAudio:!1,isVideo:!1,isPreviewable:!1}}var dc=1<<20,fc=class extends y{constructor(...e){super(...e),this.attachment=null,this.downloadUrl=``,this.fallbackName=`Unknown attachment`,this.removable=!1,this.compact=!1,this.imgError=!1}willUpdate(e){e.has(`attachment`)&&(this.imgError=!1)}static{this.styles=[k,r`
    .attachment-chip {
      display: inline-flex;
      align-items: center;
      width: 100%;
      min-width: 0;
      max-width: 100%;
      box-sizing: border-box;
      gap: 8px;
      /* The type square sits as far from the border as it does from the top. */
      padding: 4px;
      padding-inline-end: 8px;
      border: 1px solid var(--border-color);
      border-radius: var(--radius-md, 6px);
      background: var(--bg-primary);
      color: var(--text-color);
      text-decoration: none;
      font-size: 13px;
      transition: all 0.2s ease;
      position: relative;
      overflow: hidden;
    }

    .progress-bar {
      position: absolute;
      inset-inline-start: 0;
      top: 0;
      bottom: 0;
      width: var(--progress, 0%);
      /* A tint of the theme's accent. It was --bg-selected at 30%: #EFF6FF
         over a white pill, a fill drawn at the right width that nobody could
         see. 18% is what the palest accent, ocean-light's, needs to stand out
         from its pill; attachment-pill-progress.test.ts checks every theme. */
      background: color-mix(in srgb, var(--accent-color, #2563eb) 18%, transparent);
      transition: width 0.1s linear;
      pointer-events: none;
      z-index: 0;
    }

    .attachment-icon, .attachment-name, .attachment-size, .remove-btn {
      position: relative;
      z-index: 1;
    }

    :host([compact]) .attachment-chip {
      padding: 2px 4px;
      border-radius: var(--radius-sm, 4px);
      gap: 6px;
    }

    .attachment-icon {
      color: var(--text-muted);
      flex-shrink: 0;
      display: flex;
    }

    .icon {
      width: 16px;
      height: 16px;
      fill: currentColor;
    }

    :host([compact]) .icon {
      width: 16px;
      height: 16px;
    }

    .attachment-name {
      font-weight: 500;
      flex: 1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    :host([compact]) .attachment-name {
      flex: 1 auto;
      font-size: 12px;
    }

    .attachment-size {
      font-size: 12px;
      color: var(--text-muted);
      flex-shrink: 0;
    }

    :host([compact]) .attachment-size {
      font-size: 11px;
    }

    /* A file whose upload the server no longer holds: it has to be added again. */
    .attachment-size.missing {
      color: var(--error, #ef4444);
    }

    .remove-btn {
      background: none;
      border: none;
      color: var(--text-muted);
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 3px;
      border-radius: var(--radius-sm, 4px);
      margin-inline-end: -4px;
    }

    .remove-btn:hover {
      color: var(--text-color);
    }

    .remove-btn .icon {
      width: 14px;
      height: 14px;
    }

    .attachment-chip { cursor: pointer; }

    .attachment-thumb {
      flex-shrink: 0;
      width: 22px;
      height: 22px;
      border-radius: var(--radius-sm, 4px);
      overflow: hidden;
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--bg-secondary);
      border: 1px solid var(--border-color);
      position: relative;
      z-index: 1;
    }
    .attachment-thumb img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .attachment-icon.typed {
      width: 22px;
      height: 22px;
      border-radius: var(--radius-sm, 4px);
      display: flex;
      align-items: center;
      justify-content: center;
    }
    /* A file type's own colour, on a tint of it. */
    .tinted {
      color: var(--type-color);
      background: color-mix(in srgb, var(--type-color) 12%, transparent);
    }
    :host([compact]) .attachment-thumb,
    :host([compact]) .attachment-icon.typed {
      width: 18px;
      height: 18px;
    }
    .preview-btn {
      background: none;
      border: none;
      color: var(--text-muted);
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 3px;
      border-radius: var(--radius-sm, 4px);
      position: relative;
      z-index: 1;
    }
    .preview-btn:hover {
      color: var(--text-primary);
      background: var(--bg-secondary);
    }
    .preview-btn .icon {
      width: 14px;
      height: 14px;
    }
  `]}get name(){let e=this.attachment;return e.Filename||e.filename||e.name||this.fallbackName}typeInfo(){let e=this.attachment;return uc(e.MIMEType||e.contentType||e.type,this.name)}uploadProgress(e,t){return this.i18nStore?.t(`attachment.uploadProgress`,{percent:e,size:Qe(t,this.i18nStore)})||`${e}% of ${Qe(t,this.i18nStore)}`}_handlePreview(e){!this.removable&&this.downloadUrl&&this.typeInfo().isPreviewable&&(e.preventDefault(),e.stopPropagation(),this.dispatchEvent(new CustomEvent(`preview-attachment`,{bubbles:!0,composed:!0,detail:{attachment:this.attachment}})))}_handleRemove(e){e.preventDefault(),e.stopPropagation(),this.dispatchEvent(new CustomEvent(`remove-attachment`,{bubbles:!0,composed:!0,detail:{attachment:this.attachment}}))}render(){if(!this.attachment)return n``;let e=this.name,t=this.attachment.Size||this.attachment.size||0,r=this.attachment.uploading,i=this.attachment.progress||0,a=this.typeInfo(),s=!this.removable&&!!this.downloadUrl&&a.isPreviewable,c=a.isImage&&this.downloadUrl&&!this.imgError&&t<=dc,l=n`
      ${r?n`<div class="progress-bar" style="--progress: ${i}%"></div>`:``}
      ${c?n`
        <div class="attachment-thumb">
          <img src="${this.downloadUrl}" alt="" loading="lazy" @error=${()=>{this.imgError=!0}} />
        </div>
      `:n`
        <div
          class="attachment-icon typed ${a.themeClass} ${a.color?`tinted`:``}"
          style=${a.color?`--type-color: ${a.color}`:o}
        >${N(a.icon)}</div>
      `}
      <span class="attachment-name"><bdi>${e}</bdi></span>
      ${this.attachment.missing?n`
        <span class="attachment-size missing">${this.i18nStore?.t(`attachment.addAgain`)}</span>
      `:n`
        <span class="attachment-size"><bdi>${r?this.uploadProgress(i,t):Qe(t,this.i18nStore)}</bdi></span>
      `}
      ${s?n`
        <button class="preview-btn" @click=${this._handlePreview} title="${this.i18nStore?.t(`attachment.preview`)}">
          ${N(`eye`)}
        </button>
      `:``}
      ${this.removable?n`
        <button class="remove-btn" @click=${this._handleRemove} title="${this.i18nStore?.t(`attachment.remove`)}">
          ${N(`x`)}
        </button>
      `:``}
    `;return this.downloadUrl?n`
        <a href="${this.downloadUrl}" download="${e}" class="attachment-chip" title="${e}" @click=${this._handlePreview}>
          ${l}
        </a>
      `:n`
        <div class="attachment-chip" title="${e}">
          ${l}
        </div>
      `}};M([d({context:O})],fc.prototype,`i18nStore`,void 0),M([c({type:Object})],fc.prototype,`attachment`,void 0),M([c({type:String})],fc.prototype,`downloadUrl`,void 0),M([c({type:String})],fc.prototype,`fallbackName`,void 0),M([c({type:Boolean})],fc.prototype,`removable`,void 0),M([c({type:Boolean,reflect:!0})],fc.prototype,`compact`,void 0),M([h()],fc.prototype,`imgError`,void 0),fc=M([l(`alps-attachment-pill`)],fc);var pc=class extends y{constructor(...e){super(...e),this.attachments=[],this.mailbox=T,this.messageUid=``,this.removable=!1,this.composerMode=!1,this.totalBytes=0,this.maxBytes=0,this.attachmentsExpanded=!0,this.trayObserver=null,this.observedWrapper=null,this.reportedHeight=-1,this._reportTrayHeight=()=>{if(!this.composerMode)return;let e=this.shadowRoot?.querySelector(`.attachments-container`),t=0;if(e){let n=getComputedStyle(e),r=(parseFloat(n.borderTopWidth)||0)+(parseFloat(n.borderBottomWidth)||0),i=(parseFloat(n.paddingTop)||0)+(parseFloat(n.paddingBottom)||0),a=e.scrollHeight+r,o=parseFloat(n.maxHeight);t=Number.isFinite(o)?Math.min(a,o+(n.boxSizing===`border-box`?0:i+r)):a}t=Math.ceil(t),t!==this.reportedHeight&&(this.reportedHeight=t,this.dispatchEvent(new CustomEvent(`tray-height`,{detail:{height:t}})))},this._handleStoreChange=()=>{this.requestUpdate()}}connectedCallback(){super.connectedCallback(),window.addEventListener(`resize`,this._reportTrayHeight),this.updateComplete.then(()=>{this.isConnected&&this.i18nStore?.addEventListener(`change`,this._handleStoreChange)})}disconnectedCallback(){super.disconnectedCallback(),window.removeEventListener(`resize`,this._reportTrayHeight),this.i18nStore?.removeEventListener(`change`,this._handleStoreChange),this.trayObserver?.disconnect(),this.trayObserver=null,this.observedWrapper=null}updated(){if(!this.composerMode)return;let e=this.shadowRoot?.querySelector(`.attachments-wrapper`)??null;e!==this.observedWrapper&&typeof ResizeObserver<`u`&&(this.trayObserver??=new ResizeObserver(()=>this._reportTrayHeight()),this.observedWrapper&&this.trayObserver.unobserve(this.observedWrapper),e&&this.trayObserver.observe(e),this.observedWrapper=e),this._reportTrayHeight()}_sizeFigure(){let e=e=>Qe(e,this.i18nStore);if(this.composerMode)return this.maxBytes>0?`${e(this.totalBytes)} / ${e(this.maxBytes)}`:``;let t=this.attachments.reduce((e,t)=>e+(t.Size||t.size||0),0);return t>0?e(t):``}get resolvedMailbox(){if(this.mailbox)return this.mailbox;let e=window.location.hash.match(/^#\/mailbox\/([^/]+)/);return e?decodeURIComponent(e[1]):T}_openPreview(e){window.dispatchEvent(new CustomEvent(`open-attachment-preview`,{detail:{attachments:this.attachments,mailbox:this.resolvedMailbox,messageUid:this.messageUid,index:e}}))}toggleAttachments(){this.attachmentsExpanded=!this.attachmentsExpanded}_downloadAll(e){if(e.stopPropagation(),!this.attachments||this.attachments.length===0||!this.messageUid)return;let t=this.resolvedMailbox;this.attachments.forEach((e,n)=>{let r=Ar(t,this.messageUid,e);r&&setTimeout(()=>{let t=document.createElement(`a`);t.href=r,t.download=e.Filename||this.i18nStore?.t(`messageReader.unknownAttachment`)||`attachment`,document.body.appendChild(t),t.click(),document.body.removeChild(t)},n*200)})}static{this.styles=[k,r`
    :host {
      display: block;
      width: 100%;
    }

    .attachments-container {
      padding: 16px 24px;
      border-bottom: 1px solid var(--border-color);
      background: var(--bg-secondary);
      flex-shrink: 0;
      max-height: 30vh;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
    }

    .attachments-header {
      font-size: 13px;
      font-weight: 600;
      color: var(--text-muted);
      margin: 0;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      cursor: pointer;
    }

    .attachments-title {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .attachments-header:hover {
      color: var(--text-color);
    }

    .icon {
      width: 18px;
      height: 18px;
      fill: currentColor;
    }

    .attachments-header .icon {
      width: 16px;
      height: 16px;
      transition: transform 0.3s ease;
    }

    .attachments-actions {
      display: flex;
      align-items: center;
      gap: 16px;
    }

    .download-all-btn {
      width: 16px;
      height: 16px;
      fill: currentColor;
      transition: transform 0.2s ease, color 0.2s ease;
      display: flex;
      align-items: center;
      justify-content: center;
      color: var(--text-muted);
    }

    .download-all-btn:hover {
      color: var(--text-color);
      transform: translateY(-1px);
    }

    .attachments-wrapper {
      display: grid;
      grid-template-rows: 0fr;
      transition: grid-template-rows 0.3s ease-out, margin 0.3s ease-out;
      margin: 0;
    }

    .attachments-wrapper.expanded {
      grid-template-rows: 1fr;
      margin-top: 12px;
    }

    .caret {
      transition: transform 0.3s ease;
    }

    .attachments-container.is-expanded .caret {
      transform: rotate(180deg);
    }

    .attachments-container.is-closed .caret {
      transform: rotate(0deg);
    }

    :host([composermode]) .attachments-container.is-expanded .caret {
      transform: rotate(0deg);
    }

    :host([composermode]) .attachments-container.is-closed .caret {
      transform: rotate(180deg);
    }

    .attachments-list {
      min-height: 0;
      overflow: hidden;
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
      gap: 8px;
    }

    /* The composer's tray stops at four rows of pills and half of a fifth, so
       one that scrolls shows it does. Uncapped, it took the message body's
       room row by row, down to nothing. */
    :host([composermode]) .attachments-container {
      border-bottom: none;
      border-top: 1px solid var(--border-color);
      padding: 8px 16px;
      max-height: min(30vh, 186px);
    }

    :host([composermode]) .attachments-list {
      grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
      gap: 8px;
    }

    :host([composermode]) .attachments-header {
      font-size: 11px;
    }

    /* In the composer the tray gives way before the message body does: where
       the window cannot grow by the tray's height, the host shrinks and the
       container scrolls, rather than squeezing the body out of sight. */
    :host([composermode]) {
      display: flex;
      flex-direction: column;
      min-height: 0;
    }

    :host([composermode]) .attachments-container {
      min-height: 0;
      flex-shrink: 1;
    }

    :host([composermode]) .attachments-header,
    :host([composermode]) .attachments-wrapper {
      flex-shrink: 0;
    }

    /* The header stays put while the pills scroll under it, so the size figure
       and the caret stay in reach. The pills lift their contents with z-index,
       which would paint them over the header as they pass under it. */
    :host([composermode]) .attachments-wrapper {
      isolation: isolate;
    }

    :host([composermode]) .attachments-header {
      position: sticky;
      top: -8px;
      z-index: 1;
      margin: -8px 0 0;
      padding: 8px 0 0;
      background: var(--bg-secondary);
    }

    .attachments-size {
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }

    .attachments-size.over {
      color: var(--error, #ef4444);
    }

    @media (max-width: 768px) {
      .attachments-container {
        border-bottom: none;
        border-top: 1px solid var(--border-color);
      }

      .attachments-container.is-expanded .caret {
        transform: rotate(0deg);
      }

      .attachments-container.is-closed .caret {
        transform: rotate(180deg);
      }

      .attachments-list {
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      }
    }
  `]}render(){if(!this.attachments||this.attachments.length===0)return n``;let e=this._sizeFigure();return n`
      <div class="attachments-container ${this.attachmentsExpanded?`is-expanded`:`is-closed`}">
        <div class="attachments-header" @click=${this.toggleAttachments}>
          <div class="attachments-title">
            <span>${this.i18nStore?.t(`messageReader.attachments`)} (${this.attachments.length})</span>
          </div>
          <div class="attachments-actions">
            ${e?n`
              <span class="attachments-size ${this.composerMode&&this.totalBytes>this.maxBytes?`over`:``}"
                ><bdi>${e}</bdi></span>
            `:``}
            ${this.composerMode?``:n`
              <div 
                class="download-all-btn" 
                title=${this.i18nStore?.t(`messageReader.downloadAllAttachments`)} 
                @click=${this._downloadAll}
              >
                ${N(`downloadSimple`)}
              </div>
            `}
            <div class="icon caret">
              ${N(`caretDown`)}
            </div>
          </div>
        </div>
        <div class="attachments-wrapper ${this.attachmentsExpanded?`expanded`:``}">
          <div class="attachments-list">
            ${this.attachments.map((e,t)=>{let r=this.messageUid?Ar(this.resolvedMailbox,this.messageUid,e):``;return n`
                <alps-attachment-pill
                  .attachment=${e}
                  .downloadUrl=${r}
                  .fallbackName=${this.i18nStore?.t(`messageReader.unknownAttachment`)}
                  .removable=${this.removable}
                  .compact=${this.composerMode}
                  @preview-attachment=${e=>{e.stopPropagation(),this._openPreview(t)}}
                ></alps-attachment-pill>
              `})}
          </div>
        </div>
      </div>
    `}};M([d({context:O})],pc.prototype,`i18nStore`,void 0),M([c({type:Array})],pc.prototype,`attachments`,void 0),M([c({type:String})],pc.prototype,`mailbox`,void 0),M([c({type:String})],pc.prototype,`messageUid`,void 0),M([c({type:Boolean})],pc.prototype,`removable`,void 0),M([c({type:Boolean,reflect:!0})],pc.prototype,`composerMode`,void 0),M([c({type:Number})],pc.prototype,`totalBytes`,void 0),M([c({type:Number})],pc.prototype,`maxBytes`,void 0),M([h()],pc.prototype,`attachmentsExpanded`,void 0),pc=M([l(`alps-attachment-list`)],pc);var mc=class extends y{constructor(...e){super(...e),this.mailboxes=[],this.currentMailbox=``,this.noActionBox=!1,this.noSearchBox=!1,this.filterQuery=``,this.isMove=!0}static{this.styles=[k,r`
    :host {
      display: inline-block;
    }

    alps-popup {
      display: block;
      width: 100%;
    }

    .selector-container {
      display: flex;
      flex-direction: column;
      width: 240px;
    }

    .search-box {
      padding: 8px 12px;
      border-bottom: 1px solid var(--border-color, #e5e7eb);
    }

    .action-box {
      padding: 10px 12px 6px;
      border-bottom: 1px solid var(--border-color, #e5e7eb);
      background-color: var(--bg-secondary, #f9fafb);
      display: flex;
      flex-direction: row;
      gap: 16px;
      margin-top: -4px; /* offset popup padding at top */
      border-radius: var(--radius-md, 6px) var(--radius-md, 6px) 0 0;
    }

    .action-box label {
      font-size: 13px;
      font-weight: 500;
      color: var(--text-primary, #111827);
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 6px;
      user-select: none;
    }

    .folder-list {
      max-height: 250px;
      overflow-y: auto;
      padding: 4px 0 0 0;
      margin-bottom: -4px; /* offset the bottom padding of the popup */
    }

    .folder-item {
      display: flex;
      align-items: center;
      gap: 8px;
      width: 100%;
      height: 36px;
      padding: 0 12px;
      box-sizing: border-box;
      font-size: 13px;
      color: var(--text-primary, #111827);
      background: none;
      border: none;
      cursor: pointer;
      text-align: start;
      transition: background-color 0.2s;
    }

    .folder-item:hover {
      background-color: var(--hover-color, #f3f4f6);
    }

    .folder-item svg {
      width: 16px;
      height: 16px;
      fill: currentColor;
      color: var(--text-secondary, #4b5563);
      flex-shrink: 0;
    }

    .folder-name {
      flex: 1;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .no-results {
      padding: 12px;
      text-align: center;
      font-size: 13px;
      color: var(--text-muted, #6b7280);
      font-style: italic;
    }

    input[type="radio"] {
      cursor: pointer;
      margin: 0;
    }
  `]}_handleFilter(e){this.filterQuery=e.target.value}async _handleSelect(e){let t=this.popup,n=t?.openState;t?.close(),n&&await t.updateComplete,this.dispatchEvent(new CustomEvent(`folder-selected`,{detail:{folderName:e,isMove:this.isMove},bubbles:!0,composed:!0}))}_handlePopupToggle(){this.filterQuery=``,setTimeout(()=>{this.filterInput&&this.filterInput.focus()},50)}render(){let e=this.filterQuery.toLowerCase(),t=this.mailboxes.filter(e=>Ge(e,`i`)).map(e=>e.Name||e.Mailbox||``).filter(e=>e!==``&&e!==this.currentMailbox).map(e=>({name:e,caption:Je(e,this.i18nStore,this.mailboxes)})).filter(({name:t,caption:n})=>t.toLowerCase().includes(e)||n.toLowerCase().includes(e));return n`
      <alps-popup align="end" @click=${this._handlePopupToggle}>
        <slot name="trigger" slot="trigger"></slot>
        
        <div class="selector-container" @click=${e=>e.stopPropagation()}>
          ${this.noActionBox?``:n`
          <div class="action-box">
            <label>
              <input 
                type="radio" 
                name="folderAction"
                .checked=${this.isMove}
                @change=${()=>this.isMove=!0}
              />
              ${this.i18nStore?.t(`folderSelector.actionMove`)}
            </label>
            <label>
              <input 
                type="radio" 
                name="folderAction"
                .checked=${!this.isMove}
                @change=${()=>this.isMove=!1}
              />
              ${this.i18nStore?.t(`folderSelector.actionCopy`)}
            </label>
          </div>
          `}
          
          ${this.noSearchBox?``:n`
            <div class="search-box">
              <alps-input
                class="search-input"
                label=${this.i18nStore?.t(`folderSelector.filter`)??``}
                placeholder=${this.i18nStore?.t(`folderSelector.filter`)??``}
                .value=${this.filterQuery}
                @input=${this._handleFilter}
              ></alps-input>
            </div>
          `}
          
          <div class="folder-list">
            ${t.length>0?t.map(({name:e,caption:t})=>n`
              <button class="folder-item" title=${e} @click=${()=>this._handleSelect(e)}>
                ${N(`folder`)}
                <span class="folder-name"><bdi>${t}</bdi></span>
              </button>
            `):n`
              <div class="no-results">${this.i18nStore?.t(`folderSelector.noResults`)}</div>
            `}
          </div>
        </div>
      </alps-popup>
    `}};M([d({context:O})],mc.prototype,`i18nStore`,void 0),M([c({type:Array})],mc.prototype,`mailboxes`,void 0),M([c({type:String})],mc.prototype,`currentMailbox`,void 0),M([c({type:Boolean})],mc.prototype,`noActionBox`,void 0),M([c({type:Boolean})],mc.prototype,`noSearchBox`,void 0),M([h()],mc.prototype,`filterQuery`,void 0),M([h()],mc.prototype,`isMove`,void 0),M([s(`alps-popup`)],mc.prototype,`popup`,void 0),M([s(`alps-input.search-input`)],mc.prototype,`filterInput`,void 0),mc=M([l(`alps-folder-selector-popup`)],mc);var hc=class extends y{constructor(...e){super(...e),this.verified=!1,this.failed=!1}static{this.styles=r`
    :host {
      display: inline-flex;
      flex-shrink: 0;
      vertical-align: middle;
    }

    .badge {
      display: inline-flex;
    }

    .verified {
      color: var(--success, #10b981);
    }

    .failed {
      color: var(--error, #ef4444);
    }

    svg {
      width: 16px;
      height: 16px;
      fill: currentColor;
    }
  `}render(){let e=this.verified?`verified`:this.failed?`failed`:``;if(!e)return o;let t=e===`verified`?this.i18nStore?.t(`messageReader.verifiedSender`)||`Verified Sender`:this.i18nStore?.t(`messageReader.unverifiedSender`)||`Unverified Sender`;return n`
      <span class="badge ${e}" role="img" aria-label=${t} title=${t}>
        ${N(e===`verified`?`verifiedBadge`:`authFailedBadge`)}
      </span>
    `}};M([d({context:O})],hc.prototype,`i18nStore`,void 0),M([c({type:Boolean})],hc.prototype,`verified`,void 0),M([c({type:Boolean})],hc.prototype,`failed`,void 0),hc=M([l(`alps-sender-auth-badge`)],hc);var gc=class extends y{constructor(...e){super(...e),this.color=``}static{this.styles=r`
    :host {
      display: inline-block;
      flex: none;
      inline-size: var(--color-dot-size, 10px);
      block-size: var(--color-dot-size, 10px);
      border-radius: var(--round-radius, 50%);
      background: var(--color-dot-color, transparent);
      forced-color-adjust: none;
    }
  `}willUpdate(e){e.has(`color`)&&this.style.setProperty(`--color-dot-color`,this.color||`transparent`)}render(){return o}};M([c({type:String})],gc.prototype,`color`,void 0),gc=M([l(`alps-color-dot`)],gc);var _c=[`$label1`,`$label2`,`$label3`,`$label4`,`$label5`];function vc(e,t){let n=Pe(e||``,t),r=n===`trash`,i=n===`drafts`,a=(e||``).toLowerCase()===Ie(t).toLowerCase();return{isDrafts:i,archive:n!==`archive`&&!r&&!i,reportSpam:n!==`junk`&&!r&&!i&&!a,notSpam:n===`junk`,readToggle:!r&&!a}}var yc=r`
  .tags-popup .dropdown-item.active svg {
    margin-inline-start: auto;
    color: var(--text-secondary, #9ca3af);
  }

  /* A tag's colour, as its pill in the list wears it. */
  .tag-dot {
    --color-dot-size: 12px;
    margin-inline-end: 12px;
    opacity: 0.9;
  }

  .toolbar-separator {
    width: 1px;
    height: 20px;
    background: var(--border-color);
    margin: 0 8px;
  }
`;function bc(e){let{i18nStore:t,starred:r}=e,i=vc(e.mailbox,e.mailboxes),a=t?.t(e.marksRead?`messageReader.markRead`:`messageReader.markUnread`),s=(e,t)=>{e.currentTarget.closest(`alps-popup`)?.close(),t()};return n`
    ${i.archive?n`
    <alps-icon-btn title=${t?.t(`messageReader.archive`)} @click=${()=>e.onAction(`archive`)} icon="archiveBox"></alps-icon-btn>
    `:``}
    ${i.reportSpam?n`
    <alps-icon-btn class="desktop-only" title=${t?.t(`messageReader.reportSpam`)} @click=${()=>e.onAction(`reportSpam`)} icon="warningDiamond"></alps-icon-btn>
    `:``}
    ${i.notSpam?n`
    <alps-icon-btn class="desktop-only" title=${t?.t(`messageReader.notSpam`)} @click=${()=>e.onAction(`notSpam`)} icon="notSpam"></alps-icon-btn>
    `:``}
    <alps-icon-btn title=${e.deleteTitle??o} @click=${()=>e.onAction(`delete`)} icon="trash"></alps-icon-btn>
    <alps-folder-selector-popup
      class="desktop-only"
      .mailboxes=${e.mailboxes}
      .currentMailbox=${e.mailbox}
      @folder-selected=${t=>e.onAction(t.detail.isMove?`moveTo`:`copyTo`,t.detail.folderName)}
    >
      <alps-icon-btn slot="trigger" title=${t?.t(`messageReader.moveTo`)} icon="folderOpen"></alps-icon-btn>
    </alps-folder-selector-popup>

    <div class="toolbar-separator"></div>

    ${i.readToggle?n`
    <alps-icon-btn title=${a} @click=${()=>e.onAction(`markUnread`)} icon=${e.marksRead?`envelopeOpen`:`envelopeUnread`}></alps-icon-btn>
    `:``}
    ${r===void 0?``:n`
    <alps-icon-btn class="desktop-only" ?active=${r} title=${t?.t(`messageReader.star`)} @click=${()=>e.onAction(`star`)} icon=${r?`starFourFill`:`starFour`}></alps-icon-btn>
    `}

    <alps-popup align="start" class="tags-popup">
      <alps-icon-btn slot="trigger" class="desktop-only" title=${t?.t(`messageReader.tags`)} icon="tag"></alps-icon-btn>
      ${_c.map(r=>n`
        <button class="dropdown-item ${e.hasTag(r)?`active`:``}" @click=${t=>s(t,()=>e.onTag(r))}>
          <alps-color-dot class="tag-dot" color=${wt(r)}></alps-color-dot>
          <span class="item-text">${kt(r,t)}</span>
        </button>
      `)}
      ${e.otherTags?.length?n`
        <div class="dropdown-divider"></div>
        ${e.otherTags.map(r=>n`
          <button class="dropdown-item active" title=${t?.t(`messageReader.removeTag`)} @click=${t=>s(t,()=>e.onTag(r))}>
            <alps-color-dot class="tag-dot" color=${wt(r)}></alps-color-dot>
            <span class="item-text">${kt(r,t)}</span>
            ${N(`x`)}
          </button>
        `)}
      `:``}
      <div class="dropdown-divider"></div>
      <button class="dropdown-item text-danger" @click=${t=>s(t,e.onRemoveAllTags)}>
        <span class="item-text">${t?.t(`messageReader.removeAllTags`)}</span>
      </button>
    </alps-popup>
  `}var xc=`alps_msg_`,Sc=18e5,Cc=0;typeof window<`u`&&window.addEventListener(`session-cleared`,()=>{Cc++});function wc(){try{let e=[];for(let t=0;t<sessionStorage.length;t++){let n=sessionStorage.key(t);n&&n.startsWith(xc)&&e.push(n)}e.forEach(e=>sessionStorage.removeItem(e))}catch(e){D.error(`Failed to clear message cache`,e)}}var q={generation(){return Cc},get(e,t,n=`html`){try{let r=`${xc}${e}_${t}_${n}`,i=sessionStorage.getItem(r);if(!i)return null;let a=JSON.parse(i);return Date.now()-a.timestamp>Sc?(sessionStorage.removeItem(r),null):a}catch(e){return D.error(`Failed to read message cache`,e),null}},set(e,t,n,r){try{let i=`${xc}${e}_${t}_${n}`,a={...r,timestamp:Date.now()},o=JSON.stringify(a);if(o.length>2097152){console.warn(`Message ${t} is too large to cache (${Math.round(o.length/1024)}KB)`);return}sessionStorage.setItem(i,o)}catch(i){if(i instanceof DOMException&&(i.name===`QuotaExceededError`||i.code===22)){console.warn(`Session storage quota exceeded, clearing cache and retrying...`),wc();try{let i=`${xc}${e}_${t}_${n}`,a={...r,timestamp:Date.now()};sessionStorage.setItem(i,JSON.stringify(a))}catch(e){D.error(`Failed to write message cache even after clearing`,e)}}else D.error(`Failed to write message cache`,i)}},clear(){Cc++,wc()}},Tc=`data-alps-quote`;function Ec(e){return e?e.filter(e=>e?.Mailbox&&e?.Host).map(e=>It(e.Name,`${e.Mailbox}@${e.Host}`)):[]}var Dc=e=>Te(`${e?.Mailbox??``}@${e?.Host??``}`),Oc=e=>{let t=e.trim(),n=t.lastIndexOf(`<`),r=t.endsWith(`>`)&&n!==-1?t.slice(n+1,-1):t;return Te(r)};function kc(e,t,n,r,i,a=`auto`,o=`auto`,s=[]){let c=t?.Envelope?.Subject||``,l=c;l=e===`forward`?l.toLowerCase().startsWith(`fwd:`)?l:`Fwd: ${l}`:l.toLowerCase().startsWith(`re:`)?l:`Re: ${l}`;let u=[],d=[];if(e===`reply`||e===`replyAll`){let n=t?.Envelope??{},r=new Set(s.filter(Boolean).map(Oc)),i=new Set,a=e=>(e||[]).filter(e=>{if(!e?.Mailbox||!e?.Host)return!1;let t=Dc(e);return r.has(t)||i.has(t)?!1:(i.add(t),!0)}),o=n.ReplyTo?.length>0?n.ReplyTo:n.From,c=a(o);(e===`replyAll`||c.length===0)&&(c=[...c,...a(n.To)]);let l=e===`replyAll`?a(n.Cc):[];c.length===0&&([c,l]=[l,[]]),u=c.length>0?Ec(c):Ec(o),d=Ec(l)}let f=t?.Envelope?.Date?rt(t.Envelope.Date,a,o):``,p=e=>Ot(se(`${e.Mailbox}@${e.Host}`)).text,m=t?.Envelope?.From?.[0],h=m?.Mailbox&&m?.Host?p(m):``,g=se(m?.Name||h||`Unknown Sender`),_=(t?.Envelope?.To||[]).map(e=>e.Name?`${se(e.Name)} <${p(e)}>`:p(e)).join(`, `),v=`On ${f}, ${g} wrote:`;e===`forward`&&(v=`---------- Forwarded message ---------\nFrom: ${g} <${h}>\nDate: ${f}\nSubject: ${c}\nTo: ${_}\n`);let y=`\n\n${v}\n`+n.split(`
`).map(e=>`> ${e}`).join(`
`),b=$t(g),x=$t(h),ee=$t(c),te=$t(f),S=i&&r?Rt(r):``,ne=$t(n).replace(/\n/g,`<br>`),C=Kt()(new DOMParser().parseFromString(S||ne,`text/html`).body)??`ltr`,re=C===`rtl`?`margin:0px 0.8ex 0px 0px;border-right:1px solid rgb(204,204,204);padding-right:1ex`:`margin:0px 0px 0px 0.8ex;border-left:1px solid rgb(204,204,204);padding-left:1ex`,ie=``;return ie=S?e===`forward`?`<br><br><div class="gmail_quote" ${Tc} dir="auto"><div dir="ltr" class="gmail_attr">---------- Forwarded message ---------<br>From: ${b} &lt;${x}&gt;<br>Date: ${te}<br>Subject: ${ee}<br>To: ${$t(_)}<br></div><br>${S}</div>`:`<br><br><div class="gmail_quote" ${Tc} dir="auto"><div dir="ltr" class="gmail_attr">On ${te}, ${b} wrote:<br></div><blockquote class="gmail_quote" dir="${C}" style="${re}">${S}</blockquote></div>`:`<br><br><div class="gmail_quote" dir="auto"><div dir="ltr" class="gmail_attr">${$t(v).replace(/\n/g,`<br>`)}<br></div><blockquote class="gmail_quote" dir="${C}" style="${re}">${ne}</blockquote></div>`,{subject:l,to:u,cc:d,quotedText:y,quotedHtml:ie}}var Ac=!1;function jc(){Ac=!0}function Mc(){return Ac}window.addEventListener(`user-logged-in`,()=>{Ac=!1});var Nc=`alps_last_active`,Pc=3e3;function Fc(e){try{return window.localStorage.getItem(e)}catch{return null}}function Ic(e,t){try{window.localStorage.setItem(e,t)}catch{}}function Lc(e){try{window.localStorage.removeItem(e)}catch{}}var Rc=new class{constructor(){this.events=[`mousedown`,`mousemove`,`keydown`,`scroll`,`touchstart`,`wheel`,`pointerdown`,`pointermove`,`click`,`input`,`focusin`],this.logoutMinutes=0,this.lastActivity=Date.now(),this.lastSync=0,this.lastPing=Date.now(),this.checkInterval=null,this.recordActivity=()=>{let e=Date.now();this.lastActivity=e,window.location.hash!==`#/login`&&window.location.hash!==``&&e-this.lastSync>=Pc&&(this.lastSync=e,Ic(Nc,String(e)))},this.handleActivity=()=>{this.recordActivity()},this.handleStorage=e=>{if(e.key===Nc&&e.newValue){let t=Number(e.newValue);Number.isFinite(t)&&t>this.lastActivity&&(this.lastActivity=t)}}}setLogoutTime(e){let t=this.logoutMinutes>0;this.logoutMinutes=e;let n=this.logoutMinutes>0;n&&!t?(this.attachEvents(),this.startInterval()):!n&&t?(this.detachEvents(),this.clearInterval()):n&&t&&this.recordActivity()}attachEvents(){this.lastSync=0,this.events.forEach(e=>{document.addEventListener(e,this.handleActivity,{capture:!0,passive:!0})}),window.addEventListener(`storage`,this.handleStorage),this.recordActivity()}detachEvents(){this.lastSync=0,this.events.forEach(e=>{document.removeEventListener(e,this.handleActivity,{capture:!0})}),window.removeEventListener(`storage`,this.handleStorage)}trackIframe(e){try{let t=e.contentDocument;if(!t)return;this.events.forEach(e=>{t.addEventListener(e,this.handleActivity,{capture:!0,passive:!0})})}catch{}}startInterval(){this.clearInterval(),this.checkInterval=setInterval(()=>this.checkTimeout(),3e4)}clearInterval(){this.checkInterval&&=(clearInterval(this.checkInterval),null)}checkTimeout(){if(this.logoutMinutes<=0)return;if(window.location.hash===`#/login`||window.location.hash===``){this.recordActivity();return}let e=this.lastActivity,t=Number(Fc(Nc));Number.isFinite(t)&&t>e&&(e=t,this.lastActivity=t);let n=Date.now()-e;n>=this.logoutMinutes*60*1e3?this.logout():n<3e5&&Date.now()-this.lastPing>3e5&&this.pingBackend()}async pingBackend(){this.lastPing=Date.now();try{await fetch(`/session`)}catch{}}rearm(){this.lastActivity=Date.now(),this.lastPing=Date.now(),this.lastSync=0,this.logoutMinutes>0&&(this.attachEvents(),this.startInterval())}async logout(){this.clearInterval(),this.detachEvents();let e=!1;if(this.onBeforeLogout)try{await this.onBeforeLogout()}catch(t){t instanceof tn?(t.keepRecoveryCopy(),e=!0):D.error(`Failed to run onBeforeLogout hook`,t)}try{Lc(Nc),Uo(e?`inactivitySignedOutDraftsKept`:`inactivitySignedOut`),jc();try{await fetch(`/session`,{method:`DELETE`,headers:{"X-Requested-With":`XMLHttpRequest`}})}catch(e){D.error(`Sign-out request failed; ending the session locally anyway`,e)}q.clear(),we(),window.dispatchEvent(new CustomEvent(`session-cleared`)),window.location.hash=`#/login`}catch(e){D.error(`Failed to auto sign out`,e)}finally{this.rearm()}}};function zc(e,t){if(!e.contentDocument||!e.contentDocument.body)return;let n=e.contentDocument.getElementById(`dark-mode-override`);n&&n.remove();let r=t&&document.body.classList.contains(`theme-dark`);if(Qt(e.contentDocument,r?`dark`:`light`),r){let t=window.getComputedStyle(document.documentElement).getPropertyValue(`--bg-primary`).trim()||`#1f2937`,n=window.getComputedStyle(document.documentElement).getPropertyValue(`--text-primary`).trim()||`#f9fafb`,r=window.getComputedStyle(document.documentElement).getPropertyValue(`--accent-color`).trim()||`#3b82f6`,i=window.getComputedStyle(document.documentElement).getPropertyValue(`--border-color`).trim()||`#374151`,a=e.contentDocument.createElement(`style`);a.id=`dark-mode-override`,a.textContent=`
      body {
        background-color: ${t} !important;
        color: ${n} !important;
      }
      /* Make all layout elements transparent so theme background shows through */
      table, tr, td, tbody, thead, div, p, span, section, article, header, footer, blockquote {
        background-color: transparent !important;
      }
      /* Ensure all standard text containers inherit readable text color. A
         cell takes its colour from its table, so the table's goes too. */
      table, thead, tbody, tfoot, tr, td, div, p, span, h1, h2, h3, h4, h5, h6, font {
        color: inherit !important;
      }
      /* Style links to use the theme's accent color */
      a {
        color: ${r} !important;
      }
      /* Ensure list elements are clean and transparent */
      ul, ol, li {
        background-color: transparent !important;
        color: inherit !important;
      }
      /* Style horizontal rules/lines */
      hr {
        border-color: ${i} !important;
      }
    `,e.contentDocument.head.appendChild(a)}}function Bc(e,t){if(!e.contentDocument||!e.contentDocument.body)return;e.style.width=`100%`,e.contentDocument.addEventListener(`dragover`,e=>e.preventDefault()),e.contentDocument.addEventListener(`drop`,e=>e.preventDefault()),Rc.trackIframe(e),zc(e,t),e._ro&&e._ro.disconnect();let n=e.contentDocument,r=()=>{if(!e.contentDocument)return;let t=e.contentDocument.documentElement,n=e.contentDocument.body,r=Math.max(t?.scrollHeight||0,n?.scrollHeight||0);if(r>0){let t=parseFloat(e.style.height)||0;Math.abs(t-r)>2&&(e.style.height=`${Math.ceil(r)}px`)}};r();let i=new ResizeObserver(()=>r());i.observe(n.body),i.observe(n.documentElement),e._ro=i}function Vc(e){if(!e)return``;let t=new DOMParser().parseFromString(e,`text/html`);t.querySelectorAll(`script, style, noscript, head, template`).forEach(e=>e.remove());let n=new Set([`p`,`div`,`br`,`tr`,`li`,`h1`,`h2`,`h3`,`h4`,`h5`,`h6`,`blockquote`,`section`,`article`,`header`,`footer`,`pre`,`table`,`ul`,`ol`]),r=``,i=e=>{for(let t of Array.from(e.childNodes))if(t.nodeType===Node.TEXT_NODE)r+=t.textContent||``;else if(t.nodeType===Node.ELEMENT_NODE){let e=t,a=e.tagName.toLowerCase();if(a===`br`){r+=`
`;continue}i(e),n.has(a)&&(r+=`
`)}};return t.body&&i(t.body),r.replace(/\n{3,}/g,`

`).trim()}function Hc(e,t,n,r){if(!e)return n||r;let i=e;if(t?.toLowerCase()===`text/html`||e.trim().startsWith(`<`)||/<\/[a-zA-Z]+>/.test(e)||/<[a-zA-Z]+[^>]*>/.test(e))try{let t=new DOMParser().parseFromString(e,`text/html`);t.querySelectorAll(`style, script, head`).forEach(e=>e.remove());let n=e=>{if(e.nodeType===Node.TEXT_NODE)return e.textContent||``;if(e.nodeType===Node.ELEMENT_NODE){let t=e,r=t.tagName.toLowerCase();if(r===`br`)return` `;let i=``;for(let e=0;e<t.childNodes.length;e++)i+=n(t.childNodes[e]);return[`p`,`div`,`td`,`tr`,`th`,`li`,`h1`,`h2`,`h3`,`h4`,`h5`,`h6`,`section`,`article`,`blockquote`,`ol`,`ul`,`header`,`footer`].includes(r)?` `+i+` `:i}return``};i=n(t.body||t)}catch{i=e.replace(/<[^>]*>/g,` `)}else i=e.replace(/[\r\n\t]+/g,` `);let a=i.replace(/\s+/g,` `).trim();if(a){let e=a.substring(0,100);return a.length>100?e+`...`:e}return n?n.replace(/[\r\n\t\s]+/g,` `).trim():r}var Uc=/(?<![\p{L}\p{N}._%+@/-])(?:https?:\/\/|www\.|mailto:)|@/giu,Wc=/[\s<>"`\u0000-\u001f\u007f]/u,Gc=new Set([`.`,`,`,`;`,`:`,`!`,`?`,`'`,`*`]),Kc={")":`(`,"]":`[`,"}":`{`},qc=64,Jc=255,Yc=253,Xc=/[\p{L}\p{N}!#$%&'*+/=?^_`{|}~.-]/u,Zc=/[!#$&*/=?^`{|}~]/,Qc="'`*.",$c=/[\p{L}\p{N}.-]/u,el=/^(?:\p{L}{2,}|xn--[a-z0-9-]+)$/iu;function tl(e){let t=e.split(`.`);return t.length<2||t.some(e=>e===``||e.startsWith(`-`)||e.endsWith(`-`))?!1:el.test(t[t.length-1])}function nl(e,t,n){let r={"(":0,")":0,"[":0,"]":0,"{":0,"}":0};for(let i=t;i<n;i++)e[i]in r&&r[e[i]]++;for(;n>t;){let t=e[n-1];if(Gc.has(t)){n--;continue}let i=Kc[t];if(i&&r[t]>r[i])r[t]--,n--;else break}return n}function rl(e,t,n){let r=t;for(;r>n&&t-r<=qc;){let t=r-1,i=e.charCodeAt(t);if(i>=56320&&i<=57343&&t>n){let n=e.charCodeAt(t-1);n>=55296&&n<=56319&&t--}if(!Xc.test(e.slice(t,r)))break;r=t}if(t-r>qc)return null;for(;r<t&&Qc.includes(e[r]);)r++;let i=e.slice(r,t);if(i===``||i.endsWith(`.`)||Zc.test(i))return null;let a=t+1;for(;a<e.length&&a-t-1<=Jc;){let t=String.fromCodePoint(e.codePointAt(a));if(!$c.test(t))break;a+=t.length}if(a-t-1>Jc)return null;for(;a>t+1&&(e[a-1]===`.`||e[a-1]===`-`);)a--;return tl(e.slice(t+1,a))?{start:r,end:a}:null}function il(e,t,n){let r=t;for(;r<n&&!`/?#`.includes(e[r]);)if(e[r]===`@`||++r-t>Yc)return!1;for(;r>t&&(Gc.has(e[r-1])||e[r-1]in Kc);)r--;return e.slice(t,r).includes(`.`)}function al(e){let t=[],n=new RegExp(Uc.source,Uc.flags),r=0,i=-1,a=-1,o=t=>{if(t>=i&&t<a)return a;let n=t;for(;n<e.length&&!Wc.test(e[n]);)n++;return i=t,a=n,n},s;for(;(s=n.exec(e))!==null;){let i=s.index,a=s[0].toLowerCase();if(a===`@`){let a=rl(e,i,r);if(!a)continue;let o=e.slice(a.start,i),s=e.slice(i+1,a.end);t.push({...a,href:`mailto:${encodeURIComponent(o)}@${s}`,kind:`email`}),r=n.lastIndex=a.end;continue}let c=i+a.length,l=o(i);if(c>=l)continue;if(a===`www.`){if(!il(e,c,l))continue}else if(a!==`mailto:`&&!/[\p{L}\p{N}\[]/u.test(e[c]))continue;let u=nl(e,i,l);if(u<=c)continue;let d=e.slice(i,u);t.push({start:i,end:u,href:a===`www.`?`https://${d}`:d,kind:a===`mailto:`?`email`:`url`}),r=n.lastIndex=u}return t}function ol(e){let t=cl.get(e);if(t!==void 0)return t;let n=ll(e);return cl.size>=sl&&cl.delete(cl.keys().next().value),cl.set(e,n),n}var sl=32,cl=new Map;function ll(e){let t=al(e);if(t.length===0)return e;let r=[],i=0;for(let a of t){a.start>i&&r.push(e.slice(i,a.start));let t=e.slice(a.start,a.end);r.push(a.kind===`url`?n`<a href=${a.href} target="_blank" rel="noopener noreferrer">${t}</a>`:n`<a href=${a.href}>${t}</a>`),i=a.end}return i<e.length&&r.push(e.slice(i)),r}function ul(e){let t=[],n=``,r=!1;for(let i=0;i<e.length;i++){let a=e[i];r&&a===`\\`&&i+1<e.length?n+=a+e[++i]:(a===`"`&&(r=!r),a===`,`&&!r?(t.push(n),n=``):n+=a)}return t.push(n),t.map(e=>e.trim()).filter(e=>e!==``)}function dl(e){let t=e.trim();if(!/^mailto:/i.test(t))return null;let n=t.slice(7),r=n.indexOf(`?`),i=r<0?n:n.slice(0,r),a=r<0?``:n.slice(r+1);try{let e={to:ul(decodeURIComponent(i)),cc:[]};for(let t of a.split(`&`)){if(t===``)continue;let n=t.indexOf(`=`),r=decodeURIComponent(n<0?t:t.slice(0,n)).toLowerCase(),i=n<0?``:decodeURIComponent(t.slice(n+1));switch(r){case`to`:e.to.push(...ul(i));break;case`cc`:e.cc.push(...ul(i));break;case`subject`:e.subject??=i;break;case`body`:e.body??=i.replace(/\r\n?/g,`
`)}}return e}catch{return null}}function fl(e){let t={to:e.to,cc:e.cc};return e.subject&&(t.subject=e.subject),e.body&&(t.text=e.body,t.html=pl(e.body)),t}function pl(e){return e.split(`

`).map(e=>`<p style="white-space: pre-wrap">${e.split(`
`).map($t).join(`<br>`)}</p>`).join(``)}function ml(e,t){if(!t||e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;let n=e.target,r=typeof n?.closest==`function`?n.closest(`a[href]`):null;if(!r)return;let i=dl(r.getAttribute(`href`)??``);i&&(e.preventDefault(),t.openComposer(fl(i),{signature:`below`}))}function hl(e,t){e.contentDocument?.addEventListener(`click`,e=>ml(e,t()))}function gl(e){return e.setting===`always`||e.setting===`trusted`&&!!e.from&&e.verdictKnown&&!e.verdictFailed&&e.isTrusted(e.from)}function _l(e){return e.setting===`trusted`&&!!e.from&&e.verdictKnown&&!e.verdictFailed&&!e.isTrusted(e.from)}var vl=256;function yl(e,t){let n=[...(e??``).trim()].slice(0,vl).join(``).trim();return n.toLowerCase()===t.toLowerCase()?``:n}function bl(e){let t=e?.Envelope?.From?.[0];return t?.Mailbox&&t?.Host?`${t.Mailbox}@${t.Host}`:void 0}var xl=class extends y{constructor(...e){super(...e),this.showSenderAvatars=!0,this.canToggleRead=!1,this.offerAlwaysLoad=!1,this.addingSender=!1,this._handleSettingsChange=()=>{let e=this.settingsStore?.getState()?.themeIframeContent??!1;this.shadowRoot?.querySelectorAll(`iframe.reader-iframe`).forEach(t=>{zc(t,e)})}}static{this.styles=[k,Dt,r`
    :host {
      display: block;
      scroll-margin-top: 32px;
    }

    /* A message has no frame of its own: it runs the width of the pane, and
       a rule parts it from the next. A frame around each one, with a margin
       around that, was width taken from the message, most of all on a phone. */
    .thread-card {
      border-block-end: 1px solid var(--border-color);
      background: var(--bg-primary, #fff);
      overflow: hidden;
    }

    .thread-card-header {
      padding: 12px 16px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      cursor: pointer;
      user-select: none;
      background: var(--bg-primary, #fff);
      transition: background-color 0.2s ease;
    }

    .thread-card-header:hover {
      background: var(--bg-secondary, #fafafa);
    }

    .thread-card.expanded .thread-card-header {
      background: var(--bg-primary, #fff);
    }

    .thread-card-summary {
      display: flex;
      align-items: center;
      gap: 12px;
      flex: 1;
      min-width: 0;
    }

    .thread-card-sender {
      display: flex;
      flex-direction: column;
      justify-content: center;
      min-width: 0;
      max-width: 200px;
      line-height: 1.2;
    }

    .thread-card-sender-heading {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      min-width: 0;
    }

    .thread-card-sender-name {
      font-weight: 600;
      font-size: 14px;
      line-height: 1.25;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .thread-card-sender-address {
      font-size: 12px;
      font-weight: 400;
      line-height: 1.2;
      color: var(--text-muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .avatar-container {
      display: inline-flex;
      flex-shrink: 0;
    }

    .thread-card-snippet {
      font-size: 13px;
      color: var(--text-muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      flex: 1;
    }

    .thread-card-meta {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .thread-card-date {
      font-size: 12px;
      color: var(--text-muted);
      white-space: nowrap;
    }

    .thread-card-badge {
      font-size: 10px;
      padding: 2px 6px;
      border-radius: var(--radius-sm, 4px);
      background: var(--bg-secondary, #e5e7eb);
      color: var(--text-color, #374151);
      font-weight: 500;
      border: 1px solid var(--border-color);
    }

    .thread-card-body {
      padding: 0;
    }

    /* Under the sender, and part of the same message: no rule between. */
    .thread-card .reader-meta {
      padding-block: 0 12px;
      padding-inline: 16px;
      background: transparent;
    }

    .thread-card alps-attachment-list {
      width: auto !important;
      display: block;
      margin: 0;
    }

    .thread-card alps-banner {
      width: auto !important;
      display: block;
    }

    .thread-card.unread {
      background: var(--bg-unread, rgba(234, 179, 8, 0.08));
    }

    .thread-card.unread .thread-card-header {
      background: var(--bg-unread, rgba(234, 179, 8, 0.08)) !important;
    }

    .thread-card.unread .thread-card-header:hover {
      background: var(--bg-unread-hover, rgba(234, 179, 8, 0.12)) !important;
    }

    .thread-card-sender.unread .thread-card-sender-name {
      font-weight: 700;
    }

    .reader-recipients-block {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .reader-recipients {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 13px;
    }

    .reader-recipients-label {
      color: var(--text-muted);
      min-width: 48px;
      white-space: nowrap;
      flex-shrink: 0;
    }

    .reader-recipients-list {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      align-items: center;
    }

    .undisclosed-recipients {
      color: var(--text-muted);
      font-style: italic;
    }

    .message-content {
      position: relative;
    }

    .card-loading {
      padding: 16px;
      display: flex;
      justify-content: center;
      align-items: center;
    }

    /* The card's own notices; a plugin's banners keep their own spacing. */
    alps-banner.notice {
      margin-bottom: 12px;
    }

    .reader-recipients.mobile-date {
      margin-top: 4px;
    }

    .mobile-date .date-value {
      color: var(--text-primary);
    }

    .gpg-downloads {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 8px 0 12px;
    }

    .reader-content-wrapper {
      position: relative;
    }

    .reader-iframe {
      width: 100%;
      border: none;
      display: block;
      transition: height 0.1s ease;
      background: transparent;
    }

    .reader-empty-body {
      padding: 32px;
      text-align: center;
      color: var(--text-muted);
      font-style: italic;
      border: 1px dashed var(--border-color);
      border-radius: var(--radius-lg, 8px);
    }

    .reader-load-error {
      padding: 32px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
      color: var(--text-muted);
      text-align: center;
    }

    .reader-text-wrapper {
      border: none;
      border-radius: 0;
      padding-block: 4px 24px;
      padding-inline: 16px;
      background: transparent;
      overflow-x: auto;
    }

    /* Each paragraph of a plain-text body runs the way its first letter
       does, as in the reader. */
    .reader-preformatted {
      margin: 0;
      white-space: pre-wrap;
      unicode-bidi: plaintext;
      word-wrap: break-word;
      font-family: inherit;
      font-size: 14px;
      line-height: 1.6;
      color: var(--text-primary);
    }

    /* Links found in a plain-text body (utils/linkify.ts). A URL has no spaces
       to wrap at, so it may break anywhere rather than widen the pane. */
    .reader-preformatted a {
      color: var(--accent-color);
      overflow-wrap: anywhere;
    }

    .dropdown-item {
      display: flex;
      align-items: center;
      width: 100%;
      padding: 8px 16px;
      border: none;
      background: transparent;
      font-family: inherit;
      font-size: 14px;
      text-align: start;
      cursor: pointer;
      color: var(--text-primary);
      transition: background-color 0.15s ease;
      box-sizing: border-box;
      gap: 12px;
    }

    .dropdown-item:hover {
      background-color: var(--bg-secondary);
    }

    .dropdown-item .icon {
      width: 16px;
      height: 16px;
      flex-shrink: 0;
      color: var(--text-muted);
    }

    .dropdown-divider {
      height: 1px;
      background-color: var(--border-color);
      margin: 4px 0;
    }

    .mobile-only {
      display: none;
    }

    @media (max-width: 768px) {
      .thread-card.expanded .thread-card-date {
        display: none;
      }
      .mobile-only {
        display: flex;
      }
    }
  `]}connectedCallback(){super.connectedCallback(),this.updateComplete.then(()=>{this.isConnected&&this.settingsStore?.addEventListener(`change`,this._handleSettingsChange)})}disconnectedCallback(){super.disconnectedCallback(),this.settingsStore?.removeEventListener(`change`,this._handleSettingsChange)}onIframeLoad(e){let t=e.target;Bc(t,this.settingsStore?.getState()?.themeIframeContent??!1),hl(t,()=>this.composeStore)}onTextBodyClick(e){ml(e,this.composeStore)}handleCardHeaderClick(){this.dispatchEvent(new CustomEvent(`toggle-expansion`,{detail:{item:this.item},bubbles:!0,composed:!0}))}_closePopup(){let e=this.shadowRoot?.querySelectorAll(`alps-popup`);e&&e.forEach(e=>e.close())}handleStarClick(e){e.stopPropagation(),this.dispatchEvent(new CustomEvent(`toggle-star`,{detail:{item:this.item},bubbles:!0,composed:!0}))}handleActionForItem(e){this._closePopup(),this.dispatchEvent(new CustomEvent(`action-for-item`,{detail:{action:e,item:this.item},bubbles:!0,composed:!0}))}handleDeleteItem(){this._closePopup(),this.dispatchEvent(new CustomEvent(`delete-item`,{detail:{item:this.item},bubbles:!0,composed:!0}))}handleRetryBody(){this.dispatchEvent(new CustomEvent(`retry-body`,{detail:{item:this.item},bubbles:!0,composed:!0}))}handleLoadRemoteResources(){this.dispatchEvent(new CustomEvent(`load-remote-resources`,{detail:{item:this.item},bubbles:!0,composed:!0}))}handleAlwaysLoadFrom(){this.dispatchEvent(new CustomEvent(`always-load-from`,{detail:{item:this.item},bubbles:!0,composed:!0}))}handleEditDraftClick(){this.dispatchEvent(new CustomEvent(`edit-draft-for-item`,{detail:{item:this.item},bubbles:!0,composed:!0}))}renderItemContent(){if(this.item.loading)return n`
        <div class="card-loading">
          <alps-loader></alps-loader>
        </div>
      `;let e=this.item.message||{},t=this.settingsStore?.getState()?.dateFormat||`auto`,r=String(this.settingsStore?.getState()?.hourFormat||`auto`),i=e.Envelope?.Date?rt(e.Envelope.Date,t,r):``,o=bl(e);return n`
      <div class="reader-meta">
        <div class="reader-recipients-block">
          <div class="reader-recipients">
            <span class="reader-recipients-label">${this.i18nStore?.t(`messageReader.to`)}</span>
            <div class="reader-recipients-list">
              ${e.Envelope?.To&&e.Envelope.To.length>0?e.Envelope.To.map(e=>e.Mailbox&&e.Host?n`<alps-recipient-pill name="${e.Name||``}" address="${e.Mailbox}@${e.Host}"></alps-recipient-pill>`:``):n`<span class="undisclosed-recipients">${e.Flags?.includes(`\\Draft`)?this.i18nStore?.t(`messageReader.noRecipients`):this.i18nStore?.t(`messageReader.undisclosed`)}</span>`}
            </div>
          </div>
          ${e.Envelope?.Cc&&e.Envelope.Cc.length>0?n`
            <div class="reader-recipients">
              <span class="reader-recipients-label">${this.i18nStore?.t(`messageReader.cc`)}</span>
              <div class="reader-recipients-list">
                ${e.Envelope.Cc.map(e=>e.Mailbox&&e.Host?n`<alps-recipient-pill name="${e.Name||``}" address="${e.Mailbox}@${e.Host}"></alps-recipient-pill>`:``)}
              </div>
            </div>
          `:``}
          ${e.Envelope?.Bcc&&e.Envelope.Bcc.length>0?n`
            <div class="reader-recipients">
              <span class="reader-recipients-label">${this.i18nStore?.t(`messageReader.bcc`)}</span>
              <div class="reader-recipients-list">
                ${e.Envelope.Bcc.map(e=>e.Mailbox&&e.Host?n`<alps-recipient-pill name="${e.Name||``}" address="${e.Mailbox}@${e.Host}"></alps-recipient-pill>`:``)}
              </div>
            </div>
          `:``}
          
          <div class="reader-recipients mobile-only mobile-date">
            <span class="reader-recipients-label">${this.i18nStore?.t(`messageReader.date`)||`Date:`}</span>
            <div class="reader-recipients-list">
              <span class="date-value">${i}</span>
            </div>
          </div>
        </div>
      </div>

      ${this.item.attachments&&this.item.attachments.length>0?n`
        <alps-attachment-list
          .attachments=${this.item.attachments}
          .mailbox=${this.item.mailbox}
          .messageUid=${e.UID}
        ></alps-attachment-list>
      `:``}

      <div class="message-content">
        ${e.HasBimiFailed?n`
          <alps-banner class="notice" variant="warning">
            <span>${this.i18nStore?.t(`messageReader.senderUnverifiedWarning`)}</span>
          </alps-banner>
        `:``}
        ${this.item.activeBanners&&this.item.activeBanners.length>0?n`
          ${this.item.activeBanners.map(e=>e)}
        `:``}
        ${this.item.hasRemoteResources&&!this.item.allowRemoteResources?n`
          <alps-banner class="notice" variant="privacy">
            <span>${this.i18nStore?.t(`messageReader.remoteContentWarning`)}</span>
            <alps-button slot="action" variant="normal" @click=${this.handleLoadRemoteResources}>${this.i18nStore?.t(`messageReader.loadRemoteContent`)}</alps-button>
            ${this.offerAlwaysLoad?n`
              <alps-button slot="action" variant="normal" ?busy=${this.addingSender} @click=${this.handleAlwaysLoadFrom}><span>${ye(this.i18nStore,`messageReader.alwaysLoadFrom`,{sender:Et(o??``)})}</span></alps-button>
            `:``}
          </alps-banner>
        `:``}
        ${e.Flags?.includes(`\\Draft`)?n`
          <alps-banner class="notice">
            <span>${this.i18nStore?.t(`messageReader.isDraft`)}</span>
            <alps-button slot="action" variant="normal" @click=${this.handleEditDraftClick}>${this.i18nStore?.t(`messageReader.editDraft`)}</alps-button>
            <!-- The menu's Delete is the same gesture. This is where a draft is
                 looked at, and Edit Draft alone left no way to drop one in sight. -->
            <alps-button slot="action" variant="normal" @click=${()=>this.handleDeleteItem()}>${this.i18nStore?.t(`messageReader.discardDraft`)}</alps-button>
          </alps-banner>
        `:``}
        
        <div class="reader-content-wrapper">
          ${this.item.loadFailed?n`
            <div class="reader-load-error">
              <div>${this.i18nStore?.t(`messageReader.loadError`)}</div>
              <alps-button variant="normal" @click=${this.handleRetryBody}>
                ${this.i18nStore?.t(`messageReader.loadErrorRetry`)}
              </alps-button>
            </div>
          `:this.item.mimeType?.toLowerCase()===`text/html`?n`
            <iframe 
              class="reader-iframe"
              sandbox="allow-popups allow-popups-to-escape-sandbox allow-same-origin"
              .srcdoc=${a(this.item.content)}
              @load=${this.onIframeLoad}
            ></iframe>
          `:this.item.mimeType?.toLowerCase().startsWith(`multipart/`)||!this.item.content?n`
            <div class="reader-empty-body">
              ${this.i18nStore?.t(`messageReader.noReadableText`)}
            </div>
          `:n`
            <div class="reader-text-wrapper">
              <pre dir="auto" class="reader-preformatted" @click=${this.onTextBodyClick}>${ol(this.item.content)}</pre>
            </div>
          `}
        </div>
      </div>
    `}render(){let e=this.item.message||{},t=e.Envelope?.From?.[0]||{},r=t.Mailbox&&t.Host?`${t.Mailbox}@${t.Host}`:``,i=t.Name||r||this.i18nStore?.t(`messageList.unknownSender`),a=!!(r&&t.Name?.trim()&&t.Name.trim()!==r),o=a?`${t.Name} <${r}>`:r||i,s=this.settingsStore?.getState()?.dateFormat||`auto`,c=String(this.settingsStore?.getState()?.hourFormat||`auto`),l=e.Envelope?.Date?rt(e.Envelope.Date,s,c):``,u=nt(e,t),d=e.Flags?.includes(R),f=!e.Flags?.includes(L),p=e.Snippet||``,m=window.innerWidth<=768?``:this.i18nStore?.t(`messageReader.clickToExpand`)||`Click to expand message content`,h=this.item.expanded?``:Hc(this.item.content,this.item.mimeType,p,m);return n`
      <div class="thread-card ${this.item.expanded?`expanded`:``} ${f?`unread`:``}">
        <div class="thread-card-header" @click=${this.handleCardHeaderClick}>
          <div class="thread-card-summary">
            ${this.showSenderAvatars?n`
              <div class="avatar-container">
                <alps-avatar .name=${i} .email=${r} .size=${28} .src=${u}></alps-avatar>
              </div>
            `:``}
            <div class="thread-card-sender ${f?`unread`:``}" title=${o}>
              <div class="thread-card-sender-heading">
                <span class="thread-card-sender-name" dir="auto">${a||!r?i:Et(r)}</span>
                <alps-sender-auth-badge ?verified=${!!e.HasBimiPotential} ?failed=${!!e.HasBimiFailed}></alps-sender-auth-badge>
              </div>
              ${a?n`<span class="thread-card-sender-address">${Et(r)}</span>`:``}
              <!-- On a line of its own, where the address's ellipsis cannot cut it off. -->
              ${Nt(r,this.i18nStore)}
            </div>
            ${this.item.expanded?``:n`<div class="thread-card-snippet" dir="auto">${h}</div>`}
          </div>
          <div class="thread-card-meta">
            ${this.item.isSent?n`<span class="thread-card-badge">${this.i18nStore?.t(`folderList.sent`)||`Sent`}</span>`:``}
            ${this.item.mailbox!==this.mailbox&&!this.item.isSent?n`<span class="thread-card-badge">${this.item.mailbox}</span>`:``}
            <div class="thread-card-date"><bdi>${l}</bdi></div>
            
            <alps-icon-btn
              title=${this.i18nStore?.t(`messageReader.star`)||`Star`}
              ?active=${d}
              @click=${this.handleStarClick}
              icon=${d?`starFourFill`:`starFour`}
            ></alps-icon-btn>
            
            ${this.item.expanded?n`
              <alps-icon-btn
                title=${this.i18nStore?.t(`messageReader.reply`)||`Reply`}
                @click=${e=>{e.stopPropagation(),this.handleActionForItem(`reply`)}}
                icon="arrowBendUpLeft"
              ></alps-icon-btn>
              
              <alps-popup align="end" class="card-more-menu" @click=${e=>e.stopPropagation()}>
                <alps-icon-btn
                  slot="trigger"
                  title=${this.i18nStore?.t(`messageReader.moreOptions`)}
                  icon="dotsThreeVertical"
                ></alps-icon-btn>
                <button class="dropdown-item" @click=${()=>this.handleActionForItem(`reply`)}>
                  ${N(`arrowBendUpLeft`)} <span class="item-text">${this.i18nStore?.t(`messageReader.reply`)}</span>
                </button>
                <button class="dropdown-item" @click=${()=>this.handleActionForItem(`replyAll`)}>
                  ${N(`arrowBendDoubleUpLeft`)} <span class="item-text">${this.i18nStore?.t(`messageReader.replyAll`)}</span>
                </button>
                <button class="dropdown-item" @click=${()=>this.handleActionForItem(`forward`)}>
                  ${N(`arrowBendUpRight`)} <span class="item-text">${this.i18nStore?.t(`messageReader.forward`)}</span>
                </button>
                <!-- A draft has Edit Draft, which goes on with the draft itself. -->
                ${e.Flags?.includes(`\\Draft`)?``:n`
                <button class="dropdown-item" @click=${()=>this.handleActionForItem(`editAsNew`)}>
                  ${N(`pen`)} <span class="item-text">${this.i18nStore?.t(`messageReader.editAsNew`)}</span>
                </button>
                `}
                <div class="dropdown-divider"></div>
                <!-- Everything below is about THIS message. Over a conversation
                     the toolbar acts on all of it, so these live here. -->
                ${this.canToggleRead?n`
                <button class="dropdown-item" @click=${()=>this.handleActionForItem(f?`markRead`:`markUnread`)}>
                  ${N(f?`envelopeOpen`:`envelopeUnread`)} <span class="item-text">${this.i18nStore?.t(f?`messageReader.markRead`:`messageReader.markUnread`)}</span>
                </button>
                `:``}
                <button class="dropdown-item" @click=${()=>this.handleActionForItem(`print`)}>
                  ${N(`printer`)} <span class="item-text">${this.i18nStore?.t(`messageReader.print`)}</span>
                </button>
                <button class="dropdown-item" @click=${()=>this.handleActionForItem(`downloadMessage`)}>
                  ${N(`downloadSimple`)} <span class="item-text">${this.i18nStore?.t(`messageReader.downloadMessage`)}</span>
                </button>
                <button class="dropdown-item" @click=${()=>this.handleActionForItem(`showOriginal`)}>
                  ${N(`codeBlock`)} <span class="item-text">${this.i18nStore?.t(`messageReader.showOriginal`)}</span>
                </button>
                <div class="dropdown-divider"></div>
                <!-- Named for what it does to a draft, as the toolbar's is. -->
                <button class="dropdown-item" @click=${()=>this.handleDeleteItem()}>
                  ${N(`trash`)} <span class="item-text">${this.i18nStore?.t(e.Flags?.includes(`\\Draft`)?`messageReader.discardDraft`:`messageReader.delete`)}</span>
                </button>
              </alps-popup>
            `:``}
            
            <alps-icon-btn
              icon=${this.item.expanded?`caretUp`:`caretDown`}
              title=${this.item.expanded?this.i18nStore?.t(`general.collapse`):this.i18nStore?.t(`general.expand`)}
            ></alps-icon-btn>
          </div>
        </div>
        
        ${this.item.expanded?n`
          <div class="thread-card-body">
            ${this.renderItemContent()}
          </div>
        `:``}
      </div>
    `}};M([d({context:_e})],xl.prototype,`settingsStore`,void 0),M([d({context:O})],xl.prototype,`i18nStore`,void 0),M([d({context:oa})],xl.prototype,`composeStore`,void 0),M([c({type:Object})],xl.prototype,`item`,void 0),M([c({type:String})],xl.prototype,`mailbox`,void 0),M([c({type:Boolean})],xl.prototype,`showSenderAvatars`,void 0),M([c({type:Boolean})],xl.prototype,`canToggleRead`,void 0),M([c({type:Boolean})],xl.prototype,`offerAlwaysLoad`,void 0),M([c({type:Boolean})],xl.prototype,`addingSender`,void 0),xl=M([l(`alps-thread-card`)],xl);function Sl(e){return!!e?.Flags?.includes(jt)}var Cl=10,J=class extends y{constructor(...e){super(...e),this.localPreferredView=null,this.hasHtml=!1,this.hasText=!1,this.mailbox=T,this.message=null,this.messages=[],this.selectedKeys=new Set,this.selectedCount=0,this.allSelectedStarred=!1,this.allSelectedUnread=!1,this.commonTags=[],this.bulkProcessing=!1,this.layoutMode=`vertical`,this.mailboxes=[],this.content=``,this.mimeType=``,this.loading=!1,this.loadFailed=!1,this.activeBanners=[],this.attachments=[],this.allowRemoteResources=!1,this.hasRemoteResources=!1,this.addingSenders=new Set,this.rawMessageHtml=``,this.shownHtml=``,this.isScrolled=!1,this.threadItems=[],this._isThread=!1,this._deferPropertySync=!1,this._conversation=null,this.conversationGeneration=0,this.conversationReads=new Set,this.scrolledToKey=null,this.scrollTimer=null,this.readDueAt=new Map,this.readTimer=null,this.readSuppressed=new Set,this.droppedKeys=new Set,this.stayingOn=null,this.readGeneration=0,this.readRefusalSaid=!1,this._handleDraftDiscarded=e=>{let t=e.detail;if(!t?.mailbox||!t.uid||!this.message)return;let n=z(t.mailbox,t.uid);for(let e of this.conversationReads)e.removed.add(n);this.threadItems.some(e=>this.itemKey(e)===n)&&this.dropCard(n),this.keyOf(this.message)===n&&this.dispatchEvent(new CustomEvent(`close`))},this._handleDraftAutosaved=e=>{let t=e.detail;if(!t?.oldUid||t.newUid==null||!t.mailbox)return;let n=t.mailbox,r=String(t.newUid),i=z(t.oldMailbox||n,t.oldUid),a=z(n,r);if(i===a)return;for(let e of this.conversationReads)e.moves.set(i,{mailbox:n,uid:r}),e.key===i&&(e.key=a);let o=e=>({...e,UID:r,Mailbox:n});this._conversation&&(this._conversation.key===i||this._conversation.messages.some(e=>this.keyOf(e)===i))&&(this._conversation={key:this._conversation.key===i?a:this._conversation.key,messages:this._conversation.messages.map(e=>this.keyOf(e)===i?o(e):e)});let s=[];if(this.threadItems=this.threadItems.map(e=>{if(this.itemKey(e)!==i)return e;let t={...e,mailbox:n,message:o(e.message),stale:!0};return(e.loading||this.bodyLoads.has(i))&&s.push(t),t}),s.length){this.bodyReads.set(i,(this.bodyReads.get(i)??0)+1),this.bodyLoads.delete(i),this.prefetchQueue=this.prefetchQueue.filter(e=>this.itemKey(e)!==i);let e=q.generation(),t=!!this.message&&this.keyOf(this.message)===i;for(let n of s)this.fetchItemBody(n,!n.expanded,!0).then(()=>{t&&!this._conversation&&this.isConnected&&e===q.generation()&&this.message&&this.keyOf(this.message)===a&&this.loadConversation(this.message)})}this.scrolledToKey===i&&(this.scrolledToKey=a)},this._handleExternalFlagsChanged=e=>{let t=e;if(!t.detail)return;let{keys:n,flag:r,action:i}=t.detail;if(!this.threadItems||this.threadItems.length===0)return;let a=new Set(n);for(let e of a)this.patchConversationFlag(e,r,i);if(r===`\\Seen`)for(let e of a)i===`remove`?this.readSuppressed.add(e):this.readSuppressed.delete(e);let o=!1;for(let e=0;e<this.threadItems.length;e++){let t=this.threadItems[e];if(t.message&&a.has(this.itemKey(t))){let n=t.message.Flags||[],a=n.includes(r);i===`add`&&!a?(this.threadItems[e]={...t,message:{...t.message,Flags:[...n,r]}},o=!0):i===`remove`&&a&&(this.threadItems[e]={...t,message:{...t.message,Flags:n.filter(e=>e!==r)}},o=!0)}}if(o&&(this.threadItems=[...this.threadItems],this.requestUpdate(),this.message&&a.has(this.keyOf(this.message)))){let e=this.message.Flags?.includes(r);i===`add`&&!e?this.message.Flags=[...this.message.Flags||[],r]:i===`remove`&&e&&(this.message.Flags=this.message.Flags.filter(e=>e!==r)),this.message={...this.message}}},this.prefetchQueue=[],this.prefetching=!1,this.bodyReads=new Map,this.bodyLoads=new Map,this._handleSettingsChange=()=>{this.applyThemeToAllIframes()},this._handleTrustedSendersChange=()=>{this.loadNewlyTrusted(),this.requestUpdate()},this.handleScroll=e=>{let t=e.target;this.isScrolled=t.scrollTop>0}}ownAddresses(){let e=this.settingsStore?.getState();return[Se(e)||ve()||``,e?.replyTo||``,...(e?.identities??[]).map(e=>e.address)].filter(Boolean)}senderFor(e){let t=this.settingsStore?.getState();return de(e,Se(t)||ve()||``,t?.identities)}answerFrom(e,t,n){let r=t?.Envelope;if(e===`forward`)return{sender:{from:this.senderFor(r)},self:this.ownAddresses()};let i=this.settingsStore?.getState(),a=this.isSentMailbox(n),o=re(r,Se(i)||ve()||``,i?.identities,{sent:a,fromReceived:i?.replyFromReceived,allowCustomFrom:i?.allowCustomFrom}),s=a?(r?.From??[]).filter(e=>e?.Mailbox&&e?.Host).map(e=>`${e.Mailbox}@${e.Host}`):[];return{sender:o,self:[...this.ownAddresses(),...s,...o.customFrom?[o.customFrom]:[]]}}isSentMailbox(e){return e.toLowerCase()===Ie(this.mailboxes).toLowerCase()}_closePopup(){let e=this.shadowRoot?.querySelectorAll(`alps-popup`);e&&e.forEach(e=>e.close())}quotedBody(e,t){let n=e===`forward`?void 0:t.quote;if(n){let{html:e=``,text:t=``,attachments:r=[]}=n;return{html:e,text:e?Vc(e):t,hasHtml:!!e,images:e=>{let t=Ht(e);return r.filter(e=>t.has(e.contentId))}}}return{text:t.mimeType===`text/plain`?t.content:t.rawMessageHtml?Vc(t.rawMessageHtml):``,html:t.rawMessageHtml,hasHtml:t.hasHtml}}async _handleAction(e,t){if(e===`reply`||e===`replyAll`||e===`forward`){if(!this.message)return;this._closePopup();let t=this.bodyActionCurrent(),n=this.keyOf(this.message),r=this.threadItems.find(e=>this.itemKey(e)===n);if(r&&!r.loading&&r.loadFailed&&this.retryItemBody(r),this.bodyLoads.has(n)&&(await this.loadedItem(n),!this.message||this.keyOf(this.message)!==n)||!t())return;if(this.loadFailed){this._sayBodyUnread();return}let i=this.quotedBody(e,{mimeType:this.mimeType,content:this.content,rawMessageHtml:this.rawMessageHtml,hasHtml:this.hasHtml,quote:this.quote}),a=this.settingsStore?.getState()?.dateFormat||`auto`,o=String(this.settingsStore?.getState()?.hourFormat||`auto`),{sender:s,self:c}=this.answerFrom(e,this.message,this.mailboxOfMessage(this.message)),{subject:l,to:u,cc:d,quotedText:f,quotedHtml:p}=kc(e,this.message,i.text,i.html,i.hasHtml,a,o,c),m=i.images?.(p)??Gr(e===`forward`?this.attachments:[],this.message.BodyStructure,p),h=e===`reply`||e===`replyAll`?{...Ti(this.message,this.message.Mailbox||this.mailbox),...this.replyWith}:{};this.composeStore.openComposer({subject:l,to:u,cc:d,text:f,html:p,format:this.settingsStore?.getState()?.composeFormat||`html`,attachments:m,quoteSource:{mailbox:this.message.Mailbox||this.mailbox,uid:String(this.message.UID),structure:this.message.BodyStructure},...s,...h})}else{if(e===`editAsNew`)return this._closePopup(),this._handleEditDraft(void 0,!0);if(e===`showPlaintext`||e===`showHtml`)this.localPreferredView=e===`showPlaintext`?`text`:`html`,this._closePopup(),await Promise.all(this.threadItems.filter(e=>e.content||e.loading||e.loadFailed).map(e=>this.fetchItemBody(e)));else if(e===`print`){let e=this.allowRemoteResources?`&remote=1`:``;window.open(`#/print?mailbox=`+encodeURIComponent(this.mailboxOfMessage(this.message))+`&uid=`+this.message.UID+e,`_blank`),this._closePopup()}else{if(this._closePopup(),this.toolbarIsConversation){if(e===`markUnread`){let e=this.unreadKeys;if(e.length>0)return void this.markMembersRead(e)}else{this.dispatchEvent(new CustomEvent(`action`,{detail:{action:e,folder:t,uids:this.conversationUids}}));return}}this.dispatchEvent(new CustomEvent(`action`,{detail:{action:e,folder:t}}))}}}get openIsUnsent(){return this.message?Sl(this.message)||Pe(this.mailbox||``,this.mailboxes)===`drafts`:!1}get toolbarIsConversation(){return!(this.selectedCount>0)&&this.threadItems.length>1&&!this.openIsUnsent&&this.conversationItems.length>0}get conversationItems(){return this.threadItems.filter(e=>e.message&&e.mailbox===this.mailbox)}get conversationUids(){return this.conversationItems.map(e=>String(e.message.UID))}get unreadKeys(){return this.threadItems.filter(e=>e.message&&!e.message.Flags?.includes(`\\Seen`)&&!Sl(e.message)).map(e=>this.itemKey(e))}get markReadTargetKeys(){return this.toolbarIsConversation?this.unreadKeys:this.message?.UID?[this.keyOf(this.message)]:[]}get readToggleMarksRead(){return this.selectedCount>0?this.allSelectedUnread:this.toolbarIsConversation?this.unreadKeys.length>0:!this.message?.Flags?.includes(L)}hasTag(e){let t=e.toLowerCase(),n=e=>!!e?.some(e=>e.toLowerCase()===t);if(this.selectedCount>0)return n(this.commonTags);if(this.toolbarIsConversation){let e=this.conversationItems;return e.length>0&&e.every(e=>n(e.message.Flags))}return n(this.message?.Flags)}_handleTag(e){let t=this.toolbarIsConversation?this.conversationUids:void 0;this.dispatchEvent(new CustomEvent(`action`,{detail:{action:this.hasTag(e)?`removeTag`:`addTag`,folder:e,uids:t}}))}_handleRemoveAllTags(){let e=this.selectedCount>0,t;if(t=e?Tt(this.messages.flatMap(e=>[e,...e.SubMessages||[]]).filter(e=>this.selectedKeys.has(this.keyOf(e)))):this.toolbarIsConversation?Tt(this.conversationItems.map(e=>e.message)):Pt(this.message?.Flags),t.length===0)return;let n=!e&&this.toolbarIsConversation?this.conversationUids:void 0;this.dispatchEvent(new CustomEvent(`action`,{detail:{action:`removeTag`,tags:t,uids:n}}))}resetReadRefusals(){this.readGeneration++,this.readSuppressed.clear(),this.readRefusalSaid=!1}keyOf(e){return z(this.mailboxOfMessage(e),e?.UID)}mailboxOfMessage(e){return Jr(e,this.mailbox)}itemKey(e){return z(e.mailbox,e.message?.UID)}isOpenItem(e){return!!this.message&&this.itemKey(e)===this.keyOf(this.message)}listedKeys(){let e=new Set;for(let t of this.messages||[]){e.add(this.keyOf(t));for(let n of t.SubMessages||[])e.add(this.keyOf(n))}return e}cardId(e){return`thread-card-${encodeURIComponent(e.mailbox)}-${e.message?.UID}`}connectedCallback(){super.connectedCallback(),window.addEventListener(`external-message-flags-changed`,this._handleExternalFlagsChanged),window.addEventListener(`draft-discarded`,this._handleDraftDiscarded),window.addEventListener(`draft-autosaved`,this._handleDraftAutosaved),w.addEventListener(`change`,this._handleTrustedSendersChange),this.updateComplete.then(()=>{this.isConnected&&this.settingsStore?.addEventListener(`change`,this._handleSettingsChange)})}disconnectedCallback(){this.conversationGeneration++,this.settingsStore?.removeEventListener(`change`,this._handleSettingsChange),w.removeEventListener(`change`,this._handleTrustedSendersChange),window.removeEventListener(`external-message-flags-changed`,this._handleExternalFlagsChanged),this.readDueAt.clear(),this.resetReadRefusals(),this.prefetchQueue=[],this.readTimer&&clearTimeout(this.readTimer),this.readTimer=null,this.scrollTimer&&clearTimeout(this.scrollTimer),this.scrollTimer=null,window.removeEventListener(`draft-discarded`,this._handleDraftDiscarded),window.removeEventListener(`draft-autosaved`,this._handleDraftAutosaved),super.disconnectedCallback()}static{this.styles=[k,ws,yc,Dt,r`
    :host {
      display: flex;
      flex-direction: column;
      height: 100%;
    }

    .toolbar {
      padding: 0 16px;
      gap: 12px;
      background: var(--bg-primary, #fff);
    }

    .desktop-attachments {
      display: block;
    }

    .mobile-attachments {
      display: none;
    }

    .toolbar-spacer {
      flex: 1;
    }

    .folder-selector {
      display: block;
      width: 100%;
    }

    .reader-header {
      padding: 16px;
      border-bottom: 1px solid var(--border-color);
    }

    .reader-subject {
      font-family: var(--font-heading);
      font-size: 20px;
      font-weight: 600;
      margin-bottom: 20px;
      display: flow-root;
      word-break: break-word;
    }

    .tag-pills {
      float: inline-end;
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-inline-start: 12px;
      margin-bottom: 4px;
    }

    .reader-meta {
      display: flex;
      flex-direction: column;
    }

    .reader-meta-avatar {
      width: 40px;
      height: 40px;
      border-radius: var(--round-radius, 50%);
      display: flex;
      align-items: center;
      justify-content: center;
      color: white;
      font-weight: 600;
      font-size: 14px;
      flex-shrink: 0;
    }

    .reader-sender-block {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 8px;
    }

    .reader-sender-left {
      display: flex;
      align-items: center;
      gap: 16px;
    }

    .avatar-container {
      display: inline-flex;
      flex-shrink: 0;
    }

    .reader-sender-info {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }

    .reader-sender-line {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 4px 8px;
    }

    .reader-sender-name {
      font-weight: 600;
      font-size: 14px;
      line-height: 1.2;
    }

    .reader-recipients-block {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .reader-recipients {
      display: flex;
      align-items: baseline;
    }

    .reader-recipients-label {
      font-size: 14px;
      font-weight: 600;
      color: var(--text-color);
      min-width: 40px;
      white-space: nowrap;
      text-align: end;
      margin-inline-end: 16px;
      line-height: 1.5;
      flex-shrink: 0;
    }

    .reader-recipients-list {
      line-height: 1.5;
      font-size: 14px;
      flex: 1;
      min-width: 0;
    }

    .reader-recipients-list alps-recipient-pill:not(:last-child)::after {
      content: ", ";
      color: var(--text-color);
      white-space: pre;
    }

    .reader-date {
      font-family: var(--font-label);
      font-size: 13px;
      color: var(--text-muted);
    }

    .desktop-date-container {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 4px;
    }

    .reader-size {
      font-family: var(--font-label);
      font-size: 11px;
      color: var(--text-muted);
      white-space: nowrap;
    }

    .mobile-date-container {
      display: none;
    }

    .icon {
      width: 18px;
      height: 18px;
      fill: currentColor;
    }

    .empty-reader-state {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      color: var(--text-muted);
    }

    .empty-reader-state.bulk {
      gap: 16px;
    }

    /* Decoration, drawn as alps-icon-btn draws its icon, without the button. */
    .selection-icon {
      display: flex;
      padding: 6px;
    }

    .bulk-spinner-container {
      height: 32px;
      display: flex;
      align-items: center;
      justify-content: center;
      margin-bottom: 8px;
    }

    .mobile-spacer {
      display: none;
    }

    .mobile-only {
      display: none;
    }

    .undisclosed-recipients {
      color: var(--text-muted);
      font-size: 14px;
      margin-top: 4px;
    }

    .reader-body {
      flex: 1;
      display: flex;
      flex-direction: column;
      overflow: auto;
      min-height: 0;
    }

    .loading-overlay {
      display: flex;
      align-items: center;
      justify-content: center;
      height: 100%;
    }

    .loading-state {
      display: flex;
      align-items: center;
      color: var(--text-muted);
    }

    .gpg-downloads {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 8px 0 12px;
    }

    .reader-content-wrapper {
      flex: 1;
      min-height: 0;
    }

    .reader-iframe {
      width: 100%;
      min-height: 100%;
      border: none;
      display: block;
    }

    .reader-empty-body {
      padding: 24px;
      color: var(--text-muted);
      font-style: italic;
      text-align: center;
    }

    .reader-text-wrapper {
      padding: 24px;
    }

    .reader-load-error {
      padding: 24px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
      color: var(--text-muted);
      text-align: center;
    }

    /* A plain-text body has no markup to say which way it runs. Each
       paragraph takes the direction of its own first letter, so a Hebrew or
       Arabic line reads right to left beside English ones. */
    .reader-preformatted {
      white-space: pre-wrap;
      unicode-bidi: plaintext;
      font-family: inherit;
      margin: 0;
      color: inherit;
    }

    /* Links found in a plain-text body (utils/linkify.ts). A URL has no spaces
       to wrap at, so it may break anywhere rather than widen the pane. */
    .reader-preformatted a {
      color: var(--accent-color);
      overflow-wrap: anywhere;
    }

    @media (max-width: 768px) {
      .desktop-only {
        display: none !important;
      }

      .desktop-spacer {
        display: none !important;
      }

      .mobile-spacer {
        flex: 1;
        display: block;
      }

      .toolbar-separator.mobile-only {
        display: block;
      }

      .reader-recipients.mobile-only {
        display: flex;
      }

      .desktop-attachments {
        display: none;
      }

      .mobile-attachments {
        display: block;
        flex-shrink: 0;
      }

      .reader-header {
        padding: 16px;
      }

      .reader-text-wrapper {
        padding: 16px;
      }

      .desktop-date {
        display: none;
      }

      .mobile-date-container {
        display: flex;
        align-items: baseline;
        gap: 8px;
      }

      .mobile-date {
        display: block;
        font-weight: normal;
        font-size: 13px;
        line-height: 1.2;
        color: var(--text-primary);
      }

      .mobile-size {
        font-size: 11px;
        color: var(--text-muted);
        line-height: 1.2;
        margin-top: 2px;
        font-weight: normal;
      }
    }

    /* The messages, one under the other across the pane, each ending in its
       own rule (see alps-thread-card); this one stands above the first. */
    .thread-container {
      display: flex;
      flex-direction: column;
      border-block-start: 1px solid var(--border-color);
    }

    /* The subject, and at its end the button that opens every message. */
    .reader-header.thread-header-grouped {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      border-block-end: none;
      padding-block-end: 0;
    }

    .thread-header-grouped .reader-subject {
      flex: 1;
      min-inline-size: 0;
    }

    .thread-header-grouped .expand-all {
      flex: none;
      /* The button is taller than the subject's first line: centred on it. */
      margin-block-start: -4px;
    }

    /* Lined up with the messages above it, and wrapping rather than
       shrinking: three labels do not fit a narrow pane in German. */
    .conversation-reply {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      padding-block: 16px 24px;
      padding-inline: 16px;
    }
  `]}updated(e){if(!e.has(`message`))return;if(!this.message){this.scrolledToKey=null;return}let t=this.keyOf(this.message);t!==this.scrolledToKey&&(this.scrolledToKey=t,this.scrollToCard(t))}scrollToCard(e){this.scrollTimer&&clearTimeout(this.scrollTimer),this.scrollTimer=setTimeout(()=>{this.scrollTimer=null;let t=this.threadItems.find(t=>this.itemKey(t)===e),n=t?this.shadowRoot?.getElementById(this.cardId(t)):null;n&&n.scrollIntoView(at({behavior:`smooth`,block:`start`}))},50)}willUpdate(e){let t=e.has(`message`),n=e.has(`mailbox`),r=e.has(`messages`);if(t||n){let t=e.get(`message`),n=e.has(`mailbox`)?e.get(`mailbox`):this.mailbox;if(!this.message)this.stayingOn=null,this.resetReadRefusals(),this.localPreferredView=null,this.content=``,this.mimeType=``,this.rawMessageHtml=``,this.shownHtml=``,this.loading=!1,this.loadFailed=!1,this.allowRemoteResources=!1,this.hasRemoteResources=!1,this.hasHtml=!1,this.hasText=!1,this.activeBanners=[],this.replyWith=void 0,this.quote=void 0,this.threadItems=[];else{let e=!t||this.keyOf(t)!==this.keyOf(this.message)||n!==this.mailbox,r=e?this.stayingOn:null;e&&(this.stayingOn=null),r&&r===this.keyOf(this.message)&&n===this.mailbox&&this.threadItems.some(e=>this.itemKey(e)===r)?this.stayOnCard(this.message):e?(this.resetReadRefusals(),this.localPreferredView=null,this.fetchMessageBody(this.message,this.message._isAutosaveUpdate)):(t&&(t.HasBimiPotential&&!this.message.HasBimiPotential&&(this.message={...this.message,HasBimiPotential:!0}),t.HasBimiFailed&&!this.message.HasBimiFailed&&(this.message={...this.message,HasBimiFailed:!0})),this.resolveThread(this.message),this.message._isAutosaveUpdate&&t&&this.message!==t&&this.fetchMessageBody(this.message,!0))}}else r&&this.message&&this.resolveThread(this.message);this.syncReadTimers()}syncReadTimers(){if(!this.isConnected)return;let e=this.settingsStore?.getState()?.markReadTimeout??0,t=this.selectedCount>0;for(let e of[...this.readSuppressed])this.threadItems.some(t=>t.expanded&&this.itemKey(t)===e)||this.readSuppressed.delete(e);let n=new Set;if(e>=0&&this.threadItems.length>1&&!t)for(let e of this.threadItems)e.message&&e.expanded&&!this.isOpenItem(e)&&(e.message.Flags?.includes(`\\Seen`)||Sl(e.message)||this.readSuppressed.has(this.itemKey(e))||n.add(this.itemKey(e)));let r=!1;for(let e of[...this.readDueAt.keys()])n.has(e)||(r=this.readDueAt.delete(e)||r);for(let t of n)this.readDueAt.has(t)||(this.readDueAt.set(t,Date.now()+e*1e3),r=!0);r&&this.armReadTimer()}armReadTimer(){if(this.readTimer&&clearTimeout(this.readTimer),this.readTimer=null,this.readDueAt.size===0)return;let e=Math.max(0,Math.min(...this.readDueAt.values())-Date.now());this.readTimer=setTimeout(()=>this.flushReadDue(),e)}flushReadDue(){this.readTimer=null;let e=Date.now(),t=[...this.readDueAt].filter(([,t])=>t<=e).map(([e])=>e);for(let e of t)this.readDueAt.delete(e);let n=t.filter(e=>{let t=this.threadItems.find(t=>this.itemKey(t)===e);return!!t&&t.expanded&&!t.message?.Flags?.includes(`\\Seen`)&&!this.readSuppressed.has(e)});n.length>0&&this.markMembersRead(n,!1),this.armReadTimer()}patchConversationFlag(e,t,n){for(let r of this.conversationReads){let i=r.flags.get(e)??new Map;i.set(t,n),r.flags.set(e,i)}this._conversation&&={...this._conversation,messages:this._conversation.messages.map(r=>{if(this.keyOf(r)!==e)return r;let i=r.Flags||[];return n===`add`===i.includes(t)?r:{...r,Flags:n===`add`?[...i,t]:i.filter(e=>e!==t)}})}}patchMemberFlag(e,t,n){let r=e=>{let r=e?.Flags||[],i=r.includes(t);return n===`add`===i?e:{...e,Flags:n===`add`?[...r,t]:r.filter(e=>e!==t)}},i=this.threadItems.findIndex(t=>this.itemKey(t)===e);if(i!==-1){let e=this.threadItems[i],t=r(e.message);t!==e.message&&(this.threadItems[i]={...e,message:t},this.threadItems=[...this.threadItems])}this.patchConversationFlag(e,t,n),this.message&&this.keyOf(this.message)===e&&(this.message.Flags=r(this.message).Flags,this.requestUpdate())}async markMembersRead(e,t=!0){let n=this.readGeneration,r=new Set(e),i=new Map;for(let e of this.threadItems){if(!e.message||!r.has(this.itemKey(e)))continue;let t=i.get(e.mailbox)??[];t.push(String(e.message.UID)),i.set(e.mailbox,t)}let a=this.listedKeys(),o=(e,t,n)=>{for(let r of t){let t=z(e,r);a.has(t)&&this.isConnected&&this.dispatchEvent(new CustomEvent(`message-flags-changed`,{detail:{uid:r,mailbox:e,flag:L,action:n},bubbles:!0,composed:!0})),this.patchMemberFlag(t,L,n)}},s=!1;await B.afterWrites(async()=>{await Promise.all([...i].map(async([e,t])=>{for(let n of t)this.readSuppressed.delete(z(e,n));o(e,t,`add`);let r={ok:!1};try{r=await V.setFlag(e,t,[L],`add`)}catch(e){D.error(`Failed to mark conversation messages read`,e)}if(!r.ok&&n===this.readGeneration)for(let n of t)this.readSuppressed.add(z(e,n));r.ok||(o(e,t,`remove`),r.reason!==`auth`&&(s=!0))}))}),s&&this.sayReadRefused(t,n)}sayReadRefused(e,t){if(this.isConnected&&t===this.readGeneration){if(!e){if(this.readRefusalSaid)return;this.readRefusalSaid=!0}window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(`toast.flagChangeFailed`)||`Could not update the messages`,type:`error`,duration:4e3}}))}}expandUnreadOnOpen(){if(this.openIsUnsent)return;let e=this.threadItems.filter(e=>e.message&&!e.message.Flags?.includes(`\\Seen`)&&!Sl(e.message)),t=!1;for(let n of e.slice(0,Cl))n.expanded||(n.expanded=!0,t=!0,!n.content&&!n.loading&&(n.loading=!0,this.queueItemBody(n)));return t&&(this.threadItems=[...this.threadItems]),e[0]?this.itemKey(e[0]):void 0}settleOpenedConversation(){if(!this.message||this.threadItems.length<2)return;let e=this.expandUnreadOnOpen();e&&e!==this.keyOf(this.message)&&this.scrollToCard(e)}loadRemoteResources(){if(this.hasRemoteResources&&(this.allowRemoteResources=!0,this.message&&this.shownHtml)){this.hasRemoteResources=!1,this.content=Bt(this.shownHtml,{mailbox:this.mailboxOfMessage(this.message),messageUid:this.message.UID,allowRemoteResources:this.allowRemoteResources,messageStructure:this.message.BodyStructure,onRemoteResourceBlocked:()=>{this.hasRemoteResources=!0}});let e=this.threadItems.find(e=>this.isOpenItem(e));e&&(e.allowRemoteResources=!0,e.content=this.content,e.hasRemoteResources=this.hasRemoteResources,this.updateThreadItemReference(e))}}resolveThread(e){if(!e)return;let t=this.settingsStore?.getState()?.enableThreading??!0,n=[],r=null;if(t&&this.messages&&this.messages.length>0){let t=this.messages.find(t=>this.keyOf(t)===this.keyOf(e));if(t)r=t;else for(let t of this.messages)if(t.SubMessages&&t.SubMessages.find(t=>this.keyOf(t)===this.keyOf(e))){r=t;break}}if(r?(n=[r,...r.SubMessages||[]],n.sort((e,t)=>(e.Envelope?.Date?new Date(e.Envelope.Date).getTime():0)-(t.Envelope?.Date?new Date(t.Envelope.Date).getTime():0))):n=(t&&this.threadItems.length>1&&this.threadItems.some(t=>this.itemKey(t)===this.keyOf(e))?this.threadItems.map(e=>({...e.message,Mailbox:e.mailbox})):null)??[e],t&&this._conversation?.key===this.keyOf(e)){let e=new Set(n.map(e=>this.keyOf(e))),t=this._conversation.messages.filter(t=>!e.has(this.keyOf(t)));t.length>0&&(n=[...n,...t],n.sort((e,t)=>(e.Envelope?.Date?new Date(e.Envelope.Date).getTime():0)-(t.Envelope?.Date?new Date(t.Envelope.Date).getTime():0)))}this.droppedKeys.size>0&&(n=n.filter(e=>!this.droppedKeys.has(this.keyOf(e)))),this._isThread=t&&n.length>1;let i=Ie(this.mailboxes),a=this.threadItems||[];this.threadItems=n.map(t=>{let n=this.keyOf(t)===this.keyOf(e),r=a.find(e=>this.itemKey(e)===this.keyOf(t));if(r){let e={...t,Flags:t.Flags===void 0?r.message.Flags??[]:t.Flags??[]};return r.message.HasBimiPotential&&(e.HasBimiPotential=!0),r.message.HasBimiFailed&&(e.HasBimiFailed=!0),{...r,message:e}}return{message:t,content:``,mimeType:``,loading:!1,attachments:[],rawMessageHtml:``,hasHtml:!1,hasText:!1,activeBanners:[],allowRemoteResources:this.settingsStore?.getState().showRemoteContent===`always`,hasRemoteResources:!1,isSent:(this.mailbox||``).toLowerCase()===i.toLowerCase()||(t.Mailbox||``).toLowerCase()===i.toLowerCase(),mailbox:t.Mailbox||this.mailbox,expanded:n}})}async fetchMessageBody(e,t=!1){e&&(e._isAutosaveUpdate=!1),this.message&&(this.message._isAutosaveUpdate=!1),t||(this.conversationGeneration++,this.content=``,this.mimeType=``,this.rawMessageHtml=``,this.shownHtml=``,this.loading=!0,this.loadFailed=!1,this.activeBanners=[],this.replyWith=void 0,this.quote=void 0,this.allowRemoteResources=this.settingsStore?.getState().showRemoteContent===`always`,this.hasRemoteResources=!1,this.threadItems=[],this._conversation=null,this.droppedKeys.clear());let n=this.conversationGeneration;this.resolveThread(e),this.prefetchQueue=[];let r=this.threadItems.find(t=>this.itemKey(t)===this.keyOf(e))||this.threadItems[0];if(r){r.loading=!t,r.expanded=!0,this._deferPropertySync=!1;let i=this.bodyLoads.get(this.itemKey(r))??this.fetchItemBody(r,!1,t);i.then(()=>{this.isConnected&&this.message&&this.keyOf(this.message)===this.keyOf(e)&&this.requestUpdate()}),t||i.catch(()=>{}).then(()=>{this.isConnected&&n===this.conversationGeneration&&this.message&&this.keyOf(this.message)===this.keyOf(e)&&this.loadConversation(e)})}else t||this.loadConversation(e)}queueItemBody(e){this.isConnected&&(this.prefetchQueue.push(e),this.drainPrefetch())}async drainPrefetch(){if(!this.prefetching){this.prefetching=!0;try{for(;this.prefetchQueue.length>0;){let e=this.prefetchQueue.shift();e.content||await this.fetchItemBody(e,!0)}}finally{this.prefetching=!1}}}async loadConversation(e,t=!0){if(!(this.settingsStore?.getState()?.enableThreading??!0)||!e?.UID)return;let n=++this.conversationGeneration,r=q.generation(),i={key:this.keyOf(e),generation:n,moves:new Map,removed:new Set,flags:new Map};this.conversationReads.add(i);let a=e=>{let t=new Set,n=e;for(;;){let e=this.keyOf(n);for(let[t,r]of i.flags.get(e)??[]){let e=n.Flags??[];n={...n,Flags:r===`add`?e.includes(t)?e:[...e,t]:e.filter(e=>e!==t)}}let r=i.moves.get(e);if(!r||t.has(e))return n;t.add(e),n={...n,UID:r.uid,Mailbox:r.mailbox}}},o=()=>this.isConnected&&n===this.conversationGeneration&&r===q.generation()&&!!this.message&&this.keyOf(this.message)===i.key,s=e.Mailbox||this.mailbox;if(t&&!this.mayHaveConversation(e))this.conversationReads.delete(i),o()&&this.settleOpenedConversation();else{try{let t=await P(`/mailboxes/${E(s)}/messages/${e.UID}/thread`);if(t.ok){let e=await t.json(),n=(Array.isArray(e?.Messages)?e.Messages:[]).map(a).filter(e=>!i.removed.has(this.keyOf(e)));if(!o())return;this._conversation={key:i.key,messages:n},n.length>1&&(this.resolveThread(this.message),this.requestUpdate())}}catch(e){o()&&D.error(`Failed to load the conversation`,e)}finally{this.conversationReads.delete(i)}t&&o()&&this.settleOpenedConversation()}}mayHaveConversation(e){if(this.loadFailed)return!0;let t=this.message&&this.keyOf(this.message)===this.keyOf(e)?this.message:e;return(e.ThreadCount??0)!==1||(t.Flags??e.Flags??[]).includes(`\\Answered`)||t.Envelope?.InReplyTo||e.Envelope?.InReplyTo?!0:Array.isArray(t.References)&&t.References.length>0}liveFlags(e,t){let n=this.threadItems.find(t=>this.itemKey(t)===e)??t;if(n.message&&`Flags`in n.message)return n.message.Flags??[]}updateThreadItemReference(e){if(!e.message||!this.isConnected)return;let t=this.threadItems.findIndex(t=>this.itemKey(t)===this.itemKey(e));t!==-1&&(this.threadItems[t]={...e},this.threadItems=[...this.threadItems])}async loadedItem(e){let t;for(;t=this.bodyLoads.get(e);)await t;return this.threadItems.find(t=>this.itemKey(t)===e)}readWaitingCard(e){if(this.bodyLoads.has(e))return;let t=this.threadItems.find(t=>this.itemKey(t)===e);t?.loading&&!t.content&&(this.prefetchQueue=this.prefetchQueue.filter(t=>this.itemKey(t)!==e),this.fetchItemBody(t))}async fetchItemBody(e,t=!1,n=!1){if(!e.message)return;let r=e.message,i=e.mailbox,a=this.itemKey(e),o=q.generation(),s=(this.bodyReads.get(a)??0)+1;this.bodyReads.set(a,s);let c=()=>this.bodyReads.get(a)===s&&o===q.generation(),l,u=new Promise(e=>{l=e});this.bodyLoads.set(a,u);let d=this.localPreferredView||this.settingsStore?.getState()?.preferredView||`html`;try{let s=q.get(i,r.UID.toString(),d),l,u=!1;if(s)l=s;else{let e=t?bt:{},n=await P(`/mailboxes/${E(i)}/messages/${r.UID}?view=${d}`,e);if(!c())return;if(n.status===401){window.location.hash=`/login`;return}if(!n.ok)throw Error(`Failed to fetch metadata`);let a=await n.json();if(!c())return;let o,s,f=a.Part;if(f&&typeof a.Body==`string`)(f.MIMEType||f.MimeType||`text/plain`).toLowerCase()===`text/html`?o=a.Body:s=a.Body;else if(f){let t=Array.isArray(f.Path)&&f.Path.length?f.Path.join(`.`):`1`,n=await P(`/mailboxes/${E(i)}/messages/${r.UID}/raw?part=${t}&text=1`,e).catch(e=>(D.error(`Failed to fetch message body:`,e),null));if(!c())return;if(n?.status===401){window.location.hash=`/login`;return}if(n?.ok){let e=await n.text();if(!c())return;(f.MIMEType||f.MimeType||`text/plain`).toLowerCase()===`text/html`?o=e:s=e}else n&&D.error(`Failed to fetch message body:`,n.status),u=!0}l={Message:a.Message,Part:a.Part,Attachments:a.Attachments,RawHtml:o,RawText:s,HasHTML:!!a.HasHTML,HasText:!!a.HasText}}let f=l.Message?{...r,...l.Message}:r,p=!!l.HasHTML,m=!!l.HasText,h=e.mimeType,g=e.content,_=e.rawMessageHtml,v=e.shownHtml,y=e.activeBanners,b=e.replyWith,ee=e.quote,te=e.hasRemoteResources,S=!!l.Message,ne=e.allowRemoteResources||gl({setting:this.settingsStore?.getState().showRemoteContent??`ask`,from:bl(f),verdictKnown:S,verdictFailed:!!(l.Message?.HasBimiFailed||r.HasBimiFailed),isTrusted:e=>w.has(e)}),C=!1,re=e=>Bt(e,{mailbox:i,messageUid:f?.UID,allowRemoteResources:ne&&!C,messageStructure:f?.BodyStructure,onRemoteResourceBlocked:()=>{C||(te=!0)}}),ie=!l.Part&&f.BodyStructure?.Subtype?.toLowerCase()===`encrypted`;if((l.Part||ie)&&!u){if(h=l.Part?.MIMEType||l.Part?.MimeType||`text/plain`,l.RawHtml!==void 0){te=!1;let e={content:l.RawHtml,isHtml:!0,message:f,mailbox:i,quiet:n,banners:[],i18nStore:this.i18nStore},t=await x.invokeHookAsync(`reader:content`,e);if(!c())return;_=l.RawHtml,v=l.RawHtml;for(let e of t)e&&typeof e==`string`&&(v=e);y=e.banners||[],C=!!e.blockRemoteContent,b=e.replyWith,ee=e.quote,g=re(v)}else if(l.RawText!==void 0||ie){te=!1;let e={content:l.RawText??``,isHtml:!1,message:f,mailbox:i,preferredView:d,quiet:n,banners:[],i18nStore:this.i18nStore},t=await x.invokeHookAsync(`reader:content`,e);if(!c())return;g=l.RawText??``;for(let e of t)typeof e==`string`&&(g=e);y=e.banners||[],C=!!e.blockRemoteContent,b=e.replyWith,ee=e.quote,e.isHtml&&(h=`text/html`,ie?g=Bt(g,{mailbox:i,messageUid:f.UID,allowRemoteResources:!1,inlineParts:e.inlineParts}):(p=!0,g=re(g)))}}!s&&!u&&q.generation()===o&&q.set(i,r.UID.toString(),d,{...l,HasHTML:p,HasText:m}),e.attachments=l.Attachments||[],e.hasHtml=p,e.hasText=m,e.message={...f,Flags:this.liveFlags(a,e)??f.Flags},e.mimeType=h,e.content=g,e.rawMessageHtml=_,e.shownHtml=v,e.activeBanners=y,e.replyWith=b,e.quote=ee,e.hasRemoteResources=te,e.allowRemoteResources=ne,e.verdictKnown=S,e.loadFailed=u,e.stale=!1}catch(t){if(!c())return;D.error(`Failed to fetch message:`,t),e.loadFailed=!0}finally{if(this.bodyLoads.get(a)===u&&this.bodyLoads.delete(a),l(),c()){e.loading=!1;let t=this.threadItems.find(e=>this.itemKey(e)===a);t&&(e.expanded=t.expanded),this.isConnected&&!this._deferPropertySync&&this.isOpenItem(e)&&this.showOpenItem(e),this.updateThreadItemReference(e),this.loadIfTrusted(e)}}}async toggleItemExpansion(e){e.expanded=!e.expanded,this.updateThreadItemReference(e),e.expanded&&!e.content&&!e.loading&&(e.loading=!0,this.updateThreadItemReference(e),await this.fetchItemBody(e))}get allExpanded(){return this.threadItems.every(e=>!e.message||e.expanded)}toggleAllExpansion(){let e=!this.allExpanded,t=new Set;if(!e){for(let e of this.prefetchQueue){let n=this.itemKey(e);this.bodyLoads.has(n)||t.add(n)}this.prefetchQueue=[]}this.threadItems=this.threadItems.map(n=>{if(!n.message||n.expanded===e)return n;let r={...n,expanded:e};return!e&&t.has(this.itemKey(r))&&(r.loading=!1),e&&!r.content&&!r.loading&&(r.loading=!0,r.loadFailed=!1,this.queueItemBody(r)),r})}async retryItemBody(e,t=!1){e&&!e.loading&&(e.loading=!0,e.loadFailed=!1,this.updateThreadItemReference(e),this.isOpenItem(e)&&(this.loading=!0,this.loadFailed=!1),await this.fetchItemBody(e,!1,t))}loadRemoteResourcesForItem(e){e.hasRemoteResources&&(e.allowRemoteResources=!0,e.message&&e.shownHtml&&(e.hasRemoteResources=!1,e.content=Bt(e.shownHtml,{mailbox:e.mailbox,messageUid:e.message.UID,allowRemoteResources:e.allowRemoteResources,messageStructure:e.message.BodyStructure,onRemoteResourceBlocked:()=>{e.hasRemoteResources=!0}}),this.isOpenItem(e)&&(this.content=e.content,this.allowRemoteResources=!0,this.hasRemoteResources=e.hasRemoteResources),this.updateThreadItemReference(e)))}offersAlwaysLoadFor(e){return!e||!w.getState().loaded?!1:_l({setting:this.settingsStore?.getState().showRemoteContent??`ask`,from:bl(e.message),verdictKnown:!!e.verdictKnown,verdictFailed:!!e.message?.HasBimiFailed,isTrusted:e=>w.has(e)})}async alwaysLoadFrom(e){let t=bl(e.message),n=this.itemKey(e);if(!t||this.addingSenders.has(n))return;this.addingSenders=new Set(this.addingSenders).add(n);try{await w.add({address:t,name:yl(e.message?.Envelope?.From?.[0]?.Name,t)})}catch(e){let t=e.message;t===`trusted_sender_exists`?w.load().catch(()=>{}):(D.error(`Failed to add a trusted sender:`,e),window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{i18nKey:t===`trusted_senders_full`?`toast.trustedSendersFull`:`toast.trustedSenderAddFailed`,type:`error`}})))}finally{let e=new Set(this.addingSenders);e.delete(n),this.addingSenders=e}let r=this.threadItems.find(e=>this.itemKey(e)===n);r&&this.loadRemoteResourcesForItem(r)}renderAlwaysLoadFrom(e){let t=bl(e?.message);return!e||!t||!this.offersAlwaysLoadFor(e)?``:n`<alps-button slot="action" variant="normal" ?busy=${this.addingSenders.has(this.itemKey(e))} @click=${()=>this.alwaysLoadFrom(e)}><span>${ye(this.i18nStore,`messageReader.alwaysLoadFrom`,{sender:Et(t)})}</span></alps-button>`}async toggleItemStar(e){if(!e.message)return;let t=e.message.Flags?.includes(R),n=t?`remove`:`add`;t?e.message.Flags=e.message.Flags.filter(e=>e!==R):e.message.Flags=[...e.message.Flags||[],R],this.updateThreadItemReference(e);let r=this.itemKey(e);this.patchConversationFlag(r,R,n);let i=t?`add`:`remove`,a=this.listedKeys().has(this.itemKey(e)),o=t=>{a&&this.dispatchEvent(new CustomEvent(`message-flags-changed`,{detail:{uid:String(e.message.UID),mailbox:e.mailbox,flag:R,action:t},bubbles:!0,composed:!0}))};o(n);try{let{ok:a}=await V.setFlag(e.mailbox,[String(e.message.UID)],[R],n);a?this.isOpenItem(e)&&(this.message.Flags=e.message.Flags,this.requestUpdate()):(t?e.message.Flags=[...e.message.Flags||[],R]:e.message.Flags=e.message.Flags.filter(e=>e!==R),this.updateThreadItemReference(e),this.patchConversationFlag(r,R,i),o(i))}catch(n){D.error(`Failed to toggle star for thread item`,n),t?e.message.Flags=[...e.message.Flags||[],R]:e.message.Flags=e.message.Flags.filter(e=>e!==R),this.updateThreadItemReference(e),this.patchConversationFlag(r,R,i),o(i)}}deleteItem(e){if(!e.message)return;let t=this.itemKey(e),n=this.isOpenItem(e),r=this.mailbox===`*`?this.threadItems.filter(e=>e.message):this.conversationItems,i=n?[...r].reverse().find(e=>this.itemKey(e)!==t):void 0;this.dispatchEvent(new CustomEvent(`action`,{detail:{action:`delete`,uid:String(e.message.UID),mailbox:e.mailbox,nextUid:i?String(i.message.UID):void 0,nextMailbox:i?.mailbox,done:e=>{e&&(this.dropCard(t),i&&(this.stayingOn=this.itemKey(i)))}}}))}stayOnCard(e){let t=this.keyOf(e),n=!1;for(let e of this.conversationReads)e.generation===this.conversationGeneration&&(e.key=t,n=!0);this._conversation&&={...this._conversation,key:t},this.resolveThread(e);let r=this.threadItems.find(e=>this.itemKey(e)===t);if(r&&(r.expanded=!0,r.loading||this.bodyLoads.has(t)?this.loading=!0:r.content?this.showOpenItem(r):(r.loading=!0,this.loading=!0,this.fetchItemBody(r)),this.updateThreadItemReference(r),!this._conversation&&!n)){let e=this.conversationGeneration,n=q.generation();(this.bodyLoads.get(t)??Promise.resolve()).then(()=>{this.isConnected&&e===this.conversationGeneration&&n===q.generation()&&this.message&&this.keyOf(this.message)===t&&this.loadConversation(this.message,!1)})}}showOpenItem(e){this.content=e.content,this.mimeType=e.mimeType,this.rawMessageHtml=e.rawMessageHtml,this.shownHtml=e.shownHtml??``,this.attachments=e.attachments,this.hasHtml=e.hasHtml,this.hasText=e.hasText,this.activeBanners=e.activeBanners,this.replyWith=e.replyWith,this.quote=e.quote,this.allowRemoteResources=e.allowRemoteResources,this.hasRemoteResources=e.hasRemoteResources,this.loadFailed=!!e.loadFailed,this.loading=!1,this.message={...this.message,...e.message}}dropCard(e){this.droppedKeys.add(e);for(let t of this.conversationReads)t.removed.add(e);if(this.threadItems=this.threadItems.filter(t=>this.itemKey(t)!==e),this._conversation&&={...this._conversation,messages:this._conversation.messages.filter(t=>this.keyOf(t)!==e)},this.threadItems.length===1&&!this.threadItems[0].expanded){let e=this.threadItems[0];e.expanded=!0,!e.content&&!e.loading&&(e.loading=!0,this.fetchItemBody(e))}this._isThread=this.threadItems.length>1,this.requestUpdate()}reloadConversation(){this.message&&this.loadConversation(this.message,!1)}restoreCard(e){if(this.droppedKeys.delete(e)){for(let t of this.conversationReads)t.removed.delete(e);this.stayingOn=null,this.reloadConversation()}}async _handleActionForItem(e,t){if(e===`reply`||e===`replyAll`||e===`forward`){let n=this.bodyActionCurrent(),r=this.itemKey(t);if(this.readWaitingCard(r),!t.loading&&t.loadFailed&&this.retryItemBody(t),this.bodyLoads.has(r)){let e=await this.loadedItem(r);if(!e)return;t=e}if(!n())return;if(t.loadFailed){this._sayBodyUnread();return}let i=this.quotedBody(e,t),a=this.settingsStore?.getState()?.dateFormat||`auto`,o=String(this.settingsStore?.getState()?.hourFormat||`auto`),{sender:s,self:c}=this.answerFrom(e,t.message,t.mailbox),{subject:l,to:u,cc:d,quotedText:f,quotedHtml:p}=kc(e,t.message,i.text,i.html,i.hasHtml,a,o,c),m=i.images?.(p)??Gr(e===`forward`?t.attachments:[],t.message.BodyStructure,p),h=e===`reply`||e===`replyAll`?{...Ti(t.message,t.mailbox),...t.replyWith}:{};this.composeStore.openComposer({subject:l,to:u,cc:d,text:f,html:p,format:this.settingsStore?.getState()?.composeFormat||`html`,attachments:m,quoteSource:{mailbox:t.mailbox,uid:String(t.message.UID),structure:t.message.BodyStructure},...s,...h})}else{if(e===`editAsNew`)return this.readWaitingCard(this.itemKey(t)),this._handleEditDraft(t,!0);if(e===`markRead`)return void this.markMembersRead([this.itemKey(t)]);if(e===`markUnread`||e===`downloadMessage`||e===`showOriginal`)this.dispatchEvent(new CustomEvent(`action`,{detail:{action:e,uid:String(t.message.UID),mailbox:t.mailbox}}));else if(e===`showPlaintext`)this.localPreferredView=`text`,this.fetchItemBody(t);else if(e===`showHtml`)this.localPreferredView=`html`,this.fetchItemBody(t);else if(e===`print`){let e=t.allowRemoteResources?`&remote=1`:``;window.open(`#/print?mailbox=`+encodeURIComponent(t.mailbox)+`&uid=`+t.message.UID+e,`_blank`)}}}applyThemeToIframe(e){zc(e,this.settingsStore?.getState()?.themeIframeContent??!1)}applyThemeToAllIframes(){let e=this.shadowRoot?.querySelectorAll(`iframe.reader-iframe`);e&&e.forEach(e=>this.applyThemeToIframe(e))}loadNewlyTrusted(){for(let e of this.threadItems)this.loadIfTrusted(e)}loadIfTrusted(e){this.settingsStore?.getState().showRemoteContent===`trusted`&&e.verdictKnown&&e.hasRemoteResources&&!e.allowRemoteResources&&gl({setting:`trusted`,from:bl(e.message),verdictKnown:!0,verdictFailed:!!e.message?.HasBimiFailed,isTrusted:e=>w.has(e)})&&this.loadRemoteResourcesForItem(e)}onIframeLoad(e){let t=e.target;Bc(t,this.settingsStore?.getState()?.themeIframeContent??!1),hl(t,()=>this.composeStore)}onTextBodyClick(e){ml(e,this.composeStore)}bodyActionCurrent(){let e=this.readGeneration,t=q.generation();return()=>this.isConnected&&e===this.readGeneration&&t===q.generation()}_sayBodyUnread(){window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(`messageReader.loadError`),type:`error`}}))}async _handleEditDraft(e,t=!1){let n=e&&!(e instanceof Event),r=n?e.message:this.message,i=n?e.mailbox:this.mailboxOfMessage(r);if(!r)return;let a=this.bodyActionCurrent(),o=n?this.itemKey(e):this.keyOf(r),s=n?e:this.threadItems.find(e=>this.itemKey(e)===o);if(s&&!s.loading&&(s.loadFailed||n&&!s.content||s.stale&&!this.bodyLoads.has(o))&&this.retryItemBody(s,!t),this.bodyLoads.has(o)){let t=await this.loadedItem(o);if(!t)return;if(n)e=t;else if(!this.message||this.keyOf(this.message)!==o)return}if(r=n?e.message:this.message,!a())return;if(n?e.loadFailed:this.loadFailed){this._sayBodyUnread();return}let c;if(!t){let{results:e,failed:t}=await x.invokeHookSettled(`reader:draft`,{message:r,mailbox:i,i18nStore:this.i18nStore});if(!a()||this.droppedKeys.has(o))return;if(t>0){this._sayBodyUnread();return}if(e.includes(!1))return;c=e.find(e=>e&&typeof e==`object`)}let l=c?c.text:n&&e?e.content:this.content,u=c?c.html?`text/html`:`text/plain`:n&&e?e.mimeType:this.mimeType,d=c?c.html??``:n&&e?e.rawMessageHtml:this.rawMessageHtml,f=n&&e?e.attachments:this.attachments,p=!!(c?c.html:n&&e?e.hasHtml:this.hasHtml);if(p&&!d){let e=await this.readDraftHtml(i,String(r.UID));if(!a()||this.droppedKeys.has(o)||s&&!this.threadItems.some(e=>this.itemKey(e)===o))return;if(e===null){window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(`messageReader.loadError`),type:`error`}}));return}d=e}let m=``;m=u===`text/plain`?l:Vc(d);let h=c?.attachments??Gr(f||[],r.BodyStructure,d||``),g=this.settingsStore?.getState();if(t){let e=this.isSentMailbox(i)?Oe(r.Envelope?.From,Se(g)||ve()||``,g?.identities,g?.allowCustomFrom):{from:this.senderFor(r.Envelope)};this.composeStore.openComposer({...e,subject:r.Envelope?.Subject||``,to:Ec(r.Envelope?.To),cc:Ec(r.Envelope?.Cc),bcc:Ec(r.Envelope?.Bcc),text:m,html:Rt(d||``),format:p?`html`:`text`,attachments:h,quoteSource:{mailbox:i,uid:r.UID.toString(),structure:r.BodyStructure}},{signature:`none`});return}let{text:_,html:v,attachments:y,...b}=c??{};this.composeStore.openComposer({...b,draftUid:r.UID.toString(),draftMailbox:i,...Oe(r.Envelope?.From,Se(g)||ve()||``,g?.identities,g?.allowCustomFrom),subject:r.Envelope?.Subject||``,to:Ec(r.Envelope?.To),cc:Ec(r.Envelope?.Cc),bcc:Ec(r.Envelope?.Bcc),text:m,html:d,format:p?`html`:`text`,attachments:h,quoteSource:{mailbox:i,uid:r.UID.toString(),structure:r.BodyStructure},inReplyTo:r.Envelope?.InReplyTo||void 0,references:Array.isArray(r.References)&&r.References.length?r.References:void 0})}async readDraftHtml(e,t){let n=q.get(e,t,`html`);if(n?.RawHtml!==void 0)return n.RawHtml;try{let n=await P(`/mailboxes/${E(e)}/messages/${t}?view=html`);if(!n.ok)return null;let r=await n.json(),i=r.Part;if(!i||(i.MIMEType||i.MimeType||``).toLowerCase()!==`text/html`)return null;if(typeof r.Body==`string`)return r.Body;let a=await P(`/mailboxes/${E(e)}/messages/${t}/raw?part=${Array.isArray(i.Path)?i.Path.join(`.`):i.Path}&text=1`);return a.ok?await a.text():null}catch(e){return D.error(`Failed to read the draft's HTML:`,e),null}}get showSenderAvatars(){return this.settingsStore?.getState()?.showSenderAvatars??!0}canToggleReadFor(e){return!e.message||e.isSent||Sl(e.message)||Pe(this.mailbox||``,this.mailboxes)===`trash`?!1:(this.mailbox||``).toLowerCase()!==Ie(this.mailboxes).toLowerCase()}get newestAnswerable(){return[...this.threadItems].reverse().find(e=>e.message&&!Sl(e.message))}async answerNewest(e){let t=this.newestAnswerable;if(!t)return;let n=this.itemKey(t);!t.content&&!t.loading&&await this.fetchItemBody(t);let r=this.threadItems.find(e=>this.itemKey(e)===n)??t;await this._handleActionForItem(e,r)}answerFromKeyboard(e){if(!(this.selectedCount||this.openIsUnsent))return this.toolbarIsConversation?this.answerNewest(e):this._handleAction(e)}renderConversationReply(){return!this.toolbarIsConversation||!this.newestAnswerable?``:n`
      <div class="conversation-reply">
        <alps-button variant="normal" icon="arrowBendUpLeft" @click=${()=>this.answerNewest(`reply`)}>${this.i18nStore?.t(`messageReader.reply`)}</alps-button>
        <alps-button variant="normal" icon="arrowBendDoubleUpLeft" @click=${()=>this.answerNewest(`replyAll`)}>${this.i18nStore?.t(`messageReader.replyAll`)}</alps-button>
        <alps-button variant="normal" icon="arrowBendUpRight" @click=${()=>this.answerNewest(`forward`)}>${this.i18nStore?.t(`messageReader.forward`)}</alps-button>
      </div>
    `}renderThreadCard(e){return n`
      <alps-thread-card
        id=${this.cardId(e)}
        .item=${e}
        .mailbox=${this.mailbox}
        .canToggleRead=${this.canToggleReadFor(e)}
        .showSenderAvatars=${this.showSenderAvatars}
        .offerAlwaysLoad=${this.offersAlwaysLoadFor(e)}
        .addingSender=${this.addingSenders.has(this.itemKey(e))}
        @toggle-expansion=${e=>this.toggleItemExpansion(e.detail.item)}
        @load-remote-resources=${e=>this.loadRemoteResourcesForItem(e.detail.item)}
        @always-load-from=${e=>this.alwaysLoadFrom(e.detail.item)}
        @retry-body=${e=>this.retryItemBody(e.detail.item)}
        @toggle-star=${e=>this.toggleItemStar(e.detail.item)}
        @delete-item=${e=>this.deleteItem(e.detail.item)}
        @action-for-item=${e=>this._handleActionForItem(e.detail.action,e.detail.item)}
        @edit-draft-for-item=${e=>{this._handleEditDraft(e.detail.item)}}
      ></alps-thread-card>
    `}render(){let e=this.selectedCount>0,t=this.settingsStore?.getState()?.enableThreading??!0;if(!this.message&&!e)return n`
        <div class="empty-reader-state">
          ${this.bulkProcessing?n`
            <!--
              A bulk write is still running, and the rows it is about have
              already left the list — so the selection is empty and this pane
              would otherwise flip back to "select a message" while the server
              is still working. The loader is the one place left that can say
              so, and it needs no words to.
            -->
            <div class="bulk-spinner-container"><alps-loader></alps-loader></div>
          `:this.i18nStore?.t(`messageReader.selectMessage`)}
        </div>
      `;let r=this.localPreferredView||this.settingsStore?.getState()?.preferredView||`html`,i=this.message||{},o=Mt(i.Flags,this.i18nStore),s=e||!this.message?[]:Pt(i.Flags).filter(e=>!_c.includes(e.toLowerCase())),c=i.Envelope?.From?.[0]||{},l=c.Mailbox&&c.Host?`${c.Mailbox}@${c.Host}`:``,u=c.Name||l||this.i18nStore?.t(`messageList.unknownSender`),d=this.settingsStore?.getState()?.dateFormat||`auto`,f=String(this.settingsStore?.getState()?.hourFormat||`auto`),p=i.Envelope?.Date?rt(i.Envelope.Date,d,f):``,h=nt(i,c),g=vc(this.mailbox,this.mailboxes),{isDrafts:_}=g,v=this.toolbarIsConversation,y=this.readToggleMarksRead,b=v?this.i18nStore?.t(`messageReader.deleteThread`):this.message?.Flags?.includes(`\\Draft`)||_?this.i18nStore?.t(`messageReader.discardDraft`):this.i18nStore?.t(`messageReader.delete`);return n`
      <alps-toolbar class="toolbar" ?scrolled=${this.isScrolled}>
        ${this.layoutMode===`full`?n`
          <alps-icon-btn @click=${()=>this.dispatchEvent(new CustomEvent(`close`))} title=${this.i18nStore?.t(`messageReader.back`)} icon="arrowLeft"></alps-icon-btn>
          <div class="toolbar-separator desktop-only"></div>
        `:``}
        
        <div class="toolbar-spacer mobile-spacer"></div>
        
        ${bc({i18nStore:this.i18nStore,mailbox:this.mailbox,mailboxes:this.mailboxes,deleteTitle:b,marksRead:y,starred:v?void 0:e?this.allSelectedStarred:!!this.message?.Flags?.includes(R),hasTag:e=>this.hasTag(e),otherTags:s,onAction:(e,t)=>this._handleAction(e,t),onTag:e=>this._handleTag(e),onRemoveAllTags:()=>this._handleRemoveAllTags()})}

        <div class="toolbar-spacer desktop-spacer"></div>
        <div class="toolbar-separator mobile-only"></div>
          
          ${e?``:n`
            ${this.message?.Flags?.includes(`\\Draft`)||_?n`
              <alps-icon-btn title=${this.i18nStore?.t(`messageReader.editDraft`)} @click=${this._handleEditDraft} icon="pen"></alps-icon-btn>
            `:v?``:n`
              <alps-icon-btn title=${this.i18nStore?.t(`messageReader.reply`)} @click=${()=>this._handleAction(`reply`)} icon="arrowBendUpLeft"></alps-icon-btn>
            `}
            
            <alps-popup align="end" class="more-menu-popup">
              <alps-icon-btn slot="trigger" class="more-btn" title=${this.i18nStore?.t(`messageReader.moreOptions`)} icon="dotsThreeVertical"></alps-icon-btn>
            
            ${this.message?.Flags?.includes(`\\Draft`)||_||v?``:n`
            <button class="dropdown-item" @click=${()=>this._handleAction(`reply`)}>
              ${N(`arrowBendUpLeft`)} <span class="item-text">${this.i18nStore?.t(`messageReader.reply`)}</span>
            </button>
            <button class="dropdown-item" @click=${()=>this._handleAction(`replyAll`)}>
              ${N(`arrowBendDoubleUpLeft`)} <span class="item-text">${this.i18nStore?.t(`messageReader.replyAll`)}</span>
            </button>
            <button class="dropdown-item" @click=${()=>this._handleAction(`forward`)}>
              ${N(`arrowBendUpRight`)} <span class="item-text">${this.i18nStore?.t(`messageReader.forward`)}</span>
            </button>
            <button class="dropdown-item" @click=${()=>this._handleAction(`editAsNew`)}>
              ${N(`pen`)} <span class="item-text">${this.i18nStore?.t(`messageReader.editAsNew`)}</span>
            </button>
            <div class="dropdown-divider"></div>
            `}
            ${g.archive?n`
            <button class="dropdown-item" @click=${()=>this._handleAction(`archive`)}>
              ${N(`archiveBox`)} <span class="item-text">${this.i18nStore?.t(`messageReader.archive`)}</span>
            </button>
            `:``}
            ${g.reportSpam?n`
            <button class="dropdown-item" @click=${()=>this._handleAction(`reportSpam`)}>
              ${N(`warningDiamond`)} <span class="item-text">${this.i18nStore?.t(`messageReader.reportSpam`)}</span>
            </button>
            `:``}
            ${g.notSpam?n`
            <button class="dropdown-item" @click=${()=>this._handleAction(`notSpam`)}>
              ${N(`notSpam`)} <span class="item-text">${this.i18nStore?.t(`messageReader.notSpam`)}</span>
            </button>
            `:``}
            <button class="dropdown-item" @click=${()=>this._handleAction(`delete`)}>
              ${N(`trash`)} <span class="item-text">${b}</span>
            </button>
            <alps-folder-selector-popup
              class="folder-selector"
              .mailboxes=${this.mailboxes}
              .currentMailbox=${this.mailbox}
              @folder-selected=${e=>this._handleAction(e.detail.isMove?`moveTo`:`copyTo`,e.detail.folderName)}
            >
              <button slot="trigger" class="dropdown-item">
                ${N(`folderOpen`)} <span class="item-text">${this.i18nStore?.t(`messageReader.moveTo`)}</span>
              </button>
            </alps-folder-selector-popup>
            ${g.readToggle||!v?n`
            <div class="dropdown-divider"></div>
            ${g.readToggle?n`
            <button class="dropdown-item" @click=${()=>this._handleAction(`markUnread`)}>
              ${N(y?`envelopeOpen`:`envelopeUnread`)} <span class="item-text">${y?this.i18nStore?.t(`messageReader.markRead`):this.i18nStore?.t(`messageReader.markUnread`)}</span>
            </button>
            `:``}
            ${v?``:n`
            <button class="dropdown-item" @click=${()=>this._handleAction(`star`)}>
              ${this.message?.Flags?.includes(`\\Flagged`)?N(`starFourFill`):N(`starFour`)} <span class="item-text">${this.i18nStore?.t(`messageReader.star`)}</span>
            </button>
            `}
            `:``}
            ${v?``:n`
            <div class="dropdown-divider"></div>
            <button class="dropdown-item" @click=${()=>this._handleAction(`print`)}>
              ${N(`printer`)} <span class="item-text">${this.i18nStore?.t(`messageReader.print`)}</span>
            </button>
            `}
            <!-- Stays over a conversation: it is a preference about the READER,
                 not a verb on a message. -->
            <div class="dropdown-divider"></div>
            <button class="dropdown-item ${r===`text`?`active`:``}" ?disabled=${!this.hasText} @click=${()=>this.hasText&&this._handleAction(`showPlaintext`)}>
              ${N(`textAlignLeft`)}
              <span class="item-text">${this.i18nStore?.t(`messageReader.showPlaintext`)}</span>
            </button>
            <button class="dropdown-item ${r===`html`?`active`:``}" ?disabled=${!this.hasHtml} @click=${()=>this.hasHtml&&this._handleAction(`showHtml`)}>
              ${N(`code`)}
              <span class="item-text">${this.i18nStore?.t(`messageReader.showHtml`)}</span>
            </button>
            ${v?``:n`
            <div class="dropdown-divider"></div>
            <button class="dropdown-item" @click=${()=>this._handleAction(`downloadMessage`)}>
              ${N(`downloadSimple`)} <span class="item-text">${this.i18nStore?.t(`messageReader.downloadMessage`)}</span>
            </button>
            <button class="dropdown-item" @click=${()=>this._handleAction(`showOriginal`)}>
              ${N(`codeBlock`)} <span class="item-text">${this.i18nStore?.t(`messageReader.showOriginal`)}</span>
            </button>
            `}
          </alps-popup>
          `}
      </alps-toolbar>
      
      ${e?n`
        <div class="reader-body">
          <div class="empty-reader-state bulk">
            ${this.bulkProcessing?n`
              <div class="bulk-spinner-container">
                <alps-loader></alps-loader>
              </div>
            `:n`
              <div class="selection-icon">${N(`envelopeSimple`)}</div>
            `}
            <!-- One sentence with the number inside it. The number followed by
                 a bare "messages selected" read "1 messages selected", and a
                 language whose noun changes with the count had no form to
                 agree with a number it never saw. -->
            <span>${this.i18nStore?.t(`messageReader.messagesSelected`,{count:this.selectedCount})}</span>
          </div>
        </div>
      `:t&&(this.threadItems.length>1||this._isThread)?n`
        <div class="reader-body" @scroll=${this.handleScroll}>
          <div class="reader-header thread-header-grouped">
            <div class="reader-subject">
              ${o.length>0?n`
                <div class="tag-pills">
                  ${o.map(e=>n`
                    <alps-tag .name=${e.name} .color=${e.color}></alps-tag>
                  `)}
                </div>
              `:``}
              <bdi>${i.Envelope?.Subject||this.i18nStore?.t(`messageList.noSubject`)}</bdi>
            </div>
            <alps-icon-btn class="expand-all"
              icon=${this.allExpanded?`caretDoubleUp`:`caretDoubleDown`}
              title=${this.i18nStore?.t(this.allExpanded?`messageReader.collapseAll`:`messageReader.expandAll`)}
              @click=${this.toggleAllExpansion}></alps-icon-btn>
          </div>
          <div class="thread-container">
            ${m(this.threadItems,e=>this.itemKey(e),e=>this.renderThreadCard(e))}
          </div>
          ${this.renderConversationReply()}
        </div>
      `:n`
        <div class="reader-body" @scroll=${this.handleScroll}>
          <div class="reader-header">
          <div class="reader-subject">
            ${o.length>0?n`
              <div class="tag-pills">
                ${o.map(e=>n`
                  <alps-tag .name=${e.name} .color=${e.color}></alps-tag>
                `)}
              </div>
            `:``}

            <bdi>${i.Envelope?.Subject||this.i18nStore?.t(`messageList.noSubject`)}</bdi>
          </div>
          <div class="reader-meta">
            <div class="reader-sender-block">
              <div class="reader-sender-left">
                ${this.showSenderAvatars?n`
                  <div class="avatar-container">
                    <alps-avatar .name=${u} .email=${l} .size=${40} .src=${h}></alps-avatar>
                  </div>
                `:``}
                <div class="reader-sender-info">
                  ${c.Name&&c.Name!==l?n`
                    <div class="reader-sender-line">
                      <span class="reader-sender-name" dir="auto">${c.Name}</span>
                      <alps-sender-auth-badge ?verified=${!!i.HasBimiPotential} ?failed=${!!i.HasBimiFailed}></alps-sender-auth-badge>
                    </div>
                    ${l?n`<alps-recipient-pill address="${l}"></alps-recipient-pill>`:n`<span class="reader-sender-name" dir="auto">${u}</span>`}
                  `:n`
                    <div class="reader-sender-line">
                      ${l?n`<alps-recipient-pill address="${l}"></alps-recipient-pill>`:n`<span class="reader-sender-name" dir="auto">${u}</span>`}
                      <alps-sender-auth-badge ?verified=${!!i.HasBimiPotential} ?failed=${!!i.HasBimiFailed}></alps-sender-auth-badge>
                    </div>
                  `}
                </div>
              </div>
              <div class="desktop-date-container">
                <div class="reader-date desktop-date"><bdi>${p}</bdi></div>
                ${i.RFC822Size?n`<div class="reader-size desktop-only"><bdi>${Qe(i.RFC822Size,this.i18nStore)}</bdi></div>`:``}
              </div>
            </div>
            
            <div class="reader-recipients-block">
              <div class="reader-recipients">
                <span class="reader-recipients-label">${this.i18nStore?.t(`messageReader.to`)}</span>
                <div class="reader-recipients-list">
                  ${i.Envelope?.To&&i.Envelope.To.length>0?i.Envelope.To.map(e=>e.Mailbox&&e.Host?n`<alps-recipient-pill name="${e.Name||``}" address="${e.Mailbox}@${e.Host}"></alps-recipient-pill>`:``):n`<span class="undisclosed-recipients">${i.Flags?.includes(`\\Draft`)?this.i18nStore?.t(`messageReader.noRecipients`):this.i18nStore?.t(`messageReader.undisclosed`)}</span>`}
                </div>
              </div>
              ${i.Envelope?.Cc&&i.Envelope.Cc.length>0?n`
                <div class="reader-recipients">
                  <span class="reader-recipients-label">${this.i18nStore?.t(`messageReader.cc`)}</span>
                  <div class="reader-recipients-list">
                    ${i.Envelope.Cc.map(e=>e.Mailbox&&e.Host?n`<alps-recipient-pill name="${e.Name||``}" address="${e.Mailbox}@${e.Host}"></alps-recipient-pill>`:``)}
                  </div>
                </div>
              `:``}
              ${i.Envelope?.Bcc&&i.Envelope.Bcc.length>0?n`
                <div class="reader-recipients">
                  <span class="reader-recipients-label">${this.i18nStore?.t(`messageReader.bcc`)}</span>
                  <div class="reader-recipients-list">
                    ${i.Envelope.Bcc.map(e=>e.Mailbox&&e.Host?n`<alps-recipient-pill name="${e.Name||``}" address="${e.Mailbox}@${e.Host}"></alps-recipient-pill>`:``)}
                  </div>
                </div>
              `:``}
              
              <div class="reader-recipients mobile-only">
                <span class="reader-recipients-label">${this.i18nStore?.t(`messageReader.date`)||`Date:`}</span>
                <div class="reader-recipients-list mobile-date-container">
                  <span class="reader-date mobile-date"><bdi>${p}</bdi></span>
                  ${i.RFC822Size?n`<span class="reader-size mobile-size">(<bdi>${Qe(i.RFC822Size,this.i18nStore)}</bdi>)</span>`:``}
                </div>
              </div>
            </div>
          </div>
        </div>

        ${!this.loading&&this.attachments&&this.attachments.length>0?n`
          <alps-attachment-list
            class="desktop-attachments"
            .attachments=${this.attachments}
            .mailbox=${this.mailboxOfMessage(i)}
            .messageUid=${i.UID}
          ></alps-attachment-list>
        `:``}

        ${this.loading?n`
          <div class="loading-overlay">
            <div class="loading-state">
              <alps-loader full-height .text=${this.i18nStore?.t(`messageReader.loadingMessage`)||`Loading message...`}></alps-loader>
            </div>
          </div>
        `:n`
          <div class="message-content">
          ${i.HasBimiFailed?n`
            <alps-banner variant="warning">
              <span>${this.i18nStore?.t(`messageReader.senderUnverifiedWarning`)}</span>
            </alps-banner>
          `:``}
          ${this.activeBanners&&this.activeBanners.length>0?n`
            ${this.activeBanners.map(e=>e)}
          `:``}
          ${this.hasRemoteResources&&!this.allowRemoteResources?n`
            <alps-banner variant="privacy">
              <span>${this.i18nStore?.t(`messageReader.remoteContentWarning`)}</span>
              <alps-button slot="action" variant="normal" @click=${this.loadRemoteResources}>${this.i18nStore?.t(`messageReader.loadRemoteContent`)}</alps-button>
              ${this.renderAlwaysLoadFrom(this.threadItems.find(e=>this.isOpenItem(e)))}
            </alps-banner>
          `:``}
          ${this.message?.Flags?.includes(`\\Draft`)?n`
            <alps-banner>
              <span>${this.i18nStore?.t(`messageReader.isDraft`)}</span>
              <alps-button slot="action" variant="normal" @click=${this._handleEditDraft}>${this.i18nStore?.t(`messageReader.editDraft`)}</alps-button>
            </alps-banner>
          `:``}
          
          <div class="reader-content-wrapper">
            ${this.loadFailed?n`
              <div class="reader-load-error">
                <div>${this.i18nStore?.t(`messageReader.loadError`)}</div>
                <alps-button variant="normal" @click=${()=>this.retryItemBody(this.threadItems.find(e=>this.isOpenItem(e)))}>
                  ${this.i18nStore?.t(`messageReader.loadErrorRetry`)}
                </alps-button>
              </div>
            `:this.mimeType?.toLowerCase()===`text/html`?n`
              <iframe 
                class="reader-iframe"
                sandbox="allow-popups allow-popups-to-escape-sandbox allow-same-origin"
                .srcdoc=${a(this.content)}
                @load=${this.onIframeLoad}
              ></iframe>
            `:this.mimeType?.toLowerCase().startsWith(`multipart/`)||!this.content?n`
              <div class="reader-empty-body">
                ${this.i18nStore?.t(`messageReader.noReadableText`)}
              </div>
            `:n`
              <div class="reader-text-wrapper">
                <pre dir="auto" class="reader-preformatted" @click=${this.onTextBodyClick}>${ol(this.content)}</pre>
              </div>
            `}
          </div>

        `}
      </div>

      ${!this.loading&&this.attachments&&this.attachments.length>0?n`
        <alps-attachment-list
          class="mobile-attachments"
          .attachments=${this.attachments}
          .mailbox=${this.mailboxOfMessage(i)}
          .messageUid=${i.UID}
        ></alps-attachment-list>
      `:``}
      `}
    `}};M([d({context:_e})],J.prototype,`settingsStore`,void 0),M([d({context:O})],J.prototype,`i18nStore`,void 0),M([d({context:oa})],J.prototype,`composeStore`,void 0),M([h()],J.prototype,`localPreferredView`,void 0),M([h()],J.prototype,`hasHtml`,void 0),M([h()],J.prototype,`hasText`,void 0),M([c({type:String})],J.prototype,`mailbox`,void 0),M([c({type:Object})],J.prototype,`message`,void 0),M([c({type:Array})],J.prototype,`messages`,void 0),M([c({type:Object})],J.prototype,`selectedKeys`,void 0),M([c({type:Number})],J.prototype,`selectedCount`,void 0),M([c({type:Boolean})],J.prototype,`allSelectedStarred`,void 0),M([c({type:Boolean})],J.prototype,`allSelectedUnread`,void 0),M([c({type:Array})],J.prototype,`commonTags`,void 0),M([c({type:Boolean})],J.prototype,`bulkProcessing`,void 0),M([c({type:String})],J.prototype,`layoutMode`,void 0),M([c({type:Array})],J.prototype,`mailboxes`,void 0),M([h()],J.prototype,`content`,void 0),M([h()],J.prototype,`mimeType`,void 0),M([h()],J.prototype,`loading`,void 0),M([h()],J.prototype,`loadFailed`,void 0),M([h()],J.prototype,`activeBanners`,void 0),M([h()],J.prototype,`attachments`,void 0),M([h()],J.prototype,`allowRemoteResources`,void 0),M([h()],J.prototype,`hasRemoteResources`,void 0),M([h()],J.prototype,`addingSenders`,void 0),M([h()],J.prototype,`rawMessageHtml`,void 0),M([h()],J.prototype,`isScrolled`,void 0),M([h()],J.prototype,`threadItems`,void 0),M([h()],J.prototype,`_isThread`,void 0),J=M([l(`alps-message-reader`)],J);function wl(e,t){let n=`#/${t}`;if(!e.startsWith(n))return!1;let r=e.slice(n.length);return r===``||r.startsWith(`/`)||r.startsWith(`?`)}function Tl(e,t){let n=window.location.hash;if(wl(n,t)||t===`messages`&&n.startsWith(`#/mailbox/`))return!1;let r=t===`messages`?`#/`:`#/`+t,i=e.dispatchEvent(new CustomEvent(`change-tab`,{detail:{tab:t,target:r},bubbles:!0,composed:!0,cancelable:!0}));return i&&(window.location.hash=r),i}function El(e){return e?`#/settings/${e}`:`#/settings`}function Y(e){return wl(e,`settings`)}function Dl(e){if(!Y(e))return``;let[t]=e.slice(10).split(`?`);return t.replace(/^\//,``).split(`/`)[0]??``}var Ol=`alpsSettings`,kl=`alpsPageEntry`,Al=`settings-background-changed`;function jl(e=history.state){let t=e?.[kl];return typeof t==`string`?t:null}function Ml(){let e=history.state&&typeof history.state==`object`?{...history.state}:{},t=jl(e)??globalThis.crypto?.randomUUID?.()??`${Date.now()}-${Math.random()}`;return(e[kl]!==t||Ol in e)&&(delete e[Ol],history.replaceState({...e,[kl]:t},``,window.location.href)),t}function Nl(e=history.state){let t=e?.[Ol];if(!t||typeof t.depth!=`number`)return null;let n=typeof t.background==`string`?t.background:null,r=t.origin;return{depth:t.depth,background:n,...r===null||typeof r==`string`?{origin:r}:{}}}function Pl(e,t,n){return Y(e)?t?{...t,depth:t.depth+1}:{depth:1,background:null,...n===void 0?{}:{origin:null}}:{depth:1,background:e&&e!==`#`?e:`#/`,...n===void 0?{}:{origin:n}}}function Fl(e){let t=history.state&&typeof history.state==`object`?history.state:{};history.replaceState({...t,[Ol]:e},``,window.location.href)}function X(){let e=window.location.hash;return Y(e)?Nl()?.background??null:e}function Il(e){if(!Y(window.location.hash))return!1;let t=Nl()??{depth:0,background:null,origin:null},n=e=>e.replace(/^#\/?/,``).split(/[/?]/)[0]||`mailbox`;return n(t.background??`#/`)===n(e)&&t.background!==e&&(Fl({...t,background:e}),window.dispatchEvent(new CustomEvent(Al))),!0}var Ll=class extends Error{constructor(e){super(e),this.code=e}},Rl=new class extends EventTarget{constructor(){super(),this.accounts=[],this.linkRequires2FA=!0,this.loading=!1,this.initialized=!1,this.epoch=0,window.addEventListener(`session-cleared`,()=>{this.epoch++,this.accounts=[],this.linkRequires2FA=!0,this.initialized=!1,this.loading=!1,this.dispatchEvent(new Event(`change`))})}getAccounts(){return this.accounts}isLoading(){return this.loading}isInitialized(){return this.initialized}async fetchAccounts(){let e=this.epoch;this.loading=!0,this.dispatchEvent(new Event(`change`));try{let t=await fetch(`/accounts`);if(t.ok){let n=await t.json();if(e!==this.epoch)return;this.accounts=n.accounts||[],this.linkRequires2FA=n.link_requires_2fa!==!1,this.initialized=!0}else D.error(`Failed to fetch linked accounts`)}catch(e){D.error(`Error fetching linked accounts:`,e)}finally{e===this.epoch&&(this.loading=!1,this.dispatchEvent(new Event(`change`)))}}async addAccount(e,t,n,r=``){let i=this.epoch,a=new URLSearchParams;a.append(`username`,e),a.append(`password`,t),a.append(`current_password`,n),a.append(`display_name`,r);let o=await fetch(`/accounts`,{method:`POST`,headers:{"Content-Type":`application/x-www-form-urlencoded`,"X-Requested-With":`XMLHttpRequest`},body:a.toString()});if(!o.ok){let e=await o.json().catch(()=>({}));throw i===this.epoch&&e.error===`two_factor_required`&&(this.linkRequires2FA=!0,this.dispatchEvent(new Event(`change`))),Error(e.error||`Failed to add linked account`)}i===this.epoch&&await this.fetchAccounts()}async removeAccount(e){let t=await fetch(`/accounts/${encodeURIComponent(e)}`,{method:`DELETE`,headers:{"X-Requested-With":`XMLHttpRequest`}});if(!t.ok){let e=await t.json().catch(()=>({}));throw Error(e.error||`Failed to remove linked account`)}await this.fetchAccounts()}async switchAccount(e){let t=new URLSearchParams;t.append(`username`,e);let n=await P(`/accounts/switch`,{method:`POST`,headers:{"Content-Type":`application/x-www-form-urlencoded`},body:t.toString()});if(!n.ok){let e=await n.json().catch(()=>({}));throw new Ll(typeof e.error==`string`?e.error:`switch_failed`)}return await n.json()}},zl=g(`alps-linked-accounts`),Bl=80,Vl=95,Hl=6e4;function Ul(e){return e.limit===0?100:Math.min(100,Math.max(0,Math.floor(e.used*100/e.limit)))}function Wl(e){if(!e)return``;let t=Ul(e);return t>=Vl?`critical`:t>=Bl?`warn`:``}function Gl(e){if(e?.supported!==!0)return{usage:null,unsupported:e?.supported===!1};let{used:t,limit:n}=e;return typeof t!=`number`||typeof n!=`number`||!(n>=0)||!(t>=0)?{usage:null,unsupported:!1}:{usage:{used:t,limit:n},unsupported:!1}}var Kl=class extends y{constructor(...e){super(...e),this.usage=null,this.severity=``,this.announced={severity:``,percent:0,shown:!1},this.unsupported=!1,this.readAt=0,this.reading=null,this._handleI18nChange=()=>this.requestUpdate(),this._handleMailNews=e=>{e.detail?.kept||this.refresh()}}static{this.styles=[k,r`
    :host {
      display: block;
    }

    .storage {
      padding: 8px 16px;
      min-width: 200px;
      cursor: default;
    }

    .label {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      font-size: 12px;
      color: var(--text-secondary, #4b5563);
      margin-block-end: 6px;
    }

    .percent {
      flex-shrink: 0;
    }

    .track {
      height: 4px;
      border-radius: var(--pill-radius, 2px);
      corner-shape: var(--pill-corner-shape, round);
      overflow: hidden;
      background: var(--border-color, #e5e7eb);
    }

    .fill {
      width: var(--share, 0%);
      height: 100%;
      background: var(--accent-color, #2563eb);
      transition: width 0.3s;
    }

    .fill.warn {
      background: var(--warning, #f59e0b);
    }

    .fill.critical {
      background: var(--error, #ef4444);
    }

    /* The bar is drawn by backgrounds alone, which forced colors repaint as
       the page: the track is outlined and the fill takes the text's colour. */
    @media (forced-colors: active) {
      .track {
        border: 1px solid CanvasText;
      }
      .fill,
      .fill.warn,
      .fill.critical {
        forced-color-adjust: none;
        background: CanvasText;
      }
    }
  `]}connectedCallback(){super.connectedCallback(),this.updateComplete.then(()=>{this.isConnected&&this.i18nStore?.addEventListener(`change`,this._handleI18nChange)}),B.addEventListener(`sync-success`,this._handleMailNews),B.addEventListener(`inbox-counts`,this._handleMailNews),B.addEventListener(`folder-counts`,this._handleMailNews),ut().then(()=>{this.isConnected&&this.refresh()})}disconnectedCallback(){super.disconnectedCallback(),this.i18nStore?.removeEventListener(`change`,this._handleI18nChange),B.removeEventListener(`sync-success`,this._handleMailNews),B.removeEventListener(`inbox-counts`,this._handleMailNews),B.removeEventListener(`folder-counts`,this._handleMailNews)}async refresh(e=!1){if(this.reading)return this.reading;if(!this.unsupported&&!(!e&&Date.now()-this.readAt<Hl))return this.reading=this.read().finally(()=>{this.reading=null}),this.reading}async read(){try{let e=await P(`/quota`,{},void 0,{background:!0});if(!e.ok)throw Error(`status ${e.status}`);let{usage:t,unsupported:n}=Gl(await e.json());this.usage=t,this.unsupported=n}catch(e){D.warn(`Failed to read the storage quota`,e)}finally{this.readAt=Date.now()}}willUpdate(e){e.has(`usage`)&&(this.severity=Wl(this.usage))}updated(){let e={severity:this.severity,percent:this.usage?Ul(this.usage):0,shown:this.usage!==null},t=this.announced;(e.severity!==t.severity||e.percent!==t.percent||e.shown!==t.shown)&&(this.announced=e,this.dispatchEvent(new CustomEvent(`storage-change`,{detail:e})))}render(){let e=this.usage;if(!e)return o;let t=e.limit===0?1:Math.min(1,e.used/e.limit),r=Ul(e),i=ye(this.i18nStore,`storage.used`,{used:n`<bdi>${Qe(e.used,this.i18nStore)}</bdi>`,quota:n`<bdi>${Qe(e.limit,this.i18nStore)}</bdi>`});return n`
      <div class="storage">
        <div class="label">
          <span class="used">${i}</span>
          <span class="percent"><bdi>${this.i18nStore?.t(`storage.percent`,{percent:r})??`${r}%`}</bdi></span>
        </div>
        <div class="track" aria-hidden="true">
          <div class="fill ${this.severity}" style="--share: ${t*100}%"></div>
        </div>
      </div>
    `}};M([d({context:O})],Kl.prototype,`i18nStore`,void 0),M([h()],Kl.prototype,`usage`,void 0),M([c({type:String,reflect:!0})],Kl.prototype,`severity`,void 0),Kl=M([l(`alps-storage-usage`)],Kl);var ql=new Set;function Jl(e){ql.add(e)}function Yl(){for(let e of ql)if(e.hasKeptEdit)return!0;return!1}var Xl=class{constructor(e,t){this.page=null,this.keeper=null,this.askBeforeUnload=e=>{this.keeper?.hasKeptEdit&&e.preventDefault()},this.letGo=()=>this.hold(!1),this.host=e,this.unsaved=t,e.addController(this)}hostConnected(){let e=this.host.getRootNode();this.page=e instanceof ShadowRoot?e.host:null}hostUpdated(){this.hold(this.unsaved())}hostDisconnected(){(!this.page||this.page.isConnected)&&this.hold(!1)}hold(e){if(e!==(this.keeper!==null)){if(e){let e=q.generation();this.keeper={get hasKeptEdit(){return e===q.generation()}},ql.add(this.keeper),window.addEventListener(`beforeunload`,this.askBeforeUnload),window.addEventListener(`session-cleared`,this.letGo)}else ql.delete(this.keeper),this.keeper=null,window.removeEventListener(`beforeunload`,this.askBeforeUnload),window.removeEventListener(`session-cleared`,this.letGo)}}},Zl=class extends y{constructor(...e){super(...e),this.username=``,this.isMobile=!1,this.currentTab=`messages`,this.storage={severity:``,percent:0,shown:!1},this._handleStoreChange=()=>{this.requestUpdate()},this._handleStorageChange=e=>{this.storage=e.detail},this._handleMenuOpen=()=>{this.shadowRoot?.querySelector(`alps-storage-usage`)?.refresh(!0)}}static{this.styles=[k,ws,r`
    :host {
      display: block;
      position: relative;
    }

    .user-profile {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 4px 0;
    }

    .user-info {
      display: flex;
      align-items: center;
      gap: 8px;
      color: var(--text-primary, #111827);
      user-select: none;
    }

    .user-text-container {
      display: flex;
      flex-direction: column;
      max-width: 180px;
    }

    .user-name-text {
      font-size: 14px;
      font-weight: 500;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      line-height: 1.2;
    }

    .user-address-text {
      font-size: 12px;
      font-weight: 400;
      color: var(--text-secondary, #6b7280);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      line-height: 1.2;
      margin-top: 2px;
    }

    .item-text {
      flex: 1;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    /* Two logins can differ only at the end. Keep the whole username readable. */
    alps-popup { --popup-max-width: min(320px, 100vw - 20px); }
    .dropdown-header {
      text-align: start;
      color: var(--text-secondary, #4b5563);
      padding-block: 8px 4px;
    }
    .account-list {
      max-block-size: 30dvh;
      overflow-y: auto;
      overscroll-behavior: contain;
      scroll-padding-block: 4px;
    }
    .account-item:focus-visible {
      outline-offset: -2px;
    }
    .account-item .item-text {
      display: flex;
      flex-direction: column;
      font-weight: 500;
      white-space: normal;
      overflow-wrap: anywhere;
    }
    .account-item .user-address-text {
      white-space: normal;
    }

    .menu-icon { display: inline-flex; flex-shrink: 0; }
    .shortcut-hint {
      margin-inline-start: auto;
      flex-shrink: 0;
      padding: 1px 5px;
      border: 1px solid var(--border-color, #e5e7eb);
      border-radius: var(--radius-sm, 4px);
      color: var(--text-muted, #6b7280);
      font: inherit;
      font-size: 12px;
    }

    /* A mailbox close to its storage limit, shown while the menu is closed:
       the figures are inside it. The two states differ in size and in the
       mark, not in colour alone. */
    .avatar-wrap {
      position: relative;
      display: inline-flex;
    }

    .storage-badge {
      position: absolute;
      inset-block-start: -2px;
      inset-inline-end: -2px;
      box-sizing: border-box;
      width: 10px;
      height: 10px;
      border-radius: var(--round-radius, 50%);
      box-shadow: 0 0 0 2px var(--bg-primary, #ffffff);
      background: var(--warning, #f59e0b);
    }

    .storage-badge.critical {
      inset-block-start: -4px;
      inset-inline-end: -4px;
      width: 14px;
      height: 14px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #b91c1c;
      color: #ffffff;
      border: 1px solid #ffffff;
      font-size: 10px;
      font-weight: 700;
      line-height: 1;
    }

    /* Drawn by its background, which forced colors repaint as the page. */
    @media (forced-colors: active) {
      .storage-badge,
      .storage-badge.critical {
        forced-color-adjust: none;
        background: CanvasText;
        color: Canvas;
        border-color: Canvas;
        box-shadow: 0 0 0 2px Canvas;
      }
    }

    @media (max-width: 768px) {
      .user-text-container {
        display: none;
      }
      
      .user-info {
        gap: 0;
      }
    }
  `]}_storageNotice(){let{severity:e,percent:t}=this.storage;return e===`critical`?this.i18nStore?.t(`storage.critical`,{percent:t})??``:e===`warn`?this.i18nStore?.t(`storage.warning`,{percent:t})??``:``}connectedCallback(){super.connectedCallback(),this.updateComplete.then(()=>{this.isConnected&&(this.i18nStore?.addEventListener(`change`,this._handleStoreChange),this.settingsStore?.addEventListener(`change`,this._handleStoreChange),this.linkedAccountsStore?.addEventListener(`change`,this._handleStoreChange),window.addEventListener(`plugins-updated`,this._handleStoreChange),this.linkedAccountsStore&&!this.linkedAccountsStore.isInitialized()&&this.linkedAccountsStore.fetchAccounts())})}disconnectedCallback(){super.disconnectedCallback(),this.i18nStore?.removeEventListener(`change`,this._handleStoreChange),this.settingsStore?.removeEventListener(`change`,this._handleStoreChange),this.linkedAccountsStore?.removeEventListener(`change`,this._handleStoreChange),window.removeEventListener(`plugins-updated`,this._handleStoreChange)}_closePopup(){let e=this.shadowRoot?.querySelector(`alps-popup`);e&&e.close()}async _openWindow(e){let t=this.shadowRoot?.querySelector(`alps-popup`);this._closePopup(),await t?.updateComplete,this.isConnected&&(this.shadowRoot?.querySelector(`alps-icon-btn[slot="trigger"]`)?.shadowRoot?.querySelector(`button`)?.focus(),this.dispatchEvent(new CustomEvent(e,{bubbles:!0,composed:!0})))}_handleSettings(){return this._openWindow(`open-settings`)}_handleShortcuts(){return this._openWindow(`open-shortcuts`)}_handleSignOut(){this._closePopup(),this.dispatchEvent(new CustomEvent(`sign-out`,{bubbles:!0,composed:!0}))}_handleTabChange(e){this._closePopup(),Tl(this,e)}async _handleSwitchAccount(e){this._closePopup();let t=this.composeStore;if(t?.switchingAccount)return;if(t?.getState().activeComposers.some(e=>e.isSending)){window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{i18nKey:`linkedAccounts.switchSending`,type:`warning`}}));return}if(Yl()&&!window.confirm(this.i18nStore.t(`settings.unsavedMessage`)))return;if(t&&!t.persistNow()){window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{i18nKey:`composer.draftSaveFailedKeepOpen`,type:`error`}}));return}t&&(t.switchingAccount=!0);let r=document.createElement(`div`);document.body.appendChild(r),v(n`
      <style>
        .switch-overlay {
          position: fixed;
          inset: 0;
          background-color: var(--bg-primary, #ffffff);
          z-index: 999999;
          display: flex;
          align-items: center;
          justify-content: center;
          opacity: 0;
          transition: opacity 0.3s ease-in;
        }
      </style>
      <div id="switch-account-overlay" class="switch-overlay">
        <alps-loader></alps-loader>
      </div>
    `,r);let i=r.querySelector(`#switch-account-overlay`);requestAnimationFrame(()=>{requestAnimationFrame(()=>{i&&(i.style.opacity=`1`)})}),await new Promise(e=>setTimeout(e,300));let a=!1;try{let n=await this.linkedAccountsStore.switchAccount(e);if(t?.clearAllComposers({forgetAccount:!0}),we(!1),this.settingsStore?.clearBranding(),q.clear(),sessionStorage.clear(),n.requires_2fa){try{sessionStorage.setItem(`pending_2fa_username`,e),sessionStorage.setItem(`pending_2fa_is_switch`,`1`)}catch{}window.location.hash=$o(n)}else a=!0,window.location.reload()}catch(e){window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(e.code===`relink_required`?`linkedAccounts.relinkRequired`:e.code===`account_not_found`?`linkedAccounts.accountNotFound`:e.code===`service_unavailable`||e.name===`AbortError`||e instanceof TypeError?`linkedAccounts.switchUnavailable`:`linkedAccounts.switchError`),type:`error`,duration:5e3}}))}finally{a||(t&&(t.switchingAccount=!1),i&&(i.style.opacity=`0`),setTimeout(()=>r.remove(),300))}}render(){let e=this.settingsStore?.getState().name||this.username,t=this._storageNotice();return n`
      <div class="user-profile">
        <div class="user-info">
          <span class="avatar-wrap">
            <alps-avatar .name=${e} .accountUsername=${this.username} .size=${28}></alps-avatar>
            <!-- Hidden from assistive technology: the menu's button says the
                 same in its name, where focus lands, and the badge is not
                 focusable. -->
            ${t?n`
              <span class="storage-badge ${this.storage.severity}" aria-hidden="true" title=${t}>${this.storage.severity===`critical`?`!`:``}</span>
            `:``}
          </span>
          <div class="user-text-container">
            <span class="user-name-text"><bdi>${e}</bdi></span>
            <span class="user-address-text"><bdi dir="ltr">${this.username}</bdi></span>
          </div>
        </div>
        <alps-popup align="end" @popup-open=${this._handleMenuOpen}>
          <alps-icon-btn
            slot="trigger"
            .icon=${`dotsThreeVertical`}
            title=${t?this.i18nStore?.t(`userMenu.profileOptionsNotice`,{notice:t}):this.i18nStore?.t(`userMenu.profileOptions`)}
          ></alps-icon-btn>
          
          ${(()=>{let e=this.linkedAccountsStore?.getAccounts()||[];return e.length===0?``:n`
              <div class="dropdown-header" id="switch-account">${this.i18nStore?.t(`userMenu.switchAccount`)}</div>
              <div class="account-list">
                ${e.map(e=>n`
                  <button type="button" class="dropdown-item account-item" aria-describedby="switch-account"
                    @click=${()=>this._handleSwitchAccount(e.username)}>
                    <alps-avatar aria-hidden="true" .name=${e.display_name||e.username}
                      .accountUsername=${e.username} .size=${24}></alps-avatar>
                    <span class="item-text">
                      ${e.display_name&&e.display_name!==e.username?n`
                        <bdi>${e.display_name}</bdi>
                        <span class="user-address-text"><bdi dir="ltr">${e.username}</bdi></span>
                      `:n`<span><bdi dir="ltr">${e.username}</bdi></span>`}
                    </span>
                    <span class="menu-icon" aria-hidden="true">${N(`arrowsLeftRight`)}</span>
                  </button>
                `)}
              </div>
              <div class="dropdown-divider"></div>
            `})()}
          
          <!-- The pages, on a PHONE only. A desktop's header switches between
               Messages, Contacts, Calendar and Tasks itself, and the menu does
               not repeat it; a phone's header has no room for the tabs, and
               this menu is then the only way between them. -->
          ${this.isMobile?n`
            <button class="dropdown-item ${this.currentTab===`messages`?`active`:``}" @click="${()=>this._handleTabChange(`messages`)}">
              ${N(`envelopeSimple`)} <span class="item-text">${this.i18nStore?.t(`navigation.messages`)}</span>
            </button>
            ${x.getNavTabs().map(e=>n`
              <button class="dropdown-item ${this.currentTab===e.id?`active`:``}" @click="${()=>this._handleTabChange(e.id)}">
                ${N(e.icon||`star`)} <span class="item-text">${this.i18nStore?.t(e.labelKey)}</span>
              </button>
            `)}
            <div class="dropdown-divider"></div>
          `:``}
          <!-- Never the current item: Settings is a window over the page, and
               the page's tab stays the current one. -->
          <button class="dropdown-item" @click="${this._handleSettings}">
            ${N(`gear`)} <span class="item-text">${this.i18nStore?.t(`userMenu.settings`)}</span>
          </button>
          <button type="button" class="dropdown-item shortcut-help" @click=${this._handleShortcuts}>
            <span class="menu-icon" aria-hidden="true">${N(`bookOpen`)}</span>
            <span class="item-text">${this.i18nStore?.t(`shortcuts.title`)}</span>
            <kbd class="shortcut-hint" aria-hidden="true">?</kbd>
          </button>
          <div class="dropdown-divider"></div>
          <!-- Storage, above Sign out: it is the account's, and this menu is
               on every page. The section draws nothing for a mailbox without
               a storage limit, and its divider goes with it. -->
          <alps-storage-usage @storage-change=${this._handleStorageChange}></alps-storage-usage>
          ${this.storage.shown?n`<div class="dropdown-divider"></div>`:``}
          <button class="dropdown-item" @click="${this._handleSignOut}">
            ${N(`signOut`)} <span class="item-text">${this.i18nStore?.t(`userMenu.signOut`)}</span>
          </button>
        </alps-popup>
      </div>
    `}};M([c({type:String})],Zl.prototype,`username`,void 0),M([c({type:Boolean})],Zl.prototype,`isMobile`,void 0),M([c({type:String})],Zl.prototype,`currentTab`,void 0),M([d({context:O})],Zl.prototype,`i18nStore`,void 0),M([d({context:_e})],Zl.prototype,`settingsStore`,void 0),M([d({context:oa})],Zl.prototype,`composeStore`,void 0),M([d({context:zl})],Zl.prototype,`linkedAccountsStore`,void 0),M([h()],Zl.prototype,`storage`,void 0),Zl=M([l(`user-profile-menu`)],Zl);var Ql=class extends y{constructor(...e){super(...e),this.username=``,this.currentTab=``,this.isMobile=!1,this.scrolled=!1,this.unsavedDraftsFailure=null,this._handleStoreChange=()=>{this.requestUpdate()},this.confirmSignOutWithUnsavedDrafts=async()=>{let e=this.unsavedDraftsFailure;this.unsavedDraftsFailure=null,e&&(e.keepRecoveryCopy(),await this.endSession(`signedOutDraftsKept`))},this.cancelSignOutWithUnsavedDrafts=()=>{this.unsavedDraftsFailure=null}}connectedCallback(){super.connectedCallback(),this.updateComplete.then(()=>{this.isConnected&&this.i18nStore?.addEventListener(`change`,this._handleStoreChange)})}disconnectedCallback(){super.disconnectedCallback(),this.i18nStore?.removeEventListener(`change`,this._handleStoreChange)}static{this.styles=[k,r`
    :host {
      display: block;
      position: relative;
      width: 100%;
      height: 57px;
      box-sizing: border-box;
      background: var(--chrome-bg, var(--bg-primary, #ffffff));
      border-bottom: var(--pane-border-width, 1px) solid var(--border-color, #e5e7eb);
      flex-shrink: 0;
      z-index: 20000;
      transition: box-shadow 0.2s ease;
    }

    :host([scrolled][ismobile]) {
      box-shadow: var(--edge-shadow-color, rgba(95, 95, 95, 0.1)) 0 4px var(--edge-shadow-blur, 4px) -2px;
    }

    .header-container {
      display: flex;
      justify-content: space-between;
      align-items: center;
      height: 100%;
      padding: 0 16px;
    }

    .left-section {
      display: flex;
      align-items: center;
      height: 100%;
      gap: 12px;
      flex-shrink: 0;
    }

    .center-section {
      flex: 1;
      display: flex;
      align-items: center;
      min-width: 0;
      margin: 0 24px;
    }

    :host([ismobile]) .center-section {
      margin: 0 8px;
    }

    .right-section {
      display: flex;
      align-items: center;
      gap: 16px;
      flex-shrink: 0;
    }

    ::slotted([slot="center"]) {
      width: 100%;
    }
  `]}handleSettings(){window.location.hash=`/settings`}async handleSignOut(){try{await this.composeStore?.saveAllDirtyDrafts()}catch(e){this.unsavedDraftsFailure=e instanceof tn?e:new tn;return}await this.endSession(`signedOut`)}async endSession(e){Uo(e),jc();try{await fetch(`/session`,{method:`DELETE`,headers:{"X-Requested-With":`XMLHttpRequest`}})}catch(e){D.error(`Sign-out request failed; ending the session locally anyway`,e)}q.clear(),we(),window.dispatchEvent(new CustomEvent(`session-cleared`)),window.location.hash=`#/login`}render(){return n`
      ${this.unsavedDraftsFailure?n`
        <ui-confirm
          heading=${this.i18nStore?.t(`userMenu.unsavedDraftsTitle`)}
          message=${this.i18nStore?.t(`userMenu.unsavedDraftsMessage`)}
          confirmText=${this.i18nStore?.t(`userMenu.signOutAnyway`)}
          cancelText=${this.i18nStore?.t(`general.cancel`)}
          .isDanger=${!0}
          @confirm=${this.confirmSignOutWithUnsavedDrafts}
          @cancel=${this.cancelSignOutWithUnsavedDrafts}
        ></ui-confirm>
      `:``}
      <div class="header-container">
        <div class="left-section">
          ${this.isMobile?n`
            <alps-icon-btn 
              title=${this.i18nStore?.t(`messageList.menu`)} 
              @click=${()=>this.dispatchEvent(new CustomEvent(`toggle-sidebar`))}
              icon="sidebar"
            ></alps-icon-btn>
          `:``}
          <slot name="left"></slot>
        </div>

        <div class="center-section">
          <slot name="center"></slot>
        </div>

        <div class="right-section">
          <slot name="right-actions"></slot>
          ${this.username?n`
            <user-profile-menu 
              .username=${this.username}
              .isMobile=${this.isMobile}
              .currentTab=${this.currentTab}
              @open-settings=${this.handleSettings}
              @sign-out=${this.handleSignOut}
            ></user-profile-menu>
          `:``}
        </div>
      </div>
    `}};M([c({type:String})],Ql.prototype,`username`,void 0),M([c({type:String})],Ql.prototype,`currentTab`,void 0),M([c({type:Boolean,reflect:!0})],Ql.prototype,`isMobile`,void 0),M([c({type:Boolean,reflect:!0})],Ql.prototype,`scrolled`,void 0),M([d({context:O})],Ql.prototype,`i18nStore`,void 0),M([d({context:oa})],Ql.prototype,`composeStore`,void 0),M([h()],Ql.prototype,`unsavedDraftsFailure`,void 0),Ql=M([l(`alps-header`)],Ql);var $l=class extends y{constructor(...e){super(...e),this.username=``,this.currentTab=`messages`,this.isMobile=!1,this.currentMailbox=``,this.mailboxes=[],this.searchQuery=``,this.scrolled=!1,this.logoFailed=!1,this._handleStoreChange=()=>{this.requestUpdate()},this._handleHashChange=()=>{let e=X();if(e!==null){if(wl(e,`contacts`))this.currentTab=`contacts`;else{let t=x.getNavTabs().find(t=>wl(e,t.id));this.currentTab=t?t.id:`messages`}}}}willUpdate(e){super.willUpdate(e);let t=this.settingsStore?.branding?.logo;t!==this.lastLogoUrl&&(this.lastLogoUrl=t,this.logoFailed=!1)}focusSearch(){this.renderRoot.querySelector(`alps-input[slot="center"]`)?.focus()}connectedCallback(){super.connectedCallback(),this.updateComplete.then(()=>{this.isConnected&&(this.settingsStore?.addEventListener(`change`,this._handleStoreChange),this.i18nStore?.addEventListener(`change`,this._handleStoreChange))}),window.addEventListener(`hashchange`,this._handleHashChange),window.addEventListener(`plugins-updated`,this._handleStoreChange),this._handleHashChange()}disconnectedCallback(){super.disconnectedCallback(),this.settingsStore?.removeEventListener(`change`,this._handleStoreChange),this.i18nStore?.removeEventListener(`change`,this._handleStoreChange),window.removeEventListener(`hashchange`,this._handleHashChange),window.removeEventListener(`plugins-updated`,this._handleStoreChange)}static{this.styles=[k,C,r`
    :host {
      display: block;
      width: 100%;
    }

    .logo {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 36px;
    }

    .logo a {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: var(--radius-sm, 4px);
    }

    .logo a:focus-visible {
      outline: 2px solid var(--accent-color, #005A9E);
      outline-offset: 2px;
    }

    .logo svg,
    .logo img.logo {
      width: 28px;
      height: 28px;
    }

    nav {
      height: 100%;
    }

    .nav-tabs {
      display: flex;
      height: 100%;
      gap: 8px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .nav-tabs li {
      display: flex;
    }

    .nav-tab {
      display: flex;
      align-items: center;
      height: 100%;
      padding: 0 12px;
      color: var(--text-secondary, #4b5563);
      font-weight: 500;
      font-size: 14px;
      text-decoration: none;
      cursor: pointer;
      border-bottom: 2px solid transparent;
      transition: all 0.2s;
    }

    .nav-tab:hover {
      color: var(--text-primary, #111827);
    }

    /* Keyboard focus, in the accent. Drawn inside the tab, which fills the
       header's height and so has no room outside. */
    .nav-tab:focus-visible {
      outline: 2px solid var(--accent-color, #005A9E);
      outline-offset: -2px;
    }

    .nav-tab[aria-current='page'] {
      color: var(--accent-color, #2563eb);
      border-bottom-color: var(--accent-color, #2563eb);
    }

    /* Forced colours repaint every tab's underline, the transparent ones too,
       in one colour, so every tab looked current. Only the current one keeps
       it, in the system's highlight. */
    @media (forced-colors: active) {
      .nav-tab {
        border-bottom-color: Canvas;
      }

      .nav-tab[aria-current='page'] {
        border-bottom-color: Highlight;
      }
    }

    .header-left-slot {
      display: flex;
      align-items: center;
      height: 100%;
      gap: 12px;
    }

    alps-input {
      flex: 1;
      --alps-input-bg: var(--bg-secondary, #f9fafb);
    }
  `]}handleTabClick(e,t){e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||(e.preventDefault(),Tl(this,t)&&(this.currentTab=t))}render(){let e=this.settingsStore?.branding,t=e?.logo&&!this.logoFailed?n`<img class="logo" src=${ke(e.logo)} alt=${e.support_url?``:e.name??``} referrerpolicy="no-referrer" @error=${()=>{this.logoFailed=!0}}>`:fe();return n`
      <alps-header 
        .username=${this.username} 
        .isMobile=${this.isMobile} 
        .currentTab=${this.currentTab}
        .scrolled=${this.scrolled}
        @toggle-sidebar=${()=>this.dispatchEvent(new CustomEvent(`toggle-sidebar`))}
      >
        <div slot="left" class="header-left-slot">
          ${this.isMobile?``:n`
            <div class="logo" title=${e?.name||o}>
              ${e?.support_url?n`<a href=${e.support_url} target="_blank" rel="noopener noreferrer"
                    aria-label=${e.name||e.support_url}>${t}</a>`:t}
            </div>
            <!-- Links, so Tab reaches them and a screen reader hears where
                 they go and which is the page on screen. -->
            <nav aria-label=${this.i18nStore?.t(`navigation.label`)||`Apps`}>
              <ul class="nav-tabs" role="list">
                <li>
                  <a
                    class="nav-tab"
                    href="#/"
                    aria-current=${this.currentTab===`messages`?`page`:o}
                    @click=${e=>this.handleTabClick(e,`messages`)}
                    title=${this.i18nStore?.t(`navigation.messages`)}
                  >${this.i18nStore?.t(`navigation.messages`)}</a>
                </li>
                ${x.getNavTabs().map(e=>n`
                  <li>
                    <a
                      class="nav-tab"
                      href="#/${e.id}"
                      aria-current=${this.currentTab===e.id?`page`:o}
                      @click=${t=>this.handleTabClick(t,e.id)}
                      title=${this.i18nStore?.t(e.labelKey)||e.id}
                    >${this.i18nStore?.t(e.labelKey)||e.id}</a>
                  </li>
                `)}
              </ul>
            </nav>
          `}
        </div>

        <alps-input 
          slot="center"
          icon="magnifyingGlass"
          ?clearable=${!0}
          .value=${this.searchQuery}
          .placeholder=${this.currentTab===`contacts`?this.i18nStore?.t(`contacts.title`)||`Contacts`:this.currentTab===`calendar`?this.i18nStore?.t(`calendar.title`)||`Search Calendar`:this.currentTab===`tasks`?this.i18nStore?.t(`tasks.title`):this.currentMailbox?ct(this.currentMailbox,this.i18nStore,this.mailboxes):this.i18nStore?.t(`search.placeholder`)}
          @keydown=${e=>{e.key===`Enter`&&!nn(e)&&(e.preventDefault(),this.dispatchEvent(new CustomEvent(`search-submit`,{detail:{value:e.target.value},bubbles:!0,composed:!0})))}}
          @clear=${()=>{this.dispatchEvent(new CustomEvent(`search-submit`,{detail:{value:``},bubbles:!0,composed:!0}))}}
        ></alps-input>

        <div slot="right-actions">
        </div>
      </alps-header>
    `}};M([c({type:String})],$l.prototype,`username`,void 0),M([c({type:String})],$l.prototype,`currentTab`,void 0),M([c({type:Boolean})],$l.prototype,`isMobile`,void 0),M([c({type:String})],$l.prototype,`currentMailbox`,void 0),M([c({type:Array})],$l.prototype,`mailboxes`,void 0),M([c({type:String})],$l.prototype,`searchQuery`,void 0),M([c({type:Boolean})],$l.prototype,`scrolled`,void 0),M([d({context:O})],$l.prototype,`i18nStore`,void 0),M([d({context:_e})],$l.prototype,`settingsStore`,void 0),M([h()],$l.prototype,`logoFailed`,void 0),$l=M([l(`app-header`)],$l);var eu=`alps-mail-push`,tu=`alps-mail-push`,nu=2e3,ru=3e5,iu=.2,au=new class{constructor(e,t={}){this.running=!1,this.away=!1,this.generation=0,this.releaseLead=null,this.seeking=!1,this.source=null,this.channel=null,this.retry=null,this.retryDelay=nu,this.unavailable=!1,this.foldersOn=!1,this.handleAway=()=>{this.running&&(this.away=!0,this.generation++,this.giveUpLead())},this.handleBack=e=>{this.running&&(e.type!==`pageshow`||e.persisted)&&(this.away=!1,this.seekLead())},this.onNews=e,this.onFolders=t,window.addEventListener(`session-cleared`,()=>this.stop())}start(){this.running||typeof navigator<`u`&&navigator.locks&&typeof EventSource<`u`&&(this.running=!0,this.away=!1,this.unavailable=!1,typeof BroadcastChannel<`u`&&(this.channel=new BroadcastChannel(tu),this.channel.onmessage=e=>{e.data?.type===`news`&&this.onNews(),e.data?.type===`folder`&&typeof e.data.mailbox==`string`&&this.onFolders.folder?.(e.data.mailbox),e.data?.type===`folders`&&this.onFolders.folders?.(e.data.on===!0)}),document.addEventListener(`freeze`,this.handleAway),window.addEventListener(`pagehide`,this.handleAway),document.addEventListener(`resume`,this.handleBack),window.addEventListener(`pageshow`,this.handleBack),this.seekLead())}stop(){this.running=!1,this.generation++,this.giveUpLead(),this.channel?.close(),this.channel=null,document.removeEventListener(`freeze`,this.handleAway),window.removeEventListener(`pagehide`,this.handleAway),document.removeEventListener(`resume`,this.handleBack),window.removeEventListener(`pageshow`,this.handleBack)}seekLead(){this.seeking||this.releaseLead||(this.seeking=!0,navigator.locks.request(eu,()=>new Promise(e=>{this.seeking=!1,!this.running||this.away?e():(this.releaseLead=()=>{this.releaseLead=null,e()},this.open())})).catch(e=>{this.seeking=!1,D.error(`Failed to take the event stream lock`,e)}))}giveUpLead(){this.close(),this.retry&&=(clearTimeout(this.retry),null),this.retryDelay=nu,this.releaseLead?.()}open(){if(!this.running||this.unavailable||this.source)return;let e=new EventSource(`/events`);this.source=e;let t=!1;e.addEventListener(`watching`,e=>{t=!0,this.retryDelay=nu,this.news();let n=e.data===`SUBSCRIBED`;(n||this.foldersOn)&&this.tellFolders(n)}),e.addEventListener(`inbox`,()=>this.news()),e.addEventListener(`folder`,e=>{let t=e.data;typeof t==`string`&&t&&(this.onFolders.folder?.(t),this.channel?.postMessage({type:`folder`,mailbox:t}))}),e.addEventListener(`unavailable`,()=>{this.unavailable=!0,this.close()}),e.addEventListener(`error`,()=>{if(this.source!==e||(this.close(),!this.running||this.unavailable||Mc()))return;let n=this.retryDelay;this.retryDelay=Math.min(n*2,ru);let r=n*(.8+2*iu*Math.random()),i=this.generation;this.retry=setTimeout(()=>{this.retry=null,i===this.generation&&(t?this.open():this.openIfStillPushed(i))},r)})}async openIfStillPushed(e){try{let t=await P(`/settings`,{},25e3,{background:!0});if(e!==this.generation)return;if(t.status===401){this.stop();return}if(t.ok){let n=await t.json().catch(()=>null);if(e!==this.generation)return;if(n?.PushNewMail===!1){this.stop(),window.dispatchEvent(new CustomEvent(`mail-push-off`));return}}}catch(t){if(e!==this.generation)return;D.error(`Failed to read the settings before opening the event stream again`,t)}this.open()}close(){this.source?.close(),this.source=null,this.foldersOn&&this.tellFolders(!1)}tellFolders(e){this.foldersOn=e,this.onFolders.folders?.(e),this.channel?.postMessage({type:`folders`,on:e})}news(){this.onNews(),this.channel?.postMessage({type:`news`})}}(()=>B.inboxChanged(),{folder:e=>B.folderChanged(e),folders:e=>B.foldersWatched(e)}),ou=class extends y{constructor(...e){super(...e),this.hidden=!1}static{this.styles=[k,r`
    :host {
      position: absolute;
      inset: 0;
      background: var(--bg-primary, #ffffff);
      z-index: 10000;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: opacity 0.5s ease-in-out, visibility 0.5s;
    }

    :host([hidden]) {
      opacity: 0;
      visibility: hidden;
      pointer-events: none;
    }
  `]}render(){return n`<alps-loader></alps-loader>`}};M([c({type:Boolean,reflect:!0})],ou.prototype,`hidden`,void 0),ou=M([l(`alps-initial-loader`)],ou);var su=!0;function cu(){return su}function lu(){su=!1}var uu=[[`d`,`day`],[`w`,`week`],[`m`,`month`],[`y`,`year`],[`a`,`agenda`]];function du(e){return e.defaultPrevented||e.repeat||e.altKey||e.ctrlKey||e.metaKey||nn(e)||sn()?!1:!e.composedPath().some(e=>e instanceof HTMLElement?e.tagName===`INPUT`&&![`checkbox`,`radio`,`button`,`submit`,`reset`,`image`].includes(e.type)||[`TEXTAREA`,`SELECT`,`DIALOG`,`ALPS-FLOATING-COMPOSER`,`ALPS-ATTACHMENT-PREVIEW`,`SETTINGS-WINDOW`].includes(e.tagName)||e.isContentEditable||e.hasAttribute(`contenteditable`)&&e.getAttribute(`contenteditable`)!==`false`?!0:[`textbox`,`searchbox`,`combobox`,`menu`,`listbox`,`dialog`,`spinbutton`,`slider`].includes(e.getAttribute(`role`)??``):!1)}var fu=1e4,pu=[`sortOrder`,`messageSortCriteria`,`messagesPerPage`,`enableThreading`],mu=e=>!!e?.Flags?.includes(R),hu=(e,t)=>(e?.length??0)===(t?.length??0)&&(e??[]).every((e,n)=>e===t[n]);function gu(e,t){return e===t?!0:!e||e.length!==t.length?!1:JSON.stringify(e)===JSON.stringify(t)}function _u(e){return(e||[]).map(e=>{let{name:t,email:n}=Ct(At(e)),r=n.lastIndexOf(`@`);return{Name:t,Mailbox:r===-1?n:n.slice(0,r),Host:r===-1?``:n.slice(r+1)}})}function vu(e){if(!e?.startsWith(`#/mailbox/`))return null;let t=e.indexOf(`?`),[n,r]=e.slice(10,t===-1?void 0:t).split(`/`),i=new URLSearchParams(t===-1?``:e.slice(t+1)),a=r||i.get(`uid`)||null;return{mailbox:decodeURIComponent(n),page:parseInt(i.get(`p`)||``,10)||0,query:i.get(`q`)||``,uid:a,uidMailbox:!r&&a&&i.get(`in`)||null}}function yu(e){let t=e.replace(/^#/,``).split(`?`)[0];return t===``||t===`/`||wl(e,`mailbox`)}var bu=250,xu=500,Su=64,Cu=120,wu=380,Tu=300,Eu=57,Du=150,Ou=250,Z=class extends y{constructor(...e){super(...e),this.showDeleteConfirm=!1,this.listLoadFailed=!1,this.listLoadLimited=!1,this.pendingDeleteDetails=null,this.markReadTimer=null,this.notificationSound=null,this.audioUnlocked=!1,this.unlockAudio=()=>{if(this.audioUnlocked||!this.settingsStore.getState().soundNotifications)return;let e=this.chime();e.muted=!0,e.play().then(()=>{e.pause(),e.currentTime=0,this.audioUnlocked=!0}).catch(()=>{}).finally(()=>{e.muted=!1}),document.removeEventListener(`click`,this.unlockAudio),document.removeEventListener(`keydown`,this.unlockAudio)},this.mailboxes=[],this.mailboxesUnlisted=[],this.messages=[],this.currentMailbox=T,this.loadingMessages=!0,this.showInitialLoader=cu(),this.selectedMessage=null,this.selectedKeys=new Set,this.selectAllMatching=!1,this.excludedKeys=new Set,this.layoutMode=`vertical`,this.filterQuery=``,this.expandedFolders=new Set([T]),this.username=``,this.currentPage=0,this.listedPage=0,this.listedMailbox=``,this.listedUIDValidity=0,this.listedQuery=``,this.totalMessages=0,this.messagesPerPage=50,this.resizerPositionX=bu+Math.max(wu,(window.innerWidth-bu)*.4),this.listHeight=Math.max(Ou,(window.innerHeight-Eu)*.4),this.isSidebarDragging=!1,this.isPaneDragging=!1,this.sidebarWidth=bu,this.densityMode=`compact`,this.showSenderAvatars=!0,this.showMessagePreviews=!0,this.isSyncing=!1,this.sidebarCollapsed=!1,this.sortOrder=`desc`,this.listScrolled=!1,this.targetUid=null,this.targetMailbox=null,this.isMobile=window.innerWidth<=768,this.mobileSidebarOpen=!1,this.bulkProcessing=!1,this.shortcutProcessing=!1,this.computedMinListWidth=wu,this._mql=window.matchMedia(`(max-width: 768px)`),this._relayToast=e=>{this.showGlobalToast(e.detail.message,e.detail.actionLabel,e.detail.actionFn,e.detail.duration,e.detail.type)},this._handleMediaQuery=e=>{this.isMobile=e.matches,this.isMobile||(this.mobileSidebarOpen=!1)},this.hasConnected=!1,this.handleDraftAutosaved=e=>{let{oldUid:t,oldMailbox:n,newUid:r,mailbox:i,subject:a,to:o,cc:s,bcc:c,hasAttachments:l,size:u}=e.detail;if(!this.messages)return;let d=String(r),f=!1,p=t?z(n||i,t):null,m=_u(o),h=_u(s),g=_u(c),_=e=>({...e,UID:d,...e.Mailbox?{Mailbox:i}:{},Size:u||e.Size,RFC822Size:u||e.RFC822Size,HasAttachments:l,_isAutosaveUpdate:!0,Envelope:{...e.Envelope,Subject:a,To:m,Cc:h,Bcc:g}});if(p){let e=this.messages.findIndex(e=>this.keyOf(e)===p);if(e!==-1){let t=[...this.messages];t[e]=_(t[e]),this.messages=t,f=!0,this.selectedMessage&&this.keyOf(this.selectedMessage)===p&&this.followAutosavedSelection(t[e])}else for(let e=0;e<this.messages.length;e++){let t=this.messages[e];if(t.SubMessages){let n=t.SubMessages.findIndex(e=>this.keyOf(e)===p);if(n!==-1){let r=[...t.SubMessages];r[n]=_(r[n]);let i=[...this.messages];i[e]={...t,SubMessages:r},this.messages=i,f=!0,this.selectedMessage&&this.keyOf(this.selectedMessage)===p&&this.followAutosavedSelection(r[n]);break}}}!f&&this.selectedMessage&&this.keyOf(this.selectedMessage)===p&&this.followAutosavedSelection(_(this.selectedMessage))}if(!f&&this.currentMailbox===i&&!(this.listLoadFailed&&this.messages.length===0)){let e=this.settingsStore?.getState().name||this.username,n=(this.username||``).split(`@`),i=n[0]||``,o=n[1]||``,s={UID:d,Size:u||0,RFC822Size:u||0,HasAttachments:l,Flags:[L,jt],_isAutosaveUpdate:!0,Envelope:{Subject:a,Date:new Date().toISOString(),From:[{Name:e,Mailbox:i,Host:o}],To:m,Cc:h,Bcc:g}},c=this.messages.filter(e=>String(e.UID)!==String(t)&&String(e.UID)!==String(r));this.messages=[s,...c]}},this._handleSettingsChange=()=>{this._syncSettings()},this.handleSettingsSaved=e=>{(e.detail?.keys??[]).some(e=>pu.includes(e))&&B.fetch(this.currentMailbox,this.currentPage,this.filterQuery,!0,!0)},this._handleI18nChange=()=>{this.requestUpdate()},this.handleLabelsSuccess=e=>{let{mailboxes:t,unlisted:n}=e.detail;this.mailboxes=t,this.mailboxesUnlisted=n??[]},this.handleSyncStart=e=>{let t=e.detail;this.isSyncing=!0,!t.background&&!t.quiet&&(this.loadingMessages=!0,this.listLoadFailed=!1)},this.handleFolderCounts=e=>{let{mailbox:t=`INBOX`,counts:n,announce:r}=e.detail,i=String(t).toUpperCase()===`INBOX`,a=e=>{let n=String(e.Name||e.Mailbox);return i?n.toUpperCase()===`INBOX`:n===t};if(!this.mailboxes.some(a))return;let o=this.mailboxes.map(e=>a(e)?{...e,Total:n.total,Unseen:n.unseen}:e);this.takeMailboxes(o,!0,r!==!1)},this.handleSyncSuccess=e=>{this.isSyncing=!1,this.listLoadFailed=!1;let{data:t,background:n}=e.detail,r=e.detail.announce!==!1;if(t.Username){this.username=t.Username;let e=this.settingsStore.getState(),n=t.Address||void 0;(e.loginUsername!==t.Username||e.loginAddress!==n)&&this.settingsStore.updateSettings({loginUsername:t.Username,loginAddress:n})}if(this.takeMailboxes(t.Mailboxes,n,r),t.Mailboxes&&(this.mailboxesUnlisted=t.MailboxesUnlisted??[]),n&&this.currentPage>0)t.Total!==void 0&&t.Total!==this.totalMessages&&this.showGlobalToast(this.i18nStore?.t(`mailboxPage.newMessagesAvailable`),this.i18nStore?.t(`mailboxPage.refresh`),()=>{this.currentPage=0,B.fetch(this.currentMailbox,this.currentPage,this.filterQuery,!1)});else if(this.pastTheLastPage(t)){let e=t.MessagesPerPage||this.messagesPerPage,n=Math.max(0,Math.ceil(t.Total/e)-1);this.currentPage=n;let r=this.hashFor(this.currentMailbox,n,this.targetUid,this.filterQuery,this.targetMailbox);Il(r)||window.history.replaceState(history.state,``,r),B.fetch(this.currentMailbox,n,this.filterQuery,!1,!0);return}else if(t.Page!==void 0&&(this.currentPage=t.Page),this.listedPage=t.Page===void 0?this.currentPage:t.Page,this.listedMailbox=t.ListedMailbox||this.currentMailbox,this.listedUIDValidity=t.Mailbox?.UIDValidity??0,this.listedQuery=this.filterQuery,t.Total!==void 0&&(this.totalMessages=t.Total),t.MessagesPerPage!==void 0&&(this.messagesPerPage=t.MessagesPerPage),t.Messages){if(gu(this.messages,t.Messages)||(this.messages=t.Messages,this.selectAllMatching&&(this.selectedKeys=new Set(this.listedKeys().filter(e=>!this.excludedKeys.has(e))))),this.selectedMessage){let e=this.listedByKey(this.keyOf(this.selectedMessage));e&&e.Flags!==void 0&&!hu(this.selectedMessage.Flags,e.Flags)&&(this.selectedMessage={...this.selectedMessage,Flags:e.Flags??[]})}}else this.messages=[];n||(this.loadingMessages=!1,this.applyTargetUid(),this.showInitialLoader&&setTimeout(()=>{this.showInitialLoader=!1,lu()},100))},this.handleSyncUnchanged=()=>{this.isSyncing=!1},this.handleSyncError=e=>{this.isSyncing=!1;let{background:t,error:n}=e.detail;t||(this.loadingMessages=!1,this.listLoadLimited=n instanceof F&&n.status===429,this.listLoadFailed=!0,(this.listedMailbox!==this.currentMailbox||this.listedPage!==this.currentPage||this.listedQuery!==this.filterQuery)&&(this.messages=[]))},this.handleStrayArrow=e=>{if(e.key!==`ArrowDown`&&e.key!==`ArrowUp`||e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||this.showDeleteConfirm||Y(window.location.hash))return;let t=e.composedPath().filter(e=>e instanceof HTMLElement),n=t[0],r=n?.classList.contains(`folder-name`)&&t.some(e=>e.tagName===`ALPS-FOLDER-LIST`);if(!n||n!==document.body&&n.tagName!==`A`&&!r||t.some(e=>e.tagName===`ALPS-MESSAGE-LIST`||e.tagName===`DIALOG`||[`dialog`,`menu`,`listbox`].includes(e.getAttribute(`role`)??``)))return;let i=this.renderRoot.querySelector(`alps-message-list`);i&&(e.preventDefault(),i.step(e.key===`ArrowDown`?1:-1))},this.handleMessageShortcut=async e=>{let t=e.key;if(![`q`,`u`,`i`,`z`,`Delete`,`c`,`w`,`/`,`r`,`a`,`f`].includes(t)||e.shiftKey&&t!==`/`||!du(e)||Y(window.location.hash)||this.settingsStore.getState().keyboardShortcuts===!1||this.showDeleteConfirm)return;if(t===`/`||t===`c`||t===`w`){e.preventDefault(),t===`/`?this.renderRoot.querySelector(`app-header`)?.focusSearch():this.composeStore.openComposer();return}if(this.shortcutProcessing||this.bulkProcessing||this.loadingMessages||this.listLoadFailed||!this.listingIsCurrent||t===`z`&&!this.canArchiveHere)return;let n=this.renderRoot.querySelector(`alps-message-list`),r=this.renderRoot.querySelector(`alps-message-reader`),i=this.selectionCount>0,a=!!n&&e.composedPath().includes(n),o=a&&n.messages===this.messages?n.focusedRowKeys:[],s=vu(X()),c=s?.uid?z(s.uidMailbox??s.mailbox,s.uid):null,l=!!r?.message&&!!this.selectedMessage&&this.keyOf(r.message)===this.keyOf(this.selectedMessage)&&(c===null||c===this.keyOf(this.selectedMessage));if(t===`r`||t===`a`||t===`f`){if(i||!l||a&&!o.includes(this.keyOf(this.selectedMessage)))return;e.preventDefault(),this.shortcutProcessing=!0;try{await r.answerFromKeyboard(t===`r`?`reply`:t===`a`?`replyAll`:`forward`)}catch(e){D.error(`Keyboard message action failed`,e)}finally{this.shortcutProcessing=!1}return}let u;if(i)u=[...this.selectedKeys];else if(a)u=o;else if(l)u=t===`q`?r.markReadTargetKeys:(t===`z`||t===`Delete`)&&r.toolbarIsConversation?r.conversationUids.map(e=>z(this.currentMailbox,e)):[this.keyOf(this.selectedMessage)];else return;if(u.length===0&&!i)return;e.preventDefault(),this.shortcutProcessing=!0;let d=t===`z`||t===`Delete`;try{if(t===`i`)await this.toggleStar(i,a?n.focusedStarRow:void 0);else if(t===`q`||t===`u`){t===`u`&&this.selectedMessage&&u.includes(this.keyOf(this.selectedMessage))&&this.cancelMarkAsRead(this.keyOf(this.selectedMessage));let e=await this.flagTargets(u,[L],t===`q`?`add`:`remove`);e.ok||this.reportFlagFailure(e)}else{if(t===`Delete`&&this.askBeforePermanentDelete(u,i))return;let e=t===`Delete`?Fe(`trash`,this.mailboxes,et):Fe(`archive`,this.mailboxes,st),n=u.filter(t=>Kr(t).mailbox!==e),r=!i&&a?n.length>0?this.fileDropped(n,e):void 0:this.fileSelection(u,e,i,t=>this.movedMessage(i||u.length>1,t,e));i?await r:r?.catch(e=>{D.error(`Keyboard message action failed`,e),this.reportActionFailed(`toast.moveFailed`,`Could not move that`)})}}catch(e){D.error(`Keyboard message action failed`,e),d?this.reportActionFailed(`toast.moveFailed`,`Could not move that`):this.reportActionFailed(`toast.flagChangeFailed`,`Could not update the messages`)}finally{this.shortcutProcessing=!1}},this.handleMailboxNotFound=()=>{this.showGlobalToast(this.i18nStore.t(`mailboxPage.mailboxNotFound`),``,void 0,3e3,`error`),this.updateUrl(T,0,null,null)},this.handleHashChange=()=>{Y(window.location.hash)||yu(window.location.hash)&&this.readMailboxHash(window.location.hash)},this.stopResize=null,this.startResize=e=>{e.preventDefault(),this.stopResize?.(),this.isPaneDragging=!0,this.updateComputedMinWidth();let t=e=>{if(this.layoutMode===`vertical`){let t=this.sidebarCollapsed?Su:this.sidebarWidth,n=getComputedStyle(this).direction===`rtl`?window.innerWidth-e.clientX:e.clientX,r=Math.max(t+this.computedMinListWidth,Math.min(n,window.innerWidth-Tu));this.resizerPositionX=r}else this.layoutMode===`horizontal`&&(this.listHeight=Math.max(Du,Math.min(e.clientY-Eu,window.innerHeight-Du)))},n=()=>{this.stopResize=null,this.isPaneDragging=!1,window.removeEventListener(`mousemove`,t),window.removeEventListener(`mouseup`,n)};this.stopResize=n,window.addEventListener(`mousemove`,t),window.addEventListener(`mouseup`,n)},this.handleDroppedMessages=e=>{let{folder:t,copy:n,keys:r,selection:i}=e.detail,a=this.mailboxes.find(e=>(e.Name||e.Mailbox)===t);if(!Re(a,this.mailboxes,this.currentMailbox))return;if(i&&this.selectionCount>0){this._handleReaderAction(new CustomEvent(`action`,{detail:{action:n?`copyTo`:`moveTo`,folder:t}}));return}let o=r.filter(e=>Kr(e).mailbox!==t);o.length!==0&&(n?this.copyKeys(o,t,o.length>1):this.fileDropped(o,t))}}chime(){return this.notificationSound??=new Audio(`/assets/notify.wav`)}static{this.styles=[k,ws,yc,r`
    :host {
      display: flex;
      flex-direction: column;
      height: 100vh;
      height: 100dvh;
      width: 100vw;
      background-color: var(--bg-primary);
      color: var(--text-primary);
      overflow: hidden;
      /* Clip, where the browser knows it: a hidden host is still a scroll
         container, so a scrollIntoView() or focus() on anything at its clipped
         edge scrolled the whole page by what overflowed, cutting off the top
         of the header until the next navigation. Clip cuts the same and
         cannot be scrolled at all. */
      overflow: clip;
      font-size: 14px;
    }
    
    /* Layout Configurations */
    .app-container {
      display: flex;
      flex: 1;
      min-height: 0;
      width: 100%;
      position: relative;
    }

    /* Vertical: Sidebar (250px) | Message List (min 300px) | Reader (flex) */
    .layout-vertical alps-sidebar.desktop-sidebar { width: var(--sidebar-width, ${bu}px); flex-shrink: 0; }
    .layout-vertical .main-view { flex: 1; display: flex; flex-direction: row; min-width: 0; }
    /* --list-width and --list-height are what the resizer was dragged to. */
    .message-list-pane { position: relative; }
    .layout-vertical .message-list-pane { width: var(--list-width, ${wu}px); flex: none; transition: width 0.2s; border-inline-end: var(--pane-border-width, 1px) solid var(--border-color); }
    .layout-vertical.dragging .message-list-pane { transition: none; }
    .layout-vertical .message-reader-pane { flex: 1; min-width: 0; }

    /* Horizontal: Sidebar (250px) | [ Message List (50%) / Reader (50%) ] */
    .layout-horizontal alps-sidebar.desktop-sidebar { width: var(--sidebar-width, ${bu}px); flex-shrink: 0; }
    .layout-horizontal .main-view { flex: 1; display: flex; flex-direction: column; min-width: 0; }
    .layout-horizontal .message-list-pane { height: var(--list-height); flex: none; border-bottom: var(--pane-border-width, 1px) solid var(--border-color); }
    .layout-horizontal .message-reader-pane { flex: 1; min-height: 0; }

    /* Full: Sidebar (250px) | Message List OR Reader */
    .layout-full alps-sidebar.desktop-sidebar { width: var(--sidebar-width, ${bu}px); flex-shrink: 0; }
    .layout-full .main-view { flex: 1; display: flex; min-width: 0; }
    .layout-full .message-list-pane { flex: 1; min-width: 0; }
    .layout-full .message-reader-pane { flex: 1; min-width: 0; }
    .layout-full.reading .message-list-pane { display: none; }
    .layout-full:not(.reading) .message-reader-pane { display: none; }

    .desktop-sidebar.open {
      display: flex;
    }

    .mobile-bulk-actions-container {
      display: flex;
      gap: 8px;
      align-items: center;
      width: 100%;
    }

    /* Above a full-width list, in the place of the list's own tools: each
       button is an item of the list's toolbar, as those are. */
    .bulk-actions {
      display: contents;
    }

    .bulk-actions .toolbar-separator {
      flex-shrink: 0;
    }

    /* Gives up its room before the range beside the page arrows does. */
    .bulk-actions-count {
      font-weight: 600;
      min-width: 0;
      flex-shrink: 1000;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .header-divider {
      width: 1px;
      height: 20px;
      background: var(--border-color);
      margin: 0 4px;
    }

    .mobile-bulk-actions-count {
      font-weight: 600;
      margin-inline-start: 8px;
      margin-inline-end: auto;
    }

    .pane {
      display: flex;
      flex-direction: column;
      background: var(--bg-primary);
      padding: 0;
    }

    /* The pane beside the message, in the tone a theme gives such a pane. */
    .pane.message-list-pane {
      background: var(--pane-bg, var(--bg-primary));
    }
    
    .resizer {
      background: transparent;
      position: relative;
      z-index: 25;
      flex-shrink: 0;
    }

    .resizer::after {
      content: '';
      position: absolute;
      background: transparent;
      transition: background 0.2s;
    }

    .layout-vertical .resizer {
      width: 4px;
      margin: 0 -2px;
      cursor: col-resize;
    }

    .layout-vertical .resizer::after {
      width: 3px;
      top: 0;
      bottom: 0;
      inset-inline-start: 1px;
    }

    .layout-horizontal .resizer {
      height: 4px;
      margin: -2px 0;
      cursor: row-resize;
    }

    .layout-horizontal .resizer::after {
      height: 3px;
      left: 0;
      right: 0;
      top: 1px;
    }

    .resizer:hover, .resizer.dragging {
      z-index: 9999;
    }

    .resizer:hover::after, .resizer.dragging::after {
      background: var(--accent-color, #005A9E);
    }



    .app-container.dragging {
      user-select: none;
      pointer-events: none;
    }
    

    alps-sidebar.desktop-sidebar {
      transition: width 0.2s, z-index 0s 0.2s;
      position: relative;
      z-index: 20;
    }

    alps-sidebar.desktop-sidebar[collapsed][peeking] {
      transition: width 0.2s, z-index 0s 0s;
    }

    .app-container.dragging alps-sidebar.desktop-sidebar {
      transition: none;
    }



    .app-container.collapsed {
      --sidebar-width: ${Su}px;
    }

    /* A collapsed sidebar draws no edge: the main view beside it does, across
       every layout (vertical, horizontal and full, list or reader). */
    .app-container.collapsed .main-view {
      position: relative;
      box-shadow: var(--edge-shadow-color, rgba(95, 95, 95, 0.1)) calc(-4px * var(--ui-inline-direction, 1)) 0 var(--edge-shadow-blur, 4px) -2px;
      z-index: 25;
      border-inline-start: var(--pane-border-width, 1px) solid var(--border-color);
    }



    `]}updateComputedMinWidth(){let e=wu,t=this.shadowRoot?.querySelector(`.message-list-pane alps-message-list`);if(t){let n=t.shadowRoot?.querySelector(`.list-header`);if(n){let t=ot(n);e=Math.max(wu,t+2)}}if(e!==this.computedMinListWidth){this.computedMinListWidth=e;let t=this.sidebarCollapsed&&!this.isMobile?Su:this.sidebarWidth;this.resizerPositionX-t<e&&(this.resizerPositionX=t+e)}}showGlobalToast(e,t=``,n,r=3e3,i){window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:e,actionLabel:t,actionFn:n,duration:r,type:i}}))}reportActionFailed(e,t){this.showGlobalToast(this.i18nStore?.t(e)||t,``,void 0,4e3,`error`)}reportFlagFailure(e){if(e.reason===`auth`)return;let t=e.reason===`unsupported`?`toast.tagNotSupported`:`toast.flagChangeFailed`,n=e.reason===`unsupported`?`That tag is not supported by this mail server`:`Could not update the messages`;this.showGlobalToast(this.i18nStore?.t(t)||n,``,void 0,4e3,`error`)}get canArchiveHere(){let e=Pe(this.currentMailbox,this.mailboxes);return e!==`trash`&&e!==`drafts`&&e!==`archive`}get effectiveListWidth(){let e=this.sidebarCollapsed&&!this.isMobile?Su:this.sidebarWidth;return Math.max(this.computedMinListWidth,this.resizerPositionX-e)}get selectedListed(){if(this.selectedKeys.size===0)return[];let e=[];for(let t of this.messages){this.selectedKeys.has(this.keyOf(t))&&e.push(t);for(let n of t.SubMessages||[])this.selectedKeys.has(this.keyOf(n))&&e.push(n)}return e}get selectedStarRows(){let e=[];for(let t of this.messages){let n=[t,...t.SubMessages||[]],r=n.filter(e=>this.selectedKeys.has(this.keyOf(e)));if(n.length>1&&r.length===n.length)e.push({face:t,messages:n});else for(let t of r)e.push({face:t,messages:[t]})}return e}get allSelectedStarred(){let e=this.selectedStarRows;return e.length>0&&e.every(e=>e.messages.some(mu))}starWrite(e){let t=e.length>0&&e.every(e=>e.messages.some(mu));return{keys:(t?e.flatMap(e=>e.messages.filter(mu)):e.filter(e=>!e.messages.some(mu)).map(e=>e.face)).map(e=>this.keyOf(e)),op:t?`remove`:`add`}}get commonSelectedTags(){let e=this.selectedListed;return e.length===0?[]:[`$label1`,`$label2`,`$label3`,`$label4`,`$label5`].filter(t=>e.every(e=>e.Flags?.some(e=>e.toLowerCase()===t.toLowerCase())))}get allSelectedUnread(){let e=!1;for(let t of this.messages){let n=[t,...t.SubMessages||[]].filter(e=>this.selectedKeys.has(this.keyOf(e)));if(n.length!==0&&(e=!0,n.every(e=>e.Flags?.includes(`\\Seen`))))return!1}return e}get selectionCount(){return this.selectAllMatching?Math.max(0,this.totalMessages-this.excludedKeys.size):this.selectedKeys.size}get matchingScope(){return{query:this.filterQuery,except:[...this.excludedKeys].map(e=>Kr(e).uid)}}listedKeys(){let e=[];for(let t of this.messages||[]){e.push(this.keyOf(t));for(let n of t.SubMessages||[])e.push(this.keyOf(n))}return e}takeSelection(e){if(this.selectedKeys=e,!this.selectAllMatching)return;let t=new Set(this.excludedKeys);for(let n of this.listedKeys())e.has(n)?t.delete(n):t.add(n);this.excludedKeys=t,this.selectionCount<=0&&this.clearSelection()}selectAllInFolder(){this.selectAllMatching=!0,this.excludedKeys=new Set,this.selectedKeys=new Set(this.listedKeys())}clearSelection(){this.selectAllMatching=!1,this.excludedKeys=new Set,this.selectedKeys=new Set}mailboxOf(e){return Jr(e,this.currentMailbox)}keyOf(e){return z(this.mailboxOf(e),e?.UID)}isOpen(e){return!!this.selectedMessage&&!!e&&this.keyOf(this.selectedMessage)===this.keyOf(e)}listedByKey(e){for(let t of this.messages){if(this.keyOf(t)===e)return t;let n=t.SubMessages?.find(t=>this.keyOf(t)===e);if(n)return n}}connectedCallback(){super.connectedCallback();let e=this.hasConnected;this.hasConnected=!0;let t=window.location.hash;e&&!t.startsWith(`#/mailbox/`)&&!Y(t)&&window.history.replaceState(history.state,``,this.hashFor(this.currentMailbox,this.currentPage,this.targetUid,this.filterQuery,this.targetMailbox));let n=[this.currentMailbox,this.currentPage,this.filterQuery].join(`
`);e?this.readMailboxHash(X()??``,Y(t)):this.extractMailboxFromHash(X()??``),window.addEventListener(`hashchange`,this.handleHashChange),document.addEventListener(`click`,this.unlockAudio),document.addEventListener(`keydown`,this.unlockAudio),document.addEventListener(`keydown`,this.handleStrayArrow),document.addEventListener(`keydown`,this.handleMessageShortcut),this._mql.addEventListener(`change`,this._handleMediaQuery),this._handleMediaQuery(this._mql),this.settingsStore.addEventListener(`change`,this._handleSettingsChange),this.settingsStore.addEventListener(`saved`,this.handleSettingsSaved),this.i18nStore?.addEventListener(`change`,this._handleI18nChange),this._syncSettings(),B.addEventListener(`sync-start`,this.handleSyncStart),B.addEventListener(`sync-success`,this.handleSyncSuccess),B.addEventListener(`sync-error`,this.handleSyncError),B.addEventListener(`sync-unchanged`,this.handleSyncUnchanged),B.addEventListener(`inbox-counts`,this.handleFolderCounts),B.addEventListener(`folder-counts`,this.handleFolderCounts),B.addEventListener(`labels-success`,this.handleLabelsSuccess),B.addEventListener(`mailbox-not-found`,this.handleMailboxNotFound),window.addEventListener(`draft-autosaved`,this.handleDraftAutosaved),e?n===[this.currentMailbox,this.currentPage,this.filterQuery].join(`
`)&&B.fetch(this.currentMailbox,this.currentPage,this.filterQuery,!0,!0):B.fetch(this.currentMailbox,this.currentPage,this.filterQuery,!0)}disconnectedCallback(){super.disconnectedCallback(),this.stopResize?.(),window.removeEventListener(`hashchange`,this.handleHashChange),this._mql.removeEventListener(`change`,this._handleMediaQuery),document.removeEventListener(`click`,this.unlockAudio),document.removeEventListener(`keydown`,this.unlockAudio),document.removeEventListener(`keydown`,this.handleStrayArrow),document.removeEventListener(`keydown`,this.handleMessageShortcut),this.settingsStore.removeEventListener(`change`,this._handleSettingsChange),this.settingsStore.removeEventListener(`saved`,this.handleSettingsSaved),this.i18nStore?.removeEventListener(`change`,this._handleI18nChange),B.removeEventListener(`sync-start`,this.handleSyncStart),B.removeEventListener(`sync-success`,this.handleSyncSuccess),B.removeEventListener(`sync-error`,this.handleSyncError),B.removeEventListener(`sync-unchanged`,this.handleSyncUnchanged),B.removeEventListener(`inbox-counts`,this.handleFolderCounts),B.removeEventListener(`folder-counts`,this.handleFolderCounts),B.removeEventListener(`labels-success`,this.handleLabelsSuccess),B.removeEventListener(`mailbox-not-found`,this.handleMailboxNotFound),window.removeEventListener(`draft-autosaved`,this.handleDraftAutosaved),B.stop(),au.stop()}updated(e){super.updated(e),(e.has(`sidebarCollapsed`)||e.has(`layoutMode`)||e.has(`currentMailbox`)||e.has(`isMobile`)||e.has(`mailboxes`))&&setTimeout(()=>this.updateComputedMinWidth(),0)}followAutosavedSelection(e){this.selectedMessage=e,this.targetUid=String(e.UID);let t=this.mailboxOf(e);this.targetMailbox=t===this.currentMailbox?null:t;let n=this.hashFor(this.currentMailbox,this.currentPage,this.targetUid,this.filterQuery,this.targetMailbox);Il(n)||window.history.replaceState(history.state,``,n)}_syncSettings(){let e=this.settingsStore.getState();this.layoutMode=e.layoutMode,this.densityMode=e.densityMode,this.showSenderAvatars=e.showSenderAvatars??!0,this.showMessagePreviews=e.showMessagePreviews??!0,this.sortOrder=e.sortOrder||`desc`,e.loginUsername&&(this.username=e.loginUsername),this.sidebarCollapsed!==e.sidebarCollapsed&&(this.sidebarCollapsed=e.sidebarCollapsed),e.messagesPerPage&&e.messagesPerPage>0&&(this.messagesPerPage=e.messagesPerPage),B.setListingSettings(pu.map(t=>e[t]).join(` `)),e.checkMailInterval!==void 0&&B.start(e.checkMailInterval),e.pushNewMail?au.start():au.stop()}takeMailboxes(e,t,n){let r=this.mailboxes.length===0,i=!1,a=!1,o=0;if(e){for(let n of e){let e=n.Name||n.Mailbox,s=this.mailboxes.find(t=>(t.Name||t.Mailbox)===e);if(s&&!r&&t&&n.Total!==void 0&&s.Total!==void 0&&n.Unseen!==void 0&&s.Unseen!==void 0){let t=Math.min(n.Total-s.Total,n.Unseen-s.Unseen);t>0&&(i=!0,e.toUpperCase()===`INBOX`&&(a=!0,o+=t))}}this.mailboxes=e}if(n&&i&&this.settingsStore.getState().soundNotifications){let e=this.chime();e.currentTime=0,e.play().catch(e=>{e.name!==`NotAllowedError`&&D.error(`Failed to play sound notification:`,e)})}if(n&&a&&this.settingsStore.getState().desktopNotifications&&`Notification`in window&&Notification.permission===`granted`){let e=this.i18nStore?.t(`mailboxPage.newMessages`),t=o===1?this.i18nStore?.t(`mailboxPage.newMessagesSingleBody`):this.i18nStore?.t(`mailboxPage.newMessagesMultiBody`,{count:o});try{let n=new Notification(e,{body:t,icon:`/apple-touch-icon.png`,tag:`alps-new-message`});n.onclick=()=>{window.focus(),n.close(),this.currentMailbox===`INBOX`?(this.currentPage=0,B.fetch(this.currentMailbox,0,this.filterQuery,!1)):this.updateUrl(`INBOX`,0,null,``)}}catch(e){D.error(`Failed to show desktop notification:`,e)}}a&&this.currentMailbox!==`INBOX`&&this.showGlobalToast(this.i18nStore?.t(`mailboxPage.newMessagesInInbox`),this.i18nStore?.t(`mailboxPage.open`),()=>{this.updateUrl(`INBOX`,0,null,``)},5e3)}pastTheLastPage(e){let t=e.Page??this.currentPage,n=e.MessagesPerPage||this.messagesPerPage;return t<=0||(e.Messages?.length??0)>0||e.Total===void 0||e.Total<=0||n<=0?!1:Math.ceil(e.Total/n)-1<t}readMailboxHash(e,t=!1){let n=this.currentMailbox,r=this.currentPage,i=this.targetUid,a=this.targetMailbox,o=this.filterQuery;this.extractMailboxFromHash(e),n!==this.currentMailbox||r!==this.currentPage||o!==this.filterQuery?(n===this.currentMailbox?o!==this.filterQuery&&(this.loadingMessages=!0,t||(this.currentPage=0),this.clearSelection()):(this.selectedMessage=null,t||(this.currentPage=0),this.clearSelection(),this.loadingMessages=!0),B.fetch(this.currentMailbox,this.currentPage,this.filterQuery,!1)):(i!==this.targetUid||a!==this.targetMailbox)&&this.applyTargetUid()}openFolderPrompt(){let e=this.shadowRoot?.querySelector(`alps-folder-list`);e&&typeof e.triggerCreateFolder==`function`&&e.triggerCreateFolder()}updateUrl(e,t,n,r=this.filterQuery,i=null){let a=this.hashFor(e,t,n,r,i);Il(a)?this.readMailboxHash(a,!0):window.location.hash=a}hashFor(e,t,n,r,i){let a=`#/mailbox/${encodeURIComponent(e)}`,o=new URLSearchParams;t>0&&o.set(`p`,t.toString()),n&&(o.set(`uid`,n),i&&i!==e&&o.set(`in`,i)),r&&o.set(`q`,r);let s=o.toString();return s&&(a+=`?`+s),a}openKeyInUrl(e,t,n){if(!n){this.updateUrl(e,t,null);return}let{mailbox:r,uid:i}=Kr(n);this.updateUrl(e,t,i,void 0,r)}extractMailboxFromHash(e=window.location.hash){let t=vu(e);t?(this.currentMailbox=t.mailbox,this.targetUid=t.uid,this.targetMailbox=t.uidMailbox,this.currentPage=t.page,this.filterQuery=t.query):(this.currentMailbox=T,this.targetUid=null,this.targetMailbox=null,this.currentPage=0)}async applyTargetUid(){if(!this.targetUid){this.markReadTimer&&=(clearTimeout(this.markReadTimer),null),this.selectedMessage=null;return}let e=this.targetUid,t=this.targetMailbox,n=t||this.currentMailbox,r=z(n,e),i=this.listedByKey(r)??(this.selectedMessage&&this.keyOf(this.selectedMessage)===r?this.selectedMessage:void 0);if(!i&&this.messages.length>0)try{let t=this.settingsStore?.getState()?.preferredView||`html`,r=q.generation(),a=await P(`/mailboxes/${E(n)}/messages/${e}?view=${t}`);if(a.ok){let e=await a.json();if(e.Message){i={...e.Message,Mailbox:e.Message.Mailbox||n};let a=e.Part;if((!a||typeof e.Body==`string`)&&q.generation()===r){let n=!!a&&(a.MIMEType||a.MimeType||`text/plain`).toLowerCase()===`text/html`;q.set(i.Mailbox,String(i.UID),t,{Message:e.Message,Part:a,Attachments:e.Attachments,RawHtml:a&&n?e.Body:void 0,RawText:a&&!n?e.Body:void 0,HasHTML:!!e.HasHTML,HasText:!!e.HasText})}}}}catch(e){D.error(`Failed to fetch shifted message:`,e)}this.targetUid===e&&this.targetMailbox===t&&(i?this.isOpen(i)||(this.selectedMessage=i,this.layoutMode===`full`&&(this.expandedFolders=new Set),this._scheduleMarkAsRead(i)):this.messages.length>0&&(this.selectedMessage=null,this.updateUrl(this.currentMailbox,this.currentPage,null)))}async selectMessage(e){this.openKeyInUrl(this.currentMailbox,this.currentPage,this.keyOf(e))}cancelMarkAsRead(e){this.selectedMessage&&this.keyOf(this.selectedMessage)===e&&this.markReadTimer&&(clearTimeout(this.markReadTimer),this.markReadTimer=null)}_scheduleMarkAsRead(e){if(this.markReadTimer&&=(clearTimeout(this.markReadTimer),null),e.Flags?.includes(`\\Seen`))return;let t=this.settingsStore?.getState().markReadTimeout??0;t<0||(t===0?this._doMarkAsRead(e):this.markReadTimer=setTimeout(()=>{this._doMarkAsRead(e)},t*1e3))}updateLocalMessageFlags(e,t,n,r=!1){let i=new Set(e),a=[],o=[...this.messages],s=e=>{let r=!!e.Flags?.includes(t);return n===`add`&&!r?{...e,Flags:[...e.Flags||[],t]}:n===`remove`&&r?{...e,Flags:e.Flags.filter(e=>e!==t)}:e};for(let e=0;e<o.length;e++){let t=o[e];if(i.has(this.keyOf(t))){let n=s(t);n!==t&&(o[e]=t=n,a.push(this.keyOf(t)))}if(t.SubMessages?.some(e=>i.has(this.keyOf(e)))){let n=t.SubMessages.map(e=>i.has(this.keyOf(e))?s(e):e),r=n.filter((e,n)=>e!==t.SubMessages[n]);if(r.length>0){o[e]={...t,SubMessages:n};for(let e of r)a.push(this.keyOf(e))}}}if(a.length>0)this.messages=o;else if(!r)return a;if(this.selectedMessage&&i.has(this.keyOf(this.selectedMessage))){t===`\\Seen`&&n===`remove`&&this.cancelMarkAsRead(this.keyOf(this.selectedMessage));let e=this.selectedMessage.Flags&&this.selectedMessage.Flags.includes(t);n===`add`&&!e?this.selectedMessage.Flags=[...this.selectedMessage.Flags||[],t]:n===`remove`&&e&&(this.selectedMessage.Flags=this.selectedMessage.Flags.filter(e=>e!==t)),this.selectedMessage={...this.selectedMessage}}return window.dispatchEvent(new CustomEvent(`external-message-flags-changed`,{detail:{keys:e,flag:t,action:n}})),a}async _handleListToggleStar(e){let t=e.detail.message,{keys:n,op:r}=this.starWrite([{face:t,messages:e.detail.messages??[t]}]),i=r===`add`?`remove`:`add`;this.updateLocalMessageFlags(n,R,r);let a=new Set,o;try{o=(await this.eachFolder(n,async(e,t)=>{let n=await V.setFlag(e,t,[R],r);if(n.ok)for(let n of t)a.add(z(e,n));return n})).refused}catch{}let s=n.filter(e=>!a.has(e));s.length>0&&(this.updateLocalMessageFlags(s,R,i),o&&this.reportFlagFailure(o))}async _doMarkAsRead(e){let t=await V.markAsRead(this.mailboxOf(e),e);t?.Flags?.includes(`\\Seen`)&&(this.isOpen(e)&&(this.selectedMessage=t),this.updateLocalMessageFlags([this.keyOf(e)],L,`add`))}async handleNamedMessageAction(e){let t=String(e.uid),n=e.mailbox,r=z(n,t),i=!!this.selectedMessage&&this.keyOf(this.selectedMessage)===r;if(e.action===`downloadMessage`){let e=document.createElement(`a`);e.href=`/mailboxes/${E(n)}/messages/${t}/raw`,e.download=``,document.body.appendChild(e),e.click(),document.body.removeChild(e);return}if(e.action===`showOriginal`){window.open(`#/original?mailbox=${encodeURIComponent(n)}&uid=${t}`,`_blank`);return}if(e.action===`markUnread`){this.cancelMarkAsRead(r);let e=await V.setFlag(n,[t],[L],`remove`);if(!e.ok){this.reportFlagFailure(e);return}this.updateLocalMessageFlags([r],L,`remove`,!0);return}if(e.action!==`delete`)return;if(this.deletesForGood(n)){this.pendingDeleteDetails={isBulk:!1,doomed:[r],toTrash:[],isDrafts:Pe(n,this.mailboxes)===`drafts`,named:{isOpen:i,nextUid:e.nextUid,nextMailbox:e.nextMailbox,done:e.done}},this.showDeleteConfirm=!0;return}let a=Fe(`trash`,this.mailboxes,et),o=this.readerPosition(),s=i&&!e.nextUid?this.nextAfterRemoving([r]):null,c=this.sameListingPosition(o)?this.takeRowsOut([r]):void 0;e.done?.(!0),i&&this.leaveDeletedMessage(e.nextUid,e.nextMailbox,o,s);let l=X(),u=await V.moveMessages(n,[t],a);if(!u.success){u.reason!==`auth`&&(this.reportActionFailed(`toast.moveFailed`,`Could not move that`),this.returnToDeletedCard(r,o,c,i?this.deletedCardNext(e.nextUid,e.nextMailbox,o,s):void 0));return}i&&X()!==l&&this.leaveDeletedMessage(e.nextUid,e.nextMailbox,o,s);let d=u.uidMapping?.[t],f=d?async()=>{try{let e=await V.moveMessages(a,[d],n);if(!e.success){e.reason!==`auth`&&this.reportActionFailed(`toast.undoFailed`,`Could not undo that`);return}let t=e.uidMapping?.[d];if(i){let e=this.currentMailbox===o.mailbox?this.currentPage:0;this.openKeyInUrl(o.mailbox,e,t?z(n,t):null)}else this.renderRoot.querySelector(`alps-message-reader`)?.reloadConversation()}catch(e){D.error(`Undo failed`,e),this.reportActionFailed(`toast.undoFailed`,`Could not undo that`)}}:void 0;this.showGlobalToast(this.movedMessage(!1,1,a),f?this.i18nStore?.t(`mailboxPage.undo`):``,f,fu)}leaveDeletedMessage(e,t,n,r){this.leaveRemovedMessage(n,this.deletedCardNext(e,t,n,r),!0)}deletedCardNext(e,t,n,r){return e?z(t??n.mailbox,e):r}returnToDeletedCard(e,t,n,r){n&&!(this.sameListingPosition(t)&&n([]))&&B.sync(),this.renderRoot.querySelector(`alps-message-reader`)?.restoreCard(e),r!==void 0&&this.returnToRemovedMessage(t,r)}readerPosition(){return{hash:X(),mailbox:this.currentMailbox,page:this.currentPage,query:this.filterQuery,key:this.selectedMessage?this.keyOf(this.selectedMessage):null,focus:rn()}}get listingIsCurrent(){return this.listedMailbox===this.currentMailbox&&this.listedPage===this.currentPage&&this.listedQuery===this.filterQuery}get showingPreviousListing(){return this.listedMailbox!==``&&!this.listingIsCurrent}sameListingPosition(e){let t=X(),n=t===e.hash?this.readerPosition():vu(t);return n?.mailbox===e.mailbox&&n.page===e.page&&n.query===e.query}sameSelection(e){return this.currentMailbox===e.mailbox&&this.filterQuery===e.query}nextAfterRemoving(e){if(this.showingPreviousListing)return null;let t=pe(this.settingsStore?.getState().afterRemove);return t===`list`?null:this.renderRoot.querySelector(`alps-message-list`)?.rowAfterRemoving(e,t===`previous`?-1:1)??null}leaveRemovedMessage(e,t,n=!1){let r=this.readerPosition();if(r.key===e.key&&r.mailbox===e.mailbox){if(r.hash!==e.hash||t&&this.showingPreviousListing){let t=n?vu(r.hash):null;if(!t?.uid||z(t.uidMailbox??t.mailbox,t.uid)!==e.key)return;this.selectedMessage=null,this.updateUrl(t.mailbox,t.page,null,t.query)}else t?this.openKeyInUrl(e.mailbox,this.currentPage,t):(this.selectedMessage=null,this.updateUrl(e.mailbox,this.currentPage,null)),this.focusAfterRemoving(e.focus,t!==null)}}async focusAfterRemoving(e,t){let n=X();if(t||await this.updateComplete,!this.isConnected||X()!==n||!t&&this.selectedMessage||Y(window.location.hash)||sn())return;let r=this.renderRoot.querySelector(`alps-message-reader`),i=this.renderRoot.querySelector(`alps-message-list`),a=rn();if(a&&a!==document.body){if(a!==e)return;let t=a;for(;t&&t!==r&&t!==i;)t=t.parentNode??(t instanceof ShadowRoot?t.host:null);if(!t)return}t&&(this.isMobile||this.layoutMode===`full`)?r?.focus({preventScroll:!0}):i?.takeFocus()}async eachFolder(e,t){let n=[],r;return await B.afterWrites(async()=>{for(let[i,a]of qr(e)){let e=await t(i,a);if(e.ok)n.push({mailbox:i,uids:a,result:e});else if(r??=e,e.reason===`auth`)break}}),{done:n,refused:r}}writtenKeys(e){return e.flatMap(({mailbox:e,uids:t})=>t.map(t=>z(e,t)))}async flagEach(e,t,n){let r=t.map(t=>({flag:t,keys:this.updateLocalMessageFlags(e,t,n)})),i=new Set,{refused:a}=await this.eachFolder(e,async(e,r)=>{let a=await V.setFlag(e,r,t,n);if(a.ok)for(let t of r)i.add(z(e,t));return a});if(i.size<e.length){let e=n===`add`?`remove`:`add`;for(let{flag:t,keys:n}of r){let r=n.filter(e=>!i.has(e));r.length>0&&this.updateLocalMessageFlags(r,t,e)}}return a??{ok:!0}}async flagTargets(e,t,n){if(!this.selectAllMatching)return this.flagEach(e,t,n);let r=await V.setFlagMatching(this.currentMailbox,this.matchingScope,t,n);if(r.ok)for(let r of t)this.updateLocalMessageFlags(e,r,n);return r}async fileWholeFolder(e,t){let n=this.readerPosition(),r=this.matchingScope,i=n.key!==null&&this.selectedKeys.has(n.key),a=this.takeWholeSelectionOut(n),o=await V.moveMatching(n.mailbox,r,e);if(!o.success){o.reason!==`auth`&&(this.reportActionFailed(`toast.moveFailed`,`Could not move that`),a());return}this.leaveRemovedMessage(n,null,i&&(o.count??0)>0);let s=this.undoMoves([{from:n.mailbox,mapping:o.uidMapping??{}}],e,n.mailbox,void 0);this.showGlobalToast(t(o.count??0),s?this.i18nStore?.t(`mailboxPage.undo`):``,s,fu)}takeWholeSelectionOut(e){let t={all:this.selectAllMatching,excluded:this.excludedKeys},n=this.totalMessages,r=this.selectionCount,i=this.takeRowsOut(this.listedKeys().filter(e=>!this.excludedKeys.has(e)));return this.totalMessages=Math.max(0,n-r),this.clearSelection(),()=>{this.sameListingPosition(e)&&i([])||B.sync(),this.sameSelection(e)&&!this.selectAllMatching&&this.selectedKeys.size===0&&(this.selectAllMatching=t.all,this.excludedKeys=t.excluded,this.selectedKeys=new Set(this.listedKeys().filter(e=>!t.excluded.has(e))))}}takeRowsOut(e){let t=this.messages,n=this.totalMessages,r=e.length>0?B.rowsTakenOut(e):()=>{},i=t,a=e=>(r(),this.messages===i&&(this.messages=t,this.totalMessages=n,this.takeRowsOut(e),!0));if(e.length===0)return a;let o=new Set(e),s=0,c=[];for(let e of this.messages){let t=e.SubMessages??[],n=t.filter(e=>!o.has(this.keyOf(e)));o.has(this.keyOf(e))&&n.length===0?s+=1:c.push(n.length===t.length?e:{...e,SubMessages:n})}return this.messages=c,i=c,s>0&&(this.totalMessages=Math.max(0,this.totalMessages-s)),a}fileSelection(e,t,n,r){return this.selectAllMatching?this.fileWholeFolder(t,r):this.fileAway(e,t,n,r)}async fileAway(e,t,n,r,i=this.readerPosition()){let a=i.key,o=e.filter(e=>Kr(e).mailbox!==t),s=!n&&a!==null&&o.includes(a),c=s?this.nextAfterRemoving(o):null,l=(n||s)&&this.sameListingPosition(i)?this.takeRowsOut(o):void 0;s&&this.leaveRemovedMessage(i,c,!0);let u=X();await B.afterWrites(async()=>{let{done:d,refused:f}=await this.eachFolder(e,async(e,n)=>{if(e===t)return{ok:!0,uidMapping:{}};let r=await V.moveMessages(e,n,t);return{ok:r.success,reason:r.reason,uidMapping:r.uidMapping??{}}}),p=this.writtenKeys(d);if(p.length>0){n&&this.sameListingPosition(i)&&(this.selectedKeys=new Set([...this.selectedKeys].filter(e=>!p.includes(e))));let e=a!==null&&o.includes(a)&&p.includes(a);(n||e&&X()!==u)&&this.leaveRemovedMessage(i,c,e);let s=d.filter(({mailbox:e})=>e!==t).map(({mailbox:e,result:t})=>({from:e,mapping:t.uidMapping})),l=this.undoMoves(s,t,i.mailbox,e&&!n?a:void 0);this.showGlobalToast(r(p.length),l?this.i18nStore?.t(`mailboxPage.undo`):``,l,fu)}if(f&&f.reason!==`auth`){this.reportActionFailed(`toast.moveFailed`,`Could not move that`);let t=new Set(p);if(l){let r=e.filter(e=>!t.has(e));this.sameListingPosition(i)&&l(o.filter(e=>t.has(e)))?n&&(this.selectedKeys=new Set(r)):B.sync()}s&&!t.has(a)&&this.returnToRemovedMessage(i,c)}})}returnToRemovedMessage(e,t){if(!e.key||!this.sameListingPosition(e))return;let n=vu(X());(n?.uid?z(n.uidMailbox??n.mailbox,n.uid):null)===t&&this.openKeyInUrl(e.mailbox,this.currentPage,e.key)}undoMoves(e,t,n,r,i=!0){let a=e.filter(({mapping:e})=>Object.keys(e).length>0);if(a.length!==0)return async()=>{try{let e=[],o=null,s;if(await B.afterWrites(async()=>{for(let{from:n,mapping:i}of a){let a=await V.moveMessages(t,Object.values(i),n);if(a.success)for(let[t,s]of Object.entries(i)){let i=a.uidMapping?.[s];i&&(e.push(z(n,i)),r===z(n,t)&&(o=z(n,i)))}else if(s??=a,a.reason===`auth`)break}}),s&&s.reason!==`auth`&&this.reportActionFailed(`toast.undoFailed`,`Could not undo that`),e.length===0)return;if(r!==void 0){let e=this.currentMailbox===n?this.currentPage:0;this.openKeyInUrl(n,e,o)}else i&&this.currentMailbox===n&&(this.selectedKeys=new Set([...this.selectedKeys,...e]))}catch(e){D.error(`Undo failed`,e),this.reportActionFailed(`toast.undoFailed`,`Could not undo that`)}}}async copyKeys(e,t,n){let{done:r,refused:i}=await this.eachFolder(e,async(e,n)=>{let r=await V.copyMessages(e,n,t);return{ok:r.success,reason:r.reason,uidMapping:{}}}),a=this.writtenKeys(r).length;if(a>0){let e=n?this.i18nStore?.t(`toast.messagesCopiedToFolder`,{count:a,folder:this.folderCaption(t)}):this.i18nStore?.t(`toast.messageCopiedToFolder`,{folder:this.folderCaption(t)});this.showGlobalToast(e,``,void 0,fu)}i&&i.reason!==`auth`&&this.reportActionFailed(`toast.copyFailed`,`Could not copy that`)}async fileDropped(e,t){let n=this.readerPosition(),r=n.key,i=r!==null&&e.includes(r),a=i?this.nextAfterRemoving(e):null,o=this.takeRowsOut(e);i&&this.leaveRemovedMessage(n,a,!0);let s=X();await B.afterWrites(async()=>{let{done:c,refused:l}=await this.eachFolder(e,async(e,n)=>{let r=await V.moveMessages(e,n,t);return{ok:r.success,reason:r.reason,uidMapping:r.uidMapping??{}}}),u=this.writtenKeys(c);if(u.length>0){let e=i&&u.includes(r);e&&X()!==s&&this.leaveRemovedMessage(n,a,!0);let o=c.map(({mailbox:e,result:t})=>({from:e,mapping:t.uidMapping})),l=this.undoMoves(o,t,n.mailbox,e?r:void 0,!1);this.showGlobalToast(this.movedMessage(u.length>1,u.length,t),l?this.i18nStore?.t(`mailboxPage.undo`):``,l,fu)}if(l&&l.reason!==`auth`){this.reportActionFailed(`toast.moveFailed`,`Could not move that`);let t=new Set(u);this.sameListingPosition(n)&&o(e.filter(e=>t.has(e)))||B.sync(),i&&!t.has(r)&&this.returnToRemovedMessage(n,a)}})}deletesForGood(e){let t=Pe(e,this.mailboxes);return t===`trash`||t===`drafts`||t===`junk`}folderCaption(e){return Je(e,this.i18nStore,this.mailboxes)}movedMessage(e,t,n){let r=this.folderCaption(n);return e?this.i18nStore?.t(`toast.messagesMovedToFolder`,{count:t,folder:r}):this.i18nStore?.t(`toast.messageMovedToFolder`,{folder:r})}async toggleStar(e,t){let n=t??{face:this.selectedMessage,messages:[this.selectedMessage]},r=this.starWrite(e?this.selectedStarRows:[n]),i=await this.flagTargets(r.keys,[R],r.op);i.ok||this.reportFlagFailure(i)}askBeforePermanentDelete(e,t){if(this.selectAllMatching){if(!this.deletesForGood(this.currentMailbox))return!1;this.pendingDeleteDetails={isBulk:t,doomed:[],toTrash:[],isDrafts:Pe(this.currentMailbox,this.mailboxes)===`drafts`,matching:{count:this.selectionCount,mailbox:this.currentMailbox,scope:this.matchingScope}}}else{let n=[],r=[];for(let t of e)(this.deletesForGood(Kr(t).mailbox)?n:r).push(t);if(!n.length)return!1;this.pendingDeleteDetails={isBulk:t,doomed:n,toTrash:r,isDrafts:n.every(e=>Pe(Kr(e).mailbox,this.mailboxes)===`drafts`)}}return this.showDeleteConfirm=!0,!0}async _handleReaderAction(e){let t=e.detail.action;if(e.detail.uid&&e.detail.mailbox)return this.handleNamedMessageAction(e.detail);let n=this.selectionCount>0,r=this.selectedMessage;if(!n&&!r?.UID)return;let i=n?[]:[this.keyOf(r)],a=n?[...this.selectedKeys]:e.detail.uids?.length?e.detail.uids.map(e=>z(this.currentMailbox,e)):i,o=n||a.length>1;n&&(this.bulkProcessing=!0);try{if(t===`star`)await this.toggleStar(n);else if(t===`addTag`||t===`removeTag`){let n=e.detail.tags||(e.detail.folder?[e.detail.folder]:[]);if(!n||n.length===0)return;let r=t===`addTag`?`add`:`remove`,i=await this.flagTargets(a,n,r);i.ok||this.reportFlagFailure(i),this.requestUpdate()}else if(t===`markUnread`){if(n){let e=await this.flagTargets(a,[L],this.allSelectedUnread?`add`:`remove`);e.ok||this.reportFlagFailure(e)}else{let e=!r.Flags||!r.Flags.includes(`\\Seen`);e||this.cancelMarkAsRead(this.keyOf(r));let t=await V.setFlag(this.mailboxOf(r),[String(r.UID)],[L],e?`add`:`remove`);t.ok?e?(this.selectedMessage={...r,Flags:[...r.Flags||[],L]},this.updateLocalMessageFlags(i,L,`add`)):this.updateLocalMessageFlags(i,L,`remove`,!0):this.reportFlagFailure(t)}}else if(t===`delete`||t===`archive`||t===`reportSpam`||t===`notSpam`){let e=Fe(`trash`,this.mailboxes,et);if(t===`archive`&&(e=Fe(`archive`,this.mailboxes,st)),t===`reportSpam`&&(e=Fe(`junk`,this.mailboxes,Be)),t===`notSpam`&&(e=T),t===`delete`&&this.askBeforePermanentDelete(a,n))return;await this.fileSelection(a,e,n,t=>this.movedMessage(o,t,e))}else if(t===`moveTo`||t===`copyTo`){let r=e.detail.folder;if(!r)return;if(t===`moveTo`)await this.fileSelection(a,r,n,e=>this.movedMessage(o,e,r));else if(this.selectAllMatching){let e=await V.copyMatching(this.currentMailbox,this.matchingScope,r);if(e.success){let t=e.count??0;this.showGlobalToast(o?this.i18nStore?.t(`toast.messagesCopiedToFolder`,{count:t,folder:this.folderCaption(r)}):this.i18nStore?.t(`toast.messageCopiedToFolder`,{folder:this.folderCaption(r)}),``,void 0,fu)}else e.reason!==`auth`&&this.reportActionFailed(`toast.copyFailed`,`Could not copy that`)}else await this.copyKeys(a,r,o)}else if(t===`downloadMessage`&&!n){let e=`/mailboxes/${E(this.mailboxOf(r))}/messages/${r.UID}/raw`,t=document.createElement(`a`);t.href=e,t.download=``,document.body.appendChild(t),t.click(),document.body.removeChild(t)}else if(t===`showOriginal`&&!n){let e=`#/original?mailbox=${encodeURIComponent(this.mailboxOf(r))}&uid=${r.UID}`;window.open(e,`_blank`)}}finally{n&&(this.bulkProcessing=!1)}}async _confirmDelete(){this.showDeleteConfirm=!1;let e=this.pendingDeleteDetails;if(this.pendingDeleteDetails=null,!e)return;let{isBulk:t,doomed:n,toTrash:r,isDrafts:i,named:a,matching:o}=e,s=o?o.count>1:n.length>1,c=this.readerPosition();await this.updateComplete,c.focus=rn(),t&&(this.bulkProcessing=!0);try{if(o){if(c.mailbox!==o.mailbox||c.query!==o.scope.query){this.reportActionFailed(`toast.deleteViewChanged`,`Nothing was deleted: the folder or search on screen changed`);return}let e=c.key!==null&&this.selectedKeys.has(c.key)&&!this.excludedKeys.has(c.key),t=this.takeWholeSelectionOut(c),n=await V.deleteMatchingResult(o.mailbox,o.scope);if(n.ok){let t=n.count??0;this.leaveRemovedMessage(c,null,e&&t>0);let r=i?s?this.i18nStore?.t(`toast.draftsDiscarded`,{count:t}):this.i18nStore?.t(`toast.draftDiscarded`):s?this.i18nStore?.t(`toast.messagesPermanentlyDeleted`,{count:t}):this.i18nStore?.t(`toast.messagePermanentlyDeleted`);this.showGlobalToast(r,``,void 0,fu)}else n.reason!==`auth`&&(s?this.reportActionFailed(`toast.messagesDeleteFailed`,`The messages could not be deleted`):this.reportActionFailed(`toast.messageDeleteFailed`,`The message could not be deleted`),t());return}await B.afterWrites(async()=>{let e=c.key,o=!t&&e!==null&&n.includes(e)&&(!a||a.isOpen&&!a.nextUid),l=o?this.nextAfterRemoving([...n,...r]):null,u=o&&!a,d=this.sameListingPosition(c)?this.takeRowsOut(n):void 0,f=!!a?.isOpen&&e===n[0],p=f?this.deletedCardNext(a.nextUid,a.nextMailbox,c,l):void 0;a?(a.done?.(!0),f&&this.leaveDeletedMessage(a.nextUid,a.nextMailbox,c,l)):u&&this.leaveRemovedMessage(c,l,!0);let m=X(),{done:h,refused:g}=await this.eachFolder(n,(e,t)=>V.deleteMessagesResult(e,t)),_=this.writtenKeys(h);if(_.length>0){if(a)f&&X()!==m&&this.leaveDeletedMessage(a.nextUid,a.nextMailbox,c,l);else{t&&this.sameListingPosition(c)&&(this.selectedKeys=new Set([...this.selectedKeys].filter(e=>!_.includes(e))));let n=e!==null&&_.includes(e);(t||n&&X()!==m)&&this.leaveRemovedMessage(c,l,n)}let n=``;n=i?s?this.i18nStore?.t(`toast.draftsDiscarded`,{count:_.length}):this.i18nStore?.t(`toast.draftDiscarded`):s?this.i18nStore?.t(`toast.messagesPermanentlyDeleted`,{count:_.length}):this.i18nStore?.t(`toast.messagePermanentlyDeleted`),this.showGlobalToast(n,``,void 0,fu)}if(g&&g.reason!==`auth`){n.length-_.length>1?this.reportActionFailed(`toast.messagesDeleteFailed`,`The messages could not be deleted`):this.reportActionFailed(`toast.messageDeleteFailed`,`The message could not be deleted`);let r=new Set(_);a?this.returnToDeletedCard(n[0],c,d,p):d&&(this.sameListingPosition(c)&&d(_)?t&&(this.selectedKeys=new Set(n.filter(e=>!r.has(e)))):B.sync()),u&&e!==null&&!r.has(e)&&this.returnToRemovedMessage(c,l)}if(r.length>0){let e=Fe(`trash`,this.mailboxes,et);await this.fileAway(r,e,t,n=>this.movedMessage(t||r.length>1,n,e),c)}})}finally{t&&(this.bulkProcessing=!1)}}get deleteDialogWords(){let e=e=>this.i18nStore?.t(e),t=this.pendingDeleteDetails,n=(t?.matching?.count??t?.doomed.length??0)>1;return t?.isDrafts?{title:e(n?`mailboxPage.discardDraftsTitle`:`floatingComposer.discardDraftTitle`),message:e(n?`mailboxPage.discardDraftsMessage`:`floatingComposer.discardDraftMessage`),confirm:e(`floatingComposer.discard`)}:{title:e(`mailboxPage.permanentlyDelete`),message:e(n?`messageReader.deleteConfirmMultiple`:`messageReader.deleteConfirmSingle`),confirm:e(`mailboxPage.deletePermanently`)}}_cancelDelete(){this.showDeleteConfirm=!1,this.pendingDeleteDetails=null}toggleFolder(e,t){t&&(t.stopPropagation(),t.preventDefault());let n=new Set(this.expandedFolders);n.has(e)?n.delete(e):n.add(e),this.expandedFolders=n}bulkAction(e){this._handleReaderAction(new CustomEvent(`action`,{detail:e}))}renderBulkActions(){let e=vc(this.currentMailbox,this.mailboxes).isDrafts?`messageReader.discardDraft`:`messageReader.delete`,t=this.commonSelectedTags;return n`
      <div slot="bulk-actions" class="bulk-actions">
        ${bc({i18nStore:this.i18nStore,mailbox:this.currentMailbox,mailboxes:this.mailboxes,deleteTitle:this.i18nStore?.t(e),marksRead:this.allSelectedUnread,starred:this.allSelectedStarred,hasTag:e=>t.includes(e),onAction:(e,t)=>this.bulkAction({action:e,folder:t}),onTag:e=>this.bulkAction({action:t.includes(e)?`removeTag`:`addTag`,folder:e}),onRemoveAllTags:()=>this.bulkAction({action:`removeTag`,tags:Tt(this.selectedListed)})})}
        <span class="bulk-actions-count">${this.i18nStore?.t(`messageReader.messagesSelected`,{count:this.selectionCount})}</span>
      </div>
    `}render(){let e=this.isMobile?`full`:this.layoutMode,t=e===`full`&&this.selectedMessage!==null;return n`
      <alps-initial-loader ?hidden=${!this.showInitialLoader}></alps-initial-loader>
      <app-header 
        .username=${this.username}
        .isMobile=${this.isMobile}
        .currentMailbox=${this.currentMailbox}
        .mailboxes=${this.mailboxes}
        .searchQuery=${this.filterQuery}
        .scrolled=${this.listScrolled}
        @toggle-sidebar=${()=>this.mobileSidebarOpen=!this.mobileSidebarOpen}
        @compose=${()=>this.composeStore.openComposer()}
        @search-submit=${e=>{let t=e.detail.value,n=e.detail.global?`*`:this.currentMailbox;this.updateUrl(n,0,null,t)}}
      ></app-header>
      <div class="app-container layout-${e} ${t?`reading`:``} ${this.isPaneDragging||this.isSidebarDragging?`dragging`:``} ${this.sidebarCollapsed&&!this.isMobile?`collapsed`:``} ${this.isMobile?`mobile-view`:``}" style="${!this.sidebarCollapsed&&!this.isMobile?`--sidebar-width: ${this.sidebarWidth}px;`:``}">
        <alps-sidebar 
          class="${this.isMobile?`mobile-sidebar`:`desktop-sidebar`} ${this.mobileSidebarOpen?`open`:``}"
          .isMobile=${this.isMobile}
          .isOpen=${this.mobileSidebarOpen}
          .collapsed=${this.sidebarCollapsed&&!this.isMobile}
          .width=${this.sidebarWidth}
          @sidebar-resize=${e=>{let t=e.detail.newWidth;t<Cu?(this.sidebarCollapsed||this.settingsStore.updateSettings({sidebarCollapsed:!0}),this.sidebarWidth=bu):(this.sidebarCollapsed&&this.settingsStore.updateSettings({sidebarCollapsed:!1}),this.sidebarWidth=Math.min(Math.max(t,180),xu),this.resizerPositionX=Math.max(this.resizerPositionX,this.sidebarWidth+wu))}}
          @drag-start=${()=>this.isSidebarDragging=!0}
          @drag-end=${()=>this.isSidebarDragging=!1}
          @toggle-collapse=${()=>this.settingsStore.updateSettings({sidebarCollapsed:!this.sidebarCollapsed})}
          @close-sidebar=${()=>this.mobileSidebarOpen=!1}
        >
          <alps-folder-list
            .mailboxes=${this.mailboxes}
            .unlistedNamespaces=${this.mailboxesUnlisted}
            .currentMailbox=${this.currentMailbox}
            .expandedFolders=${this.expandedFolders}
            .layoutMode=${e}
            .syncing=${this.isSyncing}
            @select-mailbox=${e=>{this.currentMailbox===e.detail.name?(this.currentPage=0,this.selectedMessage=null,this.filterQuery&&this.clearSelection(),this.filterQuery=``,this.loadingMessages=!0,this.updateUrl(e.detail.name,0,null),B.fetch(this.currentMailbox,this.currentPage,this.filterQuery,!1)):(this.loadingMessages=!0,this.filterQuery=``,this.clearSelection(),this.updateUrl(e.detail.name,0,null)),Ns(this.renderRoot),this.isMobile&&(this.mobileSidebarOpen=!1)}}
            @toggle-folder=${e=>this.toggleFolder(e.detail.folderName,null)}
            @expand-folder=${e=>{let t=new Set(this.expandedFolders);t.add(e.detail.folderName),this.expandedFolders=t}}
            @compose=${()=>{this.composeStore.openComposer(),this.isMobile&&(this.mobileSidebarOpen=!1)}}
            @toast=${this._relayToast}
            @drop-messages=${this.handleDroppedMessages}
          ></alps-folder-list>
          <alps-icon-btn 
            slot="footer-actions"
            class="new-folder-btn"
            icon="folderPlus"
            title="${this.i18nStore?.t(`folderList.createFolder`)}"
            @click=${this.openFolderPrompt}
          ></alps-icon-btn>
        </alps-sidebar>
        <div class="main-view">
          <div class="pane message-list-pane" style="--list-width: ${this.effectiveListWidth}px; --list-height: ${this.listHeight}px">

            <alps-message-list
              .messages=${this.messages}
              .currentMailbox=${this.currentMailbox}
              .currentMailboxRole=${Pe(this.currentMailbox,this.mailboxes)||``}
              .listedMailbox=${this.listedMailbox}
              .listedUIDValidity=${this.listedUIDValidity}
              .listedMailboxRole=${Pe(this.listedMailbox,this.mailboxes)||``}
              .mailboxes=${this.mailboxes}
              .sidebarCollapsed=${this.sidebarCollapsed&&!this.isMobile}
              .loading=${this.loadingMessages}
              .selectedMessage=${this.selectedMessage}
              .selectedMessages=${this.selectedKeys}
              .selectAllMatching=${this.selectAllMatching}
              .matchingCount=${this.selectionCount}
              .layoutMode=${e}
              .isMobile=${this.isMobile}
              .currentPage=${this.currentPage}
              .listedPage=${this.listedPage}
              .totalMessages=${this.totalMessages}
              .messagesPerPage=${this.messagesPerPage}
              .densityMode=${this.densityMode}
              .showSenderAvatars=${this.showSenderAvatars}
              .showMessagePreviews=${this.showMessagePreviews}
              .filterQuery=${this.filterQuery}
              .sortOrder=${this.sortOrder}
              .syncing=${this.isSyncing}
              .loadFailed=${this.listLoadFailed}
              .loadLimited=${this.listLoadLimited}
              @refresh=${()=>{this.listLoadFailed&&this.messages.length===0?B.fetch(this.currentMailbox,this.currentPage,this.filterQuery,!0):(this.currentPage=0,B.check(this.currentMailbox,this.currentPage,this.filterQuery))}}
              @toggle-sidebar=${()=>this.mobileSidebarOpen=!this.mobileSidebarOpen}
              @compose=${()=>this.composeStore.openComposer()}
              @toast=${this._relayToast}
              @select-message=${e=>this.selectMessage(e.detail.message)}
              @change-page=${e=>this.updateUrl(this.currentMailbox,e.detail.page,this.targetUid,void 0,this.targetMailbox)}
              @list-scrolled=${e=>this.listScrolled=e.detail.scrolled}
              @toggle-sort=${async()=>{let e=this.sortOrder===`asc`?`desc`:`asc`;this.messages=[],this.loadingMessages=!0,await this.settingsStore.updateSettings({sortOrder:e}),this.currentPage=0,B.fetch(this.currentMailbox,this.currentPage,this.filterQuery,!1)}}
              @toggle-filter-starred=${()=>{let e=this.filterQuery===`is:starred`?``:`is:starred`;this.updateUrl(this.currentMailbox,0,null,e)}}
              @toggle-filter-unread=${()=>{let e=this.filterQuery===`is:unread`?``:`is:unread`;this.updateUrl(this.currentMailbox,0,null,e)}}
              @clear-search=${()=>{let e=this.currentMailbox===`*`?T:this.currentMailbox;this.updateUrl(e,0,null,``)}}
              @search-submit=${e=>{let t=e.detail.value,n=e.detail.global?`*`:this.currentMailbox;this.updateUrl(n,0,null,t)}}
              @selection-changed=${e=>this.takeSelection(e.detail.selectedKeys)}
              @select-all-matching=${()=>this.selectAllInFolder()}
              @clear-selection=${()=>this.clearSelection()}
              @toggle-star-message=${this._handleListToggleStar}
            >
              ${e===`full`&&!this.isMobile&&this.selectionCount>0?this.renderBulkActions():``}
              <div slot="mobile-bulk-actions" class="mobile-bulk-actions-container">
                <alps-icon-btn title=${this.i18nStore?.t(`general.cancel`)||`Cancel`} @click=${()=>this.clearSelection()} icon="arrowLeft"></alps-icon-btn>
                <span class="mobile-bulk-actions-count">${this.selectionCount}</span>
                ${this.canArchiveHere?n`
                  <alps-icon-btn title=${this.i18nStore?.t(`messageReader.archive`)} @click=${()=>this._handleReaderAction(new CustomEvent(`action`,{detail:{action:`archive`}}))} icon="archiveBox"></alps-icon-btn>
                `:``}
                <alps-icon-btn title=${this.i18nStore?.t(`messageReader.delete`)} @click=${()=>this._handleReaderAction(new CustomEvent(`action`,{detail:{action:`delete`}}))} icon="trash"></alps-icon-btn>
                <div class="header-divider"></div>
                <alps-icon-btn title=${this.allSelectedUnread?this.i18nStore?.t(`messageReader.markRead`):this.i18nStore?.t(`messageReader.markUnread`)} @click=${()=>this._handleReaderAction(new CustomEvent(`action`,{detail:{action:`markUnread`}}))} icon=${this.allSelectedUnread?`envelopeOpen`:`envelopeUnread`}></alps-icon-btn>
                <alps-icon-btn title=${this.i18nStore?.t(`messageReader.star`)} @click=${()=>this._handleReaderAction(new CustomEvent(`action`,{detail:{action:`star`}}))} icon=${this.allSelectedStarred?`starFourFill`:`starFour`}></alps-icon-btn>
                <div class="header-divider"></div>
                <alps-folder-selector-popup
                  .mailboxes=${this.mailboxes}
                  .currentMailbox=${this.currentMailbox}
                  @folder-selected=${e=>this._handleReaderAction(new CustomEvent(`action`,{detail:{action:e.detail.isMove?`moveTo`:`copyTo`,folder:e.detail.folderName}}))}
                >
                  <alps-icon-btn slot="trigger" title=${this.i18nStore?.t(`messageReader.moveTo`)} icon="folderOpen"></alps-icon-btn>
                </alps-folder-selector-popup>
              </div>
            </alps-message-list>
          </div>
          ${e===`full`?``:n`
            <div class="resizer ${this.isPaneDragging?`dragging`:``}" @mousedown=${this.startResize}></div>
          `}
          <div class="pane message-reader-pane">
            <alps-message-reader
              tabindex=${t?-1:o}
              .mailboxes=${this.mailboxes}
              .mailbox=${this.currentMailbox}
              .message=${this.selectedMessage}
              .messages=${this.messages}
              .layoutMode=${e}
              .selectedKeys=${this.selectedKeys}
              .selectedCount=${this.selectionCount}
              .allSelectedStarred=${this.allSelectedStarred}
              .allSelectedUnread=${this.allSelectedUnread}
              .commonTags=${this.commonSelectedTags}
              .bulkProcessing=${this.bulkProcessing}
              @close=${()=>{this.updateUrl(this.currentMailbox,this.currentPage,null)}}
              @action=${this._handleReaderAction}
              @message-flags-changed=${e=>this.updateLocalMessageFlags([z(e.detail.mailbox??this.currentMailbox,e.detail.uid)],e.detail.flag,e.detail.action)}
            ></alps-message-reader>
          </div>
        </div>
      </div>
      ${this.showDeleteConfirm?n`
        <ui-confirm
          .dismissible=${!0}
          heading=${this.deleteDialogWords.title}
          message=${this.deleteDialogWords.message}
          confirmText=${this.deleteDialogWords.confirm}
          cancelText=${this.i18nStore?.t(`general.cancel`)}
          .isDanger=${!0}
          @confirm=${this._confirmDelete}
          @cancel=${this._cancelDelete}
        ></ui-confirm>
      `:``}
    `}};M([d({context:oa})],Z.prototype,`composeStore`,void 0),M([d({context:_e})],Z.prototype,`settingsStore`,void 0),M([d({context:O})],Z.prototype,`i18nStore`,void 0),M([h()],Z.prototype,`showDeleteConfirm`,void 0),M([h()],Z.prototype,`listLoadFailed`,void 0),M([h()],Z.prototype,`listLoadLimited`,void 0),M([h()],Z.prototype,`pendingDeleteDetails`,void 0),M([h()],Z.prototype,`mailboxes`,void 0),M([h()],Z.prototype,`mailboxesUnlisted`,void 0),M([h()],Z.prototype,`messages`,void 0),M([h()],Z.prototype,`currentMailbox`,void 0),M([h()],Z.prototype,`loadingMessages`,void 0),M([h()],Z.prototype,`showInitialLoader`,void 0),M([h()],Z.prototype,`selectedMessage`,void 0),M([h()],Z.prototype,`selectedKeys`,void 0),M([h()],Z.prototype,`selectAllMatching`,void 0),M([h()],Z.prototype,`excludedKeys`,void 0),M([h()],Z.prototype,`layoutMode`,void 0),M([h()],Z.prototype,`filterQuery`,void 0),M([h()],Z.prototype,`expandedFolders`,void 0),M([h()],Z.prototype,`username`,void 0),M([h()],Z.prototype,`currentPage`,void 0),M([h()],Z.prototype,`listedPage`,void 0),M([h()],Z.prototype,`listedMailbox`,void 0),M([h()],Z.prototype,`listedUIDValidity`,void 0),M([h()],Z.prototype,`totalMessages`,void 0),M([h()],Z.prototype,`messagesPerPage`,void 0),M([h()],Z.prototype,`resizerPositionX`,void 0),M([h()],Z.prototype,`listHeight`,void 0),M([h()],Z.prototype,`isSidebarDragging`,void 0),M([h()],Z.prototype,`isPaneDragging`,void 0),M([h()],Z.prototype,`sidebarWidth`,void 0),M([h()],Z.prototype,`densityMode`,void 0),M([h()],Z.prototype,`showSenderAvatars`,void 0),M([h()],Z.prototype,`showMessagePreviews`,void 0),M([h()],Z.prototype,`isSyncing`,void 0),M([h()],Z.prototype,`sidebarCollapsed`,void 0),M([h()],Z.prototype,`sortOrder`,void 0),M([h()],Z.prototype,`listScrolled`,void 0),M([h()],Z.prototype,`targetUid`,void 0),M([h()],Z.prototype,`targetMailbox`,void 0),M([h()],Z.prototype,`isMobile`,void 0),M([h()],Z.prototype,`mobileSidebarOpen`,void 0),M([h()],Z.prototype,`bulkProcessing`,void 0),M([h()],Z.prototype,`computedMinListWidth`,void 0),Z=M([l(`mailbox-page`)],Z);var ku=class extends y{constructor(...e){super(...e),this.rawText=``,this.parsedHeaders=null,this.loading=!0,this.error=``,this.mailbox=``,this.uid=``,this.isTruncated=!1,this._handleStoreChange=()=>{this.requestUpdate()},this.MAX_DISPLAY_SIZE=65536}static{this.styles=[k,r`
    :host {
      display: block;
      height: 100vh;
      overflow: auto;
      background: var(--bg-primary, #fff);
      color: var(--text-primary, #000);
      font-family: system-ui, -apple-system, sans-serif;
    }
    .container {
      max-width: 1200px;
      margin: 0 auto;
      padding: 24px;
    }
    h1 {
      font-size: 24px;
      margin-bottom: 24px;
      font-weight: 600;
    }
    .metadata-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 24px;
      background: var(--bg-secondary, #f9fafb);
      border: 1px solid var(--border-color, #e5e7eb);
      border-radius: var(--radius-lg, 8px);
      overflow: hidden;
    }
    .metadata-table th,
    .metadata-table td {
      padding: 12px 16px;
      text-align: start;
      border-bottom: 1px solid var(--border-color, #e5e7eb);
      font-size: 14px;
    }
    .metadata-table th {
      width: 150px;
      font-weight: 600;
      color: var(--text-secondary, #4b5563);
      background: var(--bg-tertiary, #f3f4f6);
    }
    .metadata-table tr:last-child th,
    .metadata-table tr:last-child td {
      border-bottom: none;
    }
    .auth-pass { color: #059669; font-weight: 600; }
    .auth-fail { color: #dc2626; font-weight: 600; }
    .auth-none { color: var(--text-muted, #9ca3af); }

    .actions {
      display: flex;
      gap: 12px;
      margin-bottom: 24px;
    }
    .raw-content {
      background: var(--bg-secondary, #f9fafb);
      padding: 16px;
      border-radius: var(--radius-lg, 8px);
      border: 1px solid var(--border-color, #e5e7eb);
      overflow-x: auto;
      font-family: var(--font-mono);
      font-size: 13px;
      line-height: 1.5;
      white-space: pre-wrap;
      word-break: break-all;
    }
    alps-banner {
      position: static;
      margin-bottom: 24px;
      border-radius: var(--radius-sm, 4px);
      overflow: hidden;
    }
    .auth-status-container {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .auth-status-detail {
      color: var(--text-muted, #6b7280);
      font-size: 13px;
    }
    .loading-state {
      display: flex;
      align-items: center;
      justify-content: center;
      height: 100vh;
      gap: 12px;
      color: var(--text-muted, #6b7280);
      font-size: 14px;
    }
  `]}connectedCallback(){super.connectedCallback(),this.extractParams(),this.mailbox&&this.uid?this.fetchOriginal():(this.error=this.i18nStore?.t(`originalMessage.errorMissingParams`),this.loading=!1),this.updateComplete.then(()=>{this.i18nStore?.addEventListener(`change`,this._handleStoreChange)})}disconnectedCallback(){super.disconnectedCallback(),this.i18nStore?.removeEventListener(`change`,this._handleStoreChange)}extractParams(){let e=window.location.hash,t=e.indexOf(`?`);if(t!==-1){let n=new URLSearchParams(e.substring(t+1));this.mailbox=n.get(`mailbox`)||``,this.uid=n.get(`uid`)||``}}async fetchOriginal(){try{this.loading=!0;let e=await P(`/mailboxes/${E(this.mailbox)}/messages/${this.uid}/raw?limit=${this.MAX_DISPLAY_SIZE}`);if(!e.ok){if(e.status===401){window.location.hash=`#/login`;return}throw Error(this.i18nStore?.t(`originalMessage.errorFailedToFetch`))}this.rawText=await e.text(),this.rawText.length>=this.MAX_DISPLAY_SIZE&&(this.isTruncated=!0),this.parsedHeaders=await kr(this.rawText)}catch(e){this.error=e.message}finally{this.loading=!1}}copyToClipboard(){navigator.clipboard.writeText(this.rawText).then(()=>{alert(this.isTruncated?this.i18nStore?.t(`originalMessage.copiedTruncated`):this.i18nStore?.t(`originalMessage.copied`))}).catch(e=>{D.error(`Failed to copy: `,e),alert(this.i18nStore?.t(`originalMessage.copyFailed`))})}renderAuthStatus(e,t){e=e.toLowerCase();let r=n`<span class="auth-none">${this.i18nStore?.t(`originalMessage.none`)}</span>`;return e===`pass`?r=n`<span class="auth-pass">${this.i18nStore?.t(`originalMessage.pass`)}</span>`:e===`fail`&&(r=n`<span class="auth-fail">${this.i18nStore?.t(`originalMessage.fail`)}</span>`),n`
      <div class="auth-status-container">
        ${r}
        ${t?n`<span class="auth-status-detail">${t}</span>`:``}
      </div>
    `}render(){if(this.loading)return n`
        <div class="loading-state">
          <alps-loader .text=${this.i18nStore?.t(`originalMessage.loading`)??``}></alps-loader>
        </div>
      `;if(this.error)return n`
        <div class="container">
          <alps-banner>
            ${this.error}
          </alps-banner>
        </div>
      `;let e=`/mailboxes/${E(this.mailbox)}/messages/${this.uid}/raw`;return n`
      <div class="container">
        <h1>${this.i18nStore?.t(`originalMessage.title`)}</h1>
        
        ${this.parsedHeaders?n`
          <table class="metadata-table">
            <tbody>
              <tr>
                <th>${this.i18nStore?.t(`originalMessage.messageId`)}</th>
                <td>${this.parsedHeaders.messageId}</td>
              </tr>
              <tr>
                <th>${this.i18nStore?.t(`originalMessage.createdAt`)}</th>
                <td>${this.parsedHeaders.date}</td>
              </tr>
              <tr>
                <th>${this.i18nStore?.t(`originalMessage.from`)}</th>
                <td>${ne(this.parsedHeaders.from)}</td>
              </tr>
              <tr>
                <th>${this.i18nStore?.t(`originalMessage.to`)}</th>
                <td>${ne(this.parsedHeaders.to)}</td>
              </tr>
              <tr>
                <th>${this.i18nStore?.t(`originalMessage.subject`)}</th>
                <td>${this.parsedHeaders.subject}</td>
              </tr>
              <tr>
                <th>${this.i18nStore?.t(`originalMessage.spf`)}</th>
                <td>${this.renderAuthStatus(this.parsedHeaders.spf,this.parsedHeaders.spfDetail)}</td>
              </tr>
              <tr>
                <th>${this.i18nStore?.t(`originalMessage.dkim`)}</th>
                <td>${this.renderAuthStatus(this.parsedHeaders.dkim,this.parsedHeaders.dkimDetail)}</td>
              </tr>
              <tr>
                <th>${this.i18nStore?.t(`originalMessage.dmarc`)}</th>
                <td>${this.renderAuthStatus(this.parsedHeaders.dmarc,this.parsedHeaders.dmarcDetail)}</td>
              </tr>
            </tbody>
          </table>
        `:``}

        ${this.isTruncated?n`
          <alps-banner>
            ${this.i18nStore?.t(`originalMessage.truncatedInfo`)}
          </alps-banner>
        `:``}

        <div class="actions">
          <alps-button variant="primary" icon="downloadSimple" @click=${()=>{let t=document.createElement(`a`);t.href=e,t.download=`original_message.eml`,t.click()}}>
            ${this.i18nStore?.t(`originalMessage.downloadOriginal`)}
          </alps-button>
          ${this.isTruncated?``:n`
            <alps-button variant="normal" icon="copy" @click=${this.copyToClipboard}>
              ${this.i18nStore?.t(`originalMessage.copyClipboard`)}
            </alps-button>
          `}
        </div>

        <pre class="raw-content" dir="ltr">${this.rawText}</pre>
      </div>
    `}};M([h()],ku.prototype,`rawText`,void 0),M([h()],ku.prototype,`parsedHeaders`,void 0),M([h()],ku.prototype,`loading`,void 0),M([h()],ku.prototype,`error`,void 0),M([h()],ku.prototype,`mailbox`,void 0),M([h()],ku.prototype,`uid`,void 0),M([h()],ku.prototype,`isTruncated`,void 0),M([d({context:O})],ku.prototype,`i18nStore`,void 0),ku=M([l(`original-message-page`)],ku);var Au=class extends y{constructor(...e){super(...e),this.loading=!0,this.error=``,this.mailbox=``,this.uid=``,this.message=null,this.content=``,this.rawMessageHtml=``,this.mimeType=`text/plain`,this.hasRemoteResources=!1,this.allowRemoteResources=!1,this.printTriggered=!1}static{this.styles=[k,r`
    :host {
      display: block;
      min-height: 100vh;
      background: #fff;
      color: #000;
      font-family: Arial, sans-serif;
    }
    .print-container {
      max-width: 800px;
      margin: 0 auto;
      padding: 24px;
    }
    .print-header {
      margin-bottom: 24px;
      text-align: start;
    }
    .print-header h2 {
      font-size: 20px;
      font-weight: normal;
      margin: 0 0 12px 0;
      color: #222;
    }
    .print-divider {
      border-bottom: 1px solid #ddd;
      margin-bottom: 12px;
    }
    .print-meta-row {
      display: flex;
      justify-content: space-between;
      font-size: 13px;
      margin-bottom: 4px;
    }
    .print-date {
      color: #666;
      margin-inline-start: 16px;
      text-align: end;
      min-width: 150px;
    }
    .print-to-row {
      font-size: 13px;
      color: #444;
    }
    .print-cc {
      margin-top: 4px;
    }
    .print-divider-thick {
      border-bottom: 1px solid #eee;
      margin-top: 24px;
      margin-bottom: 24px;
    }
    .print-body {
      font-size: 14px;
    }
    .print-body pre {
      unicode-bidi: plaintext;
      white-space: pre-wrap;
      font-family: inherit;
      margin: 0;
    }
    .print-body .no-text {
      font-style: italic;
      color: #666;
    }
    .print-iframe {
      width: 100%;
      border: none;
      overflow: visible;
      display: block;
    }
    .loading-state, .error-state {
      display: flex;
      align-items: center;
      justify-content: center;
      height: 100vh;
      color: var(--text-muted, #6b7280);
      font-size: 14px;
      gap: 12px;
    }
    .error-state {
      color: #dc2626;
      flex-direction: column;
    }
    @media print {
      body { padding: 0 !important; margin: 0 !important; }
      .print-container { padding: 0; max-width: none; }
      alps-banner { display: none !important; }
    }
  `]}connectedCallback(){super.connectedCallback(),this.allowRemoteResources=this.settingsStore.getState().showRemoteContent===`always`,this.extractParams(),this.mailbox&&this.uid?this.fetchMessage():(this.error=`Missing mailbox or uid parameters`,this.loading=!1)}extractParams(){let e=window.location.hash,t=e.indexOf(`?`);if(t!==-1){let n=new URLSearchParams(e.substring(t+1));this.mailbox=n.get(`mailbox`)||``,this.uid=n.get(`uid`)||``,n.get(`remote`)===`1`&&(this.allowRemoteResources=!0)}}async fetchMessage(){try{this.loading=!0;let e=[q.get(this.mailbox,this.uid,`html`),q.get(this.mailbox,this.uid,`text`)].find(e=>!!e&&!!e.Part&&(e.RawHtml!==void 0||e.RawText!==void 0));if(e){this.message=e.Message,this.mimeType=e.Part.MIMEType||e.Part.MimeType||`text/plain`,e.RawHtml===void 0?e.RawText!==void 0&&(this.content=e.RawText):(this.rawMessageHtml=e.RawHtml,this.hasRemoteResources=!1,this.content=Bt(this.rawMessageHtml,{mailbox:this.mailbox,messageUid:this.uid,allowRemoteResources:this.allowRemoteResources,messageStructure:this.message.BodyStructure,onRemoteResourceBlocked:()=>{this.hasRemoteResources=!0}})),this.loading=!1;return}let t=await P(`/mailboxes/${E(this.mailbox)}/messages/${this.uid}?view=html`);if(!t.ok){if(t.status===401){window.location.hash=`#/login`;return}throw Error(`Failed to fetch message metadata`)}let n=await t.json();this.message=n.Message,n.Part&&typeof n.Body==`string`?(this.mimeType=n.Part.MIMEType||n.Part.MimeType||`text/plain`,this.mimeType.toLowerCase()===`text/html`?(this.rawMessageHtml=n.Body,this.hasRemoteResources=!1,this.content=Bt(this.rawMessageHtml,{mailbox:this.mailbox,messageUid:this.uid,allowRemoteResources:this.allowRemoteResources,messageStructure:this.message.BodyStructure,onRemoteResourceBlocked:()=>{this.hasRemoteResources=!0}})):this.content=n.Body):await this.fetchMessageBody(n.Part)}catch(e){this.error=e.message}finally{this.loading=!1}}async fetchMessageBody(e){if(!e){this.mimeType=`multipart/mixed`,this.content=``;return}this.mimeType=e.MIMEType||e.MimeType||`text/plain`;let t=Array.isArray(e.Path)&&e.Path.length?e.Path.join(`.`):`1`,n=await P(`/mailboxes/${E(this.mailbox)}/messages/${this.uid}/raw?part=${t}&text=1`);if(!n.ok)throw Error(`Failed to fetch message body`);this.mimeType.toLowerCase()===`text/html`?(this.rawMessageHtml=await n.text(),this.hasRemoteResources=!1,this.content=Bt(this.rawMessageHtml,{mailbox:this.mailbox,messageUid:this.uid,allowRemoteResources:this.allowRemoteResources,messageStructure:this.message.BodyStructure,onRemoteResourceBlocked:()=>{this.hasRemoteResources=!0}})):this.content=await n.text()}loadRemoteResources(){this.allowRemoteResources=!0,this.printTriggered=!1,this.rawMessageHtml&&(this.content=Bt(this.rawMessageHtml,{mailbox:this.mailbox,messageUid:this.uid,allowRemoteResources:this.allowRemoteResources,messageStructure:this.message?.BodyStructure,onRemoteResourceBlocked:()=>{this.hasRemoteResources=!0}}))}updated(e){this.loading||this.error||!this.message||this.mimeType?.toLowerCase()!==`text/html`&&(this.printTriggered||(this.printTriggered=!0,setTimeout(()=>{this.isConnected&&window.print()},500)))}onPrintIframeLoad(e){let t=e.target;try{let e=t.contentDocument;e&&e.body&&(t.style.height=`${e.body.scrollHeight}px`)}catch{}this.printTriggered||(this.printTriggered=!0,setTimeout(()=>{this.isConnected&&window.print()},300))}render(){if(this.loading)return n`
        <div class="loading-state">
          <alps-loader .text=${this.i18nStore?.t(`print.loading`)??``}></alps-loader>
        </div>
      `;if(this.error)return n`
        <div class="error-state">
          <div>${N(`warning`)}</div>
          <span>${this.error}</span>
        </div>
      `;let e=this.message;if(!e)return n``;let t=e.Envelope?.Subject||this.i18nStore?.t(`messageList.noSubject`),r=e.Envelope?.From?.[0]||{},i=r.Mailbox&&r.Host?`${r.Mailbox}@${r.Host}`:``,o=r.Name||i?ie(r.Name,i):this.i18nStore?.t(`messageList.unknownSender`),s=this.settingsStore?.getState()?.dateFormat||`auto`,c=String(this.settingsStore?.getState()?.hourFormat||`auto`),l=e.Envelope?.Date?rt(e.Envelope.Date,s,c):``,u=e=>ne(e.map(e=>({name:e.Name,email:`${e.Mailbox}@${e.Host}`}))),d=e.Envelope?.To&&e.Envelope.To.length>0?u(e.Envelope.To):this.i18nStore?.t(`messageReader.undisclosed`),f=n``;if(e.Envelope?.Cc&&e.Envelope.Cc.length>0){let t=u(e.Envelope.Cc);f=n`<div class="print-cc"><strong>${this.i18nStore?.t(`messageReader.cc`)}</strong> ${t}</div>`}let p;return p=this.mimeType?.toLowerCase()===`text/html`?n`<iframe
        class="print-iframe"
        sandbox="allow-popups allow-popups-to-escape-sandbox allow-same-origin"
        .srcdoc=${a(this.content)}
        @load=${this.onPrintIframeLoad}
      ></iframe>`:this.mimeType?.toLowerCase().startsWith(`multipart/`)?n`<div class="no-text">${this.i18nStore?.t(`messageReader.noReadableText`)}</div>`:n`<pre dir="auto">${this.content}</pre>`,n`
      ${this.hasRemoteResources&&!this.allowRemoteResources?n`
        <alps-banner variant="privacy">
          <span>${this.i18nStore.t(`messageReader.remoteContentWarning`)}</span>
          <alps-button slot="action" variant="normal" @click=${this.loadRemoteResources}>
            ${this.i18nStore.t(`messageReader.loadRemoteContent`)}
          </alps-button>
        </alps-banner>
      `:``}
      <div class="print-container">
        <div class="print-header">
          <h2><bdi>${t}</bdi></h2>
          <div class="print-divider"></div>
          <div class="print-meta-row">
            <div><strong>${o}</strong> ${r.Name&&i?n`&lt;${ce(i)}&gt;`:``}</div>
            <div class="print-date">${l}</div>
          </div>
          <div class="print-to-row">
            <strong>${this.i18nStore?.t(`messageReader.to`)}</strong> ${d}
            ${f}
          </div>
          <div class="print-divider-thick"></div>
        </div>
        <div class="print-body">
          ${p}
        </div>
      </div>
    `}};M([d({context:_e})],Au.prototype,`settingsStore`,void 0),M([d({context:O})],Au.prototype,`i18nStore`,void 0),M([h()],Au.prototype,`loading`,void 0),M([h()],Au.prototype,`error`,void 0),M([h()],Au.prototype,`mailbox`,void 0),M([h()],Au.prototype,`uid`,void 0),M([h()],Au.prototype,`message`,void 0),M([h()],Au.prototype,`content`,void 0),M([h()],Au.prototype,`rawMessageHtml`,void 0),M([h()],Au.prototype,`mimeType`,void 0),M([h()],Au.prototype,`hasRemoteResources`,void 0),M([h()],Au.prototype,`allowRemoteResources`,void 0),Au=M([l(`print-page`)],Au);function ju(e){if(!e)throw Error(`base64url is null or undefined`);let t=e.replace(/-/g,`+`).replace(/_/g,`/`),n=atob(t),r=new Uint8Array(n.length);for(let e=0;e<n.length;e++)r[e]=n.charCodeAt(e);return r.buffer}function Mu(e){let t=new Uint8Array(e),n=``;for(let e=0;e<t.byteLength;e++)n+=String.fromCharCode(t[e]);return btoa(n).replace(/\+/g,`-`).replace(/\//g,`_`).replace(/=/g,``)}async function Nu(e){e.publicKey.challenge=ju(e.publicKey.challenge),e.publicKey.user.id=ju(e.publicKey.user.id),e.publicKey.excludeCredentials&&(e.publicKey.excludeCredentials=e.publicKey.excludeCredentials.map(e=>({...e,id:ju(e.id)})));let t=await navigator.credentials.create(e);if(!t)throw Error(`Credential creation failed or was cancelled.`);let n=t.response,r=n.getTransports?n.getTransports():[];return{id:t.id,rawId:Mu(t.rawId),type:t.type,response:{attestationObject:Mu(n.attestationObject),clientDataJSON:Mu(n.clientDataJSON)},transports:r}}var Pu=class extends Error{constructor(){super(`The authentication options cannot be used.`),this.name=`InvalidOptionsError`}};function Fu(e){if(typeof e!=`string`||!/^[A-Za-z0-9_-]+={0,2}$/.test(e))throw new Pu;return ju(e)}async function Iu(e){try{e.publicKey.challenge=Fu(e.publicKey.challenge),e.publicKey.allowCredentials&&(e.publicKey.allowCredentials=e.publicKey.allowCredentials.map(e=>({...e,id:Fu(e.id)})))}catch{throw new Pu}let t=await navigator.credentials.get(e);if(!t)throw new DOMException(`No credential was returned.`,`NotAllowedError`);let n=t.response;return{id:t.id,rawId:Mu(t.rawId),type:t.type,response:{authenticatorData:Mu(n.authenticatorData),clientDataJSON:Mu(n.clientDataJSON),signature:Mu(n.signature),userHandle:n.userHandle?Mu(n.userHandle):null}}}function Lu(){return window.PublicKeyCredential!==void 0&&navigator.credentials!==void 0}var Ru=class extends y{constructor(...e){super(...e),this.statusMessage=``,this.statusType=`info`,this.isLoading=!1,this.isSuccess=!1,this.usingCode=!1,this.recoveryCodesAvailable=!0,this.totpAvailable=!1,this.code=``,this.codeBusy=!1,this._handleI18nChange=()=>{this.requestUpdate()},this._verification=null}static{this.styles=[k,dn,r`
    alps-auth-card {
      --auth-card-icon-color: var(--accent-color, #2563eb);
      --auth-card-icon-size: 64px;
    }

    /* As tall as the sign-in page's button, the page this one follows. */
    alps-button {
      height: 36px;
      margin-top: 8px;
    }
    alps-button.first {
      margin-top: 4px;
    }
    alps-button.code-submit {
      margin-top: 16px;
    }

    .status {
      margin-bottom: 24px;
    }

    /* Centred, as the card is. */
    .status span {
      flex: 1;
      text-align: center;
    }

    .code-label {
      display: block;
      margin-bottom: 8px;
      font-size: 14px;
      font-weight: 500;
      color: var(--text-primary, #111827);
    }

    /* Drawn as the login form's fields are, from fieldStyles. A code is
       written left to right in every language. */
    .code-input {
      width: 100%;
      height: 36px;
      padding: 0 12px;
      font-family: var(--font-mono, ui-monospace, monospace);
    }
  `]}connectedCallback(){super.connectedCallback(),this.updateComplete.then(()=>{this.isConnected&&this.i18nStore?.addEventListener(`change`,this._handleI18nChange)}),Lu()?this._autoVerify=setTimeout(()=>{this._handleVerify()},300):(this.statusMessage=this.i18nStore?.t(`webauthn.not_supported`),this.statusType=`error`,this._learnOtherWays())}disconnectedCallback(){super.disconnectedCallback(),this._cancelVerification(),this.i18nStore?.removeEventListener(`change`,this._handleI18nChange)}_cancelVerification(){clearTimeout(this._autoVerify),clearTimeout(this._completeLogin),this._verification?.abort(),this._verification=null,this.isLoading=!1,this.isSuccess=!1}_backToLogin(){this._cancelVerification(),window.location.hash=`#/login`}_backToPassword(){es(),this._backToLogin()}_useApp(){this._cancelVerification(),window.location.hash=Qo}async _learnOtherWays(){let e=await Yo(`/webauthn/verify/begin`);if(this.isConnected&&!this.isSuccess){if(e?.status===401)return this._backToPassword();e?.ok&&e.body&&(this.recoveryCodesAvailable=e.body.recoveryCodesAvailable!==!1,this.totpAvailable=e.body.totpAvailable===!0,this.codeBusy||this.usingCode&&this.recoveryCodesAvailable||(this.totpAvailable||!this.recoveryCodesAvailable)&&this._useApp())}}async _handleVerify(){if(clearTimeout(this._autoVerify),!this.isConnected||this.isLoading||this.isSuccess)return;let e=new AbortController;this._verification=e;let t=()=>this.isConnected&&this._verification===e&&!e.signal.aborted;this.isLoading=!0,this.statusMessage=this.i18nStore?.t(`webauthn.requesting`),this.statusType=`info`;try{let n=await Yo(`/webauthn/verify/begin`,{signal:e.signal});if(!t())return;if(n===null)throw Error(this.i18nStore?.t(`login.networkError`));if(n.status===401)return this._backToPassword();if(Xo(n))throw Error(this.i18nStore?.t(`webauthn.errors.unavailable`));if(!n.ok)throw Error(this.i18nStore?.t(`webauthn.errors.begin_failed`));let r=n.body;if(this.recoveryCodesAvailable=n.body?.recoveryCodesAvailable!==!1,this.totpAvailable=n.body?.totpAvailable===!0,typeof n.body?.totpAvailable==`boolean`&&!r?.publicKey)return this._useApp();if(!r||!r.publicKey)throw Error(this.i18nStore?.t(`webauthn.errors.invalid_options`));this.statusMessage=this.i18nStore?.t(`webauthn.waiting_for_key`);let i=await Iu({...r,signal:e.signal});if(!t())return;this.statusMessage=this.i18nStore?.t(`webauthn.verifying`);let a=await Yo(`/webauthn/verify/finish`,{signal:e.signal,headers:{"Content-Type":`application/json`},body:JSON.stringify(i)});if(!t())return;if(a===null)throw Error(this.i18nStore?.t(`login.networkError`));if(a.status===401)return this._backToPassword();if(Xo(a))throw Error(this.i18nStore?.t(`webauthn.errors.unavailable`));let o=a.body;if(a.ok&&o?.success)this._signedIn(o,t);else throw Error(this.i18nStore?.t(`webauthn.errors.verification_failed`))}catch(e){if(!t())return;this.statusMessage=e?.name===`NotAllowedError`||e?.name===`AbortError`?this.i18nStore?.t(`webauthn.errors.cancelled`):e instanceof Pu?this.i18nStore?.t(`webauthn.errors.invalid_options`):e instanceof DOMException?this.i18nStore?.t(`webauthn.errors.general`):e.message||this.i18nStore?.t(`webauthn.errors.general`),this.statusType=`error`}finally{t()&&(this.isLoading=!1)}}_signedIn(e,t){this.statusMessage=this.i18nStore?.t(`webauthn.success`),this.statusType=`success`,this.isSuccess=!0,this._completeLogin=ts(e,t)}_useCode(){this._cancelVerification(),this.usingCode=!0,this.statusMessage=``,this.updateComplete.then(()=>this.renderRoot.querySelector(`#recovery-code`)?.focus())}_useKey(){this.usingCode=!1,this.code=``,this.statusMessage=``,this._handleVerify()}_codeError(e){this.statusMessage=this.i18nStore?.t(e),this.statusType=`error`}async _submitCode(e){if(e?.preventDefault(),this.codeBusy||this.isSuccess)return;let t=this.code.trim();if(!t)return this._codeError(`webauthn.recovery.code_required`);this.codeBusy=!0,this.statusMessage=this.i18nStore?.t(`webauthn.verifying`),this.statusType=`info`;try{let e=await Yo(`/webauthn/verify/recovery`,{headers:{"Content-Type":`application/json`},body:JSON.stringify({code:t})});if(!this.isConnected||!this.usingCode)return;if(e===null)return this._codeError(`login.networkError`);if(e.status===401)return this._backToPassword();if(e.status===429)return this._codeError(`webauthn.errors.rate_limited`);if(e.body?.error===`recovery_unavailable`)return this.recoveryCodesAvailable=!1,Lu()?(this.usingCode=!1,this.code=``,this._codeError(`webauthn.recovery.unavailable`)):this._useApp();if(Xo(e))return this._codeError(`webauthn.errors.unavailable`);if(e.ok&&e.body?.success)return this._signedIn(e.body,()=>this.isConnected);this._codeError(e.body?.error===`code_required`?`webauthn.recovery.code_required`:`webauthn.recovery.wrong_code`)}finally{this.codeBusy=!1}}_renderCode(){let e=this.statusType===`error`&&!!this.statusMessage;return n`
      <!-- A native input, as the sign-in page's are: the browser offers a
           code it has received to a field of a form, and the input inside an
           alps-input is in a shadow root of its own, outside this one. -->
      <form @submit=${this._submitCode}>
        <label class="code-label" for="recovery-code">${this.i18nStore?.t(`webauthn.recovery.code_label`)}</label>
        <input
          id="recovery-code"
          name="code"
          class="code-input field"
          type="text"
          dir="ltr"
          autocomplete="off"
          autocorrect="off"
          autocapitalize="none"
          spellcheck="false"
          enterkeyhint="done"
          aria-invalid=${e?`true`:o}
          aria-describedby=${e?`webauthn-status`:o}
          .value=${this.code}
          ?readonly=${this.codeBusy}
          ?disabled=${this.isSuccess}
          @input=${e=>this.code=e.target.value}
        />
        <alps-button
          type="submit"
          variant="primary"
          full-width
          class="code-submit"
          ?disabled=${this.codeBusy||this.isSuccess}
          ?spinning=${this.codeBusy}
        >
          ${this.i18nStore?.t(`login.signIn`)}
        </alps-button>
      </form>

      ${Lu()?n`
        <alps-button variant="text" full-width @click=${this._useKey} ?disabled=${this.codeBusy||this.isSuccess}>
          ${this.i18nStore?.t(`webauthn.recovery.use_key`)}
        </alps-button>
      `:``}
    `}render(){let e=this.statusType===`error`?`alert`:this.statusType===`success`?`status`:o;return n`
      <alps-auth-card
        icon="fingerprint"
        title="${this.i18nStore?.t(`webauthn.title`)}"
        subtitle="${this.i18nStore?.t(this.usingCode?`webauthn.recovery.instruction`:`webauthn.instruction`)}"
      >
        ${this.statusMessage?n`
          <alps-banner id="webauthn-status" boxed class="status" variant=${this.statusType} role=${e}>
            <span>${this.statusMessage}</span>
          </alps-banner>
        `:``}
        
        ${this.usingCode?this._renderCode():n`
          <alps-button 
            variant="primary"
            full-width
            class="first"
            @click=${this._handleVerify} 
            ?disabled=${this.isLoading||this.isSuccess||!Lu()}
            ?spinning=${this.isLoading}
          >
            ${this.isLoading?this.i18nStore?.t(`webauthn.verifying_btn`):this.i18nStore?.t(`webauthn.verify_btn`)}
          </alps-button>
        `}

        <!-- Keep the alternatives available while the browser waits for a key. -->
        ${this.totpAvailable?n`
          <alps-button
            variant="text"
            full-width
            @click=${this._useApp}
            ?disabled=${this.codeBusy||this.isSuccess}
          >
            ${this.i18nStore?.t(`webauthn.totp.use_app`)}
          </alps-button>
        `:``}
        ${!this.usingCode&&this.recoveryCodesAvailable?n`
          <alps-button
            variant="text"
            full-width
            @click=${this._useCode}
            ?disabled=${this.isSuccess}
          >
            ${this.i18nStore?.t(`webauthn.use_recovery_code`)}
          </alps-button>
        `:``}

        <alps-button 
          variant="text"
          full-width
          @click=${this._backToLogin}
        >
          ← ${this.i18nStore?.t(`webauthn.back_to_login`)}
        </alps-button>
      </alps-auth-card>
    `}};M([d({context:O})],Ru.prototype,`i18nStore`,void 0),M([h()],Ru.prototype,`statusMessage`,void 0),M([h()],Ru.prototype,`statusType`,void 0),M([h()],Ru.prototype,`isLoading`,void 0),M([h()],Ru.prototype,`isSuccess`,void 0),M([h()],Ru.prototype,`usingCode`,void 0),M([h()],Ru.prototype,`recoveryCodesAvailable`,void 0),M([h()],Ru.prototype,`totpAvailable`,void 0),M([h()],Ru.prototype,`code`,void 0),M([h()],Ru.prototype,`codeBusy`,void 0),Ru=M([l(`login-webauthn-page`)],Ru);var zu=class extends y{constructor(...e){super(...e),this.value=``,this.length=6,this.invalid=!1,this.disabled=!1,this.focused=!1,this.typed=null,this.allSelected=!1,this._focusIn=()=>{this.focused=!0,this._caretToEnd()},this._focusOut=()=>{this.focused=!1,this.allSelected=!1},this._heard=e=>{this.allSelected=!1;let t=this.input;if(!t)return;if(e.type===`input`&&e.isComposing){this.typed=t.value;return}let n=this._kept(t.value,t),r=n!==t.value;r&&(t.value=n),this.typed=n,e.type===`compositionend`&&r&&t.dispatchEvent(new Event(`input`,{bubbles:!0,composed:!0}))},this._enter=e=>{if(e.key!==`Enter`||nn(e)||e.defaultPrevented)return;let t=this.input;t&&e.target===t&&!t.disabled&&t.form&&(e.preventDefault(),t.form.requestSubmit())},this._caretToEnd=e=>{let t=this.input;if(!t||!t.matches(`:focus`))return;let n=t.value.length;if(e?.type!==`click`&&n>0&&t.selectionStart===0&&t.selectionEnd===n)this.allSelected=!0;else if(this.allSelected=!1,t.selectionStart!==n||t.selectionEnd!==n)try{t.setSelectionRange(n,n)}catch{}}}static{this.styles=[k,dn,r`
    :host {
      display: block;
      position: relative;
      /* A code is written left to right in every language. */
      direction: ltr;
    }

    .cells {
      display: flex;
      justify-content: center;
      gap: var(--code-cell-gap, 8px);
    }

    .cell {
      flex: 0 1 var(--code-cell-width, 44px);
      min-width: 0;
      height: var(--code-cell-height, 52px);
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: var(--font-mono, ui-monospace, monospace);
      font-size: var(--code-cell-font-size, 22px);
      font-variant-numeric: tabular-nums;
    }

    /* The space between the two groups, as the app shows its code. */
    .cell.ends-group {
      margin-inline-end: var(--code-group-gap, 12px);
    }

    /* The box the next character goes into, drawn as a focused field is. */
    :host([focused]) .cell.next {
      border-color: var(--accent-color, #005A9E);
      box-shadow: 0 0 0 2px rgba(0, 90, 158, 0.2);
      outline: 2px solid transparent;
    }

    /* Where the caret would be: the input's own is not shown. A border keeps
       it visible in forced-colors mode, which drops background fills. */
    :host([focused]) .cell.next:empty::after {
      content: '';
      width: 0;
      height: 45%;
      border-inline-start: 1px solid var(--text-primary, #111827);
    }

    :host([focused]) .cell.selected {
      background: color-mix(in srgb, var(--accent-color, #005A9E) 18%, var(--alps-input-bg, var(--bg-primary, #ffffff)));
    }

    @media (forced-colors: active) {
      :host([focused]) .cell.selected {
        forced-color-adjust: none;
        background: Highlight;
        color: HighlightText;
      }
    }

    :host([invalid]) .cell {
      border-color: var(--error, #ef4444);
    }

    :host([disabled]) .cell {
      background: var(--bg-tertiary, #f3f4f6);
      opacity: 0.7;
    }

    /* The input, over the boxes: all of it is there to click, focus, paste
       into and fill, and none of it shows. Not hidden with opacity or size:
       a field that is not there to see is one a password manager skips.
       16px keeps a phone from zooming in on it. */
    ::slotted(input) {
      position: absolute !important;
      inset: 0 !important;
      box-sizing: border-box !important;
      width: 100% !important;
      height: 100% !important;
      margin: 0 !important;
      padding: 0 !important;
      border: none !important;
      background: transparent !important;
      box-shadow: none !important;
      /* Drawn only while focused (below), so forced colors do not ring an
         unfocused code field. */
      outline: none !important;
      color: transparent !important;
      /* Hide Chromium/WebKit UA autofill text fill so digits do not double-paint. */
      -webkit-text-fill-color: transparent !important;
      caret-color: transparent !important;
      font-size: 16px !important;
      letter-spacing: 0 !important;
      text-align: center !important;
      opacity: 1 !important;
    }

    /* Transparent, not gone: forced colors give it a system colour around the
       boxes while the input is focused. */
    ::slotted(input:focus) {
      outline: 2px solid transparent !important;
    }
  `]}connectedCallback(){super.connectedCallback(),this.addEventListener(`focusin`,this._focusIn),this.addEventListener(`focusout`,this._focusOut),this.addEventListener(`input`,this._heard,!0),this.addEventListener(`compositionend`,this._heard,!0),this.addEventListener(`click`,this._caretToEnd),this.addEventListener(`select`,this._caretToEnd),this.addEventListener(`keyup`,this._caretToEnd),this.addEventListener(`keydown`,this._enter)}disconnectedCallback(){super.disconnectedCallback(),this.removeEventListener(`focusin`,this._focusIn),this.removeEventListener(`focusout`,this._focusOut),this.removeEventListener(`input`,this._heard,!0),this.removeEventListener(`compositionend`,this._heard,!0),this.removeEventListener(`click`,this._caretToEnd),this.removeEventListener(`select`,this._caretToEnd),this.removeEventListener(`keyup`,this._caretToEnd),this.removeEventListener(`keydown`,this._enter)}willUpdate(e){e.has(`value`)?this.typed=null:this.typed!==null&&this.input&&this.input.value!==this.typed&&(this.typed=this.input.value===this.value?null:this.input.value)}updated(){let e=!!this.input?.matches(`:focus`);e!==this.focused&&(this.focused=e)}get input(){return this.querySelector(`input`)}_kept(e,t=this.input){let n=t?.getAttribute(`inputmode`)===`numeric`;return[...e.replace(n?/\D/g:/\s/g,``)].slice(0,this.length).join(``)}render(){let e=[...this._kept(this.typed??this.value??``)],t=Math.min(e.length,this.length-1),r=this.length%2==0&&this.length>2?this.length/2-1:-1,i=[];for(let a=0;a<this.length;a++){let o=this.allSelected&&a<e.length?`selected`:``;i.push(n`<div class="cell field ${a===t?`next`:``} ${a===r?`ends-group`:``} ${o}">${e[a]??``}</div>`)}return n`<div class="cells" aria-hidden="true">${i}</div><slot></slot>`}};M([c({type:String})],zu.prototype,`value`,void 0),M([c({type:Number})],zu.prototype,`length`,void 0),M([c({type:Boolean,reflect:!0})],zu.prototype,`invalid`,void 0),M([c({type:Boolean,reflect:!0})],zu.prototype,`disabled`,void 0),M([c({type:Boolean,reflect:!0})],zu.prototype,`focused`,void 0),M([h()],zu.prototype,`typed`,void 0),M([h()],zu.prototype,`allSelected`,void 0),zu=M([l(`alps-code-cells`)],zu);function Bu(e){return/^\d{6}$/.test(e.replace(/\s/g,``))}var Vu={app:{required:`webauthn.totp.code_required`,wrong:`webauthn.totp.wrong_code`},recovery:{required:`webauthn.recovery.code_required`,wrong:`webauthn.recovery.wrong_code`}},Hu=class extends y{constructor(...e){super(...e),this.mode=`app`,this.statusMessage=``,this.statusType=`info`,this.code=``,this.codeBusy=!1,this.isSuccess=!1,this.appAvailable=!0,this.keyAvailable=!1,this.recoveryCodesAvailable=!1,this.optionsLoaded=!1,this.optionsFailed=!1,this._options=null,this._handleI18nChange=()=>{this.requestUpdate()}}static{this.styles=[k,dn,r`
    alps-auth-card {
      --auth-card-icon-color: var(--accent-color, #2563eb);
      --auth-card-icon-size: 64px;
    }

    /* As tall as the sign-in page's button, the page this one follows. */
    alps-button {
      height: 36px;
      margin-top: 8px;
    }
    alps-button.code-submit {
      margin-top: 16px;
    }

    .status {
      margin-bottom: 24px;
    }

    /* Centred, as the card is. */
    .status span {
      flex: 1;
      text-align: center;
    }

    .code-label {
      display: block;
      margin-bottom: 8px;
      font-size: 14px;
      font-weight: 500;
      color: var(--text-primary, #111827);
    }

    /* Drawn as the login form's fields are, from fieldStyles. A code is
       written left to right in every language. */
    .code-input {
      width: 100%;
      height: 36px;
      padding: 0 12px;
      font-family: var(--font-mono, ui-monospace, monospace);
    }

    /* The app's six digits have a box each: see alps-code-cells, which lays
       this input over its boxes. */
    alps-code-cells {
      margin-block: 4px;
    }

    .code-label.centred {
      text-align: center;
    }
  `]}connectedCallback(){super.connectedCallback(),this.updateComplete.then(()=>{this.isConnected&&(this.i18nStore?.addEventListener(`change`,this._handleI18nChange),this._focusCode())}),this._learnOptions()}disconnectedCallback(){super.disconnectedCallback(),clearTimeout(this._completeLogin),this._options?.abort(),this._options=null,this.i18nStore?.removeEventListener(`change`,this._handleI18nChange)}_focusCode(){this.updateComplete.then(()=>this.renderRoot.querySelector(`#second-factor-code`)?.focus())}_backToLogin(){clearTimeout(this._completeLogin),window.location.hash=`#/login`}_backToPassword(){es(),this._backToLogin()}async _learnOptions(){let e=new AbortController;this._options=e;let t=await Yo(`/webauthn/verify/begin`,{signal:e.signal});if(!(!this.isConnected||this.isSuccess||this._options!==e||e.signal.aborted)){if(t===null||Xo(t))this.optionsFailed=!0;else{if(t.status===401)return this._backToPassword();if(!t.ok)return this._backToLogin();this.keyAvailable=!!t.body?.publicKey&&Lu(),this.recoveryCodesAvailable=t.body?.recoveryCodesAvailable!==!1,this.optionsLoaded=!0,this.optionsFailed=!1,this.appAvailable&&t.body?.totpAvailable===!0||this._appNotUsable()}}}_appNotUsable(){if(this.appAvailable=!1,!this.optionsLoaded)this.optionsFailed&&(this.optionsFailed=!1,this._say(`login.serviceUnavailable`),this._learnOptions());else{if(this.keyAvailable)return this._useKey();this.code=``,this.recoveryCodesAvailable&&(this._switchTo(`recovery`),this._say(`webauthn.totp.not_usable`))}}_useKey(){clearTimeout(this._completeLogin),window.location.hash=Zo}_switchTo(e){this.mode=e,this.code=``,this.statusMessage=``,this._focusCode()}_say(e,t=`error`){this.statusMessage=this.i18nStore?.t(e),this.statusType=t}_handleInput(e){this.code=e.target.value,this.mode===`app`&&Bu(this.code)&&this._submitCode()}async _submitCode(e){if(e?.preventDefault(),this.codeBusy||this.isSuccess)return;let t=this.mode,n=Vu[t],r=this.code.trim();if(!r)return this._say(n.required);if(t===`app`&&!Bu(r))return this._say(`webauthn.totp.instruction`);this.codeBusy=!0,this._say(`webauthn.verifying`,`info`);try{let e=await Yo(t===`app`?`/webauthn/verify/totp`:`/webauthn/verify/recovery`,{headers:{"Content-Type":`application/json`},body:JSON.stringify({code:r})});if(!this.isConnected||this.mode!==t)return;if(e===null)return this._say(`login.networkError`);if(e.status===401)return this._backToPassword();if(e.status===429)return this._say(`webauthn.errors.rate_limited`);let i=e.body?.error;if(i===`totp_unreadable`||i===`totp_unavailable`||i===`no_totp`)return this._appNotUsable();if(i===`recovery_unavailable`)return this.recoveryCodesAvailable=!1,this.appAvailable?this._switchTo(`app`):this._appNotUsable();if(Xo(e))return this._say(`login.serviceUnavailable`);if(e.ok&&e.body?.success){this._say(`webauthn.success`,`success`),this.isSuccess=!0,this._completeLogin=ts(e.body,()=>this.isConnected);return}this._say(i===`code_required`?n.required:n.wrong),this.code.trim()===r&&(this.code=``),this._focusCode()}finally{this.codeBusy=!1}}render(){let e=this.mode===`app`,t=e=>this.i18nStore?.t(e),r=n`
      <alps-button variant="text" full-width @click=${this._backToLogin}>
        ← ${t(`webauthn.back_to_login`)}
      </alps-button>
    `;if(this.optionsLoaded&&!this.appAvailable&&!this.recoveryCodesAvailable&&!this.keyAvailable)return n`
        <alps-auth-card icon="password" title="${t(`login.signIn`)}">
          <alps-banner boxed class="status" variant="error" role="alert">
            <span>${t(`webauthn.totp.no_method`)}</span>
          </alps-banner>
          ${r}
        </alps-auth-card>
      `;let i=this.statusType===`error`?`alert`:this.statusType===`success`?`status`:o,a=this.statusType===`error`&&!!this.statusMessage,s=n`
      <input
        id="second-factor-code"
        name="code"
        class="code-input ${e?``:`field`}"
        type="text"
        dir="ltr"
        inputmode=${e?`numeric`:`text`}
        autocomplete=${e?`one-time-code`:`off`}
        autocorrect="off"
        autocapitalize="none"
        spellcheck="false"
        enterkeyhint="done"
        aria-invalid=${a?`true`:o}
        aria-describedby=${a?`code-status`:o}
        .value=${this.code}
        ?readonly=${this.codeBusy}
        ?disabled=${this.isSuccess}
        @input=${this._handleInput}
      />
    `;return n`
      <alps-auth-card
        icon="password"
        title="${t(e?`webauthn.totp.title`:`webauthn.recovery.title`)}"
        subtitle="${t(e?`webauthn.totp.instruction`:`webauthn.recovery.instruction`)}"
      >
        ${this.statusMessage?n`
          <alps-banner id="code-status" boxed class="status" variant=${this.statusType} role=${i}>
            <span>${this.statusMessage}</span>
          </alps-banner>
        `:``}

        <!-- A native input, as the sign-in page's are: the browser offers a
             code it has received to a field of a form, and the input inside
             an alps-input is in a shadow root of its own, outside this one. -->
        <form @submit=${this._submitCode}>
          <label class="code-label ${e?`centred`:``}" for="second-factor-code">${t(e?`webauthn.totp.code_label`:`webauthn.recovery.code_label`)}</label>
          ${e?n`
            <alps-code-cells .value=${this.code} ?invalid=${a} ?disabled=${this.isSuccess}>${s}</alps-code-cells>
          `:s}
          <alps-button
            type="submit"
            variant="primary"
            full-width
            class="code-submit"
            ?disabled=${this.codeBusy||this.isSuccess}
            ?spinning=${this.codeBusy}
          >
            ${t(`login.signIn`)}
          </alps-button>
        </form>

        ${!e&&this.appAvailable?n`
          <alps-button variant="text" full-width @click=${()=>this._switchTo(`app`)} ?disabled=${this.codeBusy||this.isSuccess}>
            ${t(`webauthn.totp.use_app`)}
          </alps-button>
        `:``}
        ${this.keyAvailable?n`
          <alps-button variant="text" full-width @click=${this._useKey} ?disabled=${this.codeBusy||this.isSuccess}>
            ${t(`webauthn.totp.use_key`)}
          </alps-button>
        `:``}
        ${e&&this.recoveryCodesAvailable?n`
          <alps-button variant="text" full-width @click=${()=>this._switchTo(`recovery`)} ?disabled=${this.codeBusy||this.isSuccess}>
            ${t(`webauthn.use_recovery_code`)}
          </alps-button>
        `:``}

        ${r}
      </alps-auth-card>
    `}};M([d({context:O})],Hu.prototype,`i18nStore`,void 0),M([h()],Hu.prototype,`mode`,void 0),M([h()],Hu.prototype,`statusMessage`,void 0),M([h()],Hu.prototype,`statusType`,void 0),M([h()],Hu.prototype,`code`,void 0),M([h()],Hu.prototype,`codeBusy`,void 0),M([h()],Hu.prototype,`isSuccess`,void 0),M([h()],Hu.prototype,`appAvailable`,void 0),M([h()],Hu.prototype,`keyAvailable`,void 0),M([h()],Hu.prototype,`recoveryCodesAvailable`,void 0),M([h()],Hu.prototype,`optionsLoaded`,void 0),Hu=M([l(`login-totp-page`)],Hu);var Uu=class extends y{constructor(...e){super(...e),this.show=!1,this.message=``,this.actionLabel=``,this.timeout=0,this._timer=null}disconnectedCallback(){super.disconnectedCallback(),this._timer&&=(clearTimeout(this._timer),null)}connectedCallback(){super.connectedCallback(),this.hasUpdated&&this.startTimer()}startTimer(){if(this._timer&&clearTimeout(this._timer),this._timer=null,this.show&&this.timeout>0){let e=this.expiresAt===void 0?this.timeout:Math.max(0,this.expiresAt-Date.now());this._timer=setTimeout(()=>this.dismiss(),e)}}updated(e){e.has(`show`)&&this.startTimer()}dismiss(){this.onDismiss&&this.onDismiss(),this.close()}close(){this.show=!1,this.dispatchEvent(new CustomEvent(`dismiss`)),this.onAction=void 0,this.onDismiss=void 0}handleAction(){if(this.onAction){if(this.onAction()===!1)return}else this.dispatchEvent(new CustomEvent(`action`));this.close()}static{this.styles=[k,r`
    :host {
      display: block;
      max-width: calc(100vw - 48px);
      transform: translateY(20px);
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.3s cubic-bezier(0.16, 1, 0.3, 1), transform 0.3s cubic-bezier(0.16, 1, 0.3, 1);
    }

    :host([show]) {
      transform: translateY(0);
      opacity: 1;
      pointer-events: auto;
    }

    .toast-container {
      background: var(--toast-bg, rgba(0, 0, 0, 0.85));
      color: var(--toast-fg, #fff);
      border: var(--raised-border-width, 1px) solid var(--raised-border-color, var(--toast-border, rgba(255, 255, 255, 0.1)));
      border-radius: var(--raised-radius, 6px);
      padding-block: 0;
      padding-inline: 16px 4px;
      min-height: 36px;
      box-sizing: border-box;
      font-size: 13px;
      font-weight: 500;
      box-shadow: var(--raised-shadow, 0 4px 12px rgba(0,0,0,0.15));
      display: flex;
      align-items: center;
      gap: 8px;
      white-space: normal;
      backdrop-filter: blur(4px);
      -webkit-backdrop-filter: blur(4px);
    }

    .toast-container > span {
      min-width: 0;
      padding: 6px 0;
      overflow-wrap: anywhere;
    }

    .toast-container > alps-button,
    .toast-container > alps-icon-btn {
      flex-shrink: 0;
    }

    /* The buttons in the toast's own colours, on its dark background. */
    .toast-container > alps-button {
      --text-primary: var(--toast-fg, #fff);
      --border-color: currentColor;
      --bg-tertiary: rgba(255, 255, 255, 0.15);
      --btn-padding: 4px 10px;
      --btn-font-size: 12px;
    }

    .dismiss-btn {
      --btn-color: var(--toast-fg, rgba(255, 255, 255, 0.7));
      --btn-hover-bg: rgba(255, 255, 255, 0.15);
      --text-primary: var(--toast-fg, #fff);
      --btn-icon-size: 16px;
    }
  `]}render(){return n`
      <div class="toast-container">
        <span>${this.message}</span>
        ${this.actionLabel?n`
          <alps-button 
            variant="normal" 
            @click=${this.handleAction}
          >
            ${this.actionLabel}
          </alps-button>
        `:``}
        <!-- Named by its title, which alps-icon-btn passes on to its button; an
             aria-label would stay on this element, which is no control. -->
        <alps-icon-btn 
          class="dismiss-btn" 
          icon="x" 
          title="${this.i18nStore?.t(`toast.dismiss`)}" 
          @click=${this.dismiss}
        ></alps-icon-btn>
      </div>
    `}};M([d({context:O})],Uu.prototype,`i18nStore`,void 0),M([c({type:Boolean,reflect:!0})],Uu.prototype,`show`,void 0),M([c({type:String})],Uu.prototype,`message`,void 0),M([c({type:String})],Uu.prototype,`actionLabel`,void 0),M([c({type:Object})],Uu.prototype,`onAction`,void 0),M([c({type:Object})],Uu.prototype,`onDismiss`,void 0),M([c({type:Number})],Uu.prototype,`timeout`,void 0),M([c({type:Number})],Uu.prototype,`expiresAt`,void 0),Uu=M([l(`alps-toast`)],Uu);var Wu=class extends y{constructor(...e){super(...e),this.active=!1,this.icon=``,this.handleKeyDown=e=>{(e.key===`Enter`||e.key===` `)&&(e.preventDefault(),e.key===` `&&e.repeat||this.click())}}connectedCallback(){super.connectedCallback(),this.hasAttribute(`role`)||this.setAttribute(`role`,`button`),this.hasAttribute(`tabindex`)||(this.tabIndex=0),this.addEventListener(`keydown`,this.handleKeyDown)}disconnectedCallback(){super.disconnectedCallback(),this.removeEventListener(`keydown`,this.handleKeyDown)}updated(e){e.has(`active`)&&(this.active?this.setAttribute(`aria-current`,`true`):this.removeAttribute(`aria-current`))}static{this.styles=[k,r`
    :host {
      display: flex;
      align-items: center;
      padding: 8px 16px;
      margin: 2px 12px;
      cursor: pointer;
      border-radius: var(--radius-md, 6px);
      color: var(--text-secondary);
      font-weight: 500;
      transition: background 0.15s;
      user-select: none;
      white-space: nowrap;
      overflow: hidden;
    }

    .category-icon {
      flex-shrink: 0;
      display: flex;
      align-items: center;
      margin-inline-end: 12px;
      opacity: 0.7;
    }

    :host([active]) .category-icon {
      opacity: 1;
    }

    .category-icon svg {
      width: 18px;
      height: 18px;
      fill: currentColor;
    }

    :host(:hover) {
      background: var(--hover-color);
      color: var(--text-primary);
    }

    :host([active]) {
      background: var(--bg-selected);
      color: var(--accent-hover);
      font-weight: 600;
    }

    .label {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  `]}render(){return n`
      ${this.icon?n`
        <span class="category-icon">${N(this.icon)}</span>
      `:``}
      <span class="label"><slot></slot></span>
    `}};M([c({type:Boolean,reflect:!0})],Wu.prototype,`active`,void 0),M([c({type:String})],Wu.prototype,`icon`,void 0),Wu=M([l(`alps-category-item`)],Wu);var Gu=`alps-rich-signature, alps-html-signature, alps-input, alps-select, alps-textarea, alps-address-input, input:not([type="hidden"]), select, textarea`,Ku=class extends y{constructor(...e){super(...e),this.label=``,this.description=``,this.focusField=()=>{[...this.querySelectorAll(Gu)].find(e=>e.closest(`alps-setting-group`)===this)?.focus()}}static{this.styles=r`
    :host {
      display: block;
      width: 100%;
      max-width: 600px;
      margin-bottom: 36px;
    }

    .setting-label {
      display: block;
      font-weight: 500;
      margin-bottom: 8px;
      color: var(--text-primary);
    }

    .setting-description {
      font-size: 13px;
      color: var(--text-muted);
      margin-top: 4px;
      line-height: 1.4;
      margin-bottom: 12px;
    }

    .slot-container {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
  `}render(){return n`
      ${this.label?n`<label class="setting-label" @click=${this.focusField}>${this.label}</label>`:``}
      ${this.description?n`<div class="setting-description">${this.description}</div>`:``}
      <div class="slot-container">
        <slot></slot>
      </div>
    `}};M([c({type:String})],Ku.prototype,`label`,void 0),M([c({type:String})],Ku.prototype,`description`,void 0),Ku=M([l(`alps-setting-group`)],Ku);var qu=0,Ju=class extends y{constructor(...e){super(...e),this.options=[],this.value=``,this.label=``,this.name=`alps-toggle-${++qu}`}static{this.styles=[k,r`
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
  `]}render(){return n`
      <div class="group" role="radiogroup" aria-label=${this.label||o}>
        ${this.options.map(e=>n`
          <label>
            <input
              type="radio"
              name=${this.name}
              .value=${e.value}
              .checked=${a(this.value===e.value)}
              @change=${()=>this._select(e.value)}
            >${e.label}
          </label>
        `)}
      </div>
    `}focus(e){(this.renderRoot.querySelector(`input[type="radio"]:checked`)??this.renderRoot.querySelector(`input[type="radio"]`))?.focus(e)}_select(e){this.value!==e&&(this.value=e,this.dispatchEvent(new CustomEvent(`change`,{detail:{value:e}})))}};M([c({type:Array})],Ju.prototype,`options`,void 0),M([c({type:String})],Ju.prototype,`value`,void 0),M([c({type:String})],Ju.prototype,`label`,void 0),Ju=M([l(`alps-toggle`)],Ju);var Yu=class extends y{constructor(...e){super(...e),this.value=``,this.status=`idle`,this.sourceOpen=!1,this.imagesLeftOut=!1,this.moveFocus=!1,this.languageChanged=()=>this.requestUpdate()}static{this.styles=r`
    :host { display: block; }

    .signature-format {
      align-self: flex-start;
      max-inline-size: 100%;
      --toggle-padding-inline: 10px;
    }

    .signature-status {
      --loader-size: 14px;
      min-block-size: 18px;
      color: var(--text-muted);
      font-size: 13px;
    }
  `}connectedCallback(){super.connectedCallback(),this.i18nStore?.addEventListener(`change`,this.languageChanged)}disconnectedCallback(){this.i18nStore?.removeEventListener(`change`,this.languageChanged),super.disconnectedCallback()}get hasUnsavedChanges(){return this.oversizedSignature!==void 0||!!this.pendingEdit}discardUnsavedChanges(){this.oversizedSignature=void 0}flush(){this.dispatchEvent(new Event(`signature-blur`))}get formattedEditor(){return this.shadowRoot?.querySelector(`alps-rich-signature, alps-html-signature`)}get pendingEdit(){return this.formattedEditor?.pendingImage}async switchSignatureFormat(e){for(;this.pendingEdit;)await this.pendingEdit;this.mode=e.detail.value,this.sourceOpen=this.imagesLeftOut=!1}async toggleSource(){for(;this.pendingEdit;)await this.pendingEdit;this.mode=`formatted`,this.sourceOpen=!this.sourceOpen,this.moveFocus=!0}async removeSignature(){for(;this.pendingEdit;)await this.pendingEdit;let e=this.oversizedSignature===void 0?[this.value]:[this.value,this.oversizedSignature];this.mode=`formatted`,this.imagesLeftOut=!1,this.moveFocus=!0,this.editSignature(``),this.removed=e}undoRemove(){let e=this.removed;this.removed=void 0,this.mode=`formatted`,this.moveFocus=!0,e?.forEach(e=>this.editSignature(e))}takeSource(e){this.mode=`formatted`,this.imagesLeftOut=!1,this.moveFocus=this.matches(`:focus-within`),this.editSignature(qt(Xt(e.detail,e=>Ut(e)||Gt(e)?e:(this.imagesLeftOut||=!!e,null))))}updated(){let e=this.formattedEditor;this.moveFocus&&e&&(this.moveFocus=!1,customElements.whenDefined(e.localName).then(()=>e.updateComplete).then(()=>e.focus()))}editSignature(e){this.removed=void 0,this.oversizedSignature=Vt(e)?e:void 0,this.oversizedSignature===void 0&&(this.value=e,this.dispatchEvent(new CustomEvent(`signature-input`,{detail:e})))}renderEditor(e,t,r,i){if(e===`text`)return n`
      <alps-textarea label=${r} .value=${Wt(t)} .errorMessage=${i}
        @input=${e=>this.editSignature(e.target.value)}
        @change=${this.flush}></alps-textarea>
    `;let a=!this.sourceOpen&&(typeof t==`string`||!Zt(t.html));if(!ee(a?{component:`alps-rich-signature`,load:()=>Promise.all([j(()=>import(`./alps-rich-signature-B8rAloLF.js`),__vite__mapDeps([32,3,33,34,4,1,10,11,12,35,6,7,8,13])),j(()=>import(`./alps-html-signature-DZSg7MNy.js`),__vite__mapDeps([36,3,4,1,5,6,7,8,9,12,35,17,11]))])}:{component:`alps-html-signature`,load:()=>j(()=>import(`./alps-html-signature-DZSg7MNy.js`),__vite__mapDeps([36,3,4,1,5,6,7,8,9,12,35,17,11]))},()=>this.requestUpdate()))return n`<alps-page-load-error></alps-page-load-error>`;let o=t=>{this.mode=e,this.imagesLeftOut=`imagesLeftOut`in t.target&&!!t.target.imagesLeftOut,this.editSignature(t.detail)};return a?n`
      <alps-rich-signature .value=${t} label=${r} .errorMessage=${i}
        @signature-input=${o} @signature-source=${this.takeSource} @signature-source-toggle=${this.toggleSource}
        @signature-remove=${this.removeSignature} @signature-blur=${this.flush}></alps-rich-signature>
    `:n`
      <alps-html-signature .value=${t} label=${r} .errorMessage=${i} .sourceOpen=${this.sourceOpen}
        @signature-input=${o} @signature-source-toggle=${this.toggleSource} @signature-remove=${this.removeSignature}
        @signature-blur=${this.flush}></alps-html-signature>
    `}render(){let e=this.oversizedSignature??this.value,t=this.mode??(typeof e==`string`?`text`:`formatted`),r=e=>this.i18nStore?.t(e)??e,i=r(`settings.identity.signature`),a=this.oversizedSignature===void 0?``:r(`settings.identity.signatureLimit`),o=this.status;return n`
      <alps-setting-group label=${i} description=${r(`settings.identity.signatureDesc`)}>
        <alps-toggle class="signature-format" .label=${i} .value=${t}
          .options=${[{value:`text`,label:r(`settings.reading.plainText`)},{value:`formatted`,label:r(`settings.identity.signatureFormatted`)}]}
          @change=${this.switchSignatureFormat}
        ></alps-toggle>
        ${t===`text`&&typeof e!=`string`?n`<div class="signature-status">${r(`settings.identity.signaturePlainEdit`)}</div>`:``}
        ${this.renderEditor(t,e,i,a)}
        ${this.imagesLeftOut?n`<div class="signature-status left-out" role="status">${r(`settings.identity.signatureImagesLeftOut`)}</div>`:``}
        ${this.removed&&e===``?n`
          <alps-banner boxed role="status">
            ${r(`settings.identity.signatureRemoved`)}
            <alps-button slot="action" @click=${this.undoRemove}>${r(`toast.undo`)}</alps-button>
          </alps-banner>
        `:``}
        <div class="signature-status" role="status">
          ${a?``:o===`saving`?n`<alps-loader role="none" .text=${r(`floatingComposer.saving`)}></alps-loader>`:o===`saved`?r(`floatingComposer.autosaved`):o===`failed`?r(`settings.saveFailed`):``}
        </div>
      </alps-setting-group>
    `}};M([d({context:O})],Yu.prototype,`i18nStore`,void 0),M([c({attribute:!1})],Yu.prototype,`value`,void 0),M([c()],Yu.prototype,`status`,void 0),M([h()],Yu.prototype,`mode`,void 0),M([h()],Yu.prototype,`sourceOpen`,void 0),M([h()],Yu.prototype,`imagesLeftOut`,void 0),M([h()],Yu.prototype,`removed`,void 0),M([h()],Yu.prototype,`oversizedSignature`,void 0),Yu=M([l(`alps-signature-editor`)],Yu);var Xu=class extends y{constructor(...e){super(...e),this.showPassword=!1,this.showCurrentPassword=!1,this.isSubmitting=!1,this.error=``,this.showAddForm=!1,this._handleStoreChange=()=>{this.requestUpdate()}}static{this.styles=[k,dn,r`
        :host {
            display: block;
        }
            
        .setting-row {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 8px 16px;
            background: var(--bg-secondary);
            border-radius: var(--radius-lg, 8px);
            margin-bottom: 8px;
        }

        /* A row's name and icon at the start, its date and actions at the end. */
        .row-main {
            display: flex;
            align-items: center;
            gap: 8px;
        }
        .row-names {
            display: flex;
            flex-direction: column;
            gap: 2px;
        }
        .row-sub {
            font-size: 13px;
            color: var(--text-secondary);
        }
        .row-end {
            display: flex;
            align-items: center;
            gap: 16px;
        }
        .row-meta {
            font-size: 13px;
            color: var(--text-muted);
        }

        .add-form {
            display: flex;
            flex-direction: column;
            gap: 16px;
        }

        .form-actions {
            display: flex;
            gap: 8px;
            margin-top: 8px;
        }

        .field-group {
            display: flex;
            flex-direction: column;
            gap: 4px;
        }
        .field-label {
            font-size: 13px;
            font-weight: 500;
            color: var(--text-primary);
        }
        .form-row {
            display: flex;
            position: relative;
            align-items: center;
        }
        .field {
            width: 100%;
            height: 36px;
            padding: 0 36px;
        }
        .field:user-invalid {
            border-color: var(--error, #ef4444);
        }
        .form-row > svg {
            position: absolute;
            inset-inline-start: 10px;
            width: 16px;
            height: 16px;
            fill: var(--text-muted);
            pointer-events: none;
        }
        .form-row alps-icon-btn {
            position: absolute;
            inset-inline-end: 4px;
        }

        .error-message {
            color: var(--danger-color, #dc2626);
            font-size: 13px;
            margin-top: 8px;
        }

        .empty-state {
            color: var(--text-muted);
            font-style: italic;
            padding: 16px 0;
            text-align: start;
        }
    `]}connectedCallback(){super.connectedCallback(),this.updateComplete.then(()=>{this.isConnected&&(this.i18nStore?.addEventListener(`change`,this._handleStoreChange),this.linkedAccountsStore?.addEventListener(`change`,this._handleStoreChange),this.linkedAccountsStore&&(!this.linkedAccountsStore.isInitialized()||this.linkedAccountsStore.linkRequires2FA)&&this.linkedAccountsStore.fetchAccounts())})}disconnectedCallback(){super.disconnectedCallback(),this.i18nStore?.removeEventListener(`change`,this._handleStoreChange),this.linkedAccountsStore?.removeEventListener(`change`,this._handleStoreChange)}openForm(){this.showAddForm=!0,this.updateComplete.then(()=>{this.renderRoot.querySelector(`#link-account-username, a[href="#/settings/webauthn"]`)?.focus()})}closeForm(){this.showAddForm=!1,this.showPassword=!1,this.showCurrentPassword=!1,this.error=``}syncFieldValidity(e){let t=e.currentTarget;if(t.name===`username`&&t.value.length>0&&t.value.trim()===``&&(t.value=``),e.type===`invalid`){t.setAttribute(`aria-invalid`,`true`);return}if(e.type===`input`){t.getAttribute(`aria-invalid`)===`true`&&t.validity.valid&&t.setAttribute(`aria-invalid`,`false`);return}let n=!1;try{n=t.matches(`:user-invalid`)}catch{n=!t.validity.valid&&t.value.length>0}t.setAttribute(`aria-invalid`,n?`true`:`false`)}async handleAdd(e){if(e.preventDefault(),this.isSubmitting)return;let t=new FormData(e.currentTarget),n=Go(String(t.get(`username`)??``)),r=String(t.get(`password`)??``),i=String(t.get(`current_password`)??``);if(n&&r&&i){if(Ko(n))this.error=this.i18nStore.t(`login.addressHasSpaces`);else{this.isSubmitting=!0,this.error=``;try{await this.linkedAccountsStore.addAccount(n,r,i,String(t.get(`display_name`)??``)),this.closeForm(),window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(`linkedAccounts.addedSuccess`)}}))}catch(e){let t=e.message;this.error=t===`two_factor_required`?``:t===`linked_account_requires_2fa`?this.i18nStore.t(`linkedAccounts.requiresSecondFactor`):t===`invalid_login_name`?this.i18nStore.t(`login.addressHasSpaces`):[`wrong_password`,`password_required`,`rate_limited`].includes(t)?this.i18nStore.t(`webauthn.errors.${t}`):t||this.i18nStore?.t(`linkedAccounts.addError`)}finally{this.isSubmitting=!1}}}}async handleRemove(e){if(confirm(this.i18nStore?.t(`linkedAccounts.removeConfirm`)))try{await this.linkedAccountsStore.removeAccount(e),window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(`linkedAccounts.removedSuccess`)}}))}catch(e){window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:e.message||this.i18nStore?.t(`linkedAccounts.removeError`),type:`error`}}))}}render(){let e=this.linkedAccountsStore?.getAccounts()||[],t=this.linkedAccountsStore?.isLoading();return n`
            <alps-setting-group 
                label="${this.i18nStore?.t(`settings.categories.accounts`)}"
                description="${this.i18nStore?.t(`settings.categories.accountsDesc`)}">
                
                <div class="account-list">
                    ${t&&!this.linkedAccountsStore.isInitialized()?n`<alps-loader .text=${this.i18nStore?.t(`settings.loading`)??``}></alps-loader>`:e.length===0?n`<div class="empty-state">${this.i18nStore?.t(`linkedAccounts.noAccounts`)}</div>`:e.map(e=>n`
                        <div class="setting-row">
                            <div class="row-main">
                                <alps-avatar .name=${e.display_name||e.username} .accountUsername=${e.username} .size=${24}></alps-avatar>
                                <div class="row-names">
                                    <strong><bdi>${e.display_name||e.username}</bdi></strong>
                                    ${e.display_name?n`<div class="row-sub"><bdi dir="ltr">${e.username}</bdi></div>`:``}
                                </div>
                            </div>
                            <div class="row-end">
                                ${e.added_at&&new Date(e.added_at).getFullYear()>1970?n`
                                    <div class="row-meta">
                                        ${this.i18nStore?.t(`webauthn.settings.added`)} ${new Date(e.added_at).toLocaleString()}
                                    </div>
                                `:``}
                                <alps-icon-btn icon="trash" @click=${()=>this.handleRemove(e.username)} title="${this.i18nStore?.t(`linkedAccounts.remove`)}"></alps-icon-btn>
                            </div>
                        </div>
                    `)}
                </div>

                ${this.showAddForm?``:n`
                    <alps-button variant="normal" ?disabled=${t} @click=${this.openForm}>
                        ${this.i18nStore?.t(`linkedAccounts.addTitle`)}
                    </alps-button>
                `}
            </alps-setting-group>

            ${this.showAddForm&&this.linkedAccountsStore.linkRequires2FA?n`
                <alps-banner boxed icon="lock">
                    <span>${this.i18nStore.t(`linkedAccounts.verifyBeforeLinking`)}
                        <a href="#/settings/webauthn">${this.i18nStore.t(`settings.categories.webauthn`)}</a>
                    </span>
                </alps-banner>
            `:this.showAddForm?n`
            <alps-setting-group 
                label="${this.i18nStore?.t(`linkedAccounts.addTitle`)}"
                description="${this.i18nStore?.t(`linkedAccounts.description`)}">
                <form class="add-form" method="post" @submit=${this.handleAdd}>
                    <div class="field-group">
                        <label class="field-label" for="link-account-username">${this.i18nStore?.t(`login.emailPlaceholder`)}</label>
                        <div class="form-row">
                            ${N(`at`)}
                            <input id="link-account-username" class="field" dir="ltr" name="username" inputmode="email"
                                autocomplete="username" autocorrect="off" autocapitalize="none" spellcheck="false"
                                enterkeyhint="next" required pattern=".*\\S.*" aria-invalid="false"
                                placeholder=${this.i18nStore?.t(`login.emailPlaceholder`)}
                                @invalid=${this.syncFieldValidity} @blur=${this.syncFieldValidity} @input=${this.syncFieldValidity}>
                        </div>
                    </div>
                    <div class="field-group">
                        <label class="field-label" for="link-account-password">${this.i18nStore?.t(`login.passwordPlaceholder`)}</label>
                        <div class="form-row">
                            ${N(`key`)}
                            <input id="link-account-password" class="field" dir="ltr" name="password"
                                autocomplete="current-password" type=${this.showPassword?`text`:`password`}
                                required spellcheck="false" autocapitalize="none" enterkeyhint="next" aria-invalid="false"
                                placeholder=${this.i18nStore?.t(`login.passwordPlaceholder`)}
                                @invalid=${this.syncFieldValidity} @blur=${this.syncFieldValidity} @input=${this.syncFieldValidity}>
                            <alps-icon-btn icon=${this.showPassword?`eyeSlash`:`eye`}
                                ?disabled=${this.isSubmitting}
                                title=${this.i18nStore?.t(this.showPassword?`general.hidePassword`:`general.showPassword`)}
                                @click=${()=>this.showPassword=!this.showPassword}></alps-icon-btn>
                        </div>
                    </div>
                    <div class="field-group">
                        <label class="field-label" for="link-account-current-password">${this.i18nStore.t(`linkedAccounts.currentPassword`)}</label>
                        <div class="form-row">
                            ${N(`key`)}
                            <input id="link-account-current-password" class="field" dir="ltr" name="current_password"
                                autocomplete="section-owner current-password" type=${this.showCurrentPassword?`text`:`password`}
                                required autocorrect="off" spellcheck="false" autocapitalize="none" enterkeyhint="next" aria-invalid="false"
                                @invalid=${this.syncFieldValidity} @blur=${this.syncFieldValidity} @input=${this.syncFieldValidity}>
                            <alps-icon-btn icon=${this.showCurrentPassword?`eyeSlash`:`eye`}
                                ?disabled=${this.isSubmitting}
                                title=${this.i18nStore?.t(this.showCurrentPassword?`general.hidePassword`:`general.showPassword`)}
                                @click=${()=>this.showCurrentPassword=!this.showCurrentPassword}></alps-icon-btn>
                        </div>
                    </div>
                    <div class="field-group">
                        <label class="field-label" for="link-account-display-name">${this.i18nStore?.t(`settings.identity.displayName`)} (${this.i18nStore?.t(`general.optional`)})</label>
                        <div class="form-row">
                            ${N(`user`)}
                            <input id="link-account-display-name" class="field" name="display_name" dir="auto"
                                autocomplete="off" enterkeyhint="done"
                                placeholder="${this.i18nStore?.t(`settings.identity.displayName`)} (${this.i18nStore?.t(`general.optional`)})">
                        </div>
                    </div>

                    ${this.error?n`<div role="alert" class="error-message">${this.error}</div>`:``}

                    <!-- The visible button lives in a shadow root. Enter needs a submitter in this form. -->
                    <button type="submit" hidden></button>
                    <div class="form-actions">
                        <alps-button type="submit" variant="primary" ?busy=${this.isSubmitting}>
                            ${this.i18nStore?.t(`linkedAccounts.linkAccount`)}
                        </alps-button>
                        <alps-button variant="text" ?disabled=${this.isSubmitting} @click=${this.closeForm}>
                            ${this.i18nStore?.t(`general.cancel`)}
                        </alps-button>
                    </div>
                </form>
            </alps-setting-group>
            `:``}
        `}};M([d({context:O})],Xu.prototype,`i18nStore`,void 0),M([d({context:zl})],Xu.prototype,`linkedAccountsStore`,void 0),M([h()],Xu.prototype,`showPassword`,void 0),M([h()],Xu.prototype,`showCurrentPassword`,void 0),M([h()],Xu.prototype,`isSubmitting`,void 0),M([h()],Xu.prototype,`error`,void 0),M([h()],Xu.prototype,`showAddForm`,void 0),Xu=M([l(`settings-accounts`)],Xu);var Zu=e=>e.replace(/(.{4})(?=.)/g,`$1 `),Q=class extends y{constructor(...e){super(...e),this.data=null,this.error=``,this.loading=!0,this.adding=!1,this.showNamePrompt=!1,this.pendingCredential=null,this.pendingDeleteId=null,this.showTrustPrompt=!1,this.trustBusy=!1,this.removeBusy=!1,this.removeErrors={},this.shownCodes=null,this.showCodesPrompt=!1,this.codesBusy=!1,this.codesErrors={},this.totpSetup=null,this.totpStarting=!1,this.totpCode=``,this.totpCodeError=``,this.totpBusy=!1,this.showTotpRemove=!1,this.totpRemoveBusy=!1,this.totpRemoveErrors={}}static{this.styles=[k,ns,dn,r`
        :host { display: block; }
        .setting-row {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 8px 16px;
            background: var(--bg-secondary);
            border-radius: var(--radius-lg, 8px);
            margin-bottom: 8px;
        }
        .icon-container {
            display: flex;
            align-items: center;
            color: var(--text-secondary);
        }
        .icon-container svg {
            width: 16px;
            height: 16px;
            fill: currentColor;
        }
        /* A row's name and icon at the start, its date and remove button at the end. */
        .row-main {
            display: flex;
            align-items: center;
            gap: 8px;
        }
        .row-end {
            display: flex;
            align-items: center;
            gap: 16px;
        }
        .row-meta {
            font-size: 13px;
            color: var(--text-muted);
        }
        .cred-list > alps-button { margin-top: 12px; }
        .new-codes { margin-top: 4px; }
        .check-label {
            display: flex;
            align-items: center;
            gap: 8px;
            cursor: pointer;
            font-size: 14px;
        }
        .codes {
            margin: 16px 0 0;
            padding: 0;
            list-style: none;
            display: grid;
            grid-template-columns: repeat(2, max-content);
            gap: 8px 32px;
            font-family: var(--font-mono, ui-monospace, monospace);
            font-size: 15px;
        }
        .totp-notice { margin-bottom: 8px; }
        .setup-intro { margin: 0 0 16px; }
        /* Dark on light whatever the theme: a camera reads it, not a person. */
        .qr {
            display: flex;
            justify-content: center;
            margin-bottom: 16px;
        }
        .qr svg {
            width: 184px;
            height: 184px;
            padding: 0;
            box-sizing: border-box;
            border-radius: var(--radius-lg, 8px);
            background: var(--qr-light, #fff);
            fill: var(--qr-dark, #000);
            forced-color-adjust: none;
        }
        .setup-key {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            margin-bottom: 16px;
            padding: 8px 12px;
            background: var(--bg-secondary);
            border-radius: var(--radius-lg, 8px);
        }
        .setup-key code {
            display: block;
            font-family: var(--font-mono, ui-monospace, monospace);
            font-size: 14px;
            overflow-wrap: anywhere;
            user-select: all;
        }
        .field-label {
            display: block;
            margin-bottom: 8px;
            font-size: 14px;
            font-weight: 500;
        }
        /* The code's six boxes are centred, and what is said of the code
           with them. */
        .totp-setup-code .field-label,
        .totp-setup-code .field-error {
            text-align: center;
        }
        .totp-setup-code .field-error {
            margin-block-start: 8px;
        }
        .empty-state {
            color: var(--text-muted);
            font-style: italic;
            padding: 16px 0;
            text-align: start;
        }
    `]}connectedCallback(){super.connectedCallback(),this.fetchData()}async fetchData(){try{this.loading=!0;let e=await fetch(`/settings/2fa`);if(!e.ok)throw Error(`Failed to fetch settings`);this.data=await e.json()}catch(e){console.error(`Failed to read the security key settings`,e),this.error=this.i18nStore?.t(`webauthn.errors.load_failed`)??`webauthn.errors.load_failed`}finally{this.loading=!1}}async handleTrustToggle(e){let t=e.target,n=t.checked;t.checked=!!this.data?.trustLinkedAccounts,this.trustBusy||(n?this.showTrustPrompt=!0:await this.sendTrust({trust:!1}))}async _handleTrustPromptSubmit(e){let t=typeof e.detail?.password==`string`?e.detail.password:``;this.showTrustPrompt=!1,t?await this.sendTrust({trust:!0,current_password:t}):this.showTrustError(`webauthn.errors.password_required`)}async sendTrust(e){this.trustBusy=!0,this.error=``;try{let t=await P(`/settings/2fa/trust-linked-accounts`,{method:`POST`,headers:{"Content-Type":`application/json`},body:JSON.stringify(e)});if(t.status===401)return;if(!t.ok){let e=await t.json().then(e=>e?.error,()=>void 0);this.showTrustError(this.trustRefusal(t.status,e))}}catch{this.showTrustError(`webauthn.errors.trust_failed`)}finally{this.trustBusy=!1}await this.fetchData()}trustRefusal(e,t){if(e===503)return`webauthn.errors.load_failed`;switch(t){case`keys_unavailable`:return`webauthn.errors.load_failed`;case`wrong_password`:return`webauthn.errors.wrong_password`;case`password_required`:return`webauthn.errors.password_required`;case`two_factor_required`:return`webauthn.errors.two_factor_required`;case`no_security_key`:return`webauthn.errors.no_security_key`}return e===429?`webauthn.errors.rate_limited`:`webauthn.errors.trust_failed`}showTrustError(e){this.error=this.i18nStore?.t(e)??e}async addCredential(){this.adding=!0,this.error=``;try{let e=await fetch(`/settings/2fa/begin`,{method:`POST`,headers:{"X-Requested-With":`XMLHttpRequest`}});if(e.status===503){this.error=this.i18nStore?.t(`webauthn.errors.load_failed`)??`webauthn.errors.load_failed`,this.adding=!1;return}if(!e.ok)throw Error(await e.text());let t=await Nu(await e.json());this.pendingCredential=t,this.showNamePrompt=!0,this.adding=!1}catch(e){this.error=e.name===`NotAllowedError`||e.message&&e.message.includes(`not allowed`)?``:this.i18nStore?.t(`webauthn.errors.register_failed`)||`There was an error registering your security key. Please try again.`,this.adding=!1}}async _handlePromptSubmit(e){let t=e.detail.keyName||`Security Key`;this.showNamePrompt=!1;let n={...this.pendingCredential,name:t};this.adding=!0,this.error=``;try{let e=await fetch(`/settings/2fa/finish`,{method:`POST`,headers:{"Content-Type":`application/json`},body:JSON.stringify(n)});if(e.status===503){this.error=this.i18nStore?.t(`webauthn.errors.load_failed`)??`webauthn.errors.load_failed`;return}if(!e.ok)throw Error(await e.text());let t=await e.json().catch(()=>({}));Array.isArray(t?.recovery_codes)&&t.recovery_codes.length&&(this.shownCodes=t.recovery_codes),this.fetchData()}catch{this.error=this.i18nStore?.t(`webauthn.errors.register_failed`)||`There was an error registering your security key. Please try again.`}finally{this.adding=!1,this.pendingCredential=null}}_handlePromptCancel(){this.showNamePrompt=!1,this.pendingCredential=null}removeCredential(e){this.error=``,this.removeErrors={},this.pendingDeleteId=e}t(e){return this.i18nStore?.t(e)??e}get hasFactor(){return(this.data?.credentialCount??0)>0||!!this.data?.totpEnabled}async executeRemoveCredential(e){let t=this.pendingDeleteId;if(!t||this.removeBusy)return;let n=typeof e.detail?.password==`string`?e.detail.password:``;if(!n)this.removeErrors={password:this.t(`webauthn.errors.password_required`)};else{this.removeBusy=!0;try{let e=await P(`/settings/2fa/credential/${encodeURIComponent(t)}/delete`,{method:`POST`,headers:{"Content-Type":`application/json`},body:JSON.stringify({current_password:n})});if(e.ok||e.status===404){this.pendingDeleteId=null,this.fetchData();return}if(e.status===401){this.pendingDeleteId=null;return}let r=await e.json().then(e=>e?.error,()=>void 0);this.removeErrors={password:this.removeRefusal(e.status,r)}}catch{this.removeErrors={password:this.t(`webauthn.errors.remove_unavailable`)}}finally{this.removeBusy=!1}}}removeRefusal(e,t){return t===`wrong_password`?this.t(`webauthn.errors.wrong_password`):t===`password_required`?this.t(`webauthn.errors.password_required`):t===`two_factor_required`?this.t(`webauthn.errors.two_factor_required`):e===429?this.t(`webauthn.errors.rate_limited`):e>=500?this.t(`webauthn.errors.remove_unavailable`):this.t(`webauthn.errors.remove_failed`)}totpRefusal(e,t,n){switch(t){case`wrong_password`:return this.t(`webauthn.errors.wrong_password`);case`password_required`:return this.t(`webauthn.errors.password_required`);case`two_factor_required`:return this.t(`webauthn.errors.two_factor_required`);case`totp_exists`:return this.t(`webauthn.totp.exists`);case`totp_unavailable`:return this.t(`webauthn.totp.unavailable`);case`no_setup`:return this.t(`webauthn.totp.setup_expired`);case`wrong_code`:return this.t(`webauthn.totp.wrong_code`);case`code_required`:return this.t(`webauthn.totp.code_required`)}return e===429?this.t(`webauthn.errors.rate_limited`):this.t(n)}async startTotp(){if(!this.totpStarting){this.totpStarting=!0,this.error=``;try{let e=await P(`/settings/2fa/totp/begin`,{method:`POST`});if(!this.isConnected||e.status===401)return;let t=await e.json().catch(()=>null);if(!this.isConnected)return;if(!e.ok||typeof t?.secret!=`string`||typeof t?.uri!=`string`){this.error=this.totpRefusal(e.status,t?.error,`webauthn.totp.add_failed`),t?.error===`totp_exists`&&this.fetchData();return}let n=null;try{let{encode:e}=await j(async()=>{let{encode:e}=await import(`./vendor-DE3Qn94J.js`).then(e=>e.t);return{encode:e}},__vite__mapDeps([7,1,8])),{size:r,data:i}=e(t.uri,{ecc:`M`,border:4}),a=``;i.forEach((e,t)=>e.forEach((e,n)=>{e&&(a+=`M${n} ${t}h1v1h-1z`)})),n={size:r,path:a}}catch(e){console.error(`The QR code could not be drawn`,e)}if(!this.isConnected)return;this.totpCode=``,this.totpCodeError=``,this.totpSetup={secret:t.secret,uri:t.uri,qr:n}}catch{this.error=this.t(`webauthn.totp.add_failed`)}finally{this.totpStarting=!1}}}cancelTotp(){this.totpBusy||(this.totpSetup=null,this.totpCode=``,this.totpCodeError=``)}_focusTotpCode(){this.updateComplete.then(()=>{this.isConnected&&this.renderRoot.querySelector(`input.totp-code`)?.focus()})}async saveTotp(){if(!this.totpSetup||this.totpBusy)return;let e=this.totpCode.trim();if(!e)this.totpCodeError=this.t(`webauthn.totp.code_required`),this._focusTotpCode();else if(!/^\d{6}$/.test(e.replace(/\s/g,``)))this.totpCodeError=this.t(`webauthn.totp.instruction`),this._focusTotpCode();else{this.totpBusy=!0,this.totpCodeError=``;try{let t=await P(`/settings/2fa/totp/finish`,{method:`POST`,headers:{"Content-Type":`application/json`},body:JSON.stringify({code:e})});if(!this.isConnected)return;if(t.status===401){this.totpSetup=null;return}let n=await t.json().catch(()=>null);if(!this.isConnected)return;if(t.ok&&n?.success){this.totpSetup=null,this.totpCode=``,Array.isArray(n.recovery_codes)&&n.recovery_codes.length&&(this.shownCodes=n.recovery_codes),this.fetchData();return}let r=this.totpRefusal(t.status,n?.error,`webauthn.totp.add_failed`);if(n?.error===`wrong_code`||n?.error===`code_required`){this.totpCodeError=r,n?.error===`wrong_code`&&(this.totpCode=``),this._focusTotpCode();return}this.totpSetup=null,this.error=r,n?.error===`totp_exists`&&this.fetchData()}catch{if(!this.isConnected)return;this.totpCodeError=this.t(`webauthn.totp.add_failed`)}finally{this.totpBusy=!1}}}async copyTotpKey(){try{await navigator.clipboard.writeText(this.totpSetup?.secret??``),window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.t(`originalMessage.copied`),duration:3e3}}))}catch{window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.t(`originalMessage.copyFailed`),type:`error`,duration:3e3}}))}}askToRemoveTotp(){this.error=``,this.totpRemoveErrors={},this.showTotpRemove=!0}async removeTotp(e){if(this.totpRemoveBusy)return;let t=typeof e.detail?.password==`string`?e.detail.password:``;if(!t)this.totpRemoveErrors={password:this.t(`webauthn.errors.password_required`)};else{this.totpRemoveBusy=!0;try{let e=await P(`/settings/2fa/totp/delete`,{method:`POST`,headers:{"Content-Type":`application/json`},body:JSON.stringify({current_password:t})});if(e.ok||e.status===404){this.showTotpRemove=!1,this.fetchData();return}if(e.status===401){this.showTotpRemove=!1;return}let n=await e.json().then(e=>e?.error,()=>void 0);this.totpRemoveErrors={password:this.totpRefusal(e.status,n,`webauthn.totp.remove_failed`)}}catch{this.totpRemoveErrors={password:this.t(`webauthn.totp.remove_failed`)}}finally{this.totpRemoveBusy=!1}}}renderTotpSetup(){let e=this.totpSetup;return n`
            <ui-modal
                heading=${this.t(`webauthn.totp.add`)}
                .dismissible=${!this.totpBusy}
                @cancel=${this.cancelTotp}>
                <p class="setup-intro">${this.t(`webauthn.totp.setup_intro`)}</p>
                ${e.qr?n`
                    <div class="qr" role="img" aria-label=${this.t(`webauthn.totp.qr_label`)}>
                        <svg viewBox="0 0 ${e.qr.size} ${e.qr.size}" shape-rendering="crispEdges" aria-hidden="true">
                            ${t`<path d=${e.qr.path}></path>`}
                        </svg>
                    </div>
                `:``}
                <div class="setup-key">
                    <div>
                        <div class="row-meta">${this.t(`webauthn.totp.setup_key_label`)}</div>
                        <code dir="ltr">${Zu(e.secret)}</code>
                    </div>
                    <alps-icon-btn icon="copy" @click=${this.copyTotpKey} title=${this.t(`originalMessage.copyClipboard`)}></alps-icon-btn>
                </div>
                <!-- A form, so that Enter in the field saves: alps-code-cells
                     submits the form its input is in, and leaves an input
                     method its own Enter. The field is one input, laid over
                     six boxes. -->
                <form id="totp-setup-form" class="totp-setup-code" @submit=${e=>{e.preventDefault(),this.saveTotp()}}>
                    <label class="field-label" for="totp-code">${this.t(`webauthn.totp.code_label`)}</label>
                    <alps-code-cells .value=${this.totpCode} ?invalid=${!!this.totpCodeError} ?disabled=${this.totpBusy}>
                        <input
                            id="totp-code"
                            class="totp-code"
                            name="code"
                            type="text"
                            dir="ltr"
                            inputmode="numeric"
                            enterkeyhint="done"
                            autocomplete="one-time-code"
                            autocorrect="off"
                            autocapitalize="none"
                            spellcheck="false"
                            autofocus
                            aria-invalid=${this.totpCodeError?`true`:o}
                            aria-describedby=${this.totpCodeError?`totp-code-error`:o}
                            ?disabled=${this.totpBusy}
                            .value=${a(this.totpCode)}
                            @input=${e=>{this.totpCode=e.target.value,this.totpCodeError=``}}
                        />
                    </alps-code-cells>
                    ${this.totpCodeError?n`<p id="totp-code-error" class="field-error" role="alert">${this.totpCodeError}</p>`:o}
                </form>
                <div slot="actions">
                    <alps-button variant="text" ?disabled=${this.totpBusy} @click=${this.cancelTotp}>${this.t(`general.cancel`)}</alps-button>
                    <alps-button variant="normal" type="submit" form="totp-setup-form" ?disabled=${this.totpBusy} ?spinning=${this.totpBusy}>${this.t(`general.save`)}</alps-button>
                </div>
            </ui-modal>
        `}renderTotp(){let e=this.data;return n`
            <alps-setting-group label=${this.t(`webauthn.totp.settings_title`)} description=${this.t(`webauthn.totp.settings_desc`)}>
                ${e?.totpEnabled?n`
                    ${e.totpAvailable===!1||e.totpUnreadable?n`
                        <alps-banner boxed class="totp-notice" variant="warning">
                            ${this.t(e.totpAvailable===!1?`webauthn.totp.cannot_replace`:`webauthn.totp.needs_readding`)}
                        </alps-banner>
                    `:``}
                    <div class="setting-row totp-row">
                        <div class="row-main">
                            <div class="icon-container">${N(`password`)}</div>
                            <strong>${this.t(`webauthn.totp.settings_title`)}</strong>
                        </div>
                        <div class="row-end">
                            ${e.totpAddedAt?n`<div class="row-meta">${this.t(`webauthn.settings.added`)} ${new Date(e.totpAddedAt).toLocaleString()}</div>`:``}
                            <alps-icon-btn icon="trash" @click=${this.askToRemoveTotp} title=${this.t(`webauthn.settings.remove_btn`)}></alps-icon-btn>
                        </div>
                    </div>
                `:e?.totpAvailable===!1?n`<p>${this.t(`webauthn.totp.unavailable`)}</p>`:n`
                    <div class="empty-state">${this.t(`webauthn.totp.none`)}</div>
                    <alps-button class="add-totp" variant="normal" @click=${this.startTotp} ?disabled=${this.totpStarting} ?spinning=${this.totpStarting}>
                        ${this.t(`webauthn.totp.add`)}
                    </alps-button>
                `}
            </alps-setting-group>
        `}askForNewCodes(){this.error=``,this.codesErrors={},this.showCodesPrompt=!0}async createCodes(e){if(this.codesBusy)return;let t=typeof e.detail?.password==`string`?e.detail.password:``;if(!t)this.codesErrors={password:this.t(`webauthn.errors.password_required`)};else{this.codesBusy=!0;try{let e=await P(`/settings/2fa/recovery-codes`,{method:`POST`,headers:{"Content-Type":`application/json`},body:JSON.stringify({current_password:t})});if(e.status===401){this.showCodesPrompt=!1;return}let n=await e.json().catch(()=>({}));if(e.ok&&Array.isArray(n?.recovery_codes)){this.showCodesPrompt=!1,this.shownCodes=n.recovery_codes,this.fetchData();return}this.codesErrors={password:this.codesRefusal(e.status,n?.error)}}catch{this.codesErrors={password:this.t(`webauthn.recovery.create_failed`)}}finally{this.codesBusy=!1}}}codesRefusal(e,t){switch(t){case`wrong_password`:return this.t(`webauthn.errors.wrong_password`);case`password_required`:return this.t(`webauthn.errors.password_required`);case`two_factor_required`:return this.t(`webauthn.errors.two_factor_required`);case`no_security_key`:return this.t(`webauthn.errors.no_security_key`)}return t===`recovery_unavailable`?this.t(`webauthn.recovery.unavailable`):e===429?this.t(`webauthn.errors.rate_limited`):this.t(`webauthn.recovery.create_failed`)}async copyCodes(){try{await navigator.clipboard.writeText((this.shownCodes??[]).join(`
`)),window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.t(`originalMessage.copied`),duration:3e3}}))}catch{window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.t(`originalMessage.copyFailed`),type:`error`,duration:3e3}}))}}downloadCodes(){let e=new Blob([(this.shownCodes??[]).join(`
`)+`
`],{type:`text/plain`}),t=URL.createObjectURL(e),n=document.createElement(`a`);n.href=t,n.download=`recovery-codes.txt`,n.click(),setTimeout(()=>URL.revokeObjectURL(t),0)}renderCodes(){return n`
            <ui-modal heading=${this.t(`webauthn.recovery.codes_title`)} .bodyDescribes=${!0}>
                <div>${this.t(`webauthn.recovery.codes_intro`)}</div>
                <ol class="codes" dir="ltr">
                    ${this.shownCodes.map(e=>n`<li>${e}</li>`)}
                </ol>
                <div slot="actions">
                    <alps-button variant="text" @click=${this.copyCodes}>${this.t(`originalMessage.copyClipboard`)}</alps-button>
                    <alps-button variant="text" @click=${this.downloadCodes}>${this.t(`attachment.download`)}</alps-button>
                    <alps-button variant="normal" @click=${()=>this.shownCodes=null}>${this.t(`webauthn.recovery.done`)}</alps-button>
                </div>
            </ui-modal>
        `}render(){return this.loading&&!this.shownCodes?n`<alps-loader full-height .text=${this.i18nStore?.t(`settings.loading`)??``}></alps-loader>`:n`
            ${this.showNamePrompt?n`
                <!-- Said here, where the key is kept or dropped: Cancel
                     saves nothing. -->
                <ui-prompt
                    heading=${this.i18nStore?.t(`webauthn.name_key_title`)}
                    .message=${this.i18nStore?.t(`webauthn.name_key_notice`)??``}
                    confirmText=${this.i18nStore?.t(`general.save`)}
                    cancelText=${this.i18nStore?.t(`general.cancel`)}
                    .fields=${[{id:`keyName`,label:this.i18nStore?.t(`webauthn.name_key_label`),placeholder:this.i18nStore?.t(`webauthn.key_name_placeholder`),autofocus:!0}]}
                    @submit=${this._handlePromptSubmit}
                    @cancel=${this._handlePromptCancel}
                ></ui-prompt>
            `:``}

            ${this.showTrustPrompt?n`
                <ui-prompt
                    heading=${this.i18nStore?.t(`webauthn.trust_linked_checkbox`)}
                    confirmText=${this.i18nStore?.t(`general.save`)}
                    cancelText=${this.i18nStore?.t(`general.cancel`)}
                    .fields=${[{id:`password`,type:`password`,label:this.i18nStore?.t(`webauthn.trust_password_label`),autofocus:!0}]}
                    @submit=${this._handleTrustPromptSubmit}
                    @cancel=${()=>this.showTrustPrompt=!1}
                ></ui-prompt>
            `:``}

            ${this.error&&!this.shownCodes?n`
                <ui-modal 
                    heading="${this.i18nStore?.t(`general.error`)||`Error`}" 
                    .isDanger=${!0} 
                    .dismissible=${!0}
                    @cancel=${()=>this.error=``}>
                    <div>${this.error}</div>
                    <div slot="actions">
                        <!-- Close: an error has nothing to cancel. -->
                        <alps-button variant="normal" @click=${()=>this.error=``}>
                            ${this.i18nStore?.t(`attachment.close`)||`Close`}
                        </alps-button>
                    </div>
                </ui-modal>
            `:``}

            ${this.pendingDeleteId?n`
                <ui-prompt
                    heading="${this.t(`webauthn.confirm_remove`)}"
                    confirmText="${this.t(`webauthn.settings.remove_btn`)}"
                    cancelText="${this.t(`general.cancel`)}"
                    .isDanger=${!0}
                    .busy=${this.removeBusy}
                    .errors=${this.removeErrors}
                    .fields=${[{id:`password`,type:`password`,label:this.t(`webauthn.remove_password_label`),autocomplete:`current-password`,autofocus:!0,validate:e=>e?null:this.t(`webauthn.errors.password_required`)}]}
                    @submit=${this.executeRemoveCredential}
                    @cancel=${()=>{this.removeBusy||(this.pendingDeleteId=null)}}
                ></ui-prompt>
            `:``}

            ${this.shownCodes?this.renderCodes():``}

            ${this.totpSetup?this.renderTotpSetup():``}

            ${this.showTotpRemove?n`
                <ui-prompt
                    heading="${this.t(`webauthn.totp.confirm_remove`)}"
                    confirmText="${this.t(`webauthn.settings.remove_btn`)}"
                    cancelText="${this.t(`general.cancel`)}"
                    .isDanger=${!0}
                    .busy=${this.totpRemoveBusy}
                    .errors=${this.totpRemoveErrors}
                    .fields=${[{id:`password`,type:`password`,label:this.t(`webauthn.totp.remove_password_label`),autocomplete:`current-password`,autofocus:!0,validate:e=>e?null:this.t(`webauthn.errors.password_required`)}]}
                    @submit=${this.removeTotp}
                    @cancel=${()=>{this.totpRemoveBusy||(this.showTotpRemove=!1)}}
                ></ui-prompt>
            `:``}

            ${this.showCodesPrompt?n`
                <ui-prompt
                    heading="${this.t(`webauthn.recovery.create`)}"
                    .message=${this.t(`webauthn.recovery.create_notice`)}
                    confirmText="${this.t(`webauthn.recovery.create`)}"
                    cancelText="${this.t(`general.cancel`)}"
                    .busy=${this.codesBusy}
                    .errors=${this.codesErrors}
                    .fields=${[{id:`password`,type:`password`,label:this.t(`webauthn.recovery.password_label`),autocomplete:`current-password`,autofocus:!0,validate:e=>e?null:this.t(`webauthn.errors.password_required`)}]}
                    @submit=${this.createCodes}
                    @cancel=${()=>{this.codesBusy||(this.showCodesPrompt=!1)}}
                ></ui-prompt>
            `:``}

            <alps-setting-group 
                label="${this.i18nStore?.t(`webauthn.settings.keys_title`)}" 
                description="${this.i18nStore?.t(`webauthn.settings.group_desc`)}">

                <div class="cred-list">
                    ${this.data?.credentialCount&&this.data.credentialCount>0?n`
                        ${this.data?.credentials.map(e=>n`
                            <div class="setting-row">
                                <div class="row-main">
                                    <div class="icon-container">${N(`fingerprint`)}</div>
                                    <strong>${e.Name||this.i18nStore?.t(`webauthn.settings.unnamed_key`)}</strong>
                                </div>
                                <div class="row-end">
                                    <div class="row-meta">${this.i18nStore?.t(`webauthn.settings.added`)} ${new Date(e.AddedAt).toLocaleString()}</div>
                                    <alps-icon-btn icon="trash" @click=${()=>this.removeCredential(e.ID)} title=${this.i18nStore?.t(`webauthn.settings.remove_btn`)||`Remove`}></alps-icon-btn>
                                </div>
                            </div>
                        `)}
                    `:n`<div class="empty-state">${this.i18nStore?.t(`webauthn.settings.noKeys`)}</div>`}
                    <alps-button variant="normal" @click=${this.addCredential} ?disabled=${this.adding} ?spinning=${this.adding}>
                        ${this.i18nStore?.t(`webauthn.add_key`)}
                    </alps-button>
                </div>
            </alps-setting-group>

            ${this.renderTotp()}

            ${this.hasFactor?n`
                <alps-setting-group label="${this.t(`webauthn.recovery.title`)}" description="${this.t(`webauthn.recovery.desc`)}">
                    ${this.data?.recoveryCodesAvailable===!1?n`<p>${this.t(`webauthn.recovery.unavailable`)}</p>`:n`
                    <div class="setting-row">
                        <div class="row-main">
                            <div class="icon-container">${N(`key`)}</div>
                            <span>${(this.data?.recoveryCodesLeft??0)>0?this.i18nStore?.t(`webauthn.recovery.left`,{count:this.data.recoveryCodesLeft}):this.t(`webauthn.recovery.none`)}</span>
                        </div>
                    </div>
                    <alps-button class="new-codes" variant="normal" @click=${this.askForNewCodes}>
                        ${this.t(`webauthn.recovery.create`)}
                    </alps-button>
                    `}
                </alps-setting-group>
            `:``}

            ${this.hasFactor?n`
                <alps-setting-group label="${this.i18nStore?.t(`webauthn.trust_linked`)}" description="${this.i18nStore?.t(`webauthn.trust_linked_desc`)}">
                    <label class="check-label">
                        <input type="checkbox" .checked=${a(!!this.data?.trustLinkedAccounts)} ?disabled=${this.trustBusy} @change=${this.handleTrustToggle}>
                        ${this.i18nStore?.t(`webauthn.trust_linked_checkbox`)}
                    </label>
                </alps-setting-group>
            `:``}
        `}};M([d({context:O})],Q.prototype,`i18nStore`,void 0),M([h()],Q.prototype,`data`,void 0),M([h()],Q.prototype,`error`,void 0),M([h()],Q.prototype,`loading`,void 0),M([h()],Q.prototype,`adding`,void 0),M([h()],Q.prototype,`showNamePrompt`,void 0),M([h()],Q.prototype,`pendingCredential`,void 0),M([h()],Q.prototype,`pendingDeleteId`,void 0),M([h()],Q.prototype,`showTrustPrompt`,void 0),M([h()],Q.prototype,`trustBusy`,void 0),M([h()],Q.prototype,`removeBusy`,void 0),M([h()],Q.prototype,`removeErrors`,void 0),M([h()],Q.prototype,`shownCodes`,void 0),M([h()],Q.prototype,`showCodesPrompt`,void 0),M([h()],Q.prototype,`codesBusy`,void 0),M([h()],Q.prototype,`codesErrors`,void 0),M([h()],Q.prototype,`totpSetup`,void 0),M([h()],Q.prototype,`totpStarting`,void 0),M([h()],Q.prototype,`totpCode`,void 0),M([h()],Q.prototype,`totpCodeError`,void 0),M([h()],Q.prototype,`totpBusy`,void 0),M([h()],Q.prototype,`showTotpRemove`,void 0),M([h()],Q.prototype,`totpRemoveBusy`,void 0),M([h()],Q.prototype,`totpRemoveErrors`,void 0),Q=M([l(`alps-webauthn-settings`)],Q);var Qu=class extends y{constructor(...e){super(...e),this.editing=null,this.draftName=``,this.draftAddress=``,this.problem=null,this._handleI18nChange=()=>this.requestUpdate(),this._handleSettingsChange=()=>this.requestUpdate(),this.onFormKeydown=e=>{e.key!==`Escape`||nn(e)||(e.preventDefault(),this.closeForm())}}static{this.styles=r`
    :host {
      display: block;
    }

    ul {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .identity {
      display: flex;
      align-items: center;
      gap: 8px;
      padding-block: 6px;
      padding-inline: 12px 6px;
      background: var(--bg-secondary);
      border-radius: var(--radius-lg, 8px);
    }

    .sender {
      flex: 1;
      min-width: 0;
      overflow-wrap: anywhere;
      color: var(--text-primary);
    }

    .identity-form {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 12px;
      border: 1px solid var(--border-color);
      border-radius: var(--radius-lg, 8px);
    }

    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 13px;
      font-weight: 500;
      color: var(--text-primary);
    }

    .problem {
      color: var(--danger-color, #dc2626);
      font-size: 13px;
    }

    .note {
      font-size: 13px;
      color: var(--text-muted);
    }

    .actions {
      display: flex;
      gap: 8px;
    }

    .add {
      align-self: flex-start;
    }
  `}connectedCallback(){super.connectedCallback(),this.i18nStore?.addEventListener(`change`,this._handleI18nChange),this.settingsStore?.addEventListener(`change`,this._handleSettingsChange)}disconnectedCallback(){super.disconnectedCallback(),this.i18nStore?.removeEventListener(`change`,this._handleI18nChange),this.settingsStore?.removeEventListener(`change`,this._handleSettingsChange)}get identities(){return he(this.settingsStore?.getState())}get opened(){return typeof this.editing==`number`?this.identities[this.editing]??{name:``,address:``}:{name:``,address:``}}get hasUnsavedChanges(){if(this.editing===null)return!1;let e=this.opened;return this.draftName.trim()!==e.name.trim()||this.draftAddress.trim()!==e.address}discardUnsavedChanges(){this.editing=null}t(e,t){return this.i18nStore?.t(e,t)??e}openForm(e){let t=typeof e==`number`?this.identities[e]:void 0;this.editing=e,this.draftName=t?.name??``,this.draftAddress=t?.address??``,this.problem=null,this.updateComplete.then(()=>this.shadowRoot?.querySelector(`.identity-form alps-input`)?.focus())}closeForm(){let e=this.editing;this.editing=null,this.problem=null,this.updateComplete.then(()=>this.focusAfter(typeof e==`number`?e:null))}focusAfter(e){let t=[...this.shadowRoot?.querySelectorAll(`.identity`)??[]];(e!==null&&t.length>0?t[Math.min(e,t.length-1)].querySelector(`alps-icon-btn.edit`):this.shadowRoot?.querySelector(`alps-button.add`))?.shadowRoot?.querySelector(`button`)?.focus()}saveForm(e){e?.preventDefault();let t=this.editing;if(t===null)return;let n=this.identities.filter((e,n)=>n!==t),r=ue(this.draftAddress,Se(this.settingsStore.getState()),n);if(r){this.problem=r;return}let i={name:[...this.draftName.trim()].slice(0,256).join(``),address:De(this.draftAddress)},a=t===`new`?[...this.identities,i]:this.identities.map((e,n)=>n===t?i:e);this.settingsStore.updateSettings({identities:a}),this.closeForm()}removeAt(e){this.editing!==null&&(this.editing=null),this.settingsStore.updateSettings({identities:this.identities.filter((t,n)=>n!==e)}),this.updateComplete.then(()=>this.focusAfter(this.identities.length>0?e:null))}problemText(e){switch(e){case`own`:return this.t(`settings.identity.identityOwn`);case`duplicate`:return this.t(`settings.identity.identityDuplicate`);default:return this.t(`settings.identity.identityInvalid`)}}renderForm(){let e=this.settingsStore?.getState().name?.trim();return n`
      <form class="identity-form" novalidate @submit=${this.saveForm} @keydown=${this.onFormKeydown}>
        <label class="field">
          ${this.t(`settings.identity.identityName`)}
          <alps-input
            type="text"
            label=${this.t(`settings.identity.identityName`)}
            .value=${this.draftName}
            placeholder=${e||this.t(`settings.placeholderName`)}
            @input=${e=>{this.draftName=e.target.value}}
          ></alps-input>
        </label>
        <label class="field">
          ${this.t(`settings.identity.identityAddress`)}
          <alps-input
            type="email"
            label=${this.t(`settings.identity.identityAddress`)}
            autocomplete="off"
            .value=${this.draftAddress}
            @input=${e=>{this.draftAddress=e.target.value,this.problem=null}}
          ></alps-input>
        </label>
        ${this.problem?n`<div class="problem" role="alert">${this.problemText(this.problem)}</div>`:o}
        <div class="actions">
          <alps-button variant="primary" @click=${this.saveForm}>${this.t(`general.save`)}</alps-button>
          <alps-button variant="text" @click=${()=>this.closeForm()}>${this.t(`general.cancel`)}</alps-button>
        </div>
      </form>
    `}render(){let e=this.identities,t=this.settingsStore?.getState().name?.trim()??``,r=this.settingsStore?.getState().maxIdentities??30,i=e.length>=r;return n`
      <alps-setting-group label=${this.t(`settings.identity.identities`)} description=${this.t(`settings.identity.identitiesDesc`)}>
        ${e.length>0?n`
          <ul aria-label=${this.t(`settings.identity.identities`)}>
            ${e.map((e,r)=>this.editing===r?n`<li>${this.renderForm()}</li>`:n`
              <li class="identity">
                <span class="sender">${be({name:e.name||t,email:e.address})}</span>
                <alps-icon-btn
                  class="edit"
                  ?disabled=${this.editing!==null}
                  icon="pen"
                  title=${this.t(`settings.identity.editIdentity`,{address:e.address})}
                  @click=${()=>this.openForm(r)}
                ></alps-icon-btn>
                <alps-icon-btn
                  class="remove"
                  ?disabled=${this.editing!==null}
                  icon="trash"
                  title=${this.t(`settings.identity.removeIdentity`,{address:e.address})}
                  @click=${()=>this.removeAt(r)}
                ></alps-icon-btn>
              </li>
            `)}
          </ul>
        `:o}
        ${this.editing===`new`?this.renderForm():n`
          <alps-button class="add" variant="normal" icon="plusBold" ?disabled=${i||this.editing!==null} @click=${()=>this.openForm(`new`)}>
            ${this.t(`settings.identity.addIdentity`)}
          </alps-button>
        `}
        ${i?n`<div class="note">${this.t(`settings.identity.identitiesFull`,{count:r})}</div>`:o}
      </alps-setting-group>
    `}};M([d({context:_e,subscribe:!0})],Qu.prototype,`settingsStore`,void 0),M([d({context:O})],Qu.prototype,`i18nStore`,void 0),M([h()],Qu.prototype,`editing`,void 0),M([h()],Qu.prototype,`draftName`,void 0),M([h()],Qu.prototype,`draftAddress`,void 0),M([h()],Qu.prototype,`problem`,void 0),Qu=M([l(`alps-identities-settings`)],Qu);var $u=10,ed={trusted_sender_invalid:`settings.reading.trustedSenderInvalid`,trusted_sender_exists:`settings.reading.trustedSenderExists`,trusted_senders_full:`settings.reading.trustedSendersFull`},td=`settings.reading.trustedSendersError`,nd=class extends y{constructor(...e){super(...e),this.adding=!1,this.draft=``,this.filter=``,this.saving=!1,this.problem=null,this.removing=new Set,this.filterShown=!1,this._handleChange=()=>this.requestUpdate(),this.onFormKeydown=e=>{e.key!==`Escape`||nn(e)||(e.preventDefault(),this.closeForm())}}static{this.styles=[Dt,r`
    :host {
      display: block;
    }

    .filter {
      margin-block-end: 8px;
    }

    /* About eight rows; a longer list scrolls inside. */
    .senders {
      list-style: none;
      margin: 0;
      padding: 0;
      max-block-size: 440px;
      overflow-y: auto;
    }

    .setting-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      padding: 8px 16px;
      background: var(--bg-secondary);
      border-radius: var(--radius-lg, 8px);
      margin-block-end: 8px;
    }

    .row-main {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }
    .row-names {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .row-sub {
      font-size: 13px;
      color: var(--text-secondary);
    }
    .row-end {
      display: flex;
      align-items: center;
      gap: 16px;
    }

    .empty-state {
      color: var(--text-muted);
      font-style: italic;
      padding: 16px 0;
      text-align: start;
    }

    .add-form {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 12px;
      border: 1px solid var(--border-color);
      border-radius: var(--radius-lg, 8px);
    }

    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 13px;
      font-weight: 500;
      color: var(--text-primary);
    }

    .problem {
      color: var(--danger-color, #dc2626);
      font-size: 13px;
    }

    .actions {
      display: flex;
      gap: 8px;
    }

    .add {
      align-self: flex-start;
    }
  `]}connectedCallback(){super.connectedCallback(),this.i18nStore?.addEventListener(`change`,this._handleChange),w.addEventListener(`change`,this._handleChange)}disconnectedCallback(){super.disconnectedCallback(),this.filterShown=!1,this.filter=``,this.i18nStore?.removeEventListener(`change`,this._handleChange),w.removeEventListener(`change`,this._handleChange)}get hasUnsavedChanges(){return this.adding&&this.draft.trim()!==``}discardUnsavedChanges(){this.adding=!1,this.draft=``,this.problem=null}t(e,t){return this.i18nStore?.t(e,t)??e}openForm(){this.adding=!0,this.draft=``,this.problem=null,this.updateComplete.then(()=>this.shadowRoot?.querySelector(`.add-form alps-input`)?.focus())}closeForm(){this.discardUnsavedChanges(),this.updateComplete.then(()=>this.focusAdd())}focusAdd(){this.shadowRoot?.querySelector(`alps-button.add`)?.shadowRoot?.querySelector(`button`)?.focus()}async save(e){if(e?.preventDefault(),this.saving)return;let t=Ct(this.draft),n=De(t.email);if(!n)this.problem=`settings.reading.trustedSenderInvalid`;else if(w.getState().senders.some(e=>Ee(e.address,n)))this.problem=`settings.reading.trustedSenderExists`;else{this.saving=!0,this.problem=null;try{await w.add({address:n,name:yl(t.name,n)}),this.closeForm()}catch(e){this.problem=ed[e.message]??td}finally{this.saving=!1}}}async removeSender(e,t){if(!this.removing.has(e)){this.removing.add(e),this.adding||(this.problem=null);try{if(await w.remove(e),await this.updateComplete,this.shadowRoot?.activeElement)return;let n=[...this.shadowRoot?.querySelectorAll(`.setting-row alps-icon-btn`)??[]],r=n[Math.min(t,n.length-1)];r?r.shadowRoot?.querySelector(`button`)?.focus():this.focusAdd()}catch{this.problem=td}finally{this.removing.delete(e)}}}shown(e){let t=this.filterShown?this.filter.trim().toLowerCase():``;return t?e.filter(e=>e.address.toLowerCase().includes(t)||Ot(e.address).text.toLowerCase().includes(t)||!!e.name?.toLowerCase().includes(t)):e}renderRow(e,t){return n`
      <li class="setting-row">
        <div class="row-main">
          <div class="row-names">
            <strong>${e.name?n`<bdi>${e.name}</bdi>`:Et(e.address)}</strong>
            ${e.name?n`<div class="row-sub">${Et(e.address)}</div>`:o}
          </div>
        </div>
        <div class="row-end">
          <alps-icon-btn
            icon="trash"
            title=${this.t(`settings.reading.trustedSenderRemove`,{address:Ot(e.address).text})}
            @click=${()=>this.removeSender(e.address,t)}
          ></alps-icon-btn>
        </div>
      </li>
    `}renderProblem(){return this.problem?n`<div class="problem" role="alert">${this.t(this.problem)}</div>`:o}renderForm(){let e=this.t(`settings.reading.trustedSenderAddress`);return n`
      <form class="add-form" novalidate @submit=${this.save} @keydown=${this.onFormKeydown}>
        <label class="field">
          ${e}
          <alps-input
            type="text"
            label=${e}
            placeholder=${this.t(`settings.reading.trustedSenderPlaceholder`)}
            autocomplete="off"
            .value=${this.draft}
            @input=${e=>{this.draft=e.target.value,this.problem=null}}
          ></alps-input>
        </label>
        ${this.renderProblem()}
        <div class="actions">
          <alps-button variant="primary" ?busy=${this.saving} @click=${this.save}>${this.t(`general.save`)}</alps-button>
          <alps-button variant="text" @click=${()=>this.closeForm()}>${this.t(`general.cancel`)}</alps-button>
        </div>
      </form>
    `}render(){let{senders:e,loaded:t,limit:r}=w.getState(),{loading:i,failed:a}=w.getLoadState();e.length>$u&&(this.filterShown=!0);let s=this.shown(e);return n`
      <alps-setting-group label=${this.t(`settings.reading.trustedSenders`)} description=${this.t(`settings.reading.trustedSendersDesc`)}>
        ${a?n`<alps-banner boxed variant="error">${this.t(`settings.reading.trustedSendersLoadError`)}</alps-banner>`:o}
        ${!t&&i?n`<alps-loader .text=${this.t(`settings.loading`)}></alps-loader>`:o}
        ${this.filterShown?n`
          <alps-input
            class="filter"
            type="search"
            icon="magnifyingGlass"
            label=${this.t(`settings.reading.trustedSendersFilter`)}
            placeholder=${this.t(`settings.reading.trustedSendersFilter`)}
            .value=${this.filter}
            @input=${e=>{this.filter=e.target.value}}
          ></alps-input>
        `:o}
        ${s.length>0?n`
          <ul class="senders" aria-label=${this.t(`settings.reading.trustedSenders`)}>
            ${m(s,e=>e.address,(e,t)=>this.renderRow(e,t))}
          </ul>
        `:e.length>0?n`
          <div class="empty-state">${this.t(`settings.reading.trustedSendersNoMatch`)}</div>
        `:t?n`
          <div class="empty-state">${this.t(`settings.reading.trustedSendersEmpty`)}</div>
        `:o}
        ${this.adding?this.renderForm():n`
          ${this.renderProblem()}
          <alps-button class="add" variant="normal" icon="plusBold" ?disabled=${e.length>=r} @click=${()=>this.openForm()}>
            ${this.t(`settings.reading.trustedSenderAdd`)}
          </alps-button>
        `}
      </alps-setting-group>
    `}};M([d({context:O})],nd.prototype,`i18nStore`,void 0),M([h()],nd.prototype,`adding`,void 0),M([h()],nd.prototype,`draft`,void 0),M([h()],nd.prototype,`filter`,void 0),M([h()],nd.prototype,`saving`,void 0),M([h()],nd.prototype,`problem`,void 0),nd=M([l(`alps-trusted-senders-settings`)],nd);var rd=768,id=class extends y{constructor(...e){super(...e),this.category=``,this.isMobile=window.innerWidth<=rd,this.previouslyFocused=null,this.hadSectionFocus=!1,this.lastSection=``,this._handleResize=()=>{this.isMobile=window.innerWidth<=rd},this.onDocumentKeydown=e=>{if(!(e.key!==`Escape`||e.defaultPrevented||nn(e))){for(let t of e.composedPath())if(t instanceof HTMLDialogElement&&t.open||t instanceof HTMLElement&&t.localName===`alps-floating-composer`)return;e.preventDefault(),this.requestClose()}},this.handlePluginsUpdated=()=>{this.requestUpdate()},this._handleSettingsChange=()=>{this._syncState()},this._handleI18nChange=()=>{this.requestUpdate()},this.pendingLeave=null,this.confirmLeave=()=>{let e=this.pendingLeave;if(this.pendingLeave=null,e)for(let e of this.sections)e.discardUnsavedChanges?.();e?.()}}static{this.styles=[ns,r`
    :host {
      position: fixed;
      inset: 0;
      z-index: ${900};
      display: flex;
      align-items: center;
      justify-content: center;
    }

    /* The composer's backdrop when it is expanded: the page beneath, dimmed. */
    .backdrop {
      position: absolute;
      inset: 0;
      background: var(--modal-backdrop, rgba(255, 255, 255, 0.8));
    }

    /* The composer's frame, rounded on all four corners as an expanded one is. */
    .window-frame {
      position: relative;
      display: flex;
      flex-direction: column;
      box-sizing: border-box;
      width: min(960px, calc(100vw - 48px));
      height: min(860px, calc(100vh - 48px));
      height: min(860px, calc(100dvh - 48px));
      background: var(--bg-primary);
      border-radius: var(--raised-radius, 8px);
      box-shadow: var(--raised-shadow, rgba(95, 95, 95, 0.15) 0 4px 12px 0px);
      border: var(--raised-border-width, 1px) solid var(--raised-border-color, var(--border-color, #e5e7eb));
      overflow: hidden;
    }

    /* The composer's title bar, without its Minimize and Expand. */
    .header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-block: 6px;
      padding-inline: 10px 6px;
      background: var(--chrome-bg, var(--bg-secondary));
      border-bottom: var(--pane-border-width, 1px) solid var(--border-color);
      color: var(--text-color);
    }

    .header-title {
      font-weight: 500;
      font-size: 14px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      flex: 1;
    }

    .settings-layout {
      display: flex;
      flex: 1;
      min-height: 0;
      color: var(--text-primary);
      font-size: 14px;
    }

    .sections {
      flex: 0 0 220px;
      display: flex;
      flex-direction: column;
      box-sizing: border-box;
      overflow-y: auto;
      overflow-x: hidden;
      padding: 8px 0;
      background: var(--chrome-bg, transparent);
      border-inline-end: var(--pane-border-width, 1px) solid var(--border-color);
    }

    /* A column so the version can sit at its foot; a list too long for the
       window scrolls rather than squeezing its rows. */
    .sections > * {
      flex-shrink: 0;
    }

    /* The server's version, centred at the foot of the list, inside the
       rows' inline margins. */
    .version {
      margin-block-start: auto;
      padding-block: 12px 4px;
      padding-inline: 12px;
      color: var(--text-muted, #6b7280);
      font-size: 12px;
      text-align: center;
      overflow-wrap: anywhere;
    }

    .main-view {
      flex: 1;
      min-width: 0;
      overflow-y: auto;
      padding: 24px 32px;
      background: var(--bg-primary);
    }

    .settings-content-wrapper {
      max-width: 640px;
      margin: 0 auto;
    }

    .category-title {
      margin: 0 0 24px;
      font-family: var(--font-heading);
      font-size: 18px;
      font-weight: 600;
      color: var(--text-primary);
    }

    /* The shared button, its arrow on the edge of the section's text. */
    .back-to-sections {
      margin: 0 0 12px;
      margin-inline-start: -4px;
      --btn-padding: 4px 8px 4px 4px;
      --btn-gap: 6px;
    }

    /* A phone shows the whole screen, one column at a time: the list, or one
       section. */
    @media (max-width: ${rd}px) {
      .window-frame {
        width: 100vw;
        height: 100vh;
        height: 100dvh;
        border: none;
        border-radius: 0;
      }
      .sections {
        flex: 1;
        border-inline-end: none;
      }
      .main-view {
        padding: 16px;
      }
    }

    /* The transparent outline paints nothing here; forced colors, which drop
       the border colour and the shadow, give it a system colour. */
    select:focus, input:focus {
      border-color: var(--accent-color, #2563eb);
      box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.2);
      outline: 2px solid transparent;
    }

    .checkbox-label {
      display: flex;
      align-items: center;
      gap: 8px;
      cursor: pointer;
      color: var(--text-primary);
      font-weight: 500;
    }

    .checkbox-label .note {
      font-size: 12px;
      color: var(--text-muted);
      font-weight: normal;
      margin-inline-start: 4px;
    }

    input[type="checkbox"] {
      width: 16px;
      height: 16px;
      cursor: pointer;
    }
  `]}get shownCategory(){return this.category||(this.isMobile?``:`general`)}connectedCallback(){super.connectedCallback(),this.previouslyFocused=rn(),document.addEventListener(`keydown`,this.onDocumentKeydown),this.settingsStore.addEventListener(`change`,this._handleSettingsChange),this.settingsStore.addEventListener(`signature-change`,this._handleSettingsChange),this.i18nStore?.addEventListener(`change`,this._handleI18nChange),window.addEventListener(`resize`,this._handleResize),window.addEventListener(`plugins-updated`,this.handlePluginsUpdated),this._syncState(),this.settingsState.showRemoteContent===`trusted`&&this.loadTrustedSenders()}loadTrustedSenders(){w.load().catch(e=>D.error(`Failed to read the trusted senders`,e))}disconnectedCallback(){super.disconnectedCallback(),document.removeEventListener(`keydown`,this.onDocumentKeydown),this.settingsStore.removeEventListener(`change`,this._handleSettingsChange),this.settingsStore.removeEventListener(`signature-change`,this._handleSettingsChange),this.i18nStore?.removeEventListener(`change`,this._handleI18nChange),window.removeEventListener(`resize`,this._handleResize),window.removeEventListener(`plugins-updated`,this.handlePluginsUpdated);let e=this.previouslyFocused;this.previouslyFocused=null,e?.isConnected&&e.focus?.()}firstUpdated(){this.focusSection()}willUpdate(e){this.hadSectionFocus=this.hasUpdated&&(e.has(`category`)||e.has(`isMobile`))&&!!this.shadowRoot?.activeElement}updated(){this.hadSectionFocus&&!this.shadowRoot?.activeElement&&this.focusSection(),this.shownCategory&&(this.lastSection=this.shownCategory)}focusSection(){let e=this.shadowRoot;if(e.activeElement)return;let t=[...e.querySelectorAll(`alps-category-item`)];(e.querySelector(`alps-category-item[active]`)??e.querySelector(`.back-to-sections`)??t.find(e=>e.dataset.category===this.lastSection)??t[0])?.focus()}_syncState(){this.settingsState={...this.settingsStore.getState()}}getCategoryLabel(e){switch(e){case`general`:return this.i18nStore?.t(`settings.categories.general`);case`identity`:return this.i18nStore?.t(`settings.categories.identity`);case`webauthn`:return this.i18nStore?.t(`settings.categories.webauthn`);case`accounts`:return this.i18nStore?.t(`settings.categories.accounts`);case`reading`:return this.i18nStore?.t(`settings.categories.reading`);case`appearance`:return this.i18nStore?.t(`settings.categories.appearance`);case`localization`:return this.i18nStore?.t(`settings.categories.localization`);default:let t=x.getSettingsTabs().find(t=>t.id===e);return t?this.i18nStore?.t(t.labelKey):e}}selectCategory(e){e!==this.shownCategory&&this.leave(()=>this.dispatchEvent(new CustomEvent(`settings-category`,{detail:{category:e},bubbles:!0,composed:!0})))}requestClose(){this.leave(()=>this.dispatchEvent(new CustomEvent(`settings-close`,{bubbles:!0,composed:!0})))}leave(e){let t=this.sections.find(e=>e.pendingEdit)?.pendingEdit;if(t){t.then(()=>this.leave(e));return}let n=rn();n instanceof HTMLElement&&(n.localName===`input`||n.localName===`textarea`||n.isContentEditable)&&n.blur(),this.hasUnsavedChanges?this.pendingLeave=e:e()}get sections(){return[...this.shadowRoot?.querySelector(`.settings-content-wrapper`)?.children??[]]}get hasUnsavedChanges(){return this.sections.some(e=>e.hasUnsavedChanges===!0)}async handleUpdate(e,t){let n=e.target,r=n.value;n.type===`checkbox`?(r=n.checked,t===`desktopNotifications`&&r===!0&&(`Notification`in window&&Notification.permission!==`granted`&&Notification.permission!==`denied`?await Notification.requestPermission()!==`granted`&&(r=!1,n.checked=!1):`Notification`in window&&Notification.permission===`denied`&&(r=!1,n.checked=!1))):(n.type===`number`||[`checkMailInterval`,`autoLogout`,`messagesPerPage`,`markReadTimeout`,`undoTimeout`,`weekStart`].includes(t))&&(r=parseInt(n.value,10),isNaN(r)&&(r=0)),this.settingsStore.updateSettings({[t]:r}),t===`showRemoteContent`&&r===`trusted`&&this.loadTrustedSenders()}renderSection(e,t,r,i){return n`
      <alps-category-item
        ?active=${i===e}
        data-category=${e}
        @click=${()=>this.selectCategory(e)}
        .icon=${t}
      >${r}</alps-category-item>`}renderSections(e){let t=e=>this.i18nStore?.t(e);return n`
      <nav class="sections">
        ${this.renderSection(`general`,`gear`,t(`settings.categories.general`),e)}
        ${this.renderSection(`reading`,`bookOpen`,t(`settings.categories.reading`),e)}
        ${this.renderSection(`appearance`,`palette`,t(`settings.categories.appearance`),e)}
        ${this.renderSection(`localization`,`globe`,t(`settings.categories.localization`),e)}
        ${this.renderSection(`identity`,`user`,t(`settings.categories.identity`),e)}
        ${this.renderSection(`accounts`,`users`,t(`settings.categories.accounts`),e)}
        ${this.renderSection(`webauthn`,`fingerprint`,t(`settings.categories.webauthn`),e)}
        ${x.getSettingsTabs().map(n=>this.renderSection(n.id,n.icon,t(n.labelKey),e))}
        ${this.settingsState?.serverVersion?n`<div class="version">${this.settingsState.serverVersion}</div>`:``}
      </nav>
    `}renderContent(e){return this.settingsState?n`
      ${e===`general`?this.renderGeneral():``}
      ${e===`identity`?this.renderIdentity():``}
      ${e===`accounts`?n`<settings-accounts></settings-accounts>`:``}
      ${e===`webauthn`?n`<alps-webauthn-settings></alps-webauthn-settings>`:``}
      ${e===`reading`?this.renderReading():``}
      ${e===`appearance`?this.renderAppearance():``}
      ${e===`localization`?this.renderLocalization():``}
      ${x.getSettingsTabs().filter(t=>t.id===e).map(e=>ee(e,()=>this.requestUpdate())?n`${f(`<${e.component}></${e.component}>`)}`:n`<alps-page-load-error></alps-page-load-error>`)}
    `:n`<alps-loader full-height .text=${this.i18nStore?.t(`settings.loading`)??``}></alps-loader>`}render(){let e=this.shownCategory,t=!this.isMobile||e===``,r=e!==``,i=e=>this.i18nStore?.t(e)??``,a=i(`settings.title`);return n`
      ${this.pendingLeave?n`
        <ui-confirm
          heading=${i(`settings.unsavedTitle`)}
          message=${i(`settings.unsavedMessage`)}
          confirmText=${i(`settings.discard`)}
          cancelText=${i(`settings.keepEditing`)}
          .isDanger=${!0}
          @confirm=${this.confirmLeave}
          @cancel=${()=>{this.pendingLeave=null}}
        ></ui-confirm>
      `:``}
      <div class="backdrop"></div>
      <div class="window-frame" role="dialog" aria-label=${a}>
        <div class="header">
          <div class="header-title">${a}</div>
          <alps-icon-btn
            class="close-btn"
            title=${i(`general.close`)}
            icon="x"
            @click=${()=>this.requestClose()}
          ></alps-icon-btn>
        </div>
        <div class="settings-layout">
          ${t?this.renderSections(e):``}
          ${r?n`
            <main class="main-view">
              <div class="settings-content-wrapper">
                ${this.isMobile?n`
                  <alps-button class="back-to-sections" variant="text" icon="arrowLeft" @click=${()=>this.selectCategory(``)}>${a}</alps-button>`:``}
                <h1 class="category-title">${this.getCategoryLabel(e)}</h1>
                ${this.renderContent(e)}
              </div>
            </main>`:``}
        </div>
      </div>
    `}renderGeneral(){return n`
        <alps-setting-group label="${this.i18nStore?.t(`settings.general.checkMailInterval`)}" description="${this.i18nStore?.t(`settings.general.checkMailIntervalDesc`)}">
          <alps-select label="${this.i18nStore?.t(`settings.general.checkMailInterval`)}" @change=${e=>this.handleUpdate(e,`checkMailInterval`)} .value=${this.settingsState.checkMailInterval.toString()}
            .options=${[{value:`1`,label:this.i18nStore?.t(`settings.general.everyMinute`)||`1`},{value:`5`,label:this.i18nStore?.t(`settings.general.every5Minutes`)||`5`},{value:`15`,label:this.i18nStore?.t(`settings.general.every15Minutes`)||`15`},{value:`30`,label:this.i18nStore?.t(`settings.general.every30Minutes`)||`30`}]}>
          </alps-select>
        </alps-setting-group>
        <alps-setting-group label="${this.i18nStore?.t(`settings.general.autoLogout`)}" description="${this.i18nStore?.t(`settings.general.autoLogoutDesc`)}">
          <alps-select label="${this.i18nStore?.t(`settings.general.autoLogout`)}" @change=${e=>this.handleUpdate(e,`autoLogout`)} .value=${this.settingsState.autoLogout.toString()}
            .options=${[{value:`0`,label:this.i18nStore?.t(`settings.general.never`)||`0`},{value:`15`,label:this.i18nStore?.t(`settings.general.minutes15`)||`15`},{value:`30`,label:this.i18nStore?.t(`settings.general.minutes30`)||`30`},{value:`60`,label:this.i18nStore?.t(`settings.general.hour1`)||`60`},{value:`120`,label:this.i18nStore?.t(`settings.general.hours2`)||`120`},{value:`360`,label:this.i18nStore?.t(`settings.general.hours6`)||`360`},...[0,15,30,60,120,360].includes(this.settingsState.autoLogout)?[]:[{value:String(this.settingsState.autoLogout),label:new Intl.NumberFormat(this.i18nStore?.getIntlLanguage?.(),{style:`unit`,unit:`minute`,unitDisplay:`long`}).format(this.settingsState.autoLogout)}]]}>
          </alps-select>
        </alps-setting-group>
        <alps-setting-group>
          <label class="checkbox-label">
            <input type="checkbox" 
                   ?checked=${this.settingsState.desktopNotifications} 
                   @change=${e=>this.handleUpdate(e,`desktopNotifications`)}>
            ${this.i18nStore?.t(`settings.general.desktopNotifications`)}
          </label>
        </alps-setting-group>
        <alps-setting-group>
          <label class="checkbox-label">
            <input type="checkbox" 
                   ?checked=${this.settingsState.soundNotifications} 
                   @change=${e=>this.handleUpdate(e,`soundNotifications`)}>
            ${this.i18nStore?.t(`settings.general.soundNotifications`)}
          </label>
        </alps-setting-group>
    `}renderIdentity(){return n`
        <alps-setting-group label="${this.i18nStore?.t(`settings.identity.displayName`)}" description="${this.i18nStore?.t(`settings.identity.displayNameDesc`)}">
          <alps-input label="${this.i18nStore?.t(`settings.identity.displayName`)}" type="text" icon="user" .value=${this.settingsState.name||``} @change=${e=>this.handleUpdate(e,`name`)} placeholder="${this.i18nStore?.t(`settings.placeholderName`)}"></alps-input>
        </alps-setting-group>
        ${p(this.settingsState.loginUsername,n`
          <alps-signature-editor .value=${this.settingsState.signature??``} .status=${this.settingsStore.signatureStatus}
            @signature-input=${e=>this.settingsStore.editSignature(e.detail)}
            @signature-blur=${this.settingsStore.flushSignature}></alps-signature-editor>
        `)}
        <alps-setting-group label="${this.i18nStore?.t(`settings.identity.replyTo`)}" description="${this.i18nStore?.t(`settings.identity.replyToDesc`)}">
          <alps-input label="${this.i18nStore?.t(`settings.identity.replyTo`)}" type="text" .value=${this.settingsState.replyTo||``} @change=${e=>this.handleUpdate(e,`replyTo`)} placeholder="${this.i18nStore?.t(`settings.placeholderReplyTo`)}"></alps-input>
        </alps-setting-group>
        <alps-setting-group>
          <label class="checkbox-label">
            <input type="checkbox" 
                   ?checked=${this.settingsState.bccMyself} 
                   @change=${e=>this.handleUpdate(e,`bccMyself`)}>
            ${this.i18nStore?.t(`settings.identity.bccMyself`)}
          </label>
        </alps-setting-group>
        <alps-identities-settings></alps-identities-settings>
        ${this.settingsState.allowCustomFrom?n`
          <alps-setting-group description="${this.i18nStore?.t(`settings.identity.replyFromReceivedDesc`)}">
            <label class="checkbox-label">
              <input type="checkbox"
                     ?checked=${this.settingsState.replyFromReceived}
                     @change=${e=>this.handleUpdate(e,`replyFromReceived`)}>
              ${this.i18nStore?.t(`settings.identity.replyFromReceived`)}
            </label>
          </alps-setting-group>
        `:``}
    `}renderReading(){return n`
        <alps-setting-group label="${this.i18nStore?.t(`settings.reading.messagesPerPage`)}">
          <alps-select label="${this.i18nStore?.t(`settings.reading.messagesPerPage`)}" @change=${e=>this.handleUpdate(e,`messagesPerPage`)} .value=${this.settingsState.messagesPerPage.toString()}
            .options=${[{value:`25`,label:`25`},{value:`50`,label:`50`},{value:`100`,label:`100`}]}>
          </alps-select>
        </alps-setting-group>
        <alps-setting-group>
          <label class="checkbox-label">
            <input type="checkbox" 
                   ?checked=${this.settingsState.enableThreading&&this.settingsState.hasThreadCapability!==!1} 
                   ?disabled=${this.settingsState.hasThreadCapability===!1}
                   @change=${e=>this.handleUpdate(e,`enableThreading`)}>
            ${this.i18nStore?.t(`settings.reading.enableThreading`)}
            ${this.settingsState.hasThreadCapability===!1?n`
              <span class="note">
                (${this.i18nStore?.t(`settings.reading.threadingNotSupported`)})
              </span>
            `:``}
          </label>
        </alps-setting-group>
        <alps-setting-group label="${this.i18nStore?.t(`settings.reading.preferredView`)}" description="${this.i18nStore?.t(`settings.reading.preferredViewDesc`)}">
          <alps-select label="${this.i18nStore?.t(`settings.reading.preferredView`)}" @change=${e=>this.handleUpdate(e,`preferredView`)} .value=${this.settingsState.preferredView}
            .options=${[{value:`html`,label:this.i18nStore?.t(`settings.reading.html`)||`html`},{value:`text`,label:this.i18nStore?.t(`settings.reading.plainText`)||`text`}]}>
          </alps-select>
        </alps-setting-group>
        <alps-setting-group>
          <label class="checkbox-label">
            <input type="checkbox" 
                   ?checked=${this.settingsState.themeIframeContent} 
                   @change=${e=>this.handleUpdate(e,`themeIframeContent`)}>
            ${this.i18nStore?.t(`settings.reading.themeIframeContent`)}
          </label>
        </alps-setting-group>
        <alps-setting-group label="${this.i18nStore?.t(`settings.reading.showRemoteContent`)}">
          <alps-select label="${this.i18nStore?.t(`settings.reading.showRemoteContent`)}" @change=${e=>this.handleUpdate(e,`showRemoteContent`)} .value=${this.settingsState.showRemoteContent}
            .options=${[{value:`ask`,label:this.i18nStore?.t(`settings.reading.alwaysAsk`)||`ask`},{value:`trusted`,label:this.i18nStore?.t(`settings.reading.loadFromTrusted`)||`trusted`},{value:`always`,label:this.i18nStore?.t(`settings.reading.alwaysLoad`)||`always`}]}>
          </alps-select>
        </alps-setting-group>
        ${this.settingsState.showRemoteContent===`trusted`?n`<alps-trusted-senders-settings></alps-trusted-senders-settings>`:``}
        <alps-setting-group label="${this.i18nStore?.t(`settings.reading.markReadTimeout`)}">
          <alps-select label="${this.i18nStore?.t(`settings.reading.markReadTimeout`)}" @change=${e=>this.handleUpdate(e,`markReadTimeout`)} .value=${this.settingsState.markReadTimeout.toString()}
            .options=${[{value:`0`,label:this.i18nStore?.t(`settings.reading.markReadImmediately`)||`0`},{value:`1`,label:this.i18nStore?.t(`settings.reading.markRead1s`)||`1`},{value:`3`,label:this.i18nStore?.t(`settings.reading.markRead3s`)||`3`},{value:`5`,label:this.i18nStore?.t(`settings.reading.markRead5s`)||`5`},{value:`10`,label:this.i18nStore?.t(`settings.reading.markRead10s`)||`10`},{value:`-1`,label:this.i18nStore?.t(`settings.reading.markReadNever`)||`-1`}]}>
          </alps-select>
        </alps-setting-group>
        <alps-setting-group label="${this.i18nStore?.t(`settings.reading.afterRemove`)}" description="${this.i18nStore?.t(`settings.reading.afterRemoveDesc`)}">
          <alps-select label="${this.i18nStore?.t(`settings.reading.afterRemove`)}" @change=${e=>this.handleUpdate(e,`afterRemove`)} .value=${this.settingsState.afterRemove}
            .options=${[{value:`next`,label:this.i18nStore?.t(`settings.reading.afterRemoveNext`)||`next`},{value:`previous`,label:this.i18nStore?.t(`settings.reading.afterRemovePrevious`)||`previous`},{value:`list`,label:this.i18nStore?.t(`settings.reading.afterRemoveList`)||`list`}]}>
          </alps-select>
        </alps-setting-group>
        <alps-setting-group label="${this.i18nStore?.t(`settings.reading.composeFormat`)}">
          <alps-select label="${this.i18nStore?.t(`settings.reading.composeFormat`)}" @change=${e=>this.handleUpdate(e,`composeFormat`)} .value=${this.settingsState.composeFormat}
            .options=${[{value:`html`,label:this.i18nStore?.t(`settings.reading.richText`)||`html`},{value:`text`,label:this.i18nStore?.t(`settings.reading.plainText`)||`text`}]}>
          </alps-select>
        </alps-setting-group>
        <alps-setting-group description="${this.i18nStore?.t(`settings.reading.composeMaximizedDesc`)}">
          <label class="checkbox-label">
            <input type="checkbox"
                   ?checked=${this.settingsState.composeMaximized}
                   @change=${e=>this.handleUpdate(e,`composeMaximized`)}>
            ${this.i18nStore?.t(`settings.reading.composeMaximized`)}
          </label>
        </alps-setting-group>
        <alps-setting-group label="${this.i18nStore?.t(`settings.reading.messageSortCriteria`)}" description="${this.i18nStore?.t(`settings.reading.messageSortCriteriaDesc`)}">
          <alps-select label="${this.i18nStore?.t(`settings.reading.messageSortCriteria`)}" @change=${e=>this.handleUpdate(e,`messageSortCriteria`)} .value=${this.settingsState.messageSortCriteria}
            .options=${[{value:`date`,label:this.i18nStore?.t(`settings.reading.sortDate`)||`date`},{value:`uid`,label:this.i18nStore?.t(`settings.reading.sortUid`)||`uid`}]}>
          </alps-select>
        </alps-setting-group>
    `}renderAppearance(){return n`
        
        <alps-setting-group label="${this.i18nStore?.t(`settings.appearance.colorTheme`)}" description="${this.i18nStore?.t(`settings.appearance.colorThemeDesc`)}">
          <alps-select label="${this.i18nStore?.t(`settings.appearance.colorTheme`)}" @change=${e=>this.handleUpdate(e,`colorFamily`)} .value=${ae(this.settingsState.colorFamily)}
            .options=${[{value:`alps`,label:`Alps`},{value:`migadu`,label:`Migadu`},{value:`nord`,label:`Nord`},{value:`ocean`,label:`Ocean`},{value:`pixel`,label:`Pixel`}]}>
          </alps-select>
        </alps-setting-group>

        <alps-setting-group label="${this.i18nStore?.t(`settings.appearance.themeMode`)}" description="${this.i18nStore?.t(`settings.appearance.themeModeDesc`)}">
          <alps-select label="${this.i18nStore?.t(`settings.appearance.themeMode`)}" @change=${e=>this.handleUpdate(e,`themeMode`)} .value=${this.settingsState.themeMode}
            .options=${[{value:`light`,label:this.i18nStore?.t(`settings.appearance.light`)||`light`},{value:`dark`,label:this.i18nStore?.t(`settings.appearance.dark`)||`dark`},{value:`auto`,label:this.i18nStore?.t(`settings.appearance.systemAuto`)||`auto`}]}>
          </alps-select>
        </alps-setting-group>

        <alps-setting-group label="${this.i18nStore?.t(`settings.appearance.layoutMode`)}" description="${this.i18nStore?.t(`settings.appearance.layoutModeDesc`)}">
          <alps-select label="${this.i18nStore?.t(`settings.appearance.layoutMode`)}" @change=${e=>this.handleUpdate(e,`layoutMode`)} .value=${this.settingsState.layoutMode}
            .options=${[{value:`vertical`,label:this.i18nStore?.t(`settings.appearance.vertical`)||`vertical`},{value:`horizontal`,label:this.i18nStore?.t(`settings.appearance.horizontal`)||`horizontal`},{value:`full`,label:this.i18nStore?.t(`settings.appearance.fullScreen`)||`full`}]}>
          </alps-select>
        </alps-setting-group>

        <alps-setting-group label="${this.i18nStore?.t(`settings.appearance.listDensity`)}" description="${this.i18nStore?.t(`settings.appearance.listDensityDesc`)}">
          <alps-select label="${this.i18nStore?.t(`settings.appearance.listDensity`)}" @change=${e=>this.handleUpdate(e,`densityMode`)} .value=${this.settingsState.densityMode}
            .options=${[{value:`loose`,label:this.i18nStore?.t(`settings.appearance.loose`)||`loose`},{value:`normal`,label:this.i18nStore?.t(`settings.appearance.normal`)||`normal`},{value:`compact`,label:this.i18nStore?.t(`settings.appearance.compact`)||`compact`},{value:`ultra-compact`,label:this.i18nStore?.t(`settings.appearance.ultraCompact`)||`ultra-compact`}]}>
          </alps-select>
        </alps-setting-group>

        <alps-setting-group description="${this.i18nStore?.t(`settings.appearance.showSenderAvatarsDesc`)}">
          <label class="checkbox-label">
            <input type="checkbox"
                   ?checked=${this.settingsState.showSenderAvatars}
                   @change=${e=>this.handleUpdate(e,`showSenderAvatars`)}>
            ${this.i18nStore?.t(`settings.appearance.showSenderAvatars`)}
          </label>
        </alps-setting-group>

        <alps-setting-group description="${this.i18nStore?.t(`settings.appearance.showMessagePreviewsDesc`)}">
          <label class="checkbox-label">
            <input type="checkbox"
                   ?checked=${this.settingsState.showMessagePreviews}
                   @change=${e=>this.handleUpdate(e,`showMessagePreviews`)}>
            ${this.i18nStore?.t(`settings.appearance.showMessagePreviews`)}
          </label>
        </alps-setting-group>
    `}renderLocalization(){return n`
        <alps-setting-group label="${this.i18nStore?.t(`settings.localization.language`)}">
          <!-- Each language is named in its own words and marked with its own
               language, so a screen reader reads "Deutsch" in German rather
               than in the language of the page around it. Auto is a word of
               the page's own language, and is not marked. -->
          <alps-select label="${this.i18nStore?.t(`settings.localization.language`)}" @change=${e=>this.handleUpdate(e,`language`)} .value=${this.settingsState.language}
            .options=${[{value:`auto`,label:this.i18nStore?.t(`settings.localization.auto`)||`auto`},{value:`en`,lang:A(`en`),label:this.i18nStore?.t(`settings.localization.english`)||`en`},{value:`de`,lang:A(`de`),label:this.i18nStore?.t(`settings.localization.german`)||`de`},{value:`it`,lang:A(`it`),label:this.i18nStore?.t(`settings.localization.italian`)||`it`},{value:`es`,lang:A(`es`),label:this.i18nStore?.t(`settings.localization.spanish`)||`es`},{value:`rs`,lang:A(`rs`),label:this.i18nStore?.t(`settings.localization.serbian`)||`rs`},{value:`sr`,lang:A(`sr`),label:this.i18nStore?.t(`settings.localization.serbianLatin`)||`sr`},{value:`fr`,lang:A(`fr`),label:this.i18nStore?.t(`settings.localization.french`)||`fr`},{value:`pt`,lang:A(`pt`),label:this.i18nStore?.t(`settings.localization.portuguese`)||`pt`},{value:`pt-BR`,lang:A(`pt-BR`),label:this.i18nStore?.t(`settings.localization.portugueseBrazil`)||`pt-BR`},{value:`da`,lang:A(`da`),label:this.i18nStore?.t(`settings.localization.danish`)||`da`},{value:`nl`,lang:A(`nl`),label:this.i18nStore?.t(`settings.localization.dutch`)||`nl`},{value:`sv`,lang:A(`sv`),label:this.i18nStore?.t(`settings.localization.swedish`)||`sv`},{value:`ru`,lang:A(`ru`),label:this.i18nStore?.t(`settings.localization.russian`)||`ru`},{value:`tr`,lang:A(`tr`),label:this.i18nStore?.t(`settings.localization.turkish`)||`tr`},{value:`id`,lang:A(`id`),label:this.i18nStore?.t(`settings.localization.indonesian`)||`id`},{value:`hi`,lang:A(`hi`),label:this.i18nStore?.t(`settings.localization.hindi`)||`hi`},{value:`ja`,lang:A(`ja`),label:this.i18nStore?.t(`settings.localization.japanese`)||`ja`},{value:`ko`,lang:A(`ko`),label:this.i18nStore?.t(`settings.localization.korean`)||`ko`},{value:`zh-Hans`,lang:A(`zh-Hans`),label:this.i18nStore?.t(`settings.localization.chineseSimplified`)||`zh-Hans`},{value:`zh-Hant`,lang:A(`zh-Hant`),label:this.i18nStore?.t(`settings.localization.chineseTraditional`)||`zh-Hant`},{value:`ar`,lang:A(`ar`),label:this.i18nStore?.t(`settings.localization.arabic`)||`ar`}]}>
          </alps-select>
        </alps-setting-group>
        <alps-setting-group label="${this.i18nStore?.t(`settings.localization.timeFormat`)}">
          <alps-select label="${this.i18nStore?.t(`settings.localization.timeFormat`)}" @change=${e=>this.handleUpdate(e,`hourFormat`)} .value=${this.settingsState.hourFormat}
            .options=${[{value:`auto`,label:this.i18nStore?.t(`settings.localization.auto`)||`auto`},{value:`12`,label:this.i18nStore?.t(`settings.localization.format12h`)||`12`},{value:`24`,label:this.i18nStore?.t(`settings.localization.format24h`)||`24`}]}>
          </alps-select>
        </alps-setting-group>
        <alps-setting-group label="${this.i18nStore?.t(`settings.localization.dateFormat`)}">
          <alps-select label="${this.i18nStore?.t(`settings.localization.dateFormat`)}" @change=${e=>this.handleUpdate(e,`dateFormat`)} .value=${this.settingsState.dateFormat}
            .options=${[{value:`auto`,label:this.i18nStore?.t(`settings.localization.auto`)||`auto`},{value:`YYYY-MM-DD`,label:`YYYY-MM-DD`},{value:`MM/DD/YYYY`,label:`MM/DD/YYYY`},{value:`DD.MM.YYYY`,label:`DD.MM.YYYY`}]}>
          </alps-select>
        </alps-setting-group>
        <alps-setting-group label="${this.i18nStore?.t(`settings.localization.weekStart`)}">
          <alps-select label="${this.i18nStore?.t(`settings.localization.weekStart`)}" @change=${e=>this.handleUpdate(e,`weekStart`)} .value=${String(this.settingsState.weekStart??1)}
            .options=${[{value:`1`,label:this.i18nStore?.t(`settings.localization.monday`)||`Monday`},{value:`0`,label:this.i18nStore?.t(`settings.localization.sunday`)||`Sunday`}]}>
          </alps-select>
        </alps-setting-group>
    `}};M([d({context:_e})],id.prototype,`settingsStore`,void 0),M([d({context:O})],id.prototype,`i18nStore`,void 0),M([c({type:String})],id.prototype,`category`,void 0),M([h()],id.prototype,`settingsState`,void 0),M([h()],id.prototype,`isMobile`,void 0),M([h()],id.prototype,`pendingLeave`,void 0),id=M([l(`settings-window`)],id);var ad=class extends y{constructor(...e){super(...e),this.calendar=!1,this.changed=()=>this.requestUpdate(),this.close=()=>this.renderRoot.querySelector(`ui-modal`)?.close()}connectedCallback(){super.connectedCallback(),this.settingsStore?.addEventListener(`change`,this.changed),this.i18nStore?.addEventListener(`change`,this.changed)}disconnectedCallback(){super.disconnectedCallback(),this.settingsStore?.removeEventListener(`change`,this.changed),this.i18nStore?.removeEventListener(`change`,this.changed)}static{this.styles=[k,ns,r`
    ui-modal::part(card) {
      box-sizing: border-box;
      max-inline-size: calc(100vw - 32px);
      max-block-size: calc(100dvh - 32px);
      overflow: auto;
      overscroll-behavior: contain;
    }
    p { margin-block: 0 16px; }
    h4 { font-size: inherit; margin-block: 20px 8px; color: var(--text-primary); }
    dl { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 10px 20px; margin: 0; }
    dt { text-align: end; }
    dd { margin: 0; overflow-wrap: anywhere; }
    kbd { font: inherit; font-size: 12px; border: 1px solid var(--border-color); border-radius: var(--radius-sm, 4px); padding: 2px 6px; white-space: nowrap; }
    label { display: flex; align-items: center; gap: 8px; min-block-size: 32px; color: var(--text-primary); cursor: pointer; }
    input { accent-color: var(--accent-color); }
    .hint { color: var(--text-muted); font-size: 12px; margin-block: 4px 16px; }
  `]}render(){let e=e=>this.i18nStore?.t(e),t=e(`shortcuts.deleteKey`),r=this.i18nStore?.getDirection()===`rtl`;return n`
      <ui-modal heading=${e(`shortcuts.title`)} .dismissible=${!0} width="560px" @cancel=${this.close}>
        <label for="enabled"><input id="enabled" type="checkbox" autofocus
          aria-describedby="enabled-hint"
          .checked=${this.settingsStore?.getState().keyboardShortcuts!==!1}
          @change=${e=>{this.settingsStore.updateSettings({keyboardShortcuts:e.target.checked})}}
        >${e(`shortcuts.enabled`)}</label>
        <p id="enabled-hint" class="hint">${this.calendar?e(`calendar.shortcutHint`):this.i18nStore?.t(`shortcuts.enabledHint`,{deleteKey:t})}</p>
        <dl><dt><kbd>?</kbd></dt><dd>${e(`shortcuts.title`)}</dd></dl>
        ${this.calendar?n`
          <h4>${e(`calendar.title`)}</h4>
          <dl>
            ${uu.map(([t,r])=>n`
              <dt><kbd>${t}</kbd></dt><dd>${e(`calendar.${r}`)}</dd>
            `)}
            <dt><kbd>t</kbd></dt><dd>${e(`calendar.today`)}</dd>
            <dt><kbd>c</kbd></dt><dd>${e(`calendar.addEvent`)}</dd>
            <dt><kbd>/</kbd></dt><dd>${e(`calendar.focusSearch`)}</dd>
            <dt><kbd>${r?`→`:`←`}</kbd></dt><dd>${e(`general.previous`)}</dd>
            <dt><kbd>${r?`←`:`→`}</kbd></dt><dd>${e(`general.next`)}</dd>
            <dt><kbd>${e(`shortcuts.escape`)}</kbd></dt><dd>${e(`shortcuts.dismiss`)}</dd>
          </dl>
        `:n`
          <h4>${e(`shortcuts.mail`)}</h4>
          <p>${this.i18nStore?.t(`shortcuts.context`,{deleteKey:t})}</p>
          <dl>
            <dt><kbd>q</kbd></dt><dd>${e(`messageReader.markRead`)}</dd>
            <dt><kbd>u</kbd></dt><dd>${e(`messageReader.markUnread`)}</dd>
            <dt><kbd>i</kbd></dt><dd>${e(`messageReader.star`)}</dd>
            <dt><kbd>z</kbd></dt><dd>${e(`messageReader.archive`)}</dd>
            <dt><kbd>${t}</kbd></dt><dd>${e(`messageReader.delete`)}</dd>
            <dt><kbd>r</kbd></dt><dd>${e(`messageReader.reply`)}</dd>
            <dt><kbd>a</kbd></dt><dd>${e(`messageReader.replyAll`)}</dd>
            <dt><kbd>f</kbd></dt><dd>${e(`messageReader.forward`)}</dd>
            <dt><kbd>c</kbd> <kbd>w</kbd></dt><dd>${e(`folderList.compose`)}</dd>
            <dt><kbd>/</kbd></dt><dd>${e(`search.placeholder`)}</dd>
          </dl>
          <h4>${e(`shortcuts.navigation`)}</h4>
          <dl>
            <dt><kbd>↓</kbd> <kbd>↑</kbd></dt><dd>${e(`shortcuts.move`)}</dd>
            <dt><kbd>${e(`shortcuts.enter`)}</kbd></dt><dd>${e(`shortcuts.open`)}</dd>
            <dt><kbd>${e(`shortcuts.space`)}</kbd></dt><dd>${e(`shortcuts.select`)}</dd>
            <dt><kbd>${e(`shortcuts.escape`)}</kbd></dt><dd>${e(`shortcuts.dismiss`)}</dd>
          </dl>
        `}
        <alps-button slot="actions" variant="normal" @click=${this.close}>${e(`general.close`)}</alps-button>
      </ui-modal>
    `}};M([c({type:Boolean})],ad.prototype,`calendar`,void 0),M([d({context:O})],ad.prototype,`i18nStore`,void 0),M([d({context:_e})],ad.prototype,`settingsStore`,void 0),ad=M([l(`keyboard-shortcuts-dialog`)],ad);var $=class extends y{constructor(...e){super(...e),this.attachments=[],this.mailbox=``,this.messageUid=``,this.activeIndex=0,this.zoom=1,this.rotation=0,this.loadedText=null,this.textLoading=!1,this.textError=null,this.copied=!1,this.pdfUrl=null,this.pdfLoading=!1,this.pdfError=null,this.loadToken=0,this.previouslyFocused=null,this.handleKeyDown=e=>{if(e.key===`Escape`)e.preventDefault(),e.stopPropagation(),this.close();else if(e.key===`ArrowLeft`||e.key===`ArrowRight`){e.preventDefault(),e.stopPropagation();let t=getComputedStyle(this).direction===`rtl`;e.key===(t?`ArrowRight`:`ArrowLeft`)?this.prev():this.next()}else(e.key===`ArrowUp`||e.key===`ArrowDown`)&&e.stopPropagation()}}connectedCallback(){super.connectedCallback(),this.previouslyFocused=rn(),window.addEventListener(`keydown`,this.handleKeyDown,!0)}firstUpdated(){let e=this.shadowRoot?.querySelector(`dialog.backdrop`);e&&!e.open&&(e.showModal(),ln(e)),this.shadowRoot?.querySelector(`.close-btn`)?.focus()}disconnectedCallback(){super.disconnectedCallback(),cn(this.shadowRoot?.querySelector(`dialog`)),window.removeEventListener(`keydown`,this.handleKeyDown,!0),this.replacePdfUrl(null);let e=this.previouslyFocused;this.previouslyFocused=null,e?.isConnected&&e.focus?.()}updated(e){(e.has(`activeIndex`)||e.has(`attachments`))&&(this.zoom=1,this.rotation=0,this.copied=!1,this.loadContent())}get current(){if(!this.attachments||this.attachments.length===0)return null;let e=Math.max(0,Math.min(this.activeIndex,this.attachments.length-1));return this.attachments[e]}nameOf(e){return e?.Filename||e?.filename||e?.name||this.i18nStore?.t(`messageReader.unknownAttachment`)||``}sizeOf(e){return e?.Size||e?.size||0}infoOf(e){return uc(e?.MIMEType||e?.contentType,this.nameOf(e))}urlOf(e){return Ar(this.mailbox,this.messageUid,e)}replacePdfUrl(e){this.pdfUrl&&URL.revokeObjectURL(this.pdfUrl),this.pdfUrl=e}async loadContent(){let e=this.current;if(!e)return;let t=++this.loadToken;this.replacePdfUrl(null),this.pdfLoading=!1,this.pdfError=null,this.textLoading=!1,this.textError=null,this.loadedText=null;let n=this.infoOf(e),r=this.urlOf(e);if(r){if(n.previewKind===`text`){if(this.sizeOf(e)>2097152)return;this.textLoading=!0;try{let e=await P(`${r}&text=1`);if(!e.ok)throw Error(String(e.status));let n=await e.text();if(t!==this.loadToken)return;this.loadedText=n}catch(e){if(t!==this.loadToken)return;this.textError=e?.message||`error`}finally{t===this.loadToken&&(this.textLoading=!1)}}else if(n.previewKind===`pdf`){this.pdfLoading=!0;try{let e=await P(r);if(!e.ok)throw Error(String(e.status));let n=await e.blob();if(n.type!==`application/pdf`&&(n=new Blob([n],{type:`application/pdf`})),t!==this.loadToken)return;this.replacePdfUrl(URL.createObjectURL(n))}catch(e){if(t!==this.loadToken)return;this.pdfError=e?.message||`error`}finally{t===this.loadToken&&(this.pdfLoading=!1)}}}}close(){cn(this.shadowRoot?.querySelector(`dialog`)),this.dispatchEvent(new CustomEvent(`close`,{bubbles:!0,composed:!0}))}prev(){this.attachments.length<=1||(this.activeIndex=(this.activeIndex-1+this.attachments.length)%this.attachments.length)}next(){this.attachments.length<=1||(this.activeIndex=(this.activeIndex+1)%this.attachments.length)}zoomIn(){this.zoom=Math.min(4,Math.round((this.zoom+.25)*100)/100)}zoomOut(){this.zoom=Math.max(.25,Math.round((this.zoom-.25)*100)/100)}resetZoom(){this.zoom=1,this.rotation=0}rotate(){this.rotation=(this.rotation+90)%360}async copyContent(){if(this.loadedText)try{await navigator.clipboard.writeText(this.loadedText),this.copied=!0,setTimeout(()=>{this.copied=!1},2e3)}catch{}}download(){let e=this.current,t=this.urlOf(e);if(!t)return;let n=document.createElement(`a`);n.href=t,n.download=this.nameOf(e)||`download`,document.body.appendChild(n),n.click(),document.body.removeChild(n)}openPdfInNewTab(){this.pdfUrl&&window.open(this.pdfUrl,`_blank`,`noopener,noreferrer`)}static{this.styles=[k,r`
    :host {
      display: block;
      position: fixed;
      inset: 0;
      z-index: 30000;
      user-select: none;
    }
    /* The dialog is the whole window, and paints the overlay itself. */
    .backdrop {
      position: fixed;
      inset: 0;
      width: 100%;
      height: 100%;
      max-width: none;
      max-height: none;
      margin: 0;
      padding: 0;
      border: none;
      color: inherit;
      background: var(--modal-backdrop, rgba(255, 255, 255, 0.85));
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    .backdrop::backdrop {
      background: transparent;
    }
    .preview-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 12px 20px;
      background: var(--bg-primary);
      border-bottom: 1px solid var(--border-color);
      color: var(--text-primary);
      flex-shrink: 0;
      gap: 16px;
    }
    .meta-info {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
      flex: 1;
    }
    .type-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 32px;
      height: 32px;
      border-radius: var(--radius-md, 6px);
      background: var(--bg-secondary);
      color: var(--text-muted);
      flex-shrink: 0;
    }
    .icon {
      width: 18px;
      height: 18px;
      fill: currentColor;
    }
    .file-details {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
    .file-title {
      font-size: 14px;
      font-weight: 600;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .file-sub {
      font-size: 12px;
      color: var(--text-muted);
      display: flex;
      gap: 8px;
    }
    .actions-bar {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-shrink: 0;
    }
    .action-btn, .close-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      height: 32px;
      min-width: 32px;
      padding: 0 10px;
      border-radius: var(--radius-md, 6px);
      background: var(--bg-primary);
      border: 1px solid var(--border-color);
      color: var(--text-primary);
      font-size: 12px;
      cursor: pointer;
      box-sizing: border-box;
    }
    .action-btn.icon-only, .close-btn {
      padding: 0;
      width: 32px;
    }
    .action-btn:hover, .close-btn:hover {
      background: var(--hover-color, var(--bg-secondary));
    }
    .action-btn .icon {
      width: 16px;
      height: 16px;
    }
    .preview-body {
      position: relative;
      flex: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      padding: 24px;
      box-sizing: border-box;
    }
    .image-viewport {
      width: 100%;
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
    }
    .preview-image {
      max-width: 100%;
      max-height: 100%;
      object-fit: contain;
      transform: scale(var(--zoom, 1)) rotate(var(--rotation, 0deg));
      transition: transform 0.2s ease;
      border-radius: var(--radius-sm, 4px);
    }
    .pdf-container, .text-container {
      width: 100%;
      height: 100%;
      background: var(--bg-primary);
      border: 1px solid var(--border-color);
      border-radius: var(--radius-lg, 8px);
    }
    .pdf-container {
      max-width: 1000px;
      overflow: hidden;
    }
    .pdf-frame {
      width: 100%;
      height: 100%;
      border: none;
    }
    .text-container {
      max-width: 900px;
      overflow: auto;
      padding: 16px;
      box-sizing: border-box;
      font-family: var(--font-mono);
      font-size: 13px;
      line-height: 1.6;
      color: var(--text-primary);
      user-select: text;
    }
    .code-line {
      display: flex;
      gap: 16px;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .line-num {
      color: var(--text-muted);
      width: 36px;
      text-align: end;
      flex-shrink: 0;
      user-select: none;
    }
    .line-text {
      flex: 1;
    }
    .audio-card, .fallback-card {
      background: var(--bg-primary);
      border: 1px solid var(--border-color);
      padding: 32px 40px;
      border-radius: var(--radius-xl, 12px);
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 16px;
      text-align: center;
      color: var(--text-primary);
      max-width: 480px;
      width: 100%;
      box-sizing: border-box;
    }
    .card-icon {
      width: 64px;
      height: 64px;
      border-radius: var(--radius-xl, 12px);
      display: flex;
      align-items: center;
      justify-content: center;
      background: var(--bg-secondary);
      color: var(--text-muted);
    }
    .card-icon .icon {
      width: 32px;
      height: 32px;
    }

    /* A file type's own colour, on a tint of it. */
    .tinted {
      color: var(--type-color);
      background: color-mix(in srgb, var(--type-color) 12%, transparent);
    }
    .card-title {
      font-size: 16px;
      font-weight: 600;
      word-break: break-word;
    }
    .card-desc {
      font-size: 13px;
      color: var(--text-muted);
    }
    audio {
      width: 100%;
    }
    .video-container {
      max-width: 1000px;
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: var(--radius-lg, 8px);
      overflow: hidden;
      background: rgba(0, 0, 0, 0.9);
    }
    video {
      max-width: 100%;
      max-height: 80vh;
    }
    .nav-arrow {
      position: absolute;
      top: 50%;
      transform: translateY(-50%);
      width: 44px;
      height: 44px;
      border-radius: var(--round-radius, 50%);
      background: var(--bg-primary);
      border: 1px solid var(--border-color);
      color: var(--text-primary);
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      z-index: 2;
    }
    .nav-arrow.prev { inset-inline-start: 24px; }
    .nav-arrow.next { inset-inline-end: 24px; }
    .loading-state, .error-state {
      color: var(--text-muted);
      font-size: 14px;
    }
    .error-state {
      color: var(--error);
    }
  `]}render(){let e=this.current;if(!e)return n``;let t=e=>this.i18nStore?.t(e)??e,r=this.nameOf(e),i=this.sizeOf(e),a=this.infoOf(e),s=this.urlOf(e),c=this.attachments.length,l=e=>{e.target===e.currentTarget&&this.close()};return n`
      <dialog class="backdrop" aria-labelledby="preview-title" @click=${l} @close=${()=>this.close()}>
        <div class="preview-header">
          <div class="meta-info">
            <div
              class="type-badge ${a.themeClass} ${a.color?`tinted`:``}"
              style=${a.color?`--type-color: ${a.color}`:o}
            >${N(a.icon)}</div>
            <div class="file-details">
              <span class="file-title" id="preview-title" title="${r}"><bdi>${r}</bdi></span>
              <span class="file-sub">
                <span><bdi>${Qe(i,this.i18nStore)}</bdi></span>
                ${c>1?n`<span>•</span><span>${this.activeIndex+1} / ${c}</span>`:``}
              </span>
            </div>
          </div>
          <div class="actions-bar">
            ${a.isImage?n`
              <button class="action-btn icon-only zoom-out" @click=${this.zoomOut} title="${t(`attachment.zoomOut`)}">${N(`magnifyingGlassMinus`)}</button>
              <button class="action-btn icon-only fit" @click=${this.resetZoom} title="${t(`attachment.fitToScreen`)}">${N(`arrowsInSimple`)}</button>
              <button class="action-btn icon-only zoom-in" @click=${this.zoomIn} title="${t(`attachment.zoomIn`)}">${N(`magnifyingGlassPlus`)}</button>
              <button class="action-btn icon-only rotate" @click=${this.rotate} title="${t(`attachment.rotate`)}">${N(`arrowCounterClockwise`)}</button>
            `:``}
            ${a.previewKind===`text`&&this.loadedText?n`
              <button class="action-btn copy" @click=${this.copyContent} title="${t(`attachment.copyContent`)}">
                ${N(`copy`)}
                <span>${this.copied?t(`attachment.copied`):t(`attachment.copyContent`)}</span>
              </button>
            `:``}
            ${a.isPdf&&this.pdfUrl?n`
              <button class="action-btn icon-only new-tab" @click=${this.openPdfInNewTab} title="${t(`attachment.openInNewTab`)}">${N(`arrowsOutSimple`)}</button>
            `:``}
            ${s?n`
              <button class="action-btn icon-only download" @click=${this.download} title="${t(`attachment.download`)}">${N(`downloadSimple`)}</button>
            `:``}
            <button class="close-btn" @click=${this.close} title="${t(`attachment.close`)}">${N(`x`)}</button>
          </div>
        </div>

        <div class="preview-body" @click=${l}>
          ${c>1?n`
            <button class="nav-arrow prev" @click=${this.prev} title="${t(`attachment.previous`)}">${N(`caretLeft`)}</button>
            <button class="nav-arrow next" @click=${this.next} title="${t(`attachment.next`)}">${N(`caretRight`)}</button>
          `:``}
          ${this.renderContent(a,s,r,i)}
        </div>
        <!-- The shell's toasts, while this is open. A modal dialog is drawn
             above everything else in the page and makes the rest inert, so a
             toast left in the shell was hidden behind it and its Undo could
             not be pressed. -->

      </dialog>
    `}renderContent(e,t,r,i){let a=e=>this.i18nStore?.t(e)??e;if(!t)return this.renderFallback(e,t,r,i);if(e.isImage)return n`
        <div class="image-viewport" @click=${e=>{e.target===e.currentTarget&&this.close()}}>
          <img
            src="${t}"
            alt="${r}"
            class="preview-image"
            style="--zoom: ${this.zoom}; --rotation: ${this.rotation}deg"
            @dblclick=${()=>{this.zoom=this.zoom===1?2:1}}
          />
        </div>
      `;if(e.isPdf)return this.pdfLoading?n`<alps-loader class="loading-state" .text=${a(`attachment.loadingPreview`)}></alps-loader>`:this.pdfError?n`<div class="error-state">${a(`attachment.errorLoading`)}</div>`:this.pdfUrl?n`
        <div class="pdf-container">
          <iframe src="${this.pdfUrl}#toolbar=1" class="pdf-frame" title="${r}"></iframe>
        </div>
      `:this.renderFallback(e,t,r,i);if(e.previewKind===`text`){if(i>2097152)return this.renderFallback(e,t,r,i);if(this.textLoading)return n`<alps-loader class="loading-state" .text=${a(`attachment.loadingPreview`)}></alps-loader>`;if(this.textError)return n`<div class="error-state">${a(`attachment.errorLoading`)}</div>`;if(this.loadedText===null)return n``;let o=this.loadedText.split(`
`);return n`
        <div class="text-container">
          ${o.map((e,t)=>n`
            <div class="code-line"><span class="line-num">${t+1}</span><span class="line-text">${e||` `}</span></div>
          `)}
        </div>
      `}return e.isAudio?n`
        <div class="audio-card">
          <div class="card-icon ${e.color?`tinted`:``}" style=${e.color?`--type-color: ${e.color}`:o}>
            ${N(`fileAudio`)}
          </div>
          <div class="card-title"><bdi>${r}</bdi></div>
          <audio controls src="${t}"></audio>
        </div>
      `:e.isVideo?n`
        <div class="video-container">
          <video controls playsinline src="${t}"></video>
        </div>
      `:this.renderFallback(e,t,r,i)}renderFallback(e,t,r,i){let a=e=>this.i18nStore?.t(e)??e;return n`
      <div class="fallback-card">
        <div class="card-icon">${N(e.icon)}</div>
        <div class="card-title"><bdi>${r}</bdi></div>
        <div class="card-desc">${a(`attachment.cannotPreview`)} (<bdi>${Qe(i,this.i18nStore)}</bdi>)</div>
        ${t?n`
          <button class="action-btn download" @click=${this.download}>
            ${N(`downloadSimple`)}
            <span>${a(`attachment.download`)}</span>
          </button>
        `:``}
      </div>
    `}};M([d({context:O,subscribe:!0})],$.prototype,`i18nStore`,void 0),M([c({type:Array})],$.prototype,`attachments`,void 0),M([c({type:String})],$.prototype,`mailbox`,void 0),M([c({type:String})],$.prototype,`messageUid`,void 0),M([c({type:Number})],$.prototype,`activeIndex`,void 0),M([h()],$.prototype,`zoom`,void 0),M([h()],$.prototype,`rotation`,void 0),M([h()],$.prototype,`loadedText`,void 0),M([h()],$.prototype,`textLoading`,void 0),M([h()],$.prototype,`textError`,void 0),M([h()],$.prototype,`copied`,void 0),M([h()],$.prototype,`pdfUrl`,void 0),M([h()],$.prototype,`pdfLoading`,void 0),M([h()],$.prototype,`pdfError`,void 0),$=M([l(`alps-attachment-preview`)],$);var od=`alps-page-ready`,sd=`alps-page-shown`,cd=`data-arriving`;function ld(e){return e instanceof HTMLElement&&typeof e.pageReady==`boolean`}function ud(e){e.updateComplete.then(()=>e.dispatchEvent(new Event(od)))}function dd(e){return e.hasAttribute(`data-arriving`)?new Promise(t=>e.addEventListener(sd,()=>t(),{once:!0})):Promise.resolve()}var fd=3e3,pd=15e3,md=3e3,hd=1500,gd=300,_d=1e3,vd=new Set([`/login`,`/login/webauthn`,`/login/totp`,`/settings`,`/settings/*`,`/original`,`/print`]);function yd(e){return(e.replace(/^#/,``)||`/`).split(`?`)[0]}var bd=[2e3,5e3,15e3,3e4],xd=[`caldav`,`carddav`],Sd=e=>`alps_dav_active:${e}`;function Cd(e){if(!e)return null;try{let t=JSON.parse(localStorage.getItem(Sd(e))??`null`);return Array.isArray(t)?t.filter(e=>xd.includes(e)):null}catch{return null}}function wd(e,t){if(e)try{localStorage.setItem(Sd(e),JSON.stringify(t.filter(e=>xd.includes(e))))}catch{}}var Td=class extends y{static{this.styles=r`
    /* The offline modal's glyph. It was a hand-written <use> pointing at the
       sprite with its OWN cache-busting query — ?v=7, where renderIcon uses
       ?v=11 — so the browser treated it as a second 64 KB resource that nothing
       else in the app ever requests. Which made the one icon shown BECAUSE the
       network is down the one icon guaranteed not to be in cache: a fresh
       fetch, while offline, that cannot succeed. */
    .offline {
      text-align: center;
      padding: 16px 0;
    }
    .offline-title {
      font-weight: 500;
      font-size: 16px;
      margin-bottom: 8px;
      color: var(--text-primary, #111827);
    }
    .offline-detail {
      color: var(--text-secondary, #4b5563);
      font-size: 14px;
    }
    .offline-icon {
      color: var(--text-muted, #9ca3af);
      margin-bottom: 16px;
    }
    .offline-icon .icon {
      width: 48px;
      height: 48px;
      fill: currentColor;
    }

    :host {
      display: block;
      height: 100vh;
      height: 100dvh;
      width: 100vw;
    }

    /* The routed page's wrapper: no box of its own, so every page lays out
       exactly as it did as the host's child. Beneath the Settings window it
       takes one, to be a stacking context at 0: everything the page stacks,
       its header at 20000 included, then sits under the window (900) and the
       composers above that. Only then, because outside Settings a docked
       composer must stay under the page's own header. */
    .route-view {
      display: contents;
    }
    .route-view.behind-window {
      display: block;
      position: relative;
      z-index: 0;
      height: 100%;
    }
    /* A page drawn while it reads what it shows, hidden behind the page on
       screen (see place(); the attribute is ARRIVING_ATTRIBUTE). It covers
       the window, as it will when shown, so what it measures as it draws
       holds then: the time grid scrolls to the current hour, which a page
       with no box could not. */
    .route-view > [data-arriving] {
      position: fixed;
      inset: 0;
      visibility: hidden;
    }


  `}constructor(){super(),this.composeStore=new aa,this.settingsStore=new Ce,this.i18nStore=new $e,this.linkedAccountsStore=Rl,this.activeComposers=[],this.composerReady=!1,this.toasts=[],this.toastCallbacks=new Map,this.attachmentPreview=null,this.toastIdCounter=0,this.shortcutsOpen=!1,this.isOffline=!navigator.onLine,this.offlineCountdown=0,this.offlineInterval=null,this._handleOpenAttachmentPreview=e=>{let{attachments:t,mailbox:n,messageUid:r,index:i}=e.detail??{};Array.isArray(t)&&t.length!==0&&(this.attachmentPreview={attachments:t,mailbox:n,messageUid:r,index:i??0})},this._handlePluginsUpdated=()=>{let e=this.getRoutes();for(let t of[...this.pluginPages.keys()])t in e||this.pluginPages.delete(t);this.router.setRoutes(e),this.requestUpdate(),this.schedulePluginPagePrefetch()},this._handleUserLoggedIn=()=>{this.waitForDomain(),this._fetchSessionData()},this._handleDAVConnectionsUpdated=e=>{let{service:t,configured:n}=e.detail??{};if(t===`caldav`||t===`carddav`){if(e.detail?.unchanged!==!0)for(let e of x.routes)e.pluginId===t&&this.pluginPages.delete(e.path);t===`caldav`&&e.detail?.unchanged!==!0&&(this.mailboxPage=null),typeof n==`boolean`&&x.setDAVConnectionConfigured(t,n),this.requestUpdate(),this._fetchSessionData()}},this.sessionDataGeneration=0,this._handleGlobalDragOver=e=>{e.preventDefault()},this._handleGlobalDrop=e=>{e.preventDefault(),window.dispatchEvent(new CustomEvent(`alps-composer-drop`))},this._handleAuthError=()=>{Mc()||(sessionStorage.clear(),we(),window.dispatchEvent(new CustomEvent(`session-cleared`,{detail:{reason:`expired`}})),Uo(`sessionExpired`),window.location.hash=`#/login`)},this._verifyConnectivity=async()=>{if(!navigator.onLine)return!1;try{let e=await fetch(`/site.webmanifest`,{method:`HEAD`,cache:`no-store`});return e.status!==502&&e.status!==503&&e.status!==504}catch{return!1}},this._handleOnlineEvent=async()=>{await this._verifyConnectivity()?this._handleConnectivityRestored():this._handleOfflineEvent()},this._verifyingNetworkError=!1,this._handleNetworkError=async()=>{if(!(this.isOffline||this._verifyingNetworkError)){this._verifyingNetworkError=!0;try{await this._verifyConnectivity()||this._handleOfflineEvent()}finally{this._verifyingNetworkError=!1}}},this._handleOfflineEvent=()=>{this.clearPluginPagePrefetch(),this.isConnected&&this.offlineInterval===null&&(this.isOffline=!0,this.offlineCountdown=10,this._startOfflineCountdown())},this._isPinging=!1,this._handleShowToast=e=>{let t=++this.toastIdCounter,n={id:t,message:e.detail.message??(e.detail.i18nKey?this.i18nStore?.t(e.detail.i18nKey):void 0)??``,type:e.detail.type,actionLabel:e.detail.actionLabel||``,actionFn:e.detail.actionFn,dismissFn:e.detail.dismissFn,timeout:e.detail.duration??fd,show:!1};n.timeout>0&&(n.expiresAt=Date.now()+n.timeout),this.toasts=[...this.toasts,n];let r=requestAnimationFrame(()=>{this.toastCallbacks.delete(t),this.toasts=this.toasts.map(e=>e.id===t?{...e,show:!0}:e)});this.toastCallbacks.set(t,()=>cancelAnimationFrame(r))},this._handleBeforeUnload=e=>{if(this.activeComposers.some(e=>e.isSending))return e.preventDefault(),`You have a message currently sending. Are you sure you want to leave?`},this._handleUpdateAvailable=()=>{this._handleShowToast(new CustomEvent(`show-toast`,{detail:{i18nKey:`update.available`,actionLabel:this.i18nStore?.t(`update.reload`),actionFn:()=>{if(!this.composeStore.persistNow())return this._handleShowToast(new CustomEvent(`show-toast`,{detail:{i18nKey:`composer.draftSaveFailedKeepOpen`,type:`error`,duration:6e3}})),!1;ft()},duration:pd}}))},this._handlePluginLoadFailed=()=>{this._handleShowToast(new CustomEvent(`show-toast`,{detail:{i18nKey:`general.pageLoadFailed`,type:`error`,actionLabel:this.i18nStore.t(`general.backToMail`),actionFn:()=>{window.location.hash=`#/mailbox/INBOX`},duration:0}}))},this.composerModule=null,this.composerFailed=!1,this.composerFailureToast=null,this._handleComposeChange=()=>{let e=this.composeStore.getState().activeComposers;e.length>0?this.ensureComposerLoaded().catch(()=>{this.isConnected&&this._composerUnavailable()}):ht(),this._hasStructuralComposeChange(this.activeComposers,e)&&(this.activeComposers=e)},this.composerLimitToast=null,this._handleComposerLimit=()=>{this.toasts.some(e=>e.id===this.composerLimitToast)||(this._handleShowToast(new CustomEvent(`show-toast`,{detail:{i18nKey:`composer.windowLimit`,type:`warning`,duration:4e3}})),this.composerLimitToast=this.toastIdCounter)},this._handleSettingsChange=()=>{let e=this.settingsStore.getState();Rc.setLogoutTime(e.autoLogout??0),this.i18nStore.setLanguage(e.language??`auto`)},this.mailboxPage=null,this.pluginPages=new Map,this._handleSessionCleared=()=>{this.pendingDomain=void 0,this.shortcutsOpen=!1,this.sessionDataGeneration++,clearTimeout(this.sessionDataRetry),this.clearPluginPagePrefetch(),this.mailboxPage=null,this.pluginPages.clear(),x.setRememberedActive(null),x.setEnabledPlugins(null)},this.routeSlots=[o,o],this.shownSlot=0,this.arrival=null,this.pageHold=null,this.leaveAttempt=0,this.loadFailurePath=null,this.router=new Bo(this.getRoutes(),()=>x.activeKnown?n`<div>404 — ${this.i18nStore.t(`general.notFound`)}</div>`:o,e=>{if(e&&this.holdPageChange(e))return;this.leaveAttempt++;let t=this.router.currentPath;t!==this.loadFailurePath&&(this.loadFailurePath=t,b()),this.endPageHold(),this.endBootOnNavigation(e),this.trackSettingsEntry(e),e&&ht(),this.requestUpdate()}),this.lastHash=null,this.lastPageEntryId=null,this.lastSettingsEntry=null,this._handleBackgroundChanged=()=>{this.lastSettingsEntry=Nl(),this.requestUpdate()},this._handleSettingsCategory=e=>{history.replaceState(history.state,``,El(e.detail.category)),this.lastHash=window.location.hash,this.requestUpdate()},this._closeSettings=()=>{let e=Nl();e?.background&&e.depth>0&&e.origin!==null?history.go(-e.depth):window.location.replace(e?.background??`#/`)},this.openShortcuts=()=>{this.shortcutsOpen=!0},this.handleShortcutHelp=e=>{e.key!==`?`||this.shortcutsOpen||this.isOffline||this.attachmentPreview||this.settingsStore.getState().keyboardShortcuts!==!1&&du(e)&&(yd(window.location.hash).startsWith(`/login`)||Y(window.location.hash)||(e.preventDefault(),this.openShortcuts()))},new zo(this,()=>this.renderToasts()),this.addController(this.router)}connectedCallback(){super.connectedCallback(),this.toasts.some(e=>!e.show)&&(this.toasts=this.toasts.filter(e=>e.show));let e=document.cookie.split(`;`).some(e=>e.trim().startsWith(`alps_logged_in=1`))||document.cookie.split(`;`).some(e=>e.trim().startsWith(`alps_has_login_token=1`));!e&&!window.location.hash.startsWith(`#/login`)&&(window.location.hash=`#/login`),this.settingsStore.setI18n(this.i18nStore),this.composeStore.addEventListener(`change`,this._handleComposeChange),this.composeStore.addEventListener(`composer-limit`,this._handleComposerLimit),this.settingsStore.addEventListener(`change`,this._handleSettingsChange),this._handleComposeChange();let t=this.settingsStore.getState().autoLogout??0;Rc.setLogoutTime(t),Rc.onBeforeLogout=()=>this.composeStore.saveAllDirtyDrafts(),this.i18nStore.setLanguage(this.settingsStore.getState().language??`auto`),document.addEventListener(`keydown`,this.handleShortcutHelp),this.addEventListener(`open-shortcuts`,this.openShortcuts),window.addEventListener(`auth-error`,this._handleAuthError),window.addEventListener(`session-cleared`,this._handleSessionCleared),window.addEventListener(`user-logged-in`,this._handleUserLoggedIn),window.addEventListener(Al,this._handleBackgroundChanged),window.addEventListener(`show-toast`,this._handleShowToast),window.addEventListener(`beforeunload`,this._handleBeforeUnload),window.addEventListener(`online`,this._handleOnlineEvent),window.addEventListener(`offline`,this._handleOfflineEvent),window.addEventListener(`network-error`,this._handleNetworkError),window.addEventListener(`dragover`,this._handleGlobalDragOver),window.addEventListener(`drop`,this._handleGlobalDrop),window.addEventListener(`plugins-updated`,this._handlePluginsUpdated),window.addEventListener(`dav-connections-updated`,this._handleDAVConnectionsUpdated),this._handlePluginsUpdated(),window.addEventListener(S,this._handlePluginLoadFailed),window.addEventListener(`open-attachment-preview`,this._handleOpenAttachmentPreview),window.addEventListener(xt,this._handleUpdateAvailable),yt(()=>this.composeStore.getState().activeComposers.length>0||this.settingsUnsaved()||Yl()),(this.isOffline||!navigator.onLine)&&this._handleOfflineEvent(),e&&(this.waitForDomain(),this._fetchSessionData())}settingsUnsaved(){return this.shadowRoot?.querySelector(`settings-window`)?.hasUnsavedChanges===!0}waitForDomain(){if(!le())return;let e=this.settingsStore.ready;this.pendingDomain=e;let t=()=>{this.pendingDomain===e&&(this.pendingDomain=void 0)};e.then(t,t)}async _fetchSessionData(e=0){let t=++this.sessionDataGeneration;clearTimeout(this.sessionDataRetry);let n=ve();x.activeKnown||x.setRememberedActive(Cd(n));let r=!1;try{let e=await fetch(`/session`);if(r=e.ok||e.status===401,e.ok){let r=await e.json();if(!this.isConnected||t!==this.sessionDataGeneration)return;if(r.EnabledPlugins){let e=r.ActivePlugins??r.EnabledPlugins;x.setEnabledPlugins(r.EnabledPlugins,e),wd(n,e)}}}catch(e){this.isConnected&&t===this.sessionDataGeneration&&console.error(`Failed to fetch session data`,e)}if(r||!this.isConnected||t!==this.sessionDataGeneration)return;let i=bd[Math.min(e,bd.length-1)];this.sessionDataRetry=setTimeout(()=>{this.isConnected&&t===this.sessionDataGeneration&&this._fetchSessionData(e+1)},i)}disconnectedCallback(){super.disconnectedCallback(),this.endPageHold(),this.endArrival(!1);for(let e of this.toastCallbacks.values())e();this.toastCallbacks.clear(),this.sessionDataGeneration++,clearTimeout(this.sessionDataRetry),this.clearPluginPagePrefetch(),this.composeStore.removeEventListener(`change`,this._handleComposeChange),this.composeStore.removeEventListener(`composer-limit`,this._handleComposerLimit),this.settingsStore.removeEventListener(`change`,this._handleSettingsChange),document.removeEventListener(`keydown`,this.handleShortcutHelp),this.removeEventListener(`open-shortcuts`,this.openShortcuts),window.removeEventListener(`auth-error`,this._handleAuthError),window.removeEventListener(`session-cleared`,this._handleSessionCleared),window.removeEventListener(`user-logged-in`,this._handleUserLoggedIn),window.removeEventListener(Al,this._handleBackgroundChanged),window.removeEventListener(`show-toast`,this._handleShowToast),window.removeEventListener(`open-attachment-preview`,this._handleOpenAttachmentPreview),window.removeEventListener(`beforeunload`,this._handleBeforeUnload),window.removeEventListener(`online`,this._handleOnlineEvent),window.removeEventListener(`offline`,this._handleOfflineEvent),window.removeEventListener(`network-error`,this._handleNetworkError),window.removeEventListener(`dragover`,this._handleGlobalDragOver),window.removeEventListener(`drop`,this._handleGlobalDrop),window.removeEventListener(`plugins-updated`,this._handlePluginsUpdated),window.removeEventListener(`dav-connections-updated`,this._handleDAVConnectionsUpdated),window.removeEventListener(S,this._handlePluginLoadFailed),window.removeEventListener(xt,this._handleUpdateAvailable),yt(null),this._stopOfflineCountdown()}_handleConnectivityRestored(){this.isConnected&&navigator.onLine&&(this.isOffline=!1,this._stopOfflineCountdown(),this.schedulePluginPagePrefetch())}_startOfflineCountdown(){this._stopOfflineCountdown(),this.offlineInterval=window.setInterval(async()=>{if(this.offlineCountdown>1)this.offlineCountdown--;else{if(this.offlineCountdown=10,this._isPinging)return;this._isPinging=!0;try{await this._verifyConnectivity()&&this._handleConnectivityRestored()}finally{this._isPinging=!1}}},1e3)}_stopOfflineCountdown(){this.offlineInterval!==null&&(clearInterval(this.offlineInterval),this.offlineInterval=null)}get politeAnnouncement(){return this.announcement(this.newestToast(e=>e!==`error`))}get assertiveAnnouncement(){return this.announcement(this.newestToast(e=>e===`error`))}newestToast(e){for(let t=this.toasts.length-1;t>=0;t--){let n=this.toasts[t];if(n.show&&e(n.type))return n}return null}announcement(e){return e?p(e.id,n`${e.message}`):``}_handleDismissToast(e){this.toastCallbacks.get(e)?.(),this.toasts=this.toasts.map(t=>t.id===e?{...t,show:!1}:t);let t=setTimeout(()=>{this.toastCallbacks.delete(e),this.toasts=this.toasts.filter(t=>t.id!==e)},300);this.toastCallbacks.set(e,()=>clearTimeout(t))}canPrefetchPluginPages(){return this.isConnected&&!this.isOffline&&navigator.onLine&&x.activeKnown&&!mt()}schedulePluginPagePrefetch(){if(this.cancelPluginPagePrefetch||!this.canPrefetchPluginPages())return;let e=()=>{this.cancelPluginPagePrefetch=void 0,this.canPrefetchPluginPages()&&te(x.getRoutes())};if(typeof window.requestIdleCallback==`function`){let t=window.requestIdleCallback(e);this.cancelPluginPagePrefetch=()=>window.cancelIdleCallback(t)}else{let t=window.setTimeout(e,hd);this.cancelPluginPagePrefetch=()=>window.clearTimeout(t)}}clearPluginPagePrefetch(){this.cancelPluginPagePrefetch?.(),this.cancelPluginPagePrefetch=void 0}firstUpdated(){let e=()=>{this.isConnected&&this.ensureComposerLoaded().catch(()=>{})},t=window.requestIdleCallback;typeof t==`function`?t(e,{timeout:md}):window.setTimeout(e,hd)}ensureComposerLoaded(){return this.composerFailed?Promise.reject(Error(`The composer could not be loaded`)):(this.composerModule||=(async()=>{if(await j(()=>import(`./alps-floating-composer-9k2nfAo7.js`),__vite__mapDeps([37,3,5,6,1,7,8,4,9,18,11,19,20,10,12,33,13,34,14,38])),!customElements.get(`alps-floating-composer`))throw Error(`The composer module did not define its window`)})().catch(e=>{throw this.composerModule=null,this.composerFailed=!0,D.error(`Failed to load the composer`,e),e}),this.composerModule.then(()=>{this.isConnected&&(this.composerReady=!0)}))}_composerUnavailable(){for(let e of this.composeStore.getState().activeComposers)!e.dirty&&!e.draftUid&&this.composeStore.closeComposer(e.id);this.toasts.some(e=>e.id===this.composerFailureToast)||(this._handleShowToast(new CustomEvent(`show-toast`,{detail:{message:`${this.i18nStore.t(`composer.windowLoadFailed`)} ${this.i18nStore.t(`general.pageLoadFailedHint`)}`,type:`error`,actionLabel:this.i18nStore.t(`update.reload`),actionFn:()=>{if(!this.composeStore.persistNow())return this._handleShowToast(new CustomEvent(`show-toast`,{detail:{i18nKey:`composer.draftSaveFailedKeepOpen`,type:`error`,duration:6e3}})),!1;_t()},duration:0}})),this.composerFailureToast=this.toastIdCounter)}_hasStructuralComposeChange(e,t){return e.length!==t.length||t.some((t,n)=>{let r=e[n];return r.id!==t.id||!!r.minimized!=!!t.minimized||!!r.isSending!=!!t.isSending||!!r.closing!=!!t.closing||!!r.dirty!=!!t.dirty||!!t.minimized&&(r.subject??``)!==(t.subject??``)})}getMailboxPage(){return this.mailboxPage??=document.createElement(`mailbox-page`)}getRoutes(){let e={"/":()=>this.getMailboxPage(),"/login":()=>n`<login-page></login-page>`,"/mailbox/*":()=>this.getMailboxPage(),"/settings":()=>this.backgroundView(),"/settings/*":()=>this.backgroundView(),"/original":()=>n`<original-message-page></original-message-page>`,"/print":()=>n`<print-page></print-page>`,"/login/webauthn":()=>n`<login-webauthn-page></login-webauthn-page>`,"/login/totp":()=>n`<login-totp-page></login-totp-page>`};return x.getRoutes().forEach(t=>{e[t.path]=()=>{if(!ee(t,()=>this.requestUpdate()))return this.endPageHold(),n`<alps-page-load-error></alps-page-load-error>`;if(t.load&&this.holdsPageFor(t.component))return this.shownView;let e=this.pluginPages.get(t.path);return e||(e=document.createElement(t.component),this.pluginPages.set(t.path,e)),e}}),e}get shownView(){return this.routeSlots[this.shownSlot]}holdsPageFor(e){if(customElements.get(e)||this.shownView===void 0||this.shownView===o)return!1;if(this.pageHold?.component!==e){this.endPageHold();let t={component:e,expired:!1,timer:0};t.timer=window.setTimeout(()=>{t.expired=!0,this.pageHold===t&&this.requestUpdate()},gd),customElements.whenDefined(e).then(()=>{this.pageHold===t&&(this.endPageHold(),this.requestUpdate())}),this.pageHold=t}return!this.pageHold.expired}endPageHold(){this.pageHold&&clearTimeout(this.pageHold.timer),this.pageHold=null}place(e){if(e===this.shownView){this.endArrival(!1);return}if(this.arrival&&e===this.arrival.page){this.arrival.landed&&this.endArrival(!0);return}this.endArrival(!1);let t=this.shownView;if(t instanceof HTMLElement&&ld(e)&&!e.pageReady&&e.localName!==t.localName){let t={page:e,timer:0,landed:!1,done:()=>{this.arrival===t&&(t.landed=!0,this.requestUpdate())}};t.timer=window.setTimeout(t.done,_d),e.addEventListener(od,t.done),e.setAttribute(cd,``),e.inert=!0,this.arrival=t,this.routeSlots[1-this.shownSlot]=e}else this.routeSlots[this.shownSlot]=e}endArrival(e){let t=this.arrival;if(!t)return;this.arrival=null,clearTimeout(t.timer),t.page.removeEventListener(od,t.done),t.page.removeAttribute(cd),t.page.inert=!1;let n=1-this.shownSlot;e?(this.routeSlots[this.shownSlot]=o,this.shownSlot=n,t.page.dispatchEvent(new Event(sd))):this.routeSlots[n]=o}changeTab(e){this.waitForNewItem(window.location.hash,t=>{t&&(window.location.hash=e.detail.target)})&&e.preventDefault()}holdPageChange(e){if(!e.oldURL||e.newURL!==window.location.href)return!1;let t=new URL(e.oldURL).hash,n=window.location.hash,r=this.router.matchKey(yd(t));if(!r||this.pluginPages.get(r)!==this.shownView||Y(n)||yd(n).startsWith(`/login`)||this.router.matchKey(yd(n))===r)return!1;let i=window.navigation?.currentEntry?.index,a=i===void 0||this.lastPageIndex===void 0?0:this.lastPageIndex-i;return this.waitForNewItem(t,t=>{t?window.location.replace(n||`#/`):a&&(history.replaceState(history.state,``,e.newURL),history.go(a))})?(e.stopImmediatePropagation(),history.replaceState(history.state,``,t),!0):!1}waitForNewItem(e,t){let n=this.shownView;if(!ld(n))return!1;let r=n.leaveNewItem?.();if(!r)return!1;let i=++this.leaveAttempt;return r.then(r=>{this.leaveAttempt===i&&n.isConnected&&this.shownView===n&&window.location.hash===e&&t(r)}),!0}endBootOnNavigation(e){if(!e?.oldURL)return;let t=e=>yd(e).startsWith(`/login`);t(new URL(e.oldURL).hash)||t(window.location.hash)||lu()}backgroundView(){let e=Nl()?.background??null;if(e!==null){let t=yd(e),n=this.router.matchKey(t);if(n!==null&&!vd.has(n))return this.router.render(t)}return this.getMailboxPage()}trackSettingsEntry(e){this.lastPageIndex=window.navigation?.currentEntry?.index;let t=window.location.hash,n=e?.oldURL?new URL(e.oldURL).hash:this.lastHash,r=this.lastSettingsEntry;if(!Y(t)){Y(n??``)&&r?.origin&&jl()===r.origin&&r.background&&t!==r.background&&(history.replaceState(history.state,``,r.background),t=window.location.hash),this.lastHash=t,this.lastSettingsEntry=null,this.lastPageEntryId=Ml();return}let i=Nl();!i&&n!==null?(i=Pl(n,r,this.lastPageEntryId),Fl(i)):i?.origin&&i.origin===r?.origin&&Y(n??``)&&i.background!==r.background?(i={...i,background:r.background},Fl(i)):i?.origin&&i.origin===this.lastPageEntryId&&n!==null&&!Y(n)&&i.background!==n&&(i={...i,background:n},Fl(i)),this.lastHash=t,this.lastSettingsEntry=i}settingsWindow(){return Y(window.location.hash)?n`
      <settings-window
        .category=${Dl(window.location.hash)}
        @settings-category=${this._handleSettingsCategory}
        @settings-close=${this._closeSettings}
      ></settings-window>
    `:o}renderToasts(){return n`
      <style>    /* Read out, never seen. Not display: none or visibility: hidden, either of
       which takes the node out of the accessibility tree, where a live region
       has to stay. */
    .toast-announce {
      position: absolute;
      width: 1px;
      height: 1px;
      margin: -1px;
      padding: 0;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
      border: 0;
    }

    .toast-stack {
      position: fixed;
      bottom: 24px;
      inset-inline-start: 24px;
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      gap: 8px;
      z-index: 50000;
      pointer-events: none;
    }
      </style>
      <div class="toast-announce" role="status" aria-live="polite" >${this.politeAnnouncement}</div>
      <div class="toast-announce" role="alert" aria-live="assertive" >${this.assertiveAnnouncement}</div>
      <div class="toast-stack" >
        ${m(this.toasts,e=>e.id,e=>n`
          <alps-toast
            .i18nStore=${this.i18nStore}
            .show=${e.show}
            .message=${e.message}
            .actionLabel=${e.actionLabel}
            .onAction=${e.actionFn}
            .onDismiss=${e.dismissFn}
            .timeout=${e.timeout}
            .expiresAt=${e.expiresAt}
            @dismiss=${()=>this._handleDismissToast(e.id)}
          ></alps-toast>
        `)}
      </div>
    `}render(){if(this.pendingDomain)return n`<alps-loader full-height .text=${this.i18nStore.t(`settings.loading`)}></alps-loader>`;let e=this.activeComposers.filter(e=>!e.closing),t=e.filter(e=>!e.minimized).length,r=e.filter(e=>e.minimized).length,i=0,a=0;this.place(this.router.render());let s=this.settingsWindow(),c=s!==o;return n`
      <div @change-tab=${this.changeTab} class="route-view ${c?`behind-window`:``}" ?inert=${c}>${this.routeSlots[0]}${this.routeSlots[1]}</div>
      ${s}
      ${this.shortcutsOpen?n`
        <keyboard-shortcuts-dialog
          .calendar=${wl(window.location.hash,`calendar`)}
          @cancel=${()=>{this.shortcutsOpen=!1}}
        ></keyboard-shortcuts-dialog>
      `:o}

      <!-- Keyed by composer: a window's element is that composer's for its
           whole life. By position, closing the first of three handed the
           second window's element to the third composer, and a send counting
           down in it went on to send the wrong message. -->
      ${this.composerReady?m(this.activeComposers,e=>e.id,(e,o)=>{let s=e.minimized,c=s||e.closing?0:i++,l=s&&!e.closing?a++:0;return n`
          <alps-floating-composer
            .instance=${this.composeStore.getComposer(e.id)??e}
            .index=${o}
            .totalOpen=${t}
            .totalMinimized=${r}
            .openIndex=${c}
            .minimizedIndex=${l}
          ></alps-floating-composer>
        `}):``}
      

      ${this.attachmentPreview?n`
        <alps-attachment-preview
          .attachments=${this.attachmentPreview.attachments}
          .mailbox=${this.attachmentPreview.mailbox}
          .messageUid=${this.attachmentPreview.messageUid}
          .activeIndex=${this.attachmentPreview.index}
          @close=${()=>{this.attachmentPreview=null}}
        ></alps-attachment-preview>
      `:``}

      ${this.isOffline?n`
        <ui-modal heading=${this.i18nStore.t(`offline.title`)} .dismissible=${!1} width="400px">
          <div class="offline">
            <div class="offline-icon">${N(`wifiSlash`)}</div>
            <div class="offline-title">
              ${this.i18nStore.t(`offline.description`)}
            </div>
            <div class="offline-detail">
              ${this.i18nStore.t(`offline.tryingAgain`,{count:this.offlineCountdown})}
            </div>
          </div>
        </ui-modal>
      `:``}
    `}};M([u({context:oa})],Td.prototype,`composeStore`,void 0),M([u({context:_e})],Td.prototype,`settingsStore`,void 0),M([u({context:O})],Td.prototype,`i18nStore`,void 0),M([u({context:zl})],Td.prototype,`linkedAccountsStore`,void 0),M([h()],Td.prototype,`activeComposers`,void 0),M([h()],Td.prototype,`composerReady`,void 0),M([h()],Td.prototype,`toasts`,void 0),M([h()],Td.prototype,`attachmentPreview`,void 0),M([h()],Td.prototype,`shortcutsOpen`,void 0),M([h()],Td.prototype,`isOffline`,void 0),M([h()],Td.prototype,`offlineCountdown`,void 0),M([h()],Td.prototype,`pendingDomain`,void 0),Td=M([l(`app-root`)],Td);var Ed=Object.assign({"../../plugins/caldav/frontend/index.ts":yr,"../../plugins/carddav/frontend/index.ts":Er,"../../plugins/gpg/frontend/index.ts":Fo,"../../plugins/managesieve/frontend/index.ts":Io,"../../plugins/password/frontend/index.ts":Lo});D.info(`Loaded ${Object.keys(Ed).length} frontend plugins.`),pt(),Ro();export{Ir as $,vn as $t,Fi as A,nr as At,ea as B,An as Bt,ws as C,cr as Ct,Qi as D,dr as Dt,$i as E,Xn as Et,Mi as F,qn as Ft,Wi as G,kn as Gt,Ai as H,Mn as Ht,Ki as I,jn as It,vi as J,Vn as Jt,Ii as K,In as Kt,Li as L,On as Lt,qi as M,sr as Mt,ji as N,hr as Nt,Pi as O,er as Ot,Bi as P,mr as Pt,V as Q,Dn as Qt,ta as R,Fn as Rt,Ms as S,Gn as St,Oa as T,ur as Tt,zi as U,zn as Ut,Xi as V,Ln as Vt,Yi as W,Bn as Wt,Si as X,Tn as Xt,bi as Y,wn as Yt,Ci as Z,En as Zt,Tc as _,pr as _t,du as a,Vr as at,Is as b,Jn as bt,Xl as c,wr as ct,Il as d,Qn as dt,xn as en,Mr as et,Y as f,Hn as ft,Bc as g,or as gt,Vc as h,tr as ht,uu as i,fn as in,zr as it,oa as j,rr as jt,Gi as k,fr as kt,Jl as l,xr as lt,zc as m,$n as mt,dd as n,_n as nn,Br as nt,lu as o,br as ot,wl as p,Un as pt,Ei as q,Rn as qt,Z as r,hn as rn,jr as rt,cu as s,Tr as st,ud as t,yn as tn,Rr as tt,X as u,Zn as ut,q as v,gr as vt,ns as w,Kn as wt,Ns as x,Wn as xt,K as y,Yn as yt,Hi as z,Pn as zt};