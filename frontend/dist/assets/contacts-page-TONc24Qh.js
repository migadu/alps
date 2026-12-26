import{C as e,S as t,c as n,ct as r,d as i,f as a,j as o,lt as s,o as c,ot as l,p as u,r as d,s as f,st as p,t as ee,u as m,w as h,x as g,y as _}from"./index-B8gRHVrH.js";import{S as v,T as y,b,d as x,f as S,h as C,u as w,y as T}from"./lit-B0-dox5c.js";import{a as E,d as D,f as O,n as k,p as te,t as A,u as j,x as M}from"./alps-loader-BF3wDTYW.js";import{E as N,h as P,i as F}from"./settings-store-BLBit-X_.js";import{a as ne,i as re,r as ie}from"./alps-input-DwZo-F5j.js";import"./alps-button-CcLwQumD.js";import"./alps-textarea-DT4j4Dm3.js";import"./alps-detail-panel-ZuXdV8DZ.js";import"./alps-public-key-DqeNpNSo.js";import"./ui-confirm-dkcSrM72.js";import{v as ae}from"./flags-C3IKnloJ.js";import{c as I,l as L,n as R,o as z}from"./fetch-utils-LjxVzZ0r.js";var B=`All Contacts`,V=`Favorites`,H=class extends T{constructor(...e){super(...e),this.contacts=[],this.uniqueCategories=[],this.selectedCategory=``,this.filterQuery=``,this.activeKebabMenu=null,this.sidebarScrolled=!1}static{this.styles=[k,e,t,y`
    :host {
      display: flex;
      flex-direction: column;
      flex: 1;
      width: 100%;
      min-height: 0;
      box-sizing: border-box;
    }
    .sidebar-wrapper {
      background-color: var(--chrome-bg, var(--bg-secondary, #f9fafb));
    }
    .sidebar-header {
      background-color: var(--chrome-bg, var(--bg-secondary, #f9fafb));
    }
    alps-sidebar-content[strip] .category-control {
      justify-content: flex-start;
      padding-inline-start: 1px;
    }
    alps-sidebar-content[strip] .category-icon {
      margin-inline-end: 0;
    }
    alps-sidebar-content[strip] .category-name,
    alps-sidebar-content[strip] .category-item .category-actions:not(.popup-open),
    alps-sidebar-content[strip] .category-badge {
      display: none;
    }
    .sidebar-content {
      flex: 1;
      overflow-y: auto;
      overflow-x: hidden;
      padding: 12px 8px;
    }
    .category-item {
      display: flex;
      align-items: center;
      position: relative;
      height: 36px;
      padding: 0 8px;
      box-sizing: border-box;
      border-radius: var(--radius-md, 6px);
      cursor: pointer;
      color: var(--text-primary);
      margin-bottom: 2px;
      user-select: none;
      transition: background 0.15s;
    }
    .category-item:hover {
      background: var(--hover-color, #e5e7eb);
    }
    .category-item.active {
      background: var(--bg-selected, #eff6ff);
      color: var(--accent-hover, #2563eb);
      font-weight: 600;
    }
    .category-name {
      flex: 1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .category-actions {
      display: none;
      align-items: center;
      padding-inline-start: 8px;
      margin-inline-start: auto;
      margin-inline-end: -4px;
    }
    .category-badge {
      background: rgba(0,0,0,0.08);
      padding: 2px 8px;
      border-radius: var(--pill-radius, 12px);
      corner-shape: var(--pill-corner-shape, round);
      font-size: 11px;
      font-weight: 600;
      color: var(--text-secondary);
    }
    
    .category-item.active .category-badge {
      background: rgba(255,255,255,0.2);
    }

    @media (hover: hover) {
      .category-item:hover .category-actions {
        display: flex;
      }
      .category-item.has-actions:hover .category-badge {
        display: none;
      }
    }
    /* A touch screen has no hover, and a tap leaves no :focus-visible, so
       neither the rule above nor the keyboard's below ever showed a menu
       there, and a category could not be renamed or deleted. The selected
       category shows its menu, as the folder list's open folder does on a
       phone: a tap selects the category, a second opens its menu. */
    @media (hover: none) {
      .category-item.active .category-actions {
        display: flex;
      }
    }
    .category-actions:focus-within,
    .category-actions.popup-open {
      display: flex;
    }
    .category-actions:focus-within ~ .category-badge,
    .category-actions.popup-open ~ .category-badge {
      display: none;
    }
    /* The menu is shown while the keyboard is in its row, so that Tab
       reaches it from the category's button: a button inside display: none
       is no Tab stop, and so it could never take the focus that shows it.
       Not while a click has put the focus on the button: a click leaves the
       row as it was. */
    .category-item:focus-within:not(:has(.category-control:focus:not(:focus-visible))) .category-actions {
      display: flex;
    }
    .category-item.has-actions:focus-within:not(:has(.category-control:focus:not(:focus-visible))) .category-badge {
      display: none;
    }
    /* The part of the row that is its button: the icon and the name. The
       row's menu and count sit beside it, not in it. */
    .category-control {
      display: flex;
      align-items: center;
      flex: 1;
      min-width: 0;
      border-radius: var(--radius-sm, 4px);
    }
    /* Drawn as alps-icon-btn draws its icon, without the button. */
    .category-icon {
      display: flex;
      padding: 6px;
      margin-inline-end: 8px;
      color: var(--text-muted);
    }
    .category-icon .icon {
      width: 18px;
      height: 18px;
      fill: currentColor;
    }
  `]}selectCategory(e){this.dispatchEvent(new CustomEvent(`select-category`,{detail:{category:e}}))}handleControlKeyDown(e,t){(e.key===`Enter`||e.key===` `)&&(e.preventDefault(),this.selectCategory(t))}handleSidebarScroll(e){let t=e.target.scrollTop>0;this.sidebarScrolled!==t&&(this.sidebarScrolled=t)}render(){return v`
      <alps-sidebar-frame class="sidebar-wrapper">
        <alps-toolbar class="sidebar-header" ?scrolled=${this.sidebarScrolled}>
          <alps-create-button 
            icon="userPlus" 
            @click=${()=>this.dispatchEvent(new CustomEvent(`create-contact`))}
          >${this.i18nStore?.t(`contacts.addContact`)}</alps-create-button>
        </alps-toolbar>
        
        <!-- A navigation landmark named for the tab, so a screen reader's
             landmark list says what the list is and can jump to it. -->
        <alps-sidebar-content
          class="sidebar-content"
          role="navigation"
          aria-label=${this.i18nStore?.t(`navigation.contacts`)??`Contacts`}
          @scroll=${this.handleSidebarScroll}
        >
          <div class="sidebar-scroll-content">
            ${[B,V,...this.uniqueCategories.filter(e=>e!==V)].map((e,t)=>{let n=e===`All Contacts`?this.contacts.length:this.contacts.filter(t=>t.categories&&t.categories.includes(e)).length,r=e===`All Contacts`||e===`Favorites`,i=e===`All Contacts`?this.i18nStore?.t(`contacts.allContacts`):e===`Favorites`?this.i18nStore?.t(`contacts.favorites`):e,a=e===`All Contacts`?!this.selectedCategory&&!this.filterQuery:this.selectedCategory===e,o=n>0||e===`Favorites`,s=`category-count-${t}`;return v`
                <div class="category-item ${a?`active`:``} ${r?``:`has-actions`}"
                  @click=${()=>this.selectCategory(e)}
                  draggable=${r?`false`:`true`}
                  @dragstart=${t=>{r||(t.dataTransfer?.setData(`text/plain`,e),this.dispatchEvent(new CustomEvent(`drag-start`,{detail:{category:e}})))}}
                  @dragend=${()=>{r||this.dispatchEvent(new CustomEvent(`drag-end`))}}
                >
                  <!--
                    The category's button: one Tab stop, named by the category,
                    with its count as the description. Not the whole row, which
                    also holds the category's menu, and a button may not contain
                    other controls. Its icon is decoration.
                  -->
                  <span class="category-control"
                    role="button"
                    tabindex="0"
                    aria-label=${i??e}
                    aria-current=${a?`true`:b}
                    aria-describedby=${o?s:b}
                    @keydown=${t=>this.handleControlKeyDown(t,e)}
                  >
                    <span class="category-icon">${M(e===`All Contacts`?`users`:e===`Favorites`?`starFourFill`:`folderUser`)}</span>
                    <span class="category-name"><bdi>${i}</bdi></span>
                  </span>
                  
                  ${r?``:v`
                    <div class="category-actions ${this.activeKebabMenu===e?`popup-open`:``}" @click=${e=>e.stopPropagation()}>
                      <alps-popup 
                        align="end" 
                        position="bottom"
                        @popup-open=${()=>{this.activeKebabMenu=e}}
                        @popup-close=${()=>{this.activeKebabMenu===e&&(this.activeKebabMenu=null)}}
                      >
                        <alps-icon-btn slot="trigger" class="kebab-btn" icon="dotsThreeCircleVertical" title=${this.i18nStore?.t(`general.moreOptions`)}></alps-icon-btn>
                        <button class="dropdown-item" @click=${t=>{let n=t.target.closest(`alps-popup`);n&&n.close(),this.dispatchEvent(new CustomEvent(`rename-category`,{detail:{category:e}}))}}>
                          ${M(`pen`)} <span class="item-text">${this.i18nStore?.t(`contacts.rename`)}</span>
                        </button>
                        <button class="dropdown-item text-danger" @click=${t=>{let n=t.target.closest(`alps-popup`);n&&n.close(),this.dispatchEvent(new CustomEvent(`delete-category`,{detail:{category:e}}))}}>
                          ${M(`trash`)} <span class="item-text">${this.i18nStore?.t(`contacts.delete`)}</span>
                        </button>
                      </alps-popup>
                    </div>
                  `}

                  ${o?v`<div class="category-badge" id=${s}>${n}</div>`:``}
                </div>
              `})}
          </div>
        </alps-sidebar-content>
      </alps-sidebar-frame>
    `}};A([C({context:E})],H.prototype,`i18nStore`,void 0),A([x({type:Array})],H.prototype,`contacts`,void 0),A([x({type:Array})],H.prototype,`uniqueCategories`,void 0),A([x({type:String})],H.prototype,`selectedCategory`,void 0),A([x({type:String})],H.prototype,`filterQuery`,void 0),A([w()],H.prototype,`activeKebabMenu`,void 0),A([w()],H.prototype,`sidebarScrolled`,void 0),H=A([S(`alps-contacts-categories`)],H);var U=class extends T{constructor(...e){super(...e),this.contacts=[],this.selectedCategory=``,this.filterQuery=``,this.sortOrder=`asc`,this.showOnlyStarred=!1,this.isMobile=!1,this.densityMode=`compact`,this.selectedContacts=new Set,this.selectedContact=null,this.isSpinning=!1,this.loading=!1,this.listScrolled=!1,this.focusedIndex=-1}getFilteredContacts(){let e=this.contacts.filter(e=>{if(this.selectedCategory&&(!e.categories||!e.categories.includes(this.selectedCategory))||this.showOnlyStarred&&(!e.categories||!e.categories.includes(`Favorites`)))return!1;if(this.filterQuery){let t=this.filterQuery.toLowerCase(),n=(e.email||``).toLowerCase().includes(t)||e.emails&&e.emails.some(e=>(e.value||``).toLowerCase().includes(t)),r=(e.phone||``).toLowerCase().includes(t)||e.phones&&e.phones.some(e=>(e.value||``).toLowerCase().includes(t));if(!(e.name||``).toLowerCase().includes(t)&&!n&&!r&&!(e.nickname||``).toLowerCase().includes(t)&&!(e.organization||``).toLowerCase().includes(t))return!1}return!0});return e.sort((e,t)=>{let n=(e.name||e.email||``).toLowerCase(),r=(t.name||t.email||``).toLowerCase();return n<r?this.sortOrder===`asc`?-1:1:n>r?this.sortOrder===`asc`?1:-1:0}),e}willUpdate(e){if(super.willUpdate(e),e.has(`selectedContact`)||e.has(`contacts`)||e.has(`selectedCategory`)||e.has(`filterQuery`)||e.has(`sortOrder`)||e.has(`showOnlyStarred`)){let e=this.getFilteredContacts();if(this.selectedContact&&e.length>0){let t=e.findIndex(e=>e.path===this.selectedContact.path);this.focusedIndex=t===-1?-1:t}else this.focusedIndex=-1}}updated(e){super.updated(e),e.has(`densityMode`)&&(this.classList.remove(`density-loose`,`density-normal`,`density-compact`,`density-ultra-compact`),this.classList.add(`density-${this.densityMode}`))}static{this.styles=[k,h,_.styles,y`
    :host {
      display: flex;
      flex-direction: column;
      flex: 1;
      overflow: hidden;
      height: 100%;
    }
    .list-header {
      padding: 0 12px;
      gap: 12px;
      background: var(--pane-bg, var(--bg-primary, #fff));
      z-index: 10;
      min-height: 48px;
    }
    .header-divider {
      width: 1px;
      height: 20px;
      background: var(--border-color);
      margin: 0 4px;
    }
    .empty-state {
      display: flex;
      align-items: center;
      justify-content: center;
      height: 100%;
      color: var(--text-muted, #9ca3af);
    }
    .contact-item {
      padding: 12px;
      border-bottom: 1px solid var(--border-color);
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 16px;
      transition: background 0.15s, padding 0.2s, gap 0.2s;
    }
    :host(.density-loose) .contact-item {
      padding-block: 16px;
      padding-inline: 0 12px;
      gap: 16px;
    }
    :host(.density-compact) .contact-item {
      padding-block: 8px;
      padding-inline: 0 12px;
      gap: 12px;
    }
    :host(.density-ultra-compact) .contact-item {
      padding-block: 4px;
      padding-inline: 0 12px;
      gap: 12px;
    }
    @media (max-width: 768px) {
      :host(.density-ultra-compact) .contact-item,
      :host(.density-compact) .contact-item {
        padding: 12px;
      }
      :host(.density-loose) .contact-item {
        padding: 16px 12px;
      }
    }
    .contact-item:hover {
      background: var(--hover-color);
    }
    .contact-item.active {
      background: var(--bg-selected);
    }
    .contact-item.starred .contact-sender,
    .contact-item.starred .contact-subject {
      color: var(--accent-color);
      font-weight: 600;
    }
    .list-content:focus {
      outline: none;
    }
    /* The old rows dim while a new search is answered, and come back. */
    .list-content {
      transition: opacity 0.2s ease-in-out;
    }
    .star-btn {
      flex: none;
      background: none;
      border: 0;
      padding: 4px;
      margin: -4px;
      min-inline-size: 24px;
      min-block-size: 24px;
      border-radius: var(--btn-radius, 4px);
    }
    .star-btn:focus-visible {
      opacity: 1;
      outline: 2px solid var(--accent-color);
      outline-offset: 2px;
    }
    .star-btn:disabled {
      opacity: 0.5;
      pointer-events: none;
      cursor: default;
      transform: none;
    }
    @media (hover: none) {
      .star-btn {
        opacity: 0.7;
      }
    }
    .list-content:focus-within .contact-item.focused {
      outline: 2px solid var(--accent-color);
      outline-offset: -2px;
      z-index: 10;
      position: relative;
    }
    .contact-item.active .avatar-wrapper {
      border-color: var(--bg-selected);
      background: var(--bg-selected);
    }
    .contact-item:hover .avatar-wrapper {
      border-color: var(--hover-color);
      background: var(--hover-color);
    }
    .contact-checkbox {
      cursor: pointer;
      opacity: 0.4;
      transition: opacity 0.2s;
    }
    .contact-item:hover .contact-checkbox,
    .contact-checkbox:checked {
      opacity: 1;
    }
    .contact-details {
      flex: 1;
      min-width: 0;
    }
    .contact-header-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 4px;
    }
    :host(.density-compact) .contact-header-row {
      margin-bottom: 2px;
    }
    .contact-sender {
      font-weight: 450;
      color: var(--text-sender-read, #202020);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      min-width: 0;
    }
    .contact-date {
      font-size: 12px;
      color: var(--text-muted);
      white-space: nowrap;
      margin-inline-start: 8px;
      text-align: end;
      flex-shrink: 0;
    }
    .contact-item.active .contact-date {
      color: var(--text-muted);
    }
    .contact-subject-row {
      display: flex;
      align-items: center;
      margin-bottom: 4px;
      overflow: hidden;
    }
    .contact-subject {
      font-size: 14px;
      margin-bottom: 0;
      flex: 1;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    :host(.density-compact) .contact-subject {
      font-size: 13px;
      margin-bottom: 2px;
    }
    :host(.density-ultra-compact) .contact-subject {
      font-size: 13px;
      flex: 1;
      margin: 0;
    }
  `]}formatRevision(e){if(!e)return``;let t=e;t.length===16&&t.indexOf(`-`)===-1&&(t=`${t.slice(0,4)}-${t.slice(4,6)}-${t.slice(6,8)}T${t.slice(9,11)}:${t.slice(11,13)}:${t.slice(13,16)}`);let n=this.settingsStore?.getState()?.dateFormat||`auto`,r=String(this.settingsStore?.getState()?.hourFormat||`auto`);return D(new Date(t),n,r)}handleKeyDown(e){if(e.target?.closest?.(`button`))return;let t=this.getFilteredContacts();if(t.length!==0){if(e.key===`ArrowDown`)e.preventDefault(),this.focusedIndex=Math.min(t.length-1,this.focusedIndex+1),this.scrollToFocused();else if(e.key===`ArrowUp`)e.preventDefault(),this.focusedIndex=Math.max(0,this.focusedIndex-1),this.scrollToFocused();else if(e.key===`Enter`)e.preventDefault(),this.focusedIndex>=0&&this.focusedIndex<t.length&&this.dispatchEvent(new CustomEvent(`select-contact`,{detail:{contact:t[this.focusedIndex]}}));else if(e.key===` `&&(e.preventDefault(),this.focusedIndex>=0&&this.focusedIndex<t.length)){let n=t[this.focusedIndex];n.isTemporary||this.dispatchEvent(new CustomEvent(`toggle-selection`,{detail:{path:n.path,event:e}})),this.focusedIndex=Math.min(t.length-1,this.focusedIndex+1),this.scrollToFocused()}}}scrollToFocused(){this.updateComplete.then(()=>{let e=this.renderRoot.querySelector(`.contact-item.focused`);e&&e.scrollIntoView({block:`nearest`})})}handleListScroll(e){let t=e.target.scrollTop>0;this.listScrolled!==t&&(this.listScrolled=t,this.dispatchEvent(new CustomEvent(`list-scrolled`,{detail:{scrolled:t}})))}renderStar(e){let t=!!e.categories?.includes(V);return v`
      <button type="button"
        class="star-btn ${t?`starred`:``}"
        title=${this.i18nStore?.t(`contacts.toggleStar`)}
        aria-label=${this.i18nStore?.t(`contacts.toggleStar`)||b}
        aria-pressed=${String(t)}
        ?disabled=${e.isTemporary}
        @click=${t=>{t.stopPropagation(),this.dispatchEvent(new CustomEvent(`toggle-star`,{detail:{contact:e}}))}}>
        ${M(t?`starFourFill`:`starFour`)}
      </button>
    `}render(){let e=this.getFilteredContacts(),t=e.filter(e=>e.path&&!e.isTemporary),n=t.length>0&&t.every(e=>this.selectedContacts.has(e.path));return v`
      ${this.isMobile?``:v`
        <alps-toolbar class="list-header" ?scrolled=${this.listScrolled}>
          <input type="checkbox" class="select-all-checkbox" title=${this.i18nStore?.t(`messageList.selectAll`)}
            .checked=${n}
            @change=${e=>this.dispatchEvent(new CustomEvent(`select-all`,{detail:{checked:e.target.checked,paths:t.map(e=>e.path)}}))}>
          <alps-icon-btn 
            title="${this.i18nStore?.t(`contacts.refreshContacts`)}"
            @click=${()=>this.dispatchEvent(new CustomEvent(`refresh`))}
            @animationiteration=${()=>this.dispatchEvent(new CustomEvent(`spin-iteration`))}
            ?spinning=${this.isSpinning}
            icon="arrowsClockwise"
          ></alps-icon-btn>
          <div class="header-divider"></div>
          <alps-icon-btn 
            title=${this.sortOrder===`asc`?this.i18nStore?.t(`contacts.sortZa`):this.i18nStore?.t(`contacts.sortAz`)}
            @click=${()=>this.dispatchEvent(new CustomEvent(`sort-toggle`))} 
            icon=${this.sortOrder===`asc`?`sortAscending`:`sortDescending`}
          ></alps-icon-btn>
          <alps-icon-btn 
            @click=${()=>this.dispatchEvent(new CustomEvent(`filter-star-toggle`))} 
            title="${this.i18nStore?.t(`contacts.filterStarred`)}"
            icon=${this.showOnlyStarred?`starFourFill`:`starFour`}
            ?active=${this.showOnlyStarred}
          ></alps-icon-btn>
        </alps-toolbar>
      `}
      
      <div class="list-content ${this.loading&&this.contacts.length>0?`loading-overlay`:``}" tabindex="0" @keydown=${this.handleKeyDown} @scroll=${this.handleListScroll}>
        ${this.loading&&this.contacts.length===0?v`<alps-loader full-height .text=${this.i18nStore?.t(`messageList.loading`)}></alps-loader>`:v`
              ${this.filterQuery?v`
                <alps-banner>
                  <span>${this.i18nStore?.t(`messageList.searchResultsFor`)} <strong>${this.filterQuery}</strong></span>
                  <alps-button slot="action" variant="normal" @click=${()=>this.dispatchEvent(new CustomEvent(`clear-search`))}>
                    ${this.i18nStore?.t(`messageList.clearSearch`)}
                  </alps-button>
                </alps-banner>
              `:``}
              
              ${e.length===0?v`<div class="empty-state">${this.i18nStore?.t(`contacts.noContacts`)}</div>`:e.map((e,t)=>v`
                  <div class="contact-item ${this.selectedContact?.path===e.path||e.isTemporary&&this.selectedContact?.isTemporary?`active`:``} ${this.selectedContacts.has(e.path)?`selected`:``} ${this.focusedIndex===t?`focused`:``}" @click=${()=>this.dispatchEvent(new CustomEvent(`select-contact`,{detail:{contact:e}}))}>
                    ${this.isMobile?``:v`
                      <div class="checkbox-col" @click=${t=>{e.isTemporary?t.stopPropagation():this.dispatchEvent(new CustomEvent(`toggle-selection`,{detail:{path:e.path,event:t}}))}}>
                        <input type="checkbox" class="contact-checkbox" 
                          ?disabled=${e.isTemporary}
                          .checked=${this.selectedContacts.has(e.path)}
                          @click=${e=>e.stopPropagation()}
                          @change=${t=>this.dispatchEvent(new CustomEvent(`toggle-selection`,{detail:{path:e.path,event:t}}))}>
                      </div>
                    `}
                    ${this.renderStar(e)}
                    <div class="avatar-stack">
                      <div class="avatar-wrapper">
                        <alps-avatar .name=${e.name||e.email||`Unknown`} .email=${e.email} .src=${e.avatar||``} .size=${this.densityMode===`loose`?48:this.densityMode===`compact`?24:40}></alps-avatar>
                      </div>
                    </div>
                    <div class="contact-details">
                      <div class="contact-header-row">
                        <div class="contact-sender"><bdi>${e.name||e.email||this.i18nStore?.t(`contacts.unnamedContact`)}</bdi></div>
                        ${e.revision?v`<div class="contact-date">${this.formatRevision(e.revision)}</div>`:``}
                      </div>
                      <div class="contact-subject-row">
                        <div class="contact-subject">
                          ${this.densityMode===`ultra-compact`?``:e.email||``}
                        </div>
                      </div>
                    </div>
                  </div>
                `)}
            `}
      </div>
    `}};A([C({context:E})],U.prototype,`i18nStore`,void 0),A([C({context:P})],U.prototype,`settingsStore`,void 0),A([x({type:Array})],U.prototype,`contacts`,void 0),A([x({type:String})],U.prototype,`selectedCategory`,void 0),A([x({type:String})],U.prototype,`filterQuery`,void 0),A([x({type:String})],U.prototype,`sortOrder`,void 0),A([x({type:Boolean})],U.prototype,`showOnlyStarred`,void 0),A([x({type:Boolean})],U.prototype,`isMobile`,void 0),A([x({type:String})],U.prototype,`densityMode`,void 0),A([x({type:Object})],U.prototype,`selectedContacts`,void 0),A([x({type:Object})],U.prototype,`selectedContact`,void 0),A([x({type:Boolean})],U.prototype,`isSpinning`,void 0),A([x({type:Boolean})],U.prototype,`loading`,void 0),A([x({type:Boolean})],U.prototype,`listScrolled`,void 0),A([w()],U.prototype,`focusedIndex`,void 0),U=A([S(`alps-contacts-list`)],U);var W={street:`contacts.addressStreet`,extended:`contacts.addressExtended`,po_box:`contacts.addressPoBox`,locality:`contacts.addressCity`,region:`contacts.addressRegion`,postal_code:`contacts.addressPostcode`,country:`contacts.addressCountry`};function G(e,t,n){let r=new Date(2e3,0,1);return r.setFullYear(e,t-1,n),r.getMonth()===t-1&&r.getDate()===n?r:null}function K(e){let t=/^(?:--|0000-?)(\d{2})-?(\d{2})(?:T.*)?$/.exec(e);if(t){let[e,n]=[Number(t[1]),Number(t[2])];return G(2e3,e,n)?{month:e,day:n}:null}let n=/^(\d{4})-?(\d{2})-?(\d{2})(?:T.*)?$/.exec(e);if(!n)return null;let[r,i,a]=[Number(n[1]),Number(n[2]),Number(n[3])];return G(r,i,a)?{year:r,month:i,day:a}:null}function q(e){let t=K(e);return{day:t?String(t.day):``,month:t?String(t.month):``,year:t?.year===void 0?``:String(t.year).padStart(4,`0`)}}function J({day:e,month:t,year:n}){if(n=n.trim(),!e&&!t&&!n)return``;if(!e||!t||n&&!/^\d{4}$/.test(n))return null;let[r,i]=[t.padStart(2,`0`),e.padStart(2,`0`)];return n?G(Number(n),Number(t),Number(e))?`${n}-${r}-${i}`:null:G(2e3,Number(t),Number(e))?`--${r}${i}`:null}var Y=class extends T{constructor(...e){super(...e),this.contact=null,this.isEditing=!1,this.saving=!1,this.uniqueCategories=[],this.isMobile=!1,this.selectedCount=0,this.allSelectedStarred=!1,this.editForm={},this.birthday={day:``,month:``,year:``},this.newCategoryName=``,this.askDiscard=!1,this.opened=``,this.focusToPen=!1,this.nothingTyped=!1,this.editUsername=``,this.unsavedEdit=new n(this,()=>this.dirty)}typeOptions(e){let t=(e,t)=>this.i18nStore?.t(e)||t,n={cell:t(`contacts.typeMobile`,`Mobile`),home:t(`contacts.typeHome`,`Home`),work:t(`contacts.typeWork`,`Work`),other:t(`contacts.typeOther`,`Other`)};return[{value:``,label:t(`contacts.typeDefault`,`Default`)},...e.map(e=>({value:e,label:n[e]}))]}typeValue(e){let t=(e??``).toLowerCase();return t===`mobile`?`cell`:t}handleAddCategory(){let e=this.newCategoryName.trim();if(e){this.dispatchEvent(new CustomEvent(`update-categories`,{detail:{category:e},bubbles:!0,composed:!0})),this.newCategoryName=``;let t=this.shadowRoot?.querySelector(`alps-popup`);t&&t.close()}}static{this.styles=[k,e,y`
    :host {
      display: flex;
      flex-direction: column;
      height: 100%;
      background: var(--bg-primary, #ffffff);
    }
    
    .desktop-only {
      display: block;
    }
    @media (max-width: 768px) {
      .desktop-only {
        display: none !important;
      }
    }

    .empty-state {
      display: flex;
      align-items: center;
      justify-content: center;
      height: 100%;
      color: var(--text-muted, #9ca3af);
    }

    .empty-state.selection {
      flex-direction: column;
      gap: 16px;
    }

    /* Decoration, drawn as alps-icon-btn draws its icon, without the button. */
    .selection-icon {
      display: flex;
      padding: 6px;
      margin-inline-end: 8px;
    }

    .selection-icon .icon {
      width: 18px;
      height: 18px;
      fill: currentColor;
    }

    .contact-detail-header {
      font-size: 24px;
      font-weight: 600;
      margin-bottom: 24px;
      text-align: center;
    }
    .contact-detail-email {
      font-size: 16px;
      color: var(--text-secondary, #4b5563);
      margin-bottom: 24px;
    }
    .edit-form {
      display: flex;
      flex-direction: column;
      gap: 16px;
      max-width: 400px;
      width: 100%;
      margin: 0 auto;
    }
    .multi-field-row {
      display: flex;
      gap: 8px;
      align-items: center;
    }
    .multi-field-row alps-input {
      flex: 1;
    }
    .birthday-label, .address-label {
      font-size: 13px;
      color: var(--text-secondary, #4b5563);
      margin-bottom: 6px;
    }
    .address-fields {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .birthday-fields > * {
      flex: 1;
      min-width: 0;
    }
    .birthday-fields .birthday-month {
      flex: 2;
    }
    .multi-field-type {
      flex: none;
      inline-size: 8.5rem;
    }
    /* The categories menu: a field for a new one, then the ones there are. */
    .new-category {
      padding: 8px;
      display: flex;
      gap: 8px;
      cursor: default;
      min-width: 200px;
    }
    .new-category-input {
      flex: 1;
      min-width: 0;
    }
    .check-space {
      width: 16px;
    }
    .item-text.uncategorized {
      font-weight: 500;
    }
    .add-field-btn {
      align-self: flex-start;
      margin-top: -8px;
      margin-bottom: 4px;
      --btn-padding: 2px 6px;
      --btn-font-size: 13px;
      --btn-icon-size: 14px;
      --btn-gap: 4px;
    }
    .add-field-btn:hover {
      text-decoration: underline;
    }
    .view-header {
      display: flex;
      flex-direction: column;
      align-items: center;
      margin-bottom: 32px;
    }
    /* The name and title, close under the avatar's header. */
    .view-header.names {
      margin-top: -32px;
    }
    .view-name {
      font-size: 24px;
      font-weight: 600;
      margin-top: 16px;
      margin-bottom: 4px;
      text-align: center;
      color: var(--text-primary);
    }
    .view-organization {
      font-size: 14px;
      color: var(--text-secondary, #6b7280);
      margin-bottom: 12px;
      text-align: center;
    }
    .view-categories {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      justify-content: center;
    }
    .category-pill {
      background: var(--bg-selected, #eff6ff);
      color: var(--accent-hover, #2563eb);
      padding: 4px 12px;
      border-radius: var(--pill-radius, 16px);
      corner-shape: var(--pill-corner-shape, round);
      font-size: 12px;
      font-weight: 500;
    }
    .view-details {
      display: flex;
      flex-direction: column;
      gap: 16px;
      max-width: 400px;
      width: 100%;
      margin: 0 auto;
    }
    .detail-group {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .detail-group:not(:last-child) {
      border-bottom: 1px solid var(--border-color, #e5e7eb);
      padding-bottom: 16px;
    }
    .group-label {
      font-size: 11px;
      font-weight: 400;
      color: var(--text-muted, #9ca3af);
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .group-value {
      font-size: 15px;
      color: var(--text-primary);
      word-break: break-word;
      white-space: pre-wrap;
    }
    .group-value a {
      color: var(--accent-hover, #2563eb);
      text-decoration: none;
    }
    .group-value a:hover {
      text-decoration: underline;
    }
    .view-categories alps-button {
      --btn-padding: 2px 8px;
    }

    .dropdown-item {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .heading {
      margin: 0;
      overflow: hidden;
      font-size: 16px;
      font-weight: 600;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      width: 100%;
    }
  `]}willUpdate(e){this.nothingTyped&&this.dirty&&(this.nothingTyped=!1),e.has(`isEditing`)&&e.get(`isEditing`)&&!this.isEditing&&(this.focusToPen=re(this)||ie())}updated(e){if(this.nameRegion(),this.moveFocus(e),e.has(`contact`)||e.has(`isEditing`)){let t=e.has(`isEditing`)&&this.isEditing,n=e.get(`contact`),r=n?.isTemporary&&this.contact?.isTemporary&&n!==this.contact;this.contact&&this.isEditing&&(t||r||!this.editForm||this.editForm.path!==this.contact.path)&&(this.editContact=this.contact,this.editUsername=F()??(this.settingsStore?.getState().loginUsername||``),this.editForm={...this.contact},this.birthday=q(String(this.editForm.birthday||``)),Array.isArray(this.editForm.emails)&&this.editForm.emails.length>0?this.editForm.emails=this.editForm.emails.map((e,t)=>({...e,id:e.id||`emails:${t}`})):this.editForm.email?this.editForm.emails=[{value:this.editForm.email,type:``,id:`emails:0`}]:this.editForm.emails=[{value:``,type:``,id:crypto.randomUUID()}],Array.isArray(this.editForm.phones)&&this.editForm.phones.length>0?this.editForm.phones=this.editForm.phones.map((e,t)=>({...e,id:e.id||`phones:${t}`})):this.editForm.phone?this.editForm.phones=[{value:this.editForm.phone,type:``,id:`phones:0`}]:this.editForm.phones=[{value:``,type:``,id:crypto.randomUUID()}],this.opened=this.formState())}}nameRegion(){let e=(e,t)=>this.i18nStore?.t(e,t)??e,t=this.selectedCount>0?e(`contacts.selectedContacts`,{count:this.selectedCount}):this.contact?.isTemporary?e(`contacts.newContact`):this.contact?this.contact.name||this.contact.email||e(`contacts.unnamedContact`):``;t?(this.getAttribute(`role`)!==`region`&&this.setAttribute(`role`,`region`),this.getAttribute(`aria-label`)!==t&&this.setAttribute(`aria-label`,t)):(this.removeAttribute(`role`),this.removeAttribute(`aria-label`))}moveFocus(e){if(e.has(`isEditing`)&&this.isEditing&&this.selectedCount===0){this.nothingTyped=!1;let e=this.shadowRoot?.querySelector(`.edit-form alps-input`);e&&e.updateComplete.then(()=>e.focus())}if(this.focusToPen){this.focusToPen=!1;let e=this.shadowRoot?.querySelector(`.edit-btn`);e&&e.updateComplete.then(()=>e.focus())}}disconnectedCallback(){super.disconnectedCallback(),this.settleDiscard(!1)}formState(){let e=this.editForm||{},t=e=>String(e??``),n=(e=[])=>e.filter(e=>t(e.value).trim()).map(e=>[t(e.value),t(e.type)]);return JSON.stringify([[`name`,`nickname`,`organization`,`title`,`url`,`note`,`public_key`].map(n=>t(e[n])),l.map(n=>t(e.address_parts?.[n])),n(e.emails),n(e.phones),this.birthday])}get dirty(){return this.isEditing&&this.formState()!==this.opened}confirmLeave(){return this.saving?Promise.resolve(!1):this.dirty?(this.answerDiscard?.(!1),this.askDiscard=!0,new Promise(e=>{this.answerDiscard=e})):Promise.resolve(!0)}settleDiscard(e){this.askDiscard=!1;let t=this.answerDiscard;this.answerDiscard=void 0,t?.(e)}async cancelEdit(){await this.confirmLeave()&&this.dispatchEvent(new CustomEvent(`cancel-edit`))}handleBack(){this.isEditing&&this.selectedCount===0?this.cancelEdit():this.dispatchEvent(new CustomEvent(`close`))}handleEscape(){this.selectedCount===0&&this.handleBack()}handleInput(e,t){this.editForm={...this.editForm,[e]:t}}handleAddressInput(e,t){this.handleInput(`address_parts`,{...this.editForm.address_parts,[e]:t})}handleBirthdayInput(e,t){this.birthday={...this.birthday,[e]:t};let n=J(this.birthday);n!==null&&n!==J(q(String(this.editForm.birthday||``)))&&this.handleInput(`birthday`,n)}handleMultiInput(e,t,n,r){let i=[...this.editForm[e]||[]];i[t]&&(i[t]={...i[t],[n]:r},this.editForm={...this.editForm,[e]:i,...e===`emails`?{email:i[0]?.value||``}:{phone:i[0]?.value||``}})}addMultiField(e){let t=[...this.editForm[e]||[]];t.push({value:``,type:``,id:crypto.randomUUID()}),this.editForm={...this.editForm,[e]:t},this.requestUpdate()}removeMultiField(e,t){let n=[...this.editForm[e]||[]];n.splice(t,1),this.editForm={...this.editForm,[e]:n,...e===`emails`?{email:n[0]?.value||``}:{phone:n[0]?.value||``}}}formatTypeLabel(e,t){if(!e)return t;let n=e.toLowerCase();return`${{home:this.i18nStore?.t(`contacts.typeHome`)||`Home`,work:this.i18nStore?.t(`contacts.typeWork`)||`Work`,other:this.i18nStore?.t(`contacts.typeOther`)||`Other`,cell:this.i18nStore?.t(`contacts.typeMobile`)||`Mobile`,mobile:this.i18nStore?.t(`contacts.typeMobile`)||`Mobile`}[n]||e.charAt(0).toUpperCase()+e.slice(1).toLowerCase()} ${t}`}handleSave(){if(!this.saving){if(this.dirty)this.dispatchEvent(Object.assign(new CustomEvent(`save`,{detail:this.editForm,bubbles:!0,composed:!0}),{sourceContact:this.editContact,sourceUsername:this.editUsername}));else{if(!this.contact?.isTemporary){this.dispatchEvent(new CustomEvent(`cancel-edit`));return}this.nothingTyped=!0,this.shadowRoot?.querySelector(`.edit-form alps-input`)?.focus()}}}renderDetailRow(e,t,n=!1,r=!1){if(!t)return``;let i=v`${t}`,a=`auto`;if(n||e===`Email Address`||e===`Email`||e.endsWith(`Email`)||e.endsWith(this.i18nStore?.t(`contacts.email`)||`Email`))i=v`<a href="mailto:${t}" @click=${e=>{e.preventDefault();let n=ae(this.contact?.name,t);this.composeStore?.openComposer({to:[n]})}}>${t}</a>`,a=`ltr`;else if(r||e===`Phone`||e.endsWith(`Phone`)||e.endsWith(this.i18nStore?.t(`contacts.phone`)||`Phone`))i=v`<a href="tel:${t}">${t}</a>`,a=`ltr`;else if(e===`URL`){let e=t.startsWith(`http`)?t:`https://${t}`;i=v`<a href=${e} target="_blank" rel="noopener noreferrer">${t}</a>`,a=`ltr`}return v`
      <div class="detail-group">
        <div class="group-label">${e}</div>
        <div class="group-value" dir=${a}>${i}</div>
      </div>
    `}get isStarred(){return this.selectedCount>0?this.allSelectedStarred:this.contact?.categories?.includes(`Favorites`)||!1}get formattedBirthday(){if(!this.contact?.birthday)return``;let e=String(this.contact.birthday),t=this.settingsStore?.getState()?.dateFormat||`auto`,n=K(e);return n?n.year===void 0?te(n.month,n.day,t):O(G(n.year,n.month,n.day),t):e}get shownAddress(){let e=this.contact?.address_parts;return e?l.map(t=>(e[t]||``).trim()).filter(Boolean).join(`
`):this.contact?.address||``}renderAddress(){let e=e=>this.i18nStore?.t(e)||``,t=this.editForm.address_parts||{};return v`
      <div role="group" aria-labelledby="address-label">
        <div class="address-label" id="address-label">${e(`contacts.address`)}</div>
        <div class="address-fields">
          ${l.map(n=>v`
            <alps-input class="address-${n.replace(`_`,`-`)}" placeholder=${e(W[n])} label=${e(W[n])}
              .value=${t[n]||``} @input=${e=>this.handleAddressInput(n,e.target.value)}></alps-input>
          `)}
        </div>
      </div>
    `}renderBirthday(){let e=e=>this.i18nStore?.t(e)||``,t=new Intl.DateTimeFormat(this.i18nStore?.getIntlLanguage?.(),{month:`long`}),n=(e,t)=>Array.from({length:e},(e,n)=>({value:String(n+1),label:t(n+1)})),r=v`<alps-select class="birthday-day" label=${e(`contacts.birthdayDay`)} .value=${this.birthday.day}
      .options=${[{value:``,label:e(`contacts.birthdayDay`)},...n(31,String)]}
      @change=${e=>this.handleBirthdayInput(`day`,e.target.value)}></alps-select>`,i=v`<alps-select class="birthday-month" label=${e(`contacts.birthdayMonth`)} .value=${this.birthday.month}
      .options=${[{value:``,label:e(`contacts.birthdayMonth`)},...n(12,e=>t.format(new Date(2e3,e-1,1)))]}
      @change=${e=>this.handleBirthdayInput(`month`,e.target.value)}></alps-select>`,a={year:v`<alps-input class="birthday-year" placeholder=${e(`contacts.birthdayYear`)} label=${e(`contacts.birthdayYear`)} .value=${this.birthday.year}
      @input=${e=>this.handleBirthdayInput(`year`,e.target.value)}></alps-input>`,month:i,day:r},o=j(this.settingsStore?.getState()?.dateFormat||`auto`).map(e=>a[e]);return v`
      <div role="group" aria-labelledby="birthday-label">
        <div class="birthday-label" id="birthday-label">${e(`contacts.birthday`)}</div>
        <div class="multi-field-row birthday-fields">${o}</div>
      </div>
    `}render(){if(!this.contact&&!this.isEditing&&this.selectedCount===0)return v`
        <div class="empty-state">${this.i18nStore?.t(`contacts.selectContact`)}</div>
      `;let e=this.isEditing&&this.selectedCount===0,t=!!this.contact?.isTemporary;return v`
      <alps-detail-panel ?back=${this.isMobile} backLabel=${this.i18nStore?.t(`contacts.back`)??``}
        @panel-back=${this.handleBack} @panel-escape=${this.handleEscape}>
        ${e?v`
          <h2 slot="actions" class="heading">${this.i18nStore?.t(t?`contacts.newContact`:`contacts.editContact`)}</h2>
        `:v`
        <alps-icon-btn slot="actions" title="${this.i18nStore?.t(`contacts.delete`)}" @click=${()=>this.dispatchEvent(new CustomEvent(`delete`))} icon="trash"></alps-icon-btn>
        
        <alps-popup slot="actions" align="end" @popup-close=${()=>{}}>
          <alps-icon-btn slot="trigger" title="${this.i18nStore?.t(`contacts.addToCategory`)}" icon="folderOpen"></alps-icon-btn>
          
          <div class="new-category" @click=${e=>e.stopPropagation()}>
            <alps-input
              class="new-category-input"
              label=${this.i18nStore?.t(`contacts.newCategory`)||`New Category`}
              placeholder=${this.i18nStore?.t(`contacts.newCategory`)||`New Category`}
              .value=${this.newCategoryName}
              @input=${e=>this.newCategoryName=e.target.value}
              @keydown=${e=>{e.key===`Enter`&&!ne(e)&&(e.preventDefault(),this.handleAddCategory())}}></alps-input>
            <alps-button variant="normal" @click=${this.handleAddCategory}>${this.i18nStore?.t(`contacts.add`)||`Add`}</alps-button>
          </div>
          
          ${this.contact?.categories&&this.contact.categories.length>0||this.uniqueCategories.length>0?v`<div class="dropdown-divider"></div>`:``}

          ${this.uniqueCategories.map(e=>{let t=this.contact?.categories?.includes(e);return v`
              <button class="dropdown-item ${t?`active`:``}" @click=${t=>{t.stopPropagation(),this.dispatchEvent(new CustomEvent(`update-categories`,{detail:{category:e},bubbles:!0,composed:!0}))}}>
                ${t?M(`check`):v`<div class="check-space"></div>`}
                <span class="item-text">${e}</span>
              </button>
            `})}

          ${this.contact?.categories&&this.contact.categories.length>0?v`
            ${this.uniqueCategories.length>0?v`<div class="dropdown-divider"></div>`:``}
            <button class="dropdown-item" @click=${()=>{this.dispatchEvent(new CustomEvent(`update-categories`,{detail:{category:``},bubbles:!0,composed:!0}));let e=this.shadowRoot?.querySelector(`alps-popup`);e&&e.close()}}>
              <span class="item-text uncategorized">${this.i18nStore?.t(`contacts.uncategorized`)}</span>
            </button>
          `:``}
        </alps-popup>

        <div slot="actions" class="toolbar-separator"></div>
        
        <alps-icon-btn slot="actions"
          title="${this.i18nStore?.t(`contacts.toggleStar`)}" 
          @click=${()=>this.dispatchEvent(new CustomEvent(`toggle-star`))} 
          icon=${this.isStarred?`starFourFill`:`starFour`}
          ?active=${this.isStarred}
        ></alps-icon-btn>
        
        ${this.selectedCount>0?``:v`
          <alps-icon-btn slot="end" class="edit-btn"
            title=${this.i18nStore?.t(`contacts.editContact`)}
            @click=${()=>this.dispatchEvent(new CustomEvent(`edit`))}
            icon="pen"
          ></alps-icon-btn>
        `}
        `}

        ${this.selectedCount>0?v`
          <div class="empty-state selection">
            <div class="selection-icon">${M(`users`)}</div>
            <span>${this.i18nStore?.t(`contacts.selectedContacts`,{count:this.selectedCount})}</span>
          </div>
        `:v`
        <div class="view-header">
          <alps-avatar .name=${(this.isEditing?this.editForm.name||this.editForm.email:this.contact?.name||this.contact?.email)||this.i18nStore?.t(`contacts.unnamedContact`)||``} .email=${this.isEditing?this.editForm.email:this.contact?.email} .src=${this.contact?.avatar||``} .size=${100}></alps-avatar>
        </div>

        ${this.isEditing?v`
          <div class="edit-form">
            <alps-input 
              placeholder="${this.i18nStore?.t(`contacts.name`)}" 
              .value=${this.editForm.name||``} 
              .errorMessage=${this.nothingTyped?this.i18nStore?.t(`contacts.nothingToSave`):void 0}
              @input=${e=>this.handleInput(`name`,e.target.value)}>
            </alps-input>
            <alps-input placeholder="${this.i18nStore?.t(`contacts.nickname`)}" .value=${this.editForm.nickname||``} @input=${e=>this.handleInput(`nickname`,e.target.value)}></alps-input>
            <alps-input placeholder="${this.i18nStore?.t(`contacts.organization`)}" .value=${this.editForm.organization||``} @input=${e=>this.handleInput(`organization`,e.target.value)}></alps-input>
            <alps-input placeholder="${this.i18nStore?.t(`contacts.titleField`)}" .value=${this.editForm.title||``} @input=${e=>this.handleInput(`title`,e.target.value)}></alps-input>

            ${(this.editForm.emails||[]).map((e,t)=>v`
              <div class="multi-field-row">
                <alps-input 
                  placeholder="${this.i18nStore?.t(`contacts.email`)}" 
                  type="email"
                  .value=${e.value||``} 
                  @input=${e=>this.handleMultiInput(`emails`,t,`value`,e.target.value)}>
                </alps-input>
                <alps-select class="multi-field-type" label=${this.i18nStore?.t(`contacts.emailType`)??``}
                  .options=${this.typeOptions([`home`,`work`,`other`])} .value=${this.typeValue(e.type)}
                  @change=${e=>this.handleMultiInput(`emails`,t,`type`,e.target.value)}></alps-select>
                ${(this.editForm.emails||[]).length>1?v`
                  <alps-icon-btn icon="trash" @click=${()=>this.removeMultiField(`emails`,t)} title="${this.i18nStore?.t(`contacts.delete`)}"></alps-icon-btn>
                `:``}
              </div>
            `)}
            <alps-button class="add-field-btn" variant="text" icon="plusBold" @click=${()=>this.addMultiField(`emails`)}>${this.i18nStore?.t(`contacts.addEmail`)||`Add Email`}</alps-button>

            ${(this.editForm.phones||[]).map((e,t)=>v`
              <div class="multi-field-row">
                <alps-input 
                  placeholder="${this.i18nStore?.t(`contacts.phone`)}" 
                  .value=${e.value||``} 
                  @input=${e=>this.handleMultiInput(`phones`,t,`value`,e.target.value)}>
                </alps-input>
                <alps-select class="multi-field-type" label=${this.i18nStore?.t(`contacts.phoneType`)??``}
                  .options=${this.typeOptions([`cell`,`home`,`work`,`other`])} .value=${this.typeValue(e.type)}
                  @change=${e=>this.handleMultiInput(`phones`,t,`type`,e.target.value)}></alps-select>
                ${(this.editForm.phones||[]).length>1?v`
                  <alps-icon-btn icon="trash" @click=${()=>this.removeMultiField(`phones`,t)} title="${this.i18nStore?.t(`contacts.delete`)}"></alps-icon-btn>
                `:``}
              </div>
            `)}
            <alps-button class="add-field-btn" variant="text" icon="plusBold" @click=${()=>this.addMultiField(`phones`)}>${this.i18nStore?.t(`contacts.addPhone`)||`Add Phone`}</alps-button>

            ${this.renderAddress()}
            <alps-input placeholder="${this.i18nStore?.t(`contacts.url`)}" type="url" .value=${this.editForm.url||``} @input=${e=>this.handleInput(`url`,e.target.value)}></alps-input>
            ${this.renderBirthday()}
            <alps-textarea label=${this.i18nStore?.t(`contacts.notes`)??``} .placeholder=${this.i18nStore?.t(`contacts.notes`)??``}
              .value=${this.editForm.note||``} @input=${e=>this.handleInput(`note`,e.target.value)}></alps-textarea>
            <alps-textarea code input-dir="ltr" label=${this.i18nStore?.t(`contacts.publicKey`)||`GPG Public Key Block`}
              .placeholder=${this.i18nStore?.t(`contacts.publicKey`)||`GPG Public Key Block`}
              .value=${this.editForm.public_key||``} @input=${e=>this.handleInput(`public_key`,e.target.value)}></alps-textarea>
          </div>
        `:v`
          <div class="view-header names">
            <div class="view-name">
              ${this.contact.name||this.contact.email?N(this.contact.name,this.contact.email):this.i18nStore?.t(`contacts.unnamedContact`)||`Unnamed Contact`} ${this.contact.nickname?`(${this.contact.nickname})`:``}
            </div>
            ${this.contact.organization||this.contact.title?v`
              <div class="view-organization">
                <bdi>${[this.contact.title,this.contact.organization].filter(Boolean).join(`, `)}</bdi>
              </div>
            `:``}
            ${this.contact.categories&&this.contact.categories.length>0?v`
              <div class="view-categories">
                ${this.contact.categories.map(e=>v`<span class="category-pill"><bdi>${e}</bdi></span>`)}
              </div>
            `:``}
          </div>
          <div class="view-details">
            ${this.contact.emails&&this.contact.emails.length>0?this.contact.emails.map(e=>this.renderDetailRow(this.formatTypeLabel(e.type,this.i18nStore?.t(`contacts.email`)||`Email`),e.value,!0)):this.renderDetailRow(this.i18nStore?.t(`contacts.email`)||`Email`,this.contact.email,!0)}
            ${this.contact.phones&&this.contact.phones.length>0?this.contact.phones.map(e=>this.renderDetailRow(this.formatTypeLabel(e.type,this.i18nStore?.t(`contacts.phone`)||`Phone`),e.value,!1,!0)):this.renderDetailRow(this.i18nStore?.t(`contacts.phone`)||`Phone`,this.contact.phone,!1,!0)}
            ${this.renderDetailRow(this.i18nStore?.t(`contacts.address`),this.shownAddress)}
            ${this.renderDetailRow(this.i18nStore?.t(`contacts.birthday`),this.formattedBirthday)}
            ${this.renderDetailRow(this.i18nStore?.t(`contacts.url`),this.contact.url)}
            ${this.renderDetailRow(this.i18nStore?.t(`contacts.notes`),this.contact.note)}
            ${this.contact.public_key?v`
              <div class="detail-group">
                <div class="group-label">${this.i18nStore?.t(`contacts.publicKey`)||`Public Key`}</div>
                <alps-public-key class="group-value" dir="ltr" .value=${this.contact.public_key}></alps-public-key>
              </div>
            `:``}
          </div>
        `}
        `}

        ${e?v`
          <div slot="footer" class="actions">
            <alps-button class="cancel" variant="text" ?disabled=${this.saving} @click=${this.cancelEdit}>${this.i18nStore?.t(`contacts.cancel`)}</alps-button>
            <alps-button class="save" variant="primary"
              ?busy=${this.saving}
              @click=${this.handleSave}>${this.i18nStore?.t(`contacts.save`)}</alps-button>
          </div>
        `:``}
      </alps-detail-panel>

      ${this.askDiscard?v`
        <ui-confirm
          class="discard"
          heading=${this.i18nStore?.t(`contacts.discardTitle`)??``}
          message=${this.i18nStore?.t(`contacts.discardMessage`)??``}
          confirmText=${this.i18nStore?.t(`contacts.discard`)??``}
          cancelText=${this.i18nStore?.t(`contacts.keepEditing`)??``}
          isDanger
          @confirm=${()=>this.settleDiscard(!0)}
          @cancel=${()=>this.settleDiscard(!1)}
        ></ui-confirm>
      `:``}
    `}};A([x({type:Object})],Y.prototype,`contact`,void 0),A([x({type:Boolean})],Y.prototype,`isEditing`,void 0),A([x({type:Boolean})],Y.prototype,`saving`,void 0),A([x({type:Array})],Y.prototype,`uniqueCategories`,void 0),A([x({type:Boolean})],Y.prototype,`isMobile`,void 0),A([x({type:Number})],Y.prototype,`selectedCount`,void 0),A([x({type:Boolean})],Y.prototype,`allSelectedStarred`,void 0),A([C({context:E})],Y.prototype,`i18nStore`,void 0),A([C({context:o})],Y.prototype,`composeStore`,void 0),A([C({context:P,subscribe:!0})],Y.prototype,`settingsStore`,void 0),A([w()],Y.prototype,`editForm`,void 0),A([w()],Y.prototype,`birthday`,void 0),A([w()],Y.prototype,`newCategoryName`,void 0),A([w()],Y.prototype,`askDiscard`,void 0),A([w()],Y.prototype,`nothingTyped`,void 0),Y=A([S(`alps-contact-view`)],Y);var X=e=>`alps_contacts_categories_${e}`,oe=`contacts_categories_cache`,Z=/^#\/contacts\/?([^\/]*)\/?(.*)$/,Q={delete:[`contacts.deleteUnconfirmed`,`contacts.deleteOneUnconfirmed`],update:[`contacts.updateUnconfirmed`,`contacts.updateOneUnconfirmed`]},$=class extends T{constructor(...e){super(...e),this.contacts=[],this.sortOrder=`asc`,this.showOnlyStarred=!1,this.loading=!0,this.pageReady=!1,this.isSpinning=!1,this.showInitialLoader=f(),this.selectedContact=null,this.filterQuery=``,this.isEditing=!1,this.saving=!1,this.selectedCategory=``,this.showCreatePrompt=!1,this.showDeleteConfirm=!1,this.addedCategories=[],this.sidebarWidth=250,this.listWidth=380,this.sidebarCollapsed=!1,this.isMobile=window.innerWidth<=768,this.mobileSidebarOpen=!1,this.isSidebarDragging=!1,this.isPaneDragging=!1,this.densityMode=`compact`,this.selectedContacts=new Set,this.listScrolled=!1,this.categoryToRename=null,this.categoryToDelete=null,this.syncIntervalTimer=null,this.readEpoch=0,this.loadedQuery=``,this.lastLoadedAt=null,this.wholeBook=[],this.wholeCardPath=null,this.cardRead=null,this.cardGeneration=0,this.mergedBook=null,this._handleSettingsChange=()=>{if(this.settingsStore){let e=this.settingsStore.getState();if(this.sidebarCollapsed=e.sidebarCollapsed,this.densityMode=e.densityMode||`compact`,this.syncIntervalTimer&&=(clearInterval(this.syncIntervalTimer),null),e.checkMailInterval&&e.checkMailInterval>0){let t=e.checkMailInterval*60*1e3;this.syncIntervalTimer=setInterval(()=>{this.fetchContacts()},t)}}},this._handleWindowResize=()=>{this.isMobile=window.innerWidth<=768},this.restoringHash=!0,this.loadAddedCategories=()=>{try{localStorage.removeItem(oe);let e=F(),t=e?JSON.parse(localStorage.getItem(X(e))||`[]`):[];this.addedCategories=Array.isArray(t)?t:[];let n=e?JSON.parse(localStorage.getItem(X(e)+`_pending`)||`[]`):[];this.pendingCategoryChanges=new Map(Array.isArray(n)?n.filter(e=>Array.isArray(e)&&typeof e[0]==`string`&&(typeof e[1]==`string`||e[1]===null)).map(([e,t])=>[e,t??void 0]):[])}catch{this.addedCategories=[],this.pendingCategoryChanges.clear()}},this._handleHashChange=()=>{a(window.location.hash)||u(window.location.hash,`contacts`)&&(this.selectedContact?.isTemporary&&this.editHash===window.location.hash||this.readHash(window.location.hash))},this.listError=``,this.unreadableBooks=[],this.editHash=``,this.toolbarVersions=new Map,this.pendingCategoryChanges=new Map,this.queuedSaves=[],this.saveTargets=new WeakMap,this.saveActive=!0,this.saveLifetime=0,this.handleSaveOwnerChange=()=>{this.saveLifetime++,this.readEpoch++,this.lastLoadedAt=null,this.goneCards.clear(),this.queuedSaves=[],this.saveTargets=new WeakMap,this.toolbarVersions.clear(),this.pendingCategoryChanges.clear(),this.loadAddedCategories()},this.saveRunning=!1,this.conflictedPath=null,this.gonePath=null,this.goneCards=new Set,this.stopResize=null,this.startResize=e=>{e.preventDefault(),this.stopResize?.(),this.isPaneDragging=!0;let t=e.clientX,n=this.listWidth,r=getComputedStyle(this).direction===`rtl`?-1:1,i=e=>{let i=(e.clientX-t)*r;this.listWidth=Math.max(250,Math.min(800,n+i))},a=()=>{this.stopResize=null,this.isPaneDragging=!1,window.removeEventListener(`mousemove`,i),window.removeEventListener(`mouseup`,a)};this.stopResize=a,window.addEventListener(`mousemove`,i),window.addEventListener(`mouseup`,a)}}static{this.styles=[k,d.styles,_.styles,e,y`
    :host {
      display: flex;
      flex-direction: column;
      height: 100vh;
      width: 100vw;
      background-color: var(--bg-primary, #ffffff);
      color: var(--text-primary);
      overflow: hidden;
      /* Not a scroll container: see the mailbox page's host. */
      overflow: clip;
    }
    .folder-name {
      flex: 1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    /* --list-width is what the resizer was dragged to. */
    .contact-list-pane {
      width: var(--list-width);
      flex-shrink: 0;
      background: var(--pane-bg, var(--bg-primary, #ffffff));
      display: flex;
      flex-direction: column;
      position: relative;
      border-inline-end: var(--pane-border-width, 1px) solid var(--border-color, #e5e7eb);
    }
    .app-container.mobile-view .contact-list-pane {
      width: 100%;
    }
    .resizer {
      background: transparent;
      position: relative;
      z-index: 25;
      flex-shrink: 0;
      width: 4px;
      margin: 0 -2px;
      cursor: col-resize;
    }
    .resizer::after {
      content: '';
      position: absolute;
      background: transparent;
      transition: background 0.2s;
      width: 3px;
      top: 0;
      bottom: 0;
      inset-inline-start: 1px;
    }
    .resizer:hover, .resizer.dragging {
      z-index: 9999;
    }
    .resizer:hover::after, .resizer.dragging::after {
      background: var(--accent-color, #005A9E);
      width: 3px;
      inset-inline-start: 0;
    }
    .app-container.collapsed .contact-list-pane {
      box-shadow: var(--edge-shadow-color, rgba(95, 95, 95, 0.1)) calc(-4px * var(--ui-inline-direction, 1)) 0 var(--edge-shadow-blur, 4px) -2px;
      z-index: 25;
      border-inline-start: var(--pane-border-width, 1px) solid var(--border-color, #e5e7eb);
    }
    .contact-reader-pane {
      background: var(--bg-primary, #ffffff);
      padding: 0;
      overflow-y: auto;
      flex: 1;
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
    .contact-reader-pane alps-contact-view {
      flex: 1;
      width: 100%;
    }
    
    .app-container.mobile-view.reading .contact-list-pane {
      display: none !important;
    }
    .app-container.mobile-view:not(.reading) .contact-reader-pane {
      display: none !important;
    }

    .empty-state {
      display: flex;
      align-items: center;
      justify-content: center;
      height: 100%;
      color: var(--text-muted, #9ca3af);
    }
    .contact-detail-header {
      font-size: 24px;
      font-weight: 600;
      margin-bottom: 8px;
    }
    .contact-detail-email {
      font-size: 16px;
      color: var(--text-secondary, #4b5563);
      margin-bottom: 24px;
    }
    .contact-actions {
      display: flex;
      gap: 12px;
      margin-top: 24px;
    }
    .edit-form {
      display: flex;
      flex-direction: column;
      gap: 16px;
      max-width: 400px;
    }
    .edit-textarea {
      width: 100%;
      min-height: 80px;
      padding: 8px 12px;
      border: 1px solid var(--border-color, #d1d5db);
      border-radius: var(--radius-md, 6px);
      font-family: inherit;
      font-size: 14px;
      resize: vertical;
      box-sizing: border-box;
    }
    .contact-details-grid {
      display: flex;
      flex-direction: column;
      gap: 12px;
      margin-bottom: 24px;
    }
    .detail-row {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .detail-label {
      font-size: 12px;
      font-weight: 600;
      color: var(--text-secondary, #6b7280);
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .detail-value {
      font-size: 14px;
      color: var(--text-primary);
      white-space: pre-wrap;
    }

  `]}updated(e){if(super.updated(e),e.has(`densityMode`)){let e=this.settingsStore?.getState().densityMode||`normal`;this.dataset.density=e;let t=this.shadowRoot?.querySelector(`.contact-list-pane`);t&&(t.classList.remove(`density-loose`,`density-normal`,`density-compact`,`density-ultra-compact`),t.classList.add(`density-${e}`))}}willUpdate(e){super.willUpdate(e),e.has(`loading`)&&this.loading&&(this.isSpinning=!0)}handleSpinIteration(){this.loading||(this.isSpinning=!1)}connectedCallback(){super.connectedCallback(),this.restoringHash=!0,this.saveActive=!0,this.showInitialLoader=f(),this.classList.add(`density-compact`),this.loadAddedCategories(),window.addEventListener(`alps-active-user-changed`,this.handleSaveOwnerChange);let e=this.settingsStore?.getState().checkMailInterval,t=(e&&e>0?e:5)*6e4;this.lastLoadedAt!==null&&this.loadedQuery===this.filterQuery&&!this.listError&&Date.now()-this.lastLoadedAt<t?(this.loading=!1,this.isSpinning=!1,this.restoringHash=!1,this.isEditing&&this.selectedContact||this.readHash(m()??``)):this.fetchContacts(),window.addEventListener(`resize`,this._handleWindowResize),window.addEventListener(`hashchange`,this._handleHashChange),this.settingsStore&&(this.settingsStore.addEventListener(`change`,this._handleSettingsChange),this._handleSettingsChange()),setTimeout(()=>{this.restoringHash&&this.readHash(m()??``)},0)}disconnectedCallback(){super.disconnectedCallback(),this.stopResize?.(),window.removeEventListener(`resize`,this._handleWindowResize),window.removeEventListener(`hashchange`,this._handleHashChange),window.removeEventListener(`alps-active-user-changed`,this.handleSaveOwnerChange),this.saveActive=!1,this.saveLifetime++,this.readEpoch++,this.goneCards.clear(),this.queuedSaves=[],this.saveTargets=new WeakMap,this.toolbarVersions.clear(),this.pendingCategoryChanges.clear(),this.settingsStore&&this.settingsStore.removeEventListener(`change`,this._handleSettingsChange),this.syncIntervalTimer&&=(clearInterval(this.syncIntervalTimer),null)}saveAddedCategories(){let e=F();if(e)try{localStorage.setItem(X(e),JSON.stringify(this.addedCategories)),localStorage.setItem(X(e)+`_pending`,JSON.stringify([...this.pendingCategoryChanges]))}catch{}}readHash(e){let t=e.match(Z);if(this.isEditing&&this.selectedContact){let n=t?.[2]?decodeURIComponent(t[2]):``,r=this.selectedContact.uid?.replace(/^urn:uuid:/,``)||this.selectedContact.path;if((!n||n!==r)&&this.contactView?.dirty){let t=this.editHash;this.leaveEdit().then(n=>{n?this.readHash(e):t&&window.location.hash!==t&&history.replaceState(history.state,``,t)});return}}if(t){let e=t[1]?decodeURIComponent(t[1]):``,n=t[2]?decodeURIComponent(t[2]):``,r=e===`all`||!e?``:e;if(this.selectedCategory!==r&&(this.selectedCategory=r,this.selectedContacts=new Set,this.isMobile&&(this.mobileSidebarOpen=!1)),n){if((this.selectedContact?.uid?.replace(/^urn:uuid:/,``)||this.selectedContact?.path)!==n){if(this.contacts.length===0)return;let e=this.contacts.find(e=>(e.uid?.replace(/^urn:uuid:/,``)||e.path)===n);e&&this.selectContact(e,!1)}}else this.selectedContact=null,this.isEditing=!1}else this.selectedContact=null,this.isEditing=!1}writeHash(e,t){i(e)?this.readHash(e):window.location.hash!==e&&(t===`push`?window.location.hash=e:(history.replaceState(history.state,``,e),this._handleHashChange()))}listHash(){return`#/contacts/${encodeURIComponent(this.selectedCategory||`all`)}`}leaveDeletedCard(){m()?.match(Z)?.[2]&&this.writeHash(this.listHash(),`replace`)}get allContacts(){if(!this.loadedQuery)return this.contacts;let e=this.selectedContact,t=this.mergedBook;if(t&&t.contacts===this.contacts&&t.wholeBook===this.wholeBook&&t.open===e)return t.merged;let n=new Map(this.contacts.filter(e=>e.path).map(e=>[e.path,e]));e?.path&&!n.has(e.path)&&n.set(e.path,e);let r=new Set(this.wholeBook.map(e=>e.path)),i=[...this.contacts.filter(e=>!e.path||!r.has(e.path)),...this.wholeBook.map(e=>n.get(e.path)??e)];return this.mergedBook={contacts:this.contacts,wholeBook:this.wholeBook,open:e,merged:i},i}get uniqueCategories(){let e=new Set(this.addedCategories);for(let t of this.allContacts)if(t.categories)for(let n of t.categories)e.add(n);return Array.from(e).sort((e,t)=>e.localeCompare(t))}get username(){return this.settingsStore?.getState().loginUsername||``}async fetchContacts(){let e=++this.readEpoch,t=new Map(this.contacts.map(e=>[e.path,e]));this.listError=``,this.loading=!0;try{let n=this.filterQuery,[i,a]=await Promise.all([r.fetchContacts(n),n?r.fetchContacts().catch(e=>(console.error(`Failed to read the whole address book beside a search`,e),null)):null]);if(e!==this.readEpoch)return;let o=this.isEditing&&this.selectedContact,s=new Map(this.contacts.filter(e=>e.path&&t.has(e.path)&&t.get(e.path)!==e).map(e=>[e.path,e])),c=e=>e.map(e=>s.get(e.path)??e),l=c(i.contacts||[]);this.contacts=l,this.unreadableBooks=i.unreadable_address_books||[],this.loadedQuery=n,this.lastLoadedAt=Date.now(),n?a&&(this.wholeBook=c(a.contacts||[])):this.wholeBook=this.contacts,(!n||a)&&this.reconcileCategoryNames(this.wholeBook),this.restoringHash?(this.restoringHash=!1,o||this.readHash(m()??``)):o||this._handleHashChange()}catch(t){if(e!==this.readEpoch)return;this.listError=t instanceof R&&t.message===`carddav_not_configured`?`contacts.notConfigured`:`contacts.listLoadFailed`,this.listError!==`contacts.notConfigured`&&console.error(`Failed to fetch contacts`,t)}finally{e===this.readEpoch&&(this.loading=!1,this.pageReady||(this.pageReady=!0,ee(this))),this.showInitialLoader&&setTimeout(()=>{this.showInitialLoader=!1,c()},100)}}clearSearch(){this.filterQuery&&(this.filterQuery=``,this.fetchContacts())}async selectContact(e,t=!0){if(t){if(e.path!==this.selectedContact?.path&&!await this.leaveEdit())return;let t=this.selectedCategory?encodeURIComponent(this.selectedCategory):`all`,n=e.uid?.replace(/^urn:uuid:/,``)||e.path;this.writeHash(`#/contacts/${t}/${encodeURIComponent(n)}`,`push`)}else this.selectedContacts.size>0&&(this.selectedContacts=new Set),this.selectedContact?.path!==e.path&&(this.cardGeneration++,this.saving=!1,this.selectedContact={...e},this.wholeCardPath=null,this.isEditing=!1,this.conflictedPath=null,this.gonePath=null,await this.readOpenCard(e.path))}readOpenCard(e){let t=this.cardGeneration,n=this.saveLifetime,i=F()??this.username,a=()=>this.saveActive&&n===this.saveLifetime&&i===(F()??this.username);if(this.cardRead?.path===e&&this.cardRead.generation===t&&this.cardRead.lifetime===n&&this.cardRead.username===i)return this.cardRead.done;let o=(async()=>{try{let n=await r.fetchContact(e);if(!a())return!1;if(this.cardGeneration===t&&this.selectedContact?.path===n.path)return this.goneCards.delete(n.path),this.selectedContact=n,this.wholeCardPath=n.path,!0}catch(n){if(!a())return!1;n instanceof R&&n.status===404?this.cardGone(e,t):console.error(`Failed to fetch contact details`,n)}return!1})(),s={path:e,generation:t,lifetime:n,username:i,done:o};return this.cardRead=s,o.finally(()=>{this.cardRead===s&&(this.cardRead=null)}),o}cardGone(e,t){this.cardGeneration===t&&this.selectedContact?.path===e&&(this.selectedContact=null,this.isEditing=!1,this.leaveDeletedCard(),window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:this.i18nStore?.t(`contacts.deletedElsewhere`),type:`info`,duration:5e3}}))),this.fetchContacts()}dropGone(e=[]){if(e.length===0)return;for(let t of e)this.goneCards.add(t);for(let t of this.queuedSaves)e.includes(t.target.contact.path)&&(t.target.gone=!0);let t=t=>!!t.path&&e.includes(t.path),n=this.wholeBook===this.contacts;this.contacts=this.contacts.filter(e=>!t(e)),this.wholeBook=n?this.contacts:this.wholeBook.filter(e=>!t(e)),e.some(e=>this.selectedContacts.has(e))&&(this.selectedContacts=new Set([...this.selectedContacts].filter(t=>!e.includes(t))));let r=this.selectedContact;r&&t(r)&&(this.isEditing?this.gonePath=r.path:(this.cardGeneration++,this.selectedContact=null,this.leaveDeletedCard())),this.fetchContacts()}get gestureTargets(){return this.selectedContacts.size>0?Array.from(this.selectedContacts):[this.selectedContact?.path].filter(Boolean)}findContact(e){return this.contacts.find(t=>t.path===e)??this.allContacts.find(t=>t.path===e)??(this.selectedContact?.path===e?this.selectedContact:void 0)}get allSelectedStarred(){if(this.selectedContacts.size===0)return!1;for(let e of this.selectedContacts){let t=this.findContact(e);if(!t||!t.categories?.includes(`Favorites`))return!1}return!0}async handleToggleStar(e,t){if(e.stopPropagation(),t.isTemporary)return;let n=this.contactWorkOwner(),i=t.categories?[...t.categories]:[];i.includes(`Favorites`)?i=i.filter(e=>e!==V):i.push(V);let a={...t,categories:i};this.contacts=this.contacts.map(e=>e.path===t.path?a:e);try{let e=await r.updateCategories(t.path,i);if(!n())return;this.applyETags(e.etag?{[t.path]:e.etag}:void 0),this.selectedContact?.path===t.path&&(this.selectedContact={...this.selectedContact,categories:i})}catch(e){if(!n())return;if(z(e)){this.reportFailure(`contacts.deletedElsewhere`),this.dropGone([t.path]);return}console.error(`Failed to toggle star:`,e),this.reportFailure(L(e)?Q.update[1]:`contacts.starOneFailed`),this.contacts=this.contacts.map(e=>e===a?t:e),L(e)&&this.rereadCategories(t.path)}}async rereadCategories(e){let t=this.contacts.find(t=>t.path===e);try{let n=await r.fetchContact(e);if(!t||this.contacts.find(t=>t.path===e)!==t)return;let i={categories:n.categories??[],...n.etag?{etag:n.etag}:{}};this.contacts=this.contacts.map(t=>t.path===e?{...t,...i}:t),this.selectedContact?.path===e&&(this.selectedContact={...this.selectedContact,...i})}catch(e){console.error(`Failed to re-read a contact after a write that may have landed`,e)}}handleSelectAll(e){let t=e;if(t.detail?t.detail.checked:e.target.checked){if(Array.isArray(t.detail?.paths)){this.selectedContacts=new Set(t.detail.paths);return}let e=this.contacts.filter(e=>!(this.selectedCategory&&(!e.categories||!e.categories.includes(this.selectedCategory))||this.showOnlyStarred&&(!e.categories||!e.categories.includes(`Favorites`))));this.selectedContacts=new Set(e.map(e=>e.path))}else this.selectedContacts=new Set}handleSelectContact(e,t){e.stopPropagation();let n=new Set(this.selectedContacts);n.has(t)?n.delete(t):n.add(t),this.selectedContacts=n}handleCreateCategorySubmit(e){let t=e.detail.name?.trim();t&&(this.addedCategories.includes(t)||(this.addedCategories=[...this.addedCategories,t],this.saveAddedCategories())),this.showCreatePrompt=!1}async handleCreateNew(){await this.leaveEdit()&&(this.cardGeneration++,this.saving=!1,this.selectedContacts=new Set,this.selectedContact={categories:this.selectedCategory?[this.selectedCategory]:[],isTemporary:!0,creation_id:crypto.randomUUID()},this.editHash=m()??window.location.hash,this.isEditing=!0)}leaveNewItem(){if(this.isEditing&&this.selectedContact?.isTemporary)return this.leaveEdit()}get contactView(){return this.renderRoot?.querySelector(`alps-contact-view`)??null}async leaveEdit(){if(!this.isEditing)return!0;let e=this.contactView;return e&&!await e.confirmLeave()?!1:(this.isEditing&&this.endEdit(),!0)}async cardsCarrying(e){return(this.filterQuery?(await r.fetchContacts()).contacts||[]:this.contacts).filter(t=>t.path&&t.categories?.includes(e))}categoryHash(e){let t=m()?.match(Z)?.[2];return`#/contacts/${encodeURIComponent(e||`all`)}${t?`/${t}`:``}`}showWrittenCategories(e,t){let n=this.selectedContact?.path;if(!n||!t?.[n])return;let r=e.find(e=>e.path===n);r&&(this.selectedContact={...this.selectedContact,categories:r.categories})}reconcileCategoryNames(e){for(let[t,n]of this.pendingCategoryChanges){if(e.some(e=>e.categories?.includes(t)))continue;let r=n&&e.some(e=>e.categories?.includes(n))?n:``;this.pendingCategoryChanges.delete(t),this.addedCategories=[...new Set(this.addedCategories.flatMap(e=>e===t?r?[r]:[]:[e]))],this.saveAddedCategories();let i=new Map(e.map(e=>[e.path,e]));this.contacts=this.contacts.map(e=>i.has(e.path)?{...e,categories:i.get(e.path).categories}:e);let a=i.get(this.selectedContact?.path);a&&(this.selectedContact={...this.selectedContact,categories:a.categories}),this.selectedCategory===t&&(this.selectedCategory=r,this.writeHash(this.categoryHash(r),`replace`))}}async handleRenameCategorySubmit(e){let t=this.contactWorkOwner(),n=e.detail.name?.trim();if(!n||!this.categoryToRename||n===this.categoryToRename){this.categoryToRename=null;return}let i=this.categoryToRename;this.categoryToRename=null;let a;try{if(a=await this.cardsCarrying(i),!t())return}catch(e){if(!t())return;console.error(`Could not read the address book for a category change`,e),this.reportFailure(`contacts.categoryRenameOneFailed`);return}if(a.length>0){this.saving=!0;try{let e=a.map(e=>{let t=e.categories.map(e=>e===i?n:e);return{...e,categories:t}}),{total:o,done:s,failed:c,uncertain:l=0,etags:u,gonePaths:d=[]}=await r.bulkUpdateCategories(e);if(!t())return;if(this.applyETags(u),this.showWrittenCategories(e,u),c>0&&this.reportRefusals(`contacts.categoryRenameFailed`,`contacts.categoryRenameOneFailed`,{count:c-l,total:o,uncertain:l,gone:d.length}),this.dropGone(d),s===0&&l>0){this.pendingCategoryChanges.set(i,n),this.saveAddedCategories(),await this.fetchContacts();return}if(this.fetchContacts(),s===0)return;this.pendingCategoryChanges.delete(i),this.saveAddedCategories()}catch(e){if(!t())return;console.error(`Error renaming category`,e),this.fetchContacts();let n=a.length;this.reportRefusals(`contacts.categoryRenameFailed`,`contacts.categoryRenameOneFailed`,{count:n,total:n});return}finally{t()&&(this.saving=!1)}}this.addedCategories.includes(i)&&(this.addedCategories=this.addedCategories.map(e=>e===i?n:e),this.saveAddedCategories()),this.selectedCategory===i&&(this.selectedCategory=n,this.writeHash(this.categoryHash(n),`replace`))}async handleDeleteCategorySubmit(){let e=this.contactWorkOwner();if(!this.categoryToDelete)return;let t=this.categoryToDelete;this.categoryToDelete=null;let n;try{if(n=await this.cardsCarrying(t),!e())return}catch(t){if(!e())return;console.error(`Could not read the address book for a category change`,t),this.reportFailure(`contacts.categoryDeleteOneFailed`);return}if(n.length>0){this.saving=!0;try{let i=n.map(e=>{let n=e.categories.filter(e=>e!==t);return{...e,categories:n}}),{total:a,done:o,failed:s,uncertain:c=0,etags:l,gonePaths:u=[]}=await r.bulkUpdateCategories(i);if(!e())return;if(this.applyETags(l),this.showWrittenCategories(i,l),s>0&&this.reportRefusals(`contacts.categoryDeleteFailed`,`contacts.categoryDeleteOneFailed`,{count:s-c,total:a,uncertain:c,gone:u.length}),this.dropGone(u),o===0&&c>0){this.pendingCategoryChanges.set(t,void 0),this.saveAddedCategories(),await this.fetchContacts();return}if(this.fetchContacts(),o===0)return;this.pendingCategoryChanges.delete(t),this.saveAddedCategories()}catch(t){if(!e())return;console.error(`Error deleting category`,t),this.fetchContacts();let r=n.length;this.reportRefusals(`contacts.categoryDeleteFailed`,`contacts.categoryDeleteOneFailed`,{count:r,total:r});return}finally{e()&&(this.saving=!1)}}this.addedCategories.includes(t)&&(this.addedCategories=this.addedCategories.filter(e=>e!==t),this.saveAddedCategories()),this.selectedCategory===t&&(this.selectedCategory=``,this.writeHash(this.categoryHash(``),`replace`))}async handleEdit(){let e=this.selectedContact,t=this.cardGeneration;if(e&&!e.isTemporary&&this.wholeCardPath!==e.path){let n=await this.readOpenCard(e.path);if(this.cardGeneration!==t||this.selectedContact?.path!==e.path)return;if(!n){this.reportFailure(`contacts.loadFailed`);return}}this.editHash=m()??window.location.hash,this.isEditing=!0}handleCancelEdit(){let e=this.selectedContact?.isTemporary;this.endEdit(),e&&!this.selectedCategory&&this.writeHash(`#/contacts/all`,`push`)}handleCloseCard(){this.isEditing&&this.endEdit(),this.selectedContact=null,this.writeHash(this.listHash(),`push`)}endEdit(){this.isEditing=!1,this.selectedContact?.isTemporary?(this.cardGeneration++,this.selectedContact=null):this.selectedContact?.path&&this.selectedContact.path===this.gonePath?(this.gonePath=null,this.cardGeneration++,this.selectedContact=null,this.leaveDeletedCard()):this.selectedContact?.path&&this.selectedContact.path===this.conflictedPath&&(this.conflictedPath=null,this.rereadOpenContact())}async rereadOpenContact(){let e=this.selectedContact?.path;if(!e)return;let t=this.cardGeneration,n=this.contactWorkOwner();try{let i=await r.fetchContact(e);if(!n())return;this.cardGeneration===t&&this.selectedContact?.path===e&&!this.isEditing&&(this.selectedContact=i)}catch(r){if(!n())return;if(z(r)){this.cardGeneration===t&&this.selectedContact?.path===e&&this.isEditing?(this.reportFailure(`contacts.editDeletedElsewhere`),this.dropGone([e])):this.cardGone(e,t);return}console.error(`Failed to re-read the contact`,r)}this.fetchContacts()}applyETags(e){if(!e||Object.keys(e).length===0)return;for(let[t,n]of Object.entries(e))this.toolbarVersions.set(t,{etag:n});this.contacts=this.contacts.map(t=>e[t.path]?{...t,etag:e[t.path]}:t);let t=this.selectedContact?.path;t&&e[t]&&(this.selectedContact={...this.selectedContact,etag:e[t]})}ownsSave(e){return e.lifetime===this.saveLifetime&&e.username===(F()??this.username)}contactWorkOwner(){let e=this.saveLifetime,t=F()??this.username;return()=>this.saveActive&&e===this.saveLifetime&&t===(F()??this.username)}showingSave(e){return this.ownsSave(e)&&e.generation===this.cardGeneration&&!!this.selectedContact&&(this.selectedContact===e.original||this.selectedContact.path===e.contact.path)}saveFoundGone(e,t){e.gone=!0;let n=this.showingSave(e)&&this.isEditing;this.reportFailure(n?`contacts.editDeletedElsewhere`:`contacts.deletedElsewhere`),this.dropGone([t])}async handleSave(e,t=this.selectedContact){if(!t||!this.saveActive)return;if(t.path&&this.goneCards.has(t.path)){this.isEditing&&this.selectedContact?.path===t.path&&this.reportFailure(`contacts.editDeletedElsewhere`);return}let n=this.saveTargets.get(t);if(!n||!this.ownsSave(n)){let e=this.selectedContact&&(this.selectedContact===t||t.path&&t.path===this.selectedContact.path);n={contact:{...e?this.selectedContact:t},original:t,generation:e?this.cardGeneration:-1,lifetime:this.saveLifetime,username:F()??this.username,conflicted:!1,toolbarVersion:this.toolbarVersions.get(t.path),creationId:t.isTemporary?t.creation_id||crypto.randomUUID():void 0},this.saveTargets.set(t,n)}!this.saveRunning&&this.showingSave(n)&&(n.contact={...this.selectedContact},n.toolbarVersion=this.toolbarVersions.get(n.contact.path)),e={...e};for(let t of[`emails`,`phones`])Array.isArray(e[t])&&(e[t]=e[t].map(e=>({...e})));e.address_parts&&(e.address_parts={...e.address_parts});let r=this.queuedSaves.find(e=>e.target===n);if(r?r.payload=e:this.queuedSaves.push({payload:e,target:n}),!this.saveRunning){this.saveRunning=!0;try{for(;this.queuedSaves.length;){let e=this.queuedSaves.shift();this.ownsSave(e.target)&&await this.saveOnce(e.payload,e.target)}}finally{this.saveRunning=!1}}}async saveOnce(e,t){if(t.gone||this.goneCards.has(t.contact.path)||t.unconfirmed&&!await this.reconcileSave(t))return;let n=this.toolbarVersions.get(t.contact.path);n&&n!==t.toolbarVersion&&(t.contact={...t.contact,etag:n.etag},t.toolbarVersion=n);let i=t.contact,a=t.toolbarVersion,o=!i.isTemporary;if(t.gone||o&&this.gonePath===i.path)this.showingSave(t)&&this.reportFailure(`contacts.editDeletedElsewhere`);else if(t.conflicted||o&&this.conflictedPath===i.path)this.showingSave(t)&&this.reportFailure(`contacts.saveConflict`);else{this.showingSave(t)&&(this.saving=!0);try{o?delete e.categories:e.categories=Array.isArray(e.categories)?e.categories:[];let n;if(o){let t=[`organization`,`title`,`note`,`url`,`nickname`,`public_key`,`address`].filter(t=>t===`address`&&e.address_parts?!s(e.address_parts,i.address_parts):String(e[t]||``).trim()!==String(i[t]||``).trim()),a=Object.fromEntries(t.map(e=>[e,String(i[e]||``)])),o={...e,changed_fields:t,changed_from:a,etag:i.etag,...e.address_parts&&{address_parts_from:i.address_parts??{}}};for(let t of[`emails`,`phones`]){let n=e[t];if(!Array.isArray(n)||n.some(e=>!e.id))continue;let r=t===`emails`?`email`:`phone`,a=(i[t]||(i[r]?[{value:i[r]}]:[])).filter(e=>String(e.value||``).trim());o[t]=n.map(e=>({value:e.value,type:e.type,source_index:a.findIndex((n,r)=>(n.id||`${t}:${r}`)===e.id)}))}n=await r.updateContact(i.path,o)}else n=await r.createContact({...e,allow_duplicate:!0,creation_id:t.creationId,...e.address_parts&&{address_parts_from:{}}});if(o&&this.goneCards.has(i.path))return;let c={...i,...e,path:n.path||(o?i.path:``),etag:n.etag};if(delete c.isTemporary,o){c.categories=this.findContact(i.path)?.categories??i.categories;let e=this.toolbarVersions.get(i.path);e&&e!==a&&(c.etag=e.etag)}let l=this.showingSave(t);if(t.contact=c,t.toolbarVersion=this.toolbarVersions.get(c.path),!this.ownsSave(t))return;let u=this.contacts.findIndex(e=>o?e.path===i.path:e===t.original);this.contacts=u>-1?this.contacts.map((e,t)=>t===u?c:e):[c,...this.contacts],l&&(this.selectedContact=c,this.wholeCardPath=c.path,this.isEditing=!1)}catch(n){if(o&&z(n)||console.error(`Error saving contact`,n),!this.ownsSave(t))return;o&&z(n)?this.saveFoundGone(t,i.path):L(n)||!o&&I(n)?(t.unconfirmed={before:i,payload:e},this.reportFailure(Q.update[1]),await this.reconcileSave(t)):o&&I(n)?(t.conflicted=!0,this.showingSave(t)&&(this.conflictedPath=i.path),this.reportFailure(`contacts.saveConflict`)):this.reportFailure(`contacts.saveFailed`)}finally{this.showingSave(t)&&(this.saving=!1)}}}async reconcileSave(e){let t=e.unconfirmed;if(!t)return!0;try{let{contacts:n=[]}=await r.fetchContacts();if(!this.ownsSave(e))return!1;let i=n.find(n=>t.before.isTemporary?String(n.uid||``).replace(/^urn:uuid:/i,``).toLowerCase()===e.creationId?.toLowerCase():n.path===t.before.path);if(!i&&t.before.isTemporary)return e.unconfirmed=void 0,!0;if(!i)return e.unconfirmed=void 0,this.saveFoundGone(e,t.before.path),!1;if(i&&(!t.before.isTemporary&&t.before.etag&&i.etag===t.before.etag||p(i,t.payload))){let t=this.showingSave(e);e.contact={...i},e.unconfirmed=void 0;let n=this.contacts.findIndex(t=>t===e.original||t.path===i.path);return this.contacts=n<0?[i,...this.contacts]:this.contacts.map((e,t)=>t===n?i:e),t&&(this.selectedContact=e.contact,this.wholeCardPath=i.path),this.saveTargets.set(e.contact,e),!0}e.unconfirmed=void 0,e.conflicted=!0,this.showingSave(e)&&(this.conflictedPath=t.before.path),this.reportFailure(`contacts.saveConflict`)}catch(e){console.error(`Could not confirm the contact save`,e)}return!1}handleSaveEvent(e){(e.sourceUsername===void 0||e.sourceUsername===(F()??this.username))&&this.handleSave(e.detail,e.sourceContact)}async handleToggleStarEvent(){let e=this.contactWorkOwner(),t=this.gestureTargets;if(t.length===0)return;let n=t.length>1?this.allSelectedStarred:this.findContact(t[0])?.categories?.includes(`Favorites`)||!1;this.saving=!0;let i=new Map,a=new Map;try{let o=t.map(e=>{let t=this.findContact(e);if(!t)return;i.set(e,t.categories);let r=t.categories?[...t.categories]:[];n?r=r.filter(e=>e!==V):r.includes(`Favorites`)||r.push(V),a.set(e,r);let o=this.contacts.findIndex(t=>t.path===e);return o!==-1&&(this.contacts[o]={...t,categories:r}),this.selectedContact?.path===e&&(this.selectedContact={...this.selectedContact,categories:r}),{...t,categories:r}}).filter(Boolean);this.contacts=[...this.contacts];let{total:s,done:c,failed:l,uncertain:u=0,etags:d,gonePaths:f=[]}=await r.bulkUpdateCategories(o);if(!e())return;if(this.applyETags(d),l>0){if(c===0){let e=e=>e&&a.has(e.path)&&e.categories===a.get(e.path)?{...e,categories:i.get(e.path)}:e;this.contacts=this.contacts.map(e),this.selectedContact=e(this.selectedContact),u>0&&this.fetchContacts()}else this.fetchContacts();this.reportRefusals(`contacts.starFailed`,`contacts.starOneFailed`,{count:l-u,total:s,uncertain:u,gone:f.length}),this.dropGone(f)}}catch(n){if(!e())return;console.error(`Error toggling star`,n),this.reportRefusals(`contacts.starFailed`,`contacts.starOneFailed`,{count:t.length,total:t.length})}finally{e()&&(this.saving=!1)}}reportFailure(e,t){this.showFailure(this.i18nStore?.t(e,t))}showFailure(e){window.dispatchEvent(new CustomEvent(`show-toast`,{detail:{message:e,type:`error`,duration:5e3}}))}reportRefusals(e,t,n,r=`update`){let{total:i,uncertain:a=0,gone:o=0}=n,s=n.count-o,c=([e,t],n)=>(i===1?this.i18nStore?.t(t):this.i18nStore?.t(e,{count:n,total:i}))??``,l=[];s>0&&l.push(c([e,t],s)),o>0&&l.push(c([`contacts.deletedElsewhereCount`,`contacts.deletedElsewhere`],o)),a>0&&l.push(c(Q[r],a)),this.showFailure(l.reduce((e,t)=>e+(e&&!/[。！？]$/.test(e)?` `:``)+t,``))}handleDelete(){this.showDeleteConfirm=!0}async confirmDelete(){this.showDeleteConfirm=!1,this.saving=!0;let e=this.selectedContact?.path,t=m(),n=this.selectedContacts,i=this.gestureTargets;try{let{total:a,done:o,failed:s,uncertain:c=0,deletedPaths:l=[]}=await r.bulkDeleteContacts(i);if(o>0)e&&this.selectedContact?.path===e&&l.includes(e)&&(this.selectedContact=null,this.isEditing=!1,m()===t&&this.leaveDeletedCard()),this.selectedContacts===n&&n.size>0&&(this.selectedContacts=new Set),this.fetchContacts();else if(c>0){await this.fetchContacts();let r=new Set(this.allContacts.map(e=>e.path)),a=e=>!!e&&i.includes(e)&&!r.has(e);e&&this.selectedContact?.path===e&&a(e)&&(this.selectedContact=null,this.isEditing=!1,m()===t&&this.leaveDeletedCard()),this.selectedContacts===n&&[...n].some(a)&&(this.selectedContacts=new Set([...n].filter(e=>!a(e))))}s>0&&this.reportRefusals(`contacts.deleteFailed`,`contacts.deleteOneFailed`,{count:s-c,total:a,uncertain:c},`delete`)}catch(e){console.error(`Error deleting contacts`,e),this.fetchContacts(),this.reportRefusals(`contacts.deleteFailed`,`contacts.deleteOneFailed`,{count:i.length,total:i.length})}finally{this.saving=!1}}async handleUpdateCategories(e){let t=this.contactWorkOwner(),n=e.detail.category;typeof n==`string`&&(n=n.trim()),n&&!this.addedCategories.includes(n)&&(this.addedCategories=[...this.addedCategories,n],this.saveAddedCategories());let i=this.gestureTargets;if(i.length!==0){this.saving=!0;try{let e=i.map(e=>{let t=this.findContact(e);if(!t)return;let r=t.categories?[...t.categories]:[];n===``?r=[]:r.includes(n)?r=r.filter(e=>e!==n):r.push(n);let i=this.contacts.findIndex(t=>t.path===e);return i!==-1&&(this.contacts[i]={...t,categories:r}),this.selectedContact?.path===e&&(this.selectedContact={...this.selectedContact,categories:r}),{...t,categories:r}}).filter(Boolean),{total:a,failed:o,uncertain:s=0,etags:c,gonePaths:l=[]}=await r.bulkUpdateCategories(e);if(!t())return;if(this.contacts=[...this.contacts],this.applyETags(c),o>0&&(this.fetchContacts(),this.reportRefusals(`contacts.categoryUpdateFailed`,`contacts.categoryUpdateOneFailed`,{count:o-s,total:a,uncertain:s,gone:l.length}),this.dropGone(l)),this.selectedContact&&this.selectedContacts.size<=1&&this.selectedCategory!==``&&!this.selectedContact.categories?.includes(this.selectedCategory)){let e=this.selectedContact.uid?.replace(/^urn:uuid:/,``)||this.selectedContact.path;e&&this.writeHash(`#/contacts/all/${encodeURIComponent(e)}`,`replace`)}this.selectedCategory!==``&&this.selectedCategory!==`All Contacts`&&this.fetchContacts()}catch(e){if(!t())return;console.error(`Error updating categories`,e),this.reportRefusals(`contacts.categoryUpdateFailed`,`contacts.categoryUpdateOneFailed`,{count:i.length,total:i.length})}finally{t()&&(this.saving=!1)}}}render(){return v`
      ${this.showDeleteConfirm?v`
        <ui-confirm
          heading="${this.i18nStore?.t(`contacts.deleteContact`)}"
          message="${this.i18nStore?.t(`contacts.deleteContactConfirm`)}"
          confirmText="${this.i18nStore?.t(`contacts.delete`)}"
          isDanger
          @confirm=${this.confirmDelete}
          @cancel=${()=>this.showDeleteConfirm=!1}
        ></ui-confirm>
      `:``}
      <alps-initial-loader ?hidden=${!this.showInitialLoader}></alps-initial-loader>
      <app-header 
        currentTab="contacts"
        .username=${this.username}
        .isMobile=${this.isMobile}
        .searchQuery=${this.filterQuery}
        .scrolled=${this.listScrolled}
        @toggle-sidebar=${()=>this.mobileSidebarOpen=!this.mobileSidebarOpen}
        @search-submit=${e=>{this.filterQuery=e.detail.value,this.fetchContacts()}}
      ></app-header>
      <div class="app-container layout-vertical ${this.sidebarCollapsed&&!this.isMobile?`collapsed`:``} ${this.isPaneDragging||this.isSidebarDragging?`dragging`:``} ${this.isMobile?`mobile-view`:``} ${this.isMobile&&this.selectedContact?`reading`:``}" style="${!this.sidebarCollapsed&&!this.isMobile?`--sidebar-width: ${this.sidebarWidth}px;`:``}">
        <alps-sidebar 
          class="${this.isMobile?`mobile-sidebar`:`desktop-sidebar`} ${this.mobileSidebarOpen?`open`:``}"
          .isMobile=${this.isMobile}
          .isOpen=${this.mobileSidebarOpen}
          .width=${this.sidebarWidth}
          .collapsed=${this.sidebarCollapsed&&!this.isMobile}
          @sidebar-resize=${e=>{let t=e.detail.newWidth;t<120?(this.sidebarCollapsed||this.settingsStore?.updateSettings({sidebarCollapsed:!0}),this.sidebarWidth=250):(this.sidebarCollapsed&&this.settingsStore?.updateSettings({sidebarCollapsed:!1}),this.sidebarWidth=Math.min(Math.max(t,180),500))}}
          @drag-start=${()=>this.isSidebarDragging=!0}
          @drag-end=${()=>this.isSidebarDragging=!1}
          @toggle-collapse=${()=>this.settingsStore?.updateSettings({sidebarCollapsed:!this.sidebarCollapsed})}
          @close-sidebar=${()=>this.mobileSidebarOpen=!1}
        >
          <alps-contacts-categories
            .contacts=${this.allContacts}
            .uniqueCategories=${this.uniqueCategories}
            .selectedCategory=${this.selectedCategory}
            .filterQuery=${this.filterQuery}
            @create-contact=${this.handleCreateNew}
            @select-category=${async e=>{let t=e.detail.category;await this.leaveEdit()&&(this.clearSearch(),t===`All Contacts`?this.writeHash(`#/contacts/all`,`push`):this.writeHash(`#/contacts/${encodeURIComponent(t)}`,`push`),g(this.renderRoot))}}
            @drag-start=${()=>{this.isSidebarDragging=!0,g(this.renderRoot)}}
            @drag-end=${()=>{this.isSidebarDragging=!1,this.isMobile?this.mobileSidebarOpen=!1:g(this.renderRoot)}}
            @rename-category=${e=>{this.categoryToRename=e.detail.category}}
            @delete-category=${e=>{this.categoryToDelete=e.detail.category}}
          ></alps-contacts-categories>
          
          <alps-icon-btn 
            slot="footer-actions"
            class="new-folder-btn"
            icon="folderPlus"
            title="${this.i18nStore?.t(`contacts.createCategory`)}"
            @click=${()=>this.showCreatePrompt=!0}
          ></alps-icon-btn>
        </alps-sidebar>
        <div class="main-view">
          <div class="contact-list-pane" style="--list-width: ${this.listWidth}px">
            ${this.listError?v`<alps-banner variant=${this.listError===`contacts.notConfigured`?`info`:`error`} role="status">${this.i18nStore?.t(this.listError)}</alps-banner>`:``}
            ${!this.listError&&this.unreadableBooks.length?v`<alps-banner variant="warning" role="status">${this.i18nStore?.t(`contacts.addressBooksUnreadable`,{names:this.unreadableBooks.join(`, `)})}</alps-banner>`:``}
            <alps-contacts-list
              .contacts=${this.contacts}
              .selectedCategory=${this.selectedCategory}
              .filterQuery=${this.filterQuery}
              .sortOrder=${this.sortOrder}
              .showOnlyStarred=${this.showOnlyStarred}
              .isMobile=${this.isMobile}
              .densityMode=${this.densityMode}
              .selectedContacts=${this.selectedContacts}
              .selectedContact=${this.selectedContact}
              .isSpinning=${this.isSpinning}
              .loading=${this.loading&&(this.lastLoadedAt===null||this.filterQuery!==this.loadedQuery)}
              .listScrolled=${this.listScrolled}
              @select-contact=${e=>this.selectContact(e.detail.contact)}
              @toggle-star=${e=>this.handleToggleStar(new Event(``),e.detail.contact)}
              @select-all=${this.handleSelectAll}
              @toggle-selection=${e=>this.handleSelectContact(e.detail.event,e.detail.path)}
              @refresh=${()=>this.fetchContacts()}
              @spin-iteration=${this.handleSpinIteration}
              @sort-toggle=${()=>this.sortOrder=this.sortOrder===`asc`?`desc`:`asc`}
              @filter-star-toggle=${()=>this.showOnlyStarred=!this.showOnlyStarred}
              @clear-search=${()=>this.clearSearch()}
              @list-scrolled=${e=>this.listScrolled=e.detail.scrolled}
            ></alps-contacts-list>
          </div>
          ${this.isMobile?``:v`<div class="resizer ${this.isPaneDragging?`dragging`:``}" @mousedown=${this.startResize}></div>`}
          <div class="contact-reader-pane">
            <alps-contact-view
              .contact=${this.selectedContact}
              .selectedCount=${this.selectedContacts.size}
              .allSelectedStarred=${this.allSelectedStarred}
              .isEditing=${this.isEditing}
              .saving=${this.saving}
              .uniqueCategories=${this.uniqueCategories}
              .isMobile=${this.isMobile}
              @save=${this.handleSaveEvent}
              @delete=${this.handleDelete}
              @cancel-edit=${this.handleCancelEdit}
              @edit=${this.handleEdit}
              @toggle-star=${this.handleToggleStarEvent}
              @update-categories=${this.handleUpdateCategories}
              @list-scrolled=${e=>this.listScrolled=e.detail.scrolled}
              @close=${this.handleCloseCard}
            ></alps-contact-view>
          </div>
        </div>
      </div>
      
      ${this.showCreatePrompt?v`
        <ui-prompt
          heading="${this.i18nStore?.t(`contacts.createCategory`)}"
          confirmText="${this.i18nStore?.t(`contacts.create`)}"
          .fields=${[{id:`name`,label:this.i18nStore?.t(`contacts.categoryName`),autofocus:!0}]}
          @submit=${this.handleCreateCategorySubmit}
          @cancel=${()=>this.showCreatePrompt=!1}
        ></ui-prompt>
      `:``}

      ${this.categoryToRename===null?``:v`
        <ui-prompt
          heading="${this.i18nStore?.t(`contacts.renameCategory`)}"
          confirmText="${this.i18nStore?.t(`contacts.rename`)}"
          .fields=${[{id:`name`,label:this.i18nStore?.t(`contacts.categoryName`),value:this.categoryToRename,autofocus:!0}]}
          @submit=${this.handleRenameCategorySubmit}
          @cancel=${()=>this.categoryToRename=null}
        ></ui-prompt>
      `}

      ${this.categoryToDelete===null?``:v`
        <ui-confirm
          heading="${this.i18nStore?.t(`contacts.deleteCategory`)}"
          message="${this.i18nStore?.t(`contacts.deleteCategoryConfirm`,{category:this.categoryToDelete})}"
          confirmText="${this.i18nStore?.t(`contacts.delete`)}"
          isDanger
          @confirm=${this.handleDeleteCategorySubmit}
          @cancel=${()=>this.categoryToDelete=null}
        ></ui-confirm>
      `}
    `}};A([C({context:E})],$.prototype,`i18nStore`,void 0),A([C({context:P})],$.prototype,`settingsStore`,void 0),A([w()],$.prototype,`contacts`,void 0),A([w()],$.prototype,`sortOrder`,void 0),A([w()],$.prototype,`showOnlyStarred`,void 0),A([w()],$.prototype,`loading`,void 0),A([w()],$.prototype,`isSpinning`,void 0),A([w()],$.prototype,`showInitialLoader`,void 0),A([w()],$.prototype,`selectedContact`,void 0),A([w()],$.prototype,`filterQuery`,void 0),A([w()],$.prototype,`isEditing`,void 0),A([w()],$.prototype,`saving`,void 0),A([w()],$.prototype,`selectedCategory`,void 0),A([w()],$.prototype,`showCreatePrompt`,void 0),A([w()],$.prototype,`showDeleteConfirm`,void 0),A([w()],$.prototype,`addedCategories`,void 0),A([w()],$.prototype,`sidebarWidth`,void 0),A([w()],$.prototype,`listWidth`,void 0),A([w()],$.prototype,`sidebarCollapsed`,void 0),A([w()],$.prototype,`isMobile`,void 0),A([w()],$.prototype,`mobileSidebarOpen`,void 0),A([w()],$.prototype,`isSidebarDragging`,void 0),A([w()],$.prototype,`isPaneDragging`,void 0),A([w()],$.prototype,`densityMode`,void 0),A([w()],$.prototype,`selectedContacts`,void 0),A([w()],$.prototype,`listScrolled`,void 0),A([w()],$.prototype,`categoryToRename`,void 0),A([w()],$.prototype,`categoryToDelete`,void 0),A([w()],$.prototype,`listError`,void 0),A([w()],$.prototype,`unreadableBooks`,void 0),$=A([S(`contacts-page`)],$);export{$ as ContactsPage};