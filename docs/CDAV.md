# Contacts & Calendars (CDAV)

Besides mail, ALPS shows contacts, calendars and tasks. It reads and writes them on CardDAV and CalDAV servers through two plugins:

- **caldav** provides the **Calendar** tab, the **Tasks** tab (the VTODOs kept in the same calendars), and an invitation banner above a message in the reader when the message has a calendar part.
- **carddav** provides the **Contacts** tab and address suggestions in the composer, and it saves the recipients of sent mail to the address book. The gpg plugin also looks up recipients' keys through it (see [GPG.md](GPG.md)).

When a plugin is turned off, the frontend drops its routes, tabs and hooks together: without caldav there is no Calendar, no Tasks and no invitation banner. An account that has no server for a loaded plugin gets the same, except the plugin's section in Settings (see [Which Tabs Appear](#which-tabs-appear)).

This document explains how these plugins are configured, how they authenticate, and how they read and write data.

---

## 1. Connections & Authentication

ALPS sends every CalDAV and CardDAV request it makes for a user from its backend, with HTTP Basic auth. The DAV server can therefore be on another domain than ALPS, but it must accept Basic auth: Radicale's password authentication does, while a server that a proxy guards with nothing but an interactive browser sign-in (single sign-on) cannot be used.

### The Default Connection
By default, an account uses the administrator's server (the `server` of `[plugin.caldav]` or `[plugin.carddav]`, or the endpoint the user's `[provider.multi]` backend names, see [section 2](#2-configuration--discovery)) with the login name and password the user signed in to ALPS with, whichever mail provider checked them: IMAP, the maildir passwd file (see [MAILDIR.md](MAILDIR.md)) or a multi backend. The DAV server must then accept Basic auth for that same login.

### Connections in Settings
When the plugin is loaded, **Settings > Calendar** (caldav) and **Settings > Contacts** (carddav) let each mail account set up its own connection, for each of the two on its own:

- **Server URL**: left blank, the account uses the administrator's server, which the page shows below the field. Otherwise it is the address of a server of the user's own, a personal server (see [Personal Servers](#personal-servers)). Without an administrator's server for the account, a URL is required.
- **Authentication**: "Use my mail username and password for this server", or a separate username and password. The mail credentials are ticked at first for the administrator's server. A personal server starts with separate credentials: typing a new server URL unticks them. Ticking them for a personal server sends the mail password to that server, so Settings then asks for the mail password, and ALPS checks it before it contacts the server. That check counts against the sign-in rate limits (see [RATELIMIT.md](RATELIMIT.md#protected-endpoints)). It is not asked again for a connection already saved with the mail credentials for the same server.
- **Save connection** checks the connection first: with the credentials given, ALPS looks up the user's principal and calendar or address-book home on the server, within 10 seconds. A connection that fails the check is not saved, and the one saved before stays. Settings says why, telling a server that could not be reached apart from one that refused the credentials.
- **Remove connection** appears once a personal connection is saved. After a confirmation it deletes the saved server and credentials, and the account goes back to the administrator's server with the mail credentials, where it has one. A save or removal that succeeds is confirmed in a notice.

Saving the administrator's server with the mail credentials keeps no connection: that is what an account without one uses.

Saved passwords are never sent back to the browser. A blank password field keeps the saved password only while the server and the username stay the same; a change to either asks for the password again.

Separate passwords need `[server] login_key`: ALPS stores them encrypted with it. Without the key, Settings offers only the mail credentials ("Separate passwords are unavailable until your administrator configures credential encryption."). After `login_key` changes, a saved separate password can no longer be used, and neither can one saved for the administrator's server once that server's address changes. ALPS then never falls back to the mail password: the account's requests fail, and Settings asks for the password again instead of offering to keep it. A saved password belongs to the mail account, whatever letter case the user signs in with.

The connection is kept with the account's other records on the mail server (see [ARCHITECTURE.md](ARCHITECTURE.md#4-stateless-persistence-imap-metadata)). A session reads it at most every 30 seconds, and while the mail server cannot be reached it goes on with the last one it read. A change applies at once to the session that made it, and within 30 seconds to the account's other sessions.

### Personal Servers
A personal server URL must carry its scheme: `https://`, or `caldavs://` under Settings > Calendar and `carddavs://` under Settings > Contacts. It may not contain credentials, a query or a fragment.

Because any signed-in user can enter one, ALPS reaches personal servers over HTTPS only, and only at public addresses: when it connects, and again on every redirect, it refuses the addresses the remote-content proxy refuses (loopback, private, link-local and the other ranges in [The Address Check](OPERATIONS.md#the-address-check)), and it uses no HTTP proxy for them. A mail account therefore cannot use the setting to reach services on the network ALPS runs in. If your users keep DAV servers on a trusted intranet, set `dav_allow_private_servers = true` in `[server]`: personal URLs may then also use `http+insecure://`, and `caldav+insecure://` or `carddav+insecure://`, at any address. While the option is off, a saved connection that needs it stops working, and Settings offers to remove it.

A personal URL must be the DAV server's own address. Every request ALPS makes to a personal server stays on that URL's origin (scheme, host and port): a redirect to another origin is refused, and so is a resource on another origin that the server names, so the user's credentials reach no other server. A request to a personal server normally has a 60-second timeout; contact lists and searches use the five-minute budget described in [section 4](#4-frontend--synchronization). A response may be at most 64 MiB; a larger one fails rather than being cut short.

The administrator's servers have none of the personal-server origin or response-size limits, also when a user gives them separate credentials: ALPS follows their redirects, such as an upgrade to HTTPS or a `/.well-known` address that hands over to another host. The contact-list deadline applies to both kinds of server.

### Which Tabs Appear
A loaded plugin always has its section in Settings. Calendar and Tasks, or Contacts, appear for an account once it has a server, the administrator's or a personal one. A server that does not answer does not remove them. Without a server, the frontend also leaves out the plugin's hooks: the invitation banner for caldav, and for carddav the address suggestions and the saving of recipients. A plugin that is not loaded has neither tabs nor a section in Settings.

`GET /session` lists the loaded plugins in `EnabledPlugins`, and in `ActivePlugins` those of them the account can use, a DAV plugin only when the account has a server for it (see [PLUGINS.md](PLUGINS.md#the-plugin-registry)).

### Encryption on the Wire
Use TLS endpoints (`https://`, `caldavs://`, `carddavs://`). With `http://`, `http+insecure://` or a `+insecure` scheme, the password crosses the network unencrypted. Certificates are checked against the system's trust store; there is no option to skip that check.

---

## 2. Configuration & Discovery

Configure the administrator's endpoints, the default servers, in `[plugin.caldav]` and `[plugin.carddav]` in `config.toml`. Each section takes:

| Key | Type | Meaning |
| --- | --- | --- |
| `enabled` | bool | Load the plugin, or with `false` keep it out. |
| `server` | string (URL) | The global DAV endpoint. Optional. |
| `options` | table | Plugin options (see [Options](#options)). |

There is no `[upstreams]` section: ALPS ignores it, with a startup warning for each unknown key (`Unknown configuration key: ... (ignored)`). The full key reference is in [CONFIGURATION.md](CONFIGURATION.md).

```toml
[plugin.caldav]
enabled = true
server = "https://dav.example.com/"

[plugin.carddav]
enabled = true
server = "https://dav.example.com/"
```

### Loading the Plugins
A DAV plugin may load unless its section says `enabled = false`, or some `[plugin.*]` section sets `enabled = true` and its own does not: the sections with `enabled = true` form an allow-list. A plugin left out is not set up at all: its `server` is not read or probed, and nothing is logged for it.

A plugin that may load is set up when it has a section, with or without a `server`, or, without a section, when a `[provider.multi]` backend names its endpoint (see [Per-Domain Endpoints](#per-domain-endpoints-multi-provider)). `config.example.toml` sets `enabled = true` in `[plugin.caldav]` and `[plugin.carddav]` and in every other plugin it uses, so with it every plugin you add needs `enabled = true` too. The full rules are in [CONFIGURATION.md](CONFIGURATION.md#9-plugins-pluginname).

A default server is optional. A loaded plugin without one, for a login whose multi backend names none either, offers that user its section in Settings, where the user can set up a server of their own (see [Connections in Settings](#connections-in-settings)). Until then, the plugin's requests for that login answer 409 `{"error":"caldav_not_configured"}` (`carddav_not_configured`), which is not logged as an error. A Calendar, Tasks or Contacts page that gets this answer says that the account is not configured, instead of showing an error.

### Supported Schemes
| Section | TLS | Plain HTTP |
| --- | --- | --- |
| `[plugin.caldav]` | `https://`, `caldavs://` | `http://`, `http+insecure://`, `caldav+insecure://` |
| `[plugin.carddav]` | `https://`, `carddavs://` | `http://`, `http+insecure://`, `carddav+insecure://` |

`caldavs://` and `carddavs://` become `https://`; the `+insecure` schemes become `http://`. A plugin does not take the other plugin's scheme: `caldavs://` in `[plugin.carddav]` stops startup with `unknown scheme for CardDAV server`. The servers users enter in Settings take fewer schemes (see [Personal Servers](#personal-servers)).

A bare host name with no scheme, port or path (`example.com`) is a discovery request in `[plugin.caldav]` and a startup error in `[plugin.carddav]`. Any other value without one of the schemes above and a host also stops startup: a host name and port with no scheme (`dav.example.com:8443`, read as the unknown scheme `dav.example.com`), a host name with a path (`dav.example.com/caldav`), or a URL with a slash missing (`https:/dav.example.com`). Always write a full URL, with the port where it is not the default (`https://dav.example.com:8443/`).

### Per-Domain Endpoints (multi provider)
With the `multi` provider, each `[provider.multi.domains."<domain>"]`, `[[provider.multi.routes]]` and `[provider.multi.default]` table can also set `caldav =` and `carddav =`:

```toml
[[provider.multi.routes]]
domains = ["domain1.com", "domain2.com"]
type = "imap"
server = "imaps://imap.sharedmail.com:993"
caldav = "https://dav.sharedmail.com"
carddav = "https://dav.sharedmail.com"
```

- That endpoint serves every login the table matches.
- A login whose domain matches no `domains` or `routes` entry uses the `default` table's.
- A table that names no endpoint uses the global `[plugin.caldav]` / `[plugin.carddav]` `server`, never another table's.
- These values must be full URLs, with one of the plugin's schemes and a host. They are checked at startup, and any other value stops startup, with an error naming the table and the service.
- Per-domain endpoints are neither discovered nor probed at startup.

Under `multi`, a plugin without a global `server` is set up when `enabled` lets it load and it has a section, or, with no section, when some backend names its endpoint (see [Loading the Plugins](#loading-the-plugins)).

### CalDAV Auto-Discovery
When `[plugin.caldav]` `server` is a bare domain (for example `example.com`), ALPS runs DNS discovery once at startup (RFC 6764):

1. It looks up the SRV record `_caldavs._tcp.example.com` and connects over `https` to the first record's target and port.
2. The path is the `path=` value of the TXT record at `_caldavs._tcp.example.com`, or `/.well-known/caldav` when there is none.

Without that SRV record discovery fails: ALPS logs `caldav: failed to discover CalDAV server: ...` and loads the CalDAV plugin without a global server. Users whose `[provider.multi]` backend names a `caldav` endpoint keep their calendars; the others have Calendar and Tasks only once they set up a server of their own in Settings (see [Connections in Settings](#connections-in-settings)). A discovered URL that ALPS cannot use stops startup (`caldav: Discover returned an invalid URL: ...`). There is no plain-HTTP discovery and no direct `/.well-known/caldav` probe of the domain. Per-domain `caldav` endpoints never use discovery and must be full URLs.

### CardDAV Has No Auto-Discovery
`[plugin.carddav]` `server` must be a full URL with a scheme. A bare host name such as `carddav.example.com` stops ALPS at startup with:

```
failed to load plugins: CardDAV server requires a scheme (https://, http+insecure://), got: //carddav.example.com
```

### Sanity Checks
At startup each DAV plugin sends one unauthenticated `OPTIONS` request, with a 10-second timeout, to its global `server` (for CalDAV, the discovered URL). Any 2xx, 401, 404 or 405 answer counts as reachable. Anything else, or no answer, is logged as `caldav: failed to connect to CalDAV server ... (continuing anyway)` (carddav likewise) and startup continues, after a delay of up to 10 seconds per plugin. Per-domain endpoints from the multi provider, and the servers users enter in Settings, are not probed.

### Options
`[plugin.caldav]` takes one option:

```toml
[plugin.caldav]
options = { week_start = 0 }
```

`week_start` sets the default first day of the week for users who have not chosen one in Settings > Localization > First Day of the Week. It accepts `0` or `"sunday"`/`"sun"` for Sunday, and `1` or `"monday"`/`"mon"` for Monday. Any other value means Monday, which is also the default (`1`). `first_day_of_week` is accepted as an alias.

`[plugin.carddav]` reads no options.

### Debug Output
With `[server] debug = true`, both DAV plugins log every CalDAV/CardDAV request and response, bodies included, through `[logging]` as `protocol trace` lines at debug level (`protocol` `caldav` or `carddav`), so only while `[logging] level` is debug. The `Authorization`, `Proxy-Authorization`, `Cookie` and `Set-Cookie` headers are redacted. The log then holds users' events and contacts, so keep `debug` off in production.

---

## 3. Backend Architecture

The backend does not proxy DAV. The frontend calls the plugins' JSON routes, and the backend turns each call into `PROPFIND`, `REPORT`, `GET`, `PUT`, `DELETE`, `MKCALENDAR`, `PROPPATCH` or `OPTIONS` requests to the user's DAV server (and `POST` where a server refuses `MKCALENDAR` or `PROPPATCH`, see [below](#address-books-and-calendars)).

The go-webdav library (`github.com/migadu/go-webdav` v1.0.0, Migadu's fork of `github.com/emersion/go-webdav`) handles discovery, the principal and home-set `PROPFIND`s, collection listing, `REPORT` queries and reading single objects (`GET`). Writes of events, tasks and contacts, and every delete, go through ALPS's own `internal/davsave`. Calendar create (`MKCALENDAR`), calendar property updates (`PROPPATCH`), and the scheduling requests (`OPTIONS` on the calendar home, a `PROPFIND` for the principal's addresses) are built in `plugins/caldav`.

### Routes
CalDAV:

| Method | Path | Purpose |
| --- | --- | --- |
| `GET`, `POST` | `/calendar/calendars` | List calendars; create one. |
| `PATCH`, `DELETE` | `/calendar/calendars/{path}` | Update a calendar's name, description or colour, or delete it. |
| `GET` | `/calendar/calendars/{path}/export` | Download an event calendar as iCalendar. |
| `GET`, `POST` | `/calendar/events` | List events (`start`, `end`, `query`, optional `search_start` and `search_end`); create one. |
| `POST` | `/calendar/availability` | Check the requested guests' availability over an event's time range. |
| `GET` | `/calendar/linked-event` | Open an event by its `path` and `uid`, with an optional original `occurrence` ID. |
| `POST` | `/calendar/events/{path}/edit` | Save an event. |
| `GET`, `DELETE` | `/calendar/events/{path}` | Read the latest saved event or delete it. Accepts `recurrenceId` for one supported occurrence. |
| `POST` | `/calendar/events/{path}/move` | Move an event or its whole series to another event calendar. |
| `POST` | `/calendar/events/{path}/respond`, `/calendar/tasks/{path}/respond` | Answer an invitation already in the calendar. |
| `GET`, `POST` | `/calendar/tasks` | List tasks; create one. |
| `POST` | `/calendar/tasks/{path}/edit`, `/calendar/tasks/{path}/complete` | Save a task; tick it off or back on. |
| `DELETE` | `/calendar/tasks/{path}` | Delete a task. |
| `GET` | `/calendar/invitation` | Read the calendar part of a message (`mailbox`, `uid`). |
| `POST` | `/calendar/invitation/respond`, `/calendar/invitation/apply` | Answer an invitation; apply an update, cancellation, reply or published event. |

CardDAV:

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/contacts` | List contacts (optional `?query=`). |
| `GET` | `/contacts/{path}` | Read one contact. |
| `POST` | `/contacts/create` | Create a contact. |
| `POST` | `/contacts/{path}/edit`, `/contacts/{path}/categories` | Save a contact; change its categories. |
| `DELETE` | `/contacts/{path}` | Delete a contact. |

The account's connection (see [Connections in Settings](#connections-in-settings)) is served by `base`, for a loaded plugin only; for any other it answers 404 `dav_not_enabled`:

| Method | Path | Purpose |
| --- | --- | --- |
| `GET`, `PUT`, `DELETE` | `/settings/dav/caldav`, `/settings/dav/carddav` | Read the account's connection; check and save one; remove it. |

### Writes and Conflicts
- An edit is a `PUT` with `If-Match` carrying the ETag that was read, when the ETag is strong. A weak ETag is not sent.
- ALPS also checks the ETag the editor was opened at, so a change saved elsewhere meanwhile is refused with HTTP 412 `changed elsewhere since it was opened`.
- If an event changes elsewhere, the editor keeps the draft and shows the conflict review in place of the editing form. **Back to draft** returns to the editor. **Review latest version** shows the draft and latest values for each differing editable field, with the repeat and reminders in the words the editor uses for them. A repeat rule the editor cannot show is called Custom; when both values are such rules, the review shows the rules themselves. Choose which value to use for each difference. ALPS writes the fields picked from the draft using the reviewed version's strong ETag and leaves the other fields as saved on the server. A second conflict keeps the draft and prompts another review. With a weak or missing ETag, the review supports keeping the latest values.
- A timed event keeps its existing time zone when edited. ALPS writes a changed time in that zone and preserves the calendar object's time zone definition. It refuses a time change with HTTP 400 if the zone cannot be resolved or the instant is the second time in a repeated clock hour, which an iCalendar local time cannot express.
- The event editor displays start and end times using **Time Format** from Settings > Localization. It accepts shorthand such as `9.15` in a 24-hour clock and `130p` in a 12-hour clock. Enter a morning or afternoon marker when a 12-hour time is ambiguous. Invalid times are marked next to the field and keep the editor open.
- A contact created in the contact editor is written with `If-None-Match: *`. New events and tasks are unconditional `PUT`s.
- Deletes of entire events, tasks, calendars and contacts are unconditional. An event, task or contact that is already gone counts as deleted; a calendar must still be in the user's list, or the delete is refused with HTTP 403. Editing or deleting one occurrence requires the series version from the listing and uses a conditional `PUT` with a strong `If-Match`.
- A cancellation applied from a message (see [Invitations in Mail](#invitations-in-mail)) deletes the calendar's copy with `If-Match`, at the version that was read.
- **Move event**, the folder in an event's panel, transfers a saved event between writable event calendars. **Move entire series** transfers the whole series, including overrides. ALPS uses a single CalDAV `MOVE` with `If-Match` and `Overwrite: F`. A change to the source or an occupied destination causes a refusal. The event retains its UID and recurrence data, and calendar-to-calendar moves preserve scheduling state.
- For a personal series, **Move this and following occurrences** splits the series at the selected occurrence's original date or time. The selected occurrence and later ones keep their UID, recurrence phase, exclusions, additional dates, detached changes, and time zone definitions. This scope is available for supported personal rules and individual overrides. A meeting or a series that already has a range override keeps the entire-series move. ALPS creates the destination conditionally and shortens the source only at the opened version. It checks both calendars after an interrupted reply. A server may store a changed copy of the new event and not return its version ([RFC 4791 §5.3.4](https://www.rfc-editor.org/rfc/rfc4791.html#section-5.3.4)). ALPS then reads the copy back. It completes the split if the event properties, alarms, and referenced time zone definitions match what it wrote. The server can reorder rule fields and add its own metadata. If the server also normalizes the shortened source, ALPS verifies both stored events before confirming success. If ALPS cannot confirm the copy, it leaves both events in place. If shortening the source fails, ALPS can remove the copy only at the version returned by its creation. If the copy changes during the split, ALPS tries to restore the full series at the source without overwriting a newer edit. This also applies to a new **Repeat** pattern for following occurrences. If a concurrent change prevents ALPS from confirming the result, the dialog asks you to refresh both calendars.

### Home Set Caching
Finding a user's collections takes three `PROPFIND` requests:
1. Discover the current-user principal.
2. Discover the calendar or address book home set.
3. List the calendars or address books in it.

On the first CalDAV or CardDAV request of a connection, ALPS runs steps 1 and 2 and caches the home-set path in memory in that ALPS process. The cache is keyed by the connection: the mail account, the server and the credentials, so a changed server, username or password finds its home set again. Every later request still runs step 3 (one `PROPFIND`) before it queries the collections. One request keeps one connection throughout, for discovery, reads, writes and scheduling, even if the account's saved connection changes meanwhile.

A cached home set is used for 10 minutes from the discovery that found it, however often it is used meanwhile, and the next request after that runs steps 1 and 2 again, so a home set that has moved on the server is found within 10 minutes even while the old one still answers. It is not cleared at sign-out. When step 3 fails, the request fails and the connection's cached home set is dropped at once, so the next request runs steps 1 and 2 again. The whole cache is also emptied when it grows past 1000 connections, and when the process restarts. Each cluster node keeps its own (see [CLUSTER.md](CLUSTER.md)). CalDAV also caches each connection's scheduling capability and addresses for 10 minutes (see [section 5](#5-scheduling-invitations-and-tasks)).

### Address Books and Calendars
CardDAV uses only the first address book the server lists in the user's home set. Other address books are never shown or written to. If there are none, the contact list is empty, every other contacts request (reading, creating, saving, changing categories, deleting) answers 409 `{"error":"no_address_book"}`, and the recipients of sent mail are not saved. ALPS never creates an address book, so the server must provision one per account.

Use **Import events** in a writable calendar's menu to add events from an iCalendar file of up to 8 MiB. ALPS reads the whole file before writing. It keeps a series, its exceptions, and referenced time zones together. Each event or series is created only if its UID is new to that calendar. The dialog shows how many objects have been processed. Close it to keep browsing in the same ALPS tab while the import runs. Use **Calendar import** on the Calendar page to return to progress or review the imported, skipped and failed counts and individual issues. A recurring series counts as one object. Duplicates and unsupported items are skipped. Invalid items and refused writes count as failures. If an import is interrupted, the same file can be tried again. An account runs one import at a time on an ALPS node, because an import keeps the file's events in memory until it has written them. While one runs, from any tab or device, another import for the same account is refused (429 `calendar_import_in_progress`), and the page says that another import is still running. Participant details are preserved and the imported copies are stored with server scheduling turned off. [CalDAV calendar resources](https://datatracker.ietf.org/doc/html/rfc4791#section-4.1), [CalDAV schedule agent](https://datatracker.ietf.org/doc/html/rfc6638#section-7.1)

CalDAV shows every calendar in the home set, and an empty home is valid. Users can:

- create calendars (`MKCALENDAR`, or `POST` when the server answers 405 or 501). The Tasks tab creates lists restricted to VTODO, and if the server refuses the restriction with 403 the list is created without it;
- rename them and edit their descriptions and colours (`PROPPATCH`, or `POST` when the server answers 405 or 501);
- change the sidebar order with **Move Up** and **Move Down** in the calendar's menu. Calendar reads Apple's optional `calendar-order` property in one additional home-set `PROPFIND`. Equal orders and calendars without an order keep their relative server order. A reorder writes the property where possible, with the account's ALPS settings keeping the chosen order if the CalDAV server cannot store it, for up to 200 calendars whose paths take at most 8 KiB together;
- choose **Include in free/busy** in a writable calendar's menu when the server provides its free/busy setting. ALPS reads and verifies changes to the [CalDAV collection property](https://datatracker.ietf.org/doc/html/rfc6638#section-9.1). The calendar's checkbox continues to show or hide events in ALPS;
- delete them. A calendar whose path ends in `/default` cannot be deleted from ALPS.
- export their events. Open a calendar's menu and choose **Export calendar** to download an iCalendar file. The file includes recurring series, exceptions, reminders and the events' time-zone definitions across all dates. Exporting leaves the server's events and scheduling state alone.

For servers that advertise WebDAV `resource-sharing`, or only the CalendarServer `calendarserver-sharing` that Apple Calendar uses, and grant the account the `DAV:share` privilege, an owned calendar’s **Share…** menu shows who has access and supports granting, changing, and removing read or edit access. ALPS asks the server to change one named recipient at a time and reads back the current list. The server decides whether access takes effect immediately or requires an invitation. A change the server refuses, including one for which it turns down the account's DAV credentials, is shown as refused in the dialog and does not sign the user out of ALPS. ALPS uses resource sharing where the server offers both. [WebDAV Resource Sharing draft-04](https://datatracker.ietf.org/doc/html/draft-pot-webdav-resource-sharing-04), [SabreDAV sharing profile](https://sabre.io/dav/sharing/), [CalendarServer sharing](https://github.com/apple/ccs-calendarserver/blob/master/doc/Extensions/caldav-sharing.txt)

Open a writable calendar’s options menu in the Calendar sidebar and choose **Set as default for new events** to select it for the account. **Clear default for new events** restores automatic selection. When a preferred calendar is unavailable, read-only, or limited to tasks, the editor selects the first writable calendar that accepts events. A new event can use any eligible calendar. An existing event stays in its current calendar.

Calendar and Tasks mark collections that the server reports as read-only. You can browse them and open their events and tasks. Read-only collections are excluded from creation choices, and their saved items cannot be edited, removed, marked complete, or updated in response to an invitation. Calendar grids offer event creation actions when at least one event calendar can accept writes. When the server omits privilege information, ALPS leaves the usual actions available and the server decides whether to accept a write.

In **Settings > Calendar**, choose **Calendar display time zone** to view timed events in a named zone, or choose **Use browser time zone**. The account keeps that preference. The calendar displays its selected date, places timed events on the named zone’s days, and uses that zone for the **Today** button. The editor shows and reads the start and end of an existing timed event in that zone, names the zone below them, and the review of a change saved elsewhere uses it too. A start or end left unchanged keeps its exact stored time. If the display zone changes while the editor is open, the editor redraws the times in the new zone without changing the instants they represent. When you are entering a time, the fields and their zone label stay in the old zone until the edit is committed. All-day dates, floating times and the stored time zone of each timed event are independent of this display preference. When you first clear **All Day** on an all-day event, its times start at 00:00 in the display zone. If you switch the form back to all-day before saving, the editor keeps those timed values for when you clear **All Day** again, including across a display zone change.

The Calendar toolbar also offers the display time zone, behind the clock button, whose name gives the zone in use. It opens a list that starts with **Use browser time zone**, UTC, the browser’s zone and the saved zone, followed by every other zone the browser knows. Type part of a zone’s name to narrow the list (a space also matches an underscore, so “new york” finds America/New_York). Then choose a zone with a click, or with the arrow keys and Enter. A zone chosen there changes the display zone in this browser tab only and leaves the saved preference alone. It stays while you visit other parts of ALPS, and while it is in effect it is also the default zone of new timed events. Choosing the saved zone again, saving a different zone in Settings, reloading the page or signing out returns to the saved preference. If the chosen zone cannot be loaded, the calendar keeps the zone it was showing.

Some browsers download additional code to display a named zone. If the download fails, Calendar keeps the zone it was showing and displays an error. Changing settings or returning to Calendar retries the load. If your browser remembers the failed download, reload the tab to try again.

Drag an editable event in Day, Week, or Month to propose a move. Day and Week snap timed events to 15-minute slots. Month keeps the displayed clock time when moving an event to another date. An event that spans several days can be picked up by any of its days: it moves by the distance from the part you picked up to where you drop it, and a part on a later day begins at the top of that day. The editor previews the move and retains the event’s duration and all-day dates. Recurring events use the existing occurrence choices, and organizers choose whether to notify guests through the existing save flow. On a meeting you organize with individual exceptions or range edits, where **Edit entire series** keeps the series times, a drag offers only the occurrence choices that can move it, and Calendar refuses the drop with a message when the dragged occurrence has none. You can also open the editor directly and change the date and time with the keyboard.

When the CalDAV server advertises the `calendar-proxy` extension, Calendar and Tasks also show calendars delegated to the signed-in account on that server. They are marked **Delegated calendar**. A read grant permits browsing and exporting events. A write grant also permits adding and updating items wherever the collection allows writing. The collection's owner manages its settings. A calendar that appears more than once is listed once. When the sidebar includes delegated calendars, the account's ALPS settings keep the chosen order. If ALPS could not list every delegated calendar, it waits for the saved order to load before changing it. A calendar missing from the listing keeps its place when it fits in settings. If the listed calendars alone exceed the settings limits, an owned-only listing can still use the server's order when there is no saved sidebar order. [CalendarServer proxy profile](https://github.com/apple/ccs-calendarserver/blob/master/doc/Extensions/caldav-proxy.txt)

Clear a calendar's checkbox in the Calendar sidebar to hide its events and tasks from that view. ALPS keeps the choice with the account, so hidden calendars stay hidden when the page reloads or when you sign in from another browser. New calendars are visible by default. ALPS forgets the choice for a calendar the server no longer lists, so the calendar is visible if it is made again. Delegated calendars are looked up for at most five seconds on each listing; when that lookup fails or runs out of time, ALPS keeps every hidden calendar until a listing is complete. The account keeps the most recently hidden calendars that fit in its settings record, up to 200 paths or 8 KiB of path text.

The Calendar sidebar shows descriptions beneath calendar names. Open **Description** in a calendar's menu to see the full text, edit it, or clear it. Descriptions are saved on the CalDAV server.

Open **Color** in a writable calendar's menu to pick its colour. ALPS writes the CalDAV `calendar-color` property so the sidebar and events use the same colour after reload. When a calendar has no usable colour on the server, ALPS chooses one from its path.

Calendar shows incoming share invitations from CalDAV servers that advertise `resource-sharing` and provide a notification collection. Each invitation shows the available access. Accepting refreshes the calendar and focuses the new collection when the server supplies its location. Declining sends a reply to the sender through CalDAV. Dismissing clears the notice from your notification collection. [WebDAV Resource Sharing §4.7](https://datatracker.ietf.org/doc/html/draft-pot-webdav-resource-sharing-04#section-4.7), [WebDAV User Notifications](https://datatracker.ietf.org/doc/html/draft-pot-webdav-notifications-03)

When acceptance supplies a collection location, Calendar adds it to the address as an encoded `cal` query parameter. Opening or reloading that address focuses the collection in the sidebar if the signed-in account can see it. The link keeps the account's calendar visibility settings.

Open **Calendar storage** in a calendar's menu to see reported quotas for that calendar (and, for calendars in your own home, the calendar home) alongside up to ten of the calendar's largest event resources. Each quota scope shows only the figures reported for it, including zero available space; the server can report overlapping quotas, so the figures are never added together. [WebDAV quota properties](https://datatracker.ietf.org/doc/html/rfc4331#section-2)

Choose **Close** or press Escape to return focus to that calendar's menu button.

Each largest-event item gives the resource size reported by the server and a link to review the event or recurring series. The list is available when the server reports item sizes, even without quota figures. When the scan reaches its time or response limit, or the collection fails, the dialog identifies the list as incomplete. [WebDAV resource length](https://www.rfc-editor.org/rfc/rfc4918.html#section-15.4)

---

## 4. Frontend & Synchronization

The address names the event open beside the calendar (`eventPath`, `eventUID`, and `occurrence` for one occurrence of a series), so it can be bookmarked, copied, or opened in a new tab. The URL keeps the current calendar view and can identify a specific occurrence by its original date or time, including an occurrence that has been rescheduled. A link the calendar on screen does not show, an event on another date, is read from the server. With `edit=1`, the link opens the event's editor as well, for reload and Back navigation. Access follows the signed-in account. If the original resource path has changed, the link opens when there is one matching UID in the accessible calendars. A link to a canceled occurrence shows that the event is no longer available.

The UI components are Lit web components in `plugins/caldav/frontend` and `plugins/carddav/frontend`. The connection section both plugins add to Settings is `frontend/src/components/dav-connection-settings.ts`.

Timed blocks in Day and Week display their time range using **Time Format**. Opening a block shows the full times when the grid is narrow.

Month and Week show ISO week numbers. The Thursday in each displayed row determines its week number, including when the first day setting is Sunday.

Contact lists and searches fetch complete vCards, including photos and keys. ALPS gives each listing a five-minute deadline, set before resolving the connection, shared by discovery, DAV reads and writing the response. This replaces the ordinary HTTP write deadline for that request and extends the personal DAV client's timeout to five minutes. Canceling a request cancels its DAV work, and a stalled listing still expires.

The browser allows five minutes to receive response headers and a further five minutes to read the body; ALPS's total listing deadline still applies. Other contact reads and writes keep the 25-second browser timeout, the normal personal DAV limit and the configured HTTP write timeout. Reverse proxies must allow long contact responses too: raising only their timeout does not change ALPS's or the browser's deadlines.

### Background Polling
While the Calendar, Tasks or Contacts page is open, it reloads its data every **Check mail interval** minutes, the mail setting in Settings > General (1, 5, 15 or 30 minutes; default 5).

Calendar and Tasks re-list their collections on every refresh. ALPS can reuse a successful full CalDAV report in memory on that node for up to 20 minutes while the collection's DAV sync token or legacy collection tag and the report's component and time range match. ALPS requests a fresh report when the indicator is unavailable or changes, an entry expires, or the account writes to the collection from ALPS. Calendars absent from the latest listing drop out of that refresh and the cache. [WebDAV sync tokens](https://datatracker.ietf.org/doc/html/rfc6578#section-4), [CalendarServer collection tags](https://github.com/apple/ccs-calendarserver/blob/master/doc/Extensions/caldav-ctag.txt)

Leaving the page stops its polling timer. Coming back to Calendar or Tasks loads fresh data. Contacts reuses its last successful listing when it is newer than the **Check mail interval** (five minutes when no interval is set); an older or failed listing is refreshed on return. Refreshing the same contact list keeps its existing rows usable while the new data loads. The refresh button always requests new data.

### Live calendar and task updates

When a CalDAV server advertises compatible WebDAV-Push, Calendar and Tasks offer **Enable live calendar updates**. This opts the current account and browser into Web Push and asks for notification permission. An update from a registered collection refreshes an open Calendar or Tasks view. The browser can also display a generic **Calendar updated** notification while another page is open. Notification text contains no calendar or event name. [WebDAV-Push draft](https://bitfireat.github.io/webdav-push/draft-bitfire-webdav-push-00.html)

In an open Calendar view, newly visible events and events whose details change in that collection get a brief, stationary outline after a live update. The view compares occurrences individually, so changing one date in a series highlights that occurrence.

ALPS requests short-lived subscriptions and renews them while Calendar or Tasks is open, including after reconnecting. **Disable live calendar updates** removes this account's browser subscriptions. Polling continues when push is unavailable or disabled, including for browsers without Web Push, connections without a secure context, and CalDAV servers without the extension. Contacts continues to poll.

The CalDAV server, not ALPS, sends the notifications to the endpoint the browser's push service issued, and it resolves the endpoint's name itself when it sends. ALPS therefore registers only an endpoint on a push service that browsers subscribe with, and answers 400 to any other. The endpoint must be an `https` URL on the default port (443), without a user name or password, on one of these hosts:

| Push service | Browsers | Host |
| --- | --- | --- |
| Firebase Cloud Messaging | Chrome and other Chromium browsers | `fcm.googleapis.com` |
| Mozilla Push Service | Firefox | `updates.push.services.mozilla.com` |
| Apple Push Notification service | Safari | any name under `push.apple.com`, such as `web.push.apple.com` |
| Windows Push Notification Services | Edge | any name under `notify.windows.com` |

An IP address is refused. The list is built in and cannot be configured. The CalDAV server receives the endpoint with its host name in lower case and without `:443`. When the endpoint is refused, live updates are unavailable for that browser and polling continues. [Apple: sending web push notifications](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers), [Microsoft: WNS firewall configuration](https://learn.microsoft.com/en-us/windows/apps/design/shell/tiles-and-notifications/firewall-allowlist-config)

Day and Week open near the current time when they include today. Refreshing the same dates keeps the current scroll position.

### Editing Contacts

A contact opens to be read beside the list. The pen in its toolbar opens the editor, and Save or Cancel at its foot ends the edit. The bin in the toolbar deletes the contact while it is read; the editor has no Delete. Nothing is written until Save, and after a save the card is shown as stored. **Add Contact** opens an empty editor filed under the open category; the list shows the contact once it is saved. Save on a new contact with nothing typed says beside the name what it needs, and Save keeps the focus while it saves. The contact stays beside the list until another is opened, as a message does beside its folder, so the card has no close button. In the editor, Cancel returns to the contact as stored, or to the list for a new contact. `Escape` does what Cancel does in the editor, and returns to the list outside it. Cancel, `Escape`, the phone's back arrow, opening another contact or category, **Add Contact**, and Back or Forward to another address each ask before they discard unsaved changes. An unsaved edit is still there after a visit to another page; while it is open, the app's automatic reload for a new build waits, and the browser asks before the tab is closed or reloaded. While the editor is open, its heading takes the place of the delete, category and star buttons; the star in the list still works. A save refused because the card changed or was deleted elsewhere keeps the form as typed, and Save gives the reason again until the edit is cancelled.

### Address Suggestions and Saved Recipients
With carddav on and a CardDAV server for the account, every To, Cc and Bcc recipient of a sent message is saved to the user's first address book. A recipient whose address is already in it (matched ignoring case) is left alone.

As the user types an address in the composer, it suggests contacts whose name (`FN`) or email (`EMAIL`) matches the text.

The Calendar guest field also suggests vCard groups in the account's address book. Selecting a group adds its members as individual guests, including nested groups and direct email members. Members that resolve to the same address appear once. Missing members and groups with no deliverable addresses are skipped. You can review and remove individual guests before saving.

The Calendar guest field also searches the connected CalDAV server's principal directory when the server advertises principal collections. It searches names and calendar-user addresses and suggests people, rooms, and other resources with mail addresses. Room and resource suggestions are labelled in the picker and in the guest list. Calendar saves their `CUTYPE` and retains the types of guests already on the event. Contacts and typed guest addresses remain available while the directory loads and when the server does not support the search. [WebDAV principal search](https://www.rfc-editor.org/rfc/rfc3744.html#section-9.4)

### Calendar Views

An event opens in a narrow panel beside the calendar, its toolbar in line with the calendar's, where a task opens too (see [Tasks](#tasks)); one of them is open at a time, and an edit in the task panel is asked about before an event takes its place. The panel shows the event's time and state, **Join meeting** and **Event link**, the organizer and the guests with their answers, the answers for an invitation still to come, **Resend invitation** beside a guest for the organizer, the location, the notes and the classification. Its toolbar has the bin, the folder that moves the event to another calendar when it can move, the pen that opens the editor, and the close button. A read-only event has none of these, and says it is read-only. On a phone the panel takes the whole screen, with a back arrow in place of the close button. While the panel leaves the calendar little room, its toolbar draws in: Month, Week, Day and Agenda become a list, and then the title gives way.

The address names the open event, as an event link above, so the browser's Back, a phone's included, closes the panel as its close button does, and a link opens it. Opening another event or a task takes the same history entry, and closing the panel leaves none behind. The panel stays open as the calendar moves to another date or view, and on the way back to the Calendar tab. After a save or an answer it shows the event as stored, an event moved to another calendar is followed there, and a deleted event closes it.

In Day and Week views, timed events that overlap appear side by side within their day. A timed event with no overlap uses the full day column.

The **Go to date** button in the Calendar toolbar asks for a date; **Go** opens it in Day view. Browser Back returns to the previous view.

**Agenda** lists events and shown tasks for seven days starting at the selected date. Previous and Next move by seven days. Each entry opens as it does in the grids, beside the calendar. In Month, select **+N more** to open Agenda at that day and see the events that did not fit.

In Month, Week and Day, an event or task on the grid can be focused with Tab and opened with Enter or Space. The focus stays on it; Escape closes the panel.

To add an all-day event, focus a date in Month or the All Day row in Week or Day, then press Enter or Space. To add a timed event, focus the hour grid and use the arrow keys to choose a day and time before pressing Enter or Space.

On narrow screens, Week lists the selected week's entries with their dates and times. Month shows how many entries each day contains. Selecting a count opens Agenda at that date. Resizing Week keeps the selected date and switches the presentation between the list and the grid.

### Calendar Search
Calendar search matches event titles, descriptions and locations, ignoring case. It starts with the dates from three months before to three months after today. Select **Search dates** to search an earlier or later period of up to 366 days, including both chosen dates. Recurring events are included throughout that range. Select **All dates** for every calendar date. That mode shows one result per recurring event, opening its next matching occurrence or the last matching occurrence if there are none ahead. For a repeat rule that reaches no date at all, that search reads the rule only once, from the series start up to the year 9999, where the rule library stops looking. The address keeps an explicit choice so it can be reopened. Without a search, events are read for the view's range, or the current month when none is given.

ALPS expands recurring events in their original time zones, including time zones defined by calendar objects. A repeat rule without a count is read from the period of the rule that holds the requested dates, so a series that started centuries ago lists its occurrences, and a search across all dates finds it, as for a recent one. A listing reads such a rule only near the requested dates, whatever the series' age. A search across all dates also starts near the present, but when no match lies ahead it steps back toward the series start, so it can cost more for an older series. A rule with a count is counted from the series start. Reading a rule ends at the first date past either of two limits: 250,000 repeats, or a million days of the rule's periods from where the reading starts, a period shorter than a day counting as a day and each `BYSETPOS` position counting every day again. A plain daily or yearly rule with a count reaches the second limit about 2,700 years after its start, and a rule that steps through the seconds about 11 days after its start. A series past either limit is left out of the view, which says that some calendars could not be read. The rule library looks for a rule's next date up to the year 9999. The calendar repeats every 400 years, weekdays included, so ALPS reads a rule whole 400-year cycles later, as near the year 9999 as the requested dates allow, and moves each date back. A rule that never reaches a date is therefore given up within 400 years past the requested dates, or past the series start when that is later. An Easter-relative rule (BYEASTER) is read in its actual years, since Easter dates do not repeat every 400 years, so one that never reaches a date is read up to the year 9999. A rule of a time zone a calendar object defines can also change the clocks daily, weekly or monthly. ALPS reads such a rule without a count from one of its own periods near the time it converts: from one interval back, then from a year back, then from a 400-year calendar cycle back, and no further. Its onsets are those the rule has from its start, and a time in a zone defined from 1601, as Outlook defines its zones, costs what it costs in one defined from the year before. Such a rule with a count is counted from its start for its first 1,000 intervals (1,000 days, weeks or months without an interval), and a later time keeps the rule's last onset within them. Either is read whole 400-year cycles later, as a series' rule is. A yearly rule with a count is counted from its start too, for its first 1,000 intervals, and any rule of a time zone with a count for its first 1,000 onsets at most. A yearly rule without a count that starts on February 29 is read from the latest of the leap years near the time it converts that its interval reaches. Equivalent time ranges return the same events even when their bounds specify different UTC offsets. The grid and search results include additional dates and moved occurrences and leave out excluded dates and canceled occurrences. In a personal series, **Edit this occurrence** saves that occurrence independently and **Delete this occurrence** removes only it. **Delete this and following occurrences** removes the selected recurrence and later ones by their original dates, including later occurrences that were moved earlier. Those actions require a strong calendar version and a date, UTC time, or time zone ALPS can resolve. Organizers of a recurring meeting can also edit or delete one occurrence. The occurrence editor can change guests for that date and keeps the repeat rule and date or time type. In email scheduling mode, an organizer can send the update or cancellation to the guests of the selected occurrence, or save it in their own calendar. Guests added to the occurrence receive its invitation and guests removed receive its cancellation. In server scheduling mode, the CalDAV server handles notifications. Applying or answering a single-occurrence update from an invitation email saves or answers that occurrence in the attendee’s calendar. **Edit entire series** opens at the original series start. For a personal series with exceptions, the entire-series editor can change details such as the title, while changes to the repeat rule, series times, and guests are refused. **Delete entire series** asks before removing every occurrence.

ALPS reads each value of a repeat rule's lists once, for events, tasks and the rules of a time zone alike: a rule whose BYDAY, BYSETPOS, BYMONTHDAY or other list names a value more than once gives the same dates as the rule naming it once, at the same cost. It also reads only the BYSETPOS positions that one period of the rule can reach. A position counts from either end of the dates a period holds, and a period holds no more than its days that the rule's day lists let through, times the times of each day: one position from either end in a daily rule at one time a day, five in a yearly rule on the Sundays of October. A position past that gives no date, so the rule gives the same dates at the cost of the positions in reach, and only those count towards the limits on reading a rule. A rule with no position in reach reaches no date, as before. Where a rule counts a weekday's ordinal within a month, as a monthly rule and a yearly one with BYMONTH do, ALPS reads only the ordinals a month holds, from 5 to -5: `FREQ=MONTHLY;BYDAY=1MO,-6MO` gives the first Monday of each month. An ordinal past 53 or -53, which no rule takes, makes the rule one ALPS cannot read, as before. A rule whose BYDAY names only other ordinals reaches no date too: its series lists its start and extra dates, it is never over, the days of an all-day series are those dates' days, a time zone observance keeps the onset of its start, and a task with one can be saved and ticking it off completes it. Ticking off a repeating task with a count saves its rule in the form ALPS reads it, with the count lowered by the dates it moves past: each list value once, only the positions in reach and only the ordinals a month holds, so `FREQ=MONTHLY;COUNT=5;BYDAY=MO;BYSETPOS=2,6,-6` is saved as `FREQ=MONTHLY;COUNT=4;BYSETPOS=2;BYDAY=MO`, with the same dates. A task without a count keeps its rule as written. A listing or a search first reads a rule with BYSETPOS without its positions and count, which gives every date the positions pick from, and reads no further when that gives no date before the end of the requested dates. An Easter offset (BYEASTER, an extension of the rule library) is read from 80 days before Easter to 250 days after, so it names a day of Easter's own year whatever the year. A rule with an offset beyond that is not read: a listing or search leaves its series out and reports that calendar as incomplete, a task with one cannot be saved or marked complete, and the days of an all-day series with one are only its start and extra dates. The rule library reads dates from year 1 on, and takes the first instant of year 1 for no start at all. A rule ALPS would read from that instant or from earlier is not read either: its series is left out of the calendar view and of a search, which say that some calendars could not be read, the days of an all-day series are only its start and extra dates, a time zone observance keeps the onset of its start, and a repeating task with one cannot be ticked off. A rule that ALPS reads from a later period of its series, as a listing reads one without a count, is still read.

A rule that repeats within a day reaches no date when its times can never come round from the start of its series or task: when its interval never steps onto an hour, minute or second it names, when its BYSETPOS positions all lie past the times one hour, minute or second of it holds, or when no day passes its day lists (BYMONTH, BYMONTHDAY, BYDAY and the others). ALPS decides that before it expands the rule. Such a series lists only its start and any extra dates, and searching all dates finds only those. Like a series without an end, it is never over, so a change to it still goes to its guests. A repeating task with such a rule has no next date, so ticking it off completes it. A listing or a search reads a rule that repeats within a day as the daily rule with the same dates when there is one: when its interval divides a day into whole hours, an hour into whole minutes, or a minute into whole seconds, so that each day has the same times on its step, it has no BYSETPOS, and it gives at most 1,440 times a day. `FREQ=SECONDLY;BYHOUR=9;BYMINUTE=0;BYSECOND=0` is read as `FREQ=DAILY;BYHOUR=9;BYMINUTE=0;BYSECOND=0`, so a series with a count lists its dates years after its start, as the daily one does, rather than stepping through every second from the start. Otherwise ALPS reads a rule that repeats within a day a day at a time. Its days are those a daily rule with the same day lists gives, and on each of them its times are read from the start of one of its own periods, on the step its interval takes from the series start, so it gives the dates it has from its start. Days without dates are passed over rather than read through, so a rule whose days come round rarely, such as one on February 29 when that is a Monday, finds each date at about the cost of a daily rule with the same dates. Each day passed over counts as one towards the limit of a million days, as each of the rule's periods read does. A listing reads such a rule without a count from the first requested day, and a search across all dates from near the present, as for other rules. A rule with a count is counted from the series start, and whether its series is over and a task's next date are read from the start too. A rule whose interval steps onto its times only on days its day lists leave out, such as every seven seconds on Tuesdays from a Wednesday at 9:00, finds no date within the limit. A listing that reaches the limit within the requested dates, or a search across all dates, leaves such a series out and says that some calendars could not be read. The series is never over, and ticking off its task is refused because its repeat rule could not be read. ALPS reads an observance rule in a calendar's time zone only in the shape the rules of time zones have, so that each period of it costs a fixed amount to read. No time zone changes its offset twice in a day: a rule that repeats within a day, or that names more than one time of a day in BYHOUR, BYMINUTE or BYSECOND, is not read. Nor is a rule that picks more than one BYSETPOS position of its periods, or one with an Easter offset (BYEASTER), which iCalendar does not have and whose dates do not repeat with the calendar. The observance then keeps the onset of its start. A rule that names one time or position more than once names one, and is read.

ALPS caches each system zone it loads under the zone's own name, and remembers the names the system does not know, such as the Windows zone names Outlook uses. Other spellings of a system zone, such as `Europe//Berlin`, are loaded each time and not cached. For a time zone a calendar object defines, ALPS works out the onsets of each of its rules once for each year it reads, and caches them by the rule rather than by the zone's name, since two objects can define the same name differently. A rule longer than 256 bytes is cached under a digest of its text. Each cache has a limit and starts over when it is full. Changes to the system zones on disk apply after ALPS restarts.

**Edit this and following occurrences** changes details or shifts the selected and later occurrences of a personal series, preserving separate exceptions, later range changes, and the original repeat rule when Repeat is unchanged. It is available on ordinary occurrences and on the first occurrence in an existing range. That first occurrence is edited or deleted with its range.

For supported personal series without existing range changes, choose a different **Repeat** pattern to start it at the selected occurrence. The earlier occurrences keep the original series. If the original series has earlier dates, ALPS stores the new pattern as a separate event in the same calendar. Future additional dates and independently edited occurrences keep their original recurrence dates. Occurrences deleted after the selected one stay deleted: their excluded dates name the original start, so while the series has any, a new pattern must start at the selected occurrence's own date and time, and a different start is refused as **Edit entire series** refuses it. Choosing **Do not repeat** removes the future rule and keeps those explicit dates. If concurrent changes prevent ALPS from confirming a split, the editor asks you to refresh the calendar before trying again.

For a meeting they organize, **Edit this and following occurrences** changes the selected occurrence and the following ordinary occurrences. Individually edited exceptions and other range edits keep their own details. For a meeting or a personal series, a time change moves each following occurrence by the same number of days and the same change of clock time in the series' time zone. A meeting at 09:00 stays at 09:00 after the clocks change. Calendar shows ranges from other calendar programs the same way. With email scheduling, ALPS writes a recurrence range and can send a single scoped invitation update. Applying or answering that update from email keeps the earlier occurrences and separately stored exceptions in the attendee's calendar. With server scheduling, the editor offers the scope for a finite series with up to 512 affected slots and writes each occurrence using its original ID in one request. The server can schedule each changed date directly. [RFC 5545 recurrence identifiers](https://www.rfc-editor.org/rfc/rfc5545.html#section-3.8.4.4), [RFC 5546 scheduling updates](https://www.rfc-editor.org/rfc/rfc5546.html#section-4.4.5)

Imported appointments stored as floating times keep their local hour in Calendar. Editing or deleting an occurrence uses its original floating date and time, and a save keeps that format in CalDAV. A moved or deleted occurrence that another app recorded with a UTC time replaces the floating occurrence with the same date and time. Use a time zone on an appointment that needs to represent the same instant for everyone. [RFC 5545 date-time](https://www.rfc-editor.org/rfc/rfc5545.html#section-3.3.5)

For a meeting you organize, **Delete this and following occurrences** removes the selected and later occurrences by their original recurrence dates, including occurrences moved to a different day. You can delete from the start of a range edit or from any later date. Earlier range changes, individual occurrences and replies stay in the calendar. With email scheduling, ALPS offers to notify guests while the affected meeting series still has upcoming occurrences, including shifted dates. It sends a range cancellation to guests of the affected range and individual cancellations for affected guests who joined only on specific dates. In server scheduling mode the CalDAV server notifies the affected attendees. [iTIP cancellations](https://www.rfc-editor.org/rfc/rfc5546.html#section-3.2.5)

With email scheduling, **Delete entire series** on a meeting you organize sends the series' guests its cancellation. A guest invited only to individual occurrences still to come receives the cancellation of those occurrences. For an ongoing range whose first occurrence has ended, the cancellation starts at the first remaining occurrence. Each cancellation carries a revision above any stored for the meeting, including its individual occurrences. When the CalDAV server supplies a strong version, ALPS refuses the deletion if that version changed after it read the meeting and before it could delete it.

On a meeting you organize with individual exceptions or range edits, **Edit entire series** can change the title, location, description and other details of the main series. The original start, repeat settings and guests stay as scheduled, and exceptions and ranges keep their own details. An email update contains the main series and the exceptions and ranges each recipient attends. If the meeting has a canceled range or a range a series guest does not attend, an email update would add dates to that guest’s calendar, so Calendar says it cannot send one and offers to save the change without sending email. [CalDAV scheduling and recurrence instances](https://www.rfc-editor.org/rfc/rfc6638.html#section-3.2.6)

An excluded date names an occurrence by its original start, so on a meeting with a canceled occurrence, **Edit entire series** refuses a change to the series times or repeat rule, as it does for a personal series with exceptions. Otherwise the canceled occurrence would come back for you and for the guests the update goes to. The title, other details and guests can still change.

The event editor can set a daily, weekly, monthly, or yearly repeat interval, select days for weekly repeats, and end a series after a count or an inclusive date. Select the series start day when choosing specific weekdays. Intervals and counts range from 1 to 9,999. For timed events, the controls use the stored recurrence time zone. A rule outside these controls opens as **Custom** and retains its original iCalendar rule on unrelated edits.

New timed events default to the calendar's display time zone, or the browser's time zone when the calendar uses that setting. Choose any available named zone or UTC in the editor. The start and end fields are interpreted in that zone. ALPS stores a matching iCalendar time zone definition for a named zone, so a 09:00 repeat stays at 09:00 in its zone through clock changes. On creation, ALPS asks the user to choose another time when the start or end falls in an hour that is skipped or repeated. All-day events use dates, and changes to an existing event keep its stored time representation.

For an existing UTC series, open **Edit entire series** and select **Convert to local time**. Choose a named time zone and a local start hour, then review the current and converted schedules before saving. ALPS keeps the first occurrence’s date in the selected zone and uses the chosen clock time for future repeats. The save checks the series version the event was opened at.

The conversion keeps supported personal exceptions with their original recurrence slots, including moved occurrences, excluded dates and additional dates. Monthly, yearly, and weekday-constrained repeats require an unchanged anchor date. Extra rule parts, range overrides and ambiguous or missing explicit wall times are refused. An organizer can convert a meeting without exceptions and guests receive the schedule update through the account’s scheduling mode.

An attendee opening an invitation in Calendar can answer this occurrence or the entire series. For a single occurrence, ALPS changes the attendee’s response only on that instance and sends an instance-specific reply when ALPS handles scheduling. This includes an occurrence inside a recurrence range, which an organizer’s change to this and following occurrences can write: the range keeps its response. The first occurrence of a range carries the range’s response, so it is answered with the entire series. If the CalDAV server handles scheduling, the saved response goes through that server. The occurrence choice requires a strong calendar version and an unambiguous original occurrence key. When only the series can be answered, the dialog names that scope. An organizer who receives a reply for a generated occurrence can record it on that instance. That includes an occurrence inside a recurrence range: the answer goes on that occurrence alone, and the range keeps its responses. A reply that names only the first occurrence of a range cannot be recorded apart from the range, so ALPS shows it as a message that cannot be acted on and changes nothing. This also applies when the organizer's copy contains only the detached range. A reply that names an occurrence of a floating series in UTC or in a time zone is recorded on the floating occurrence with the same date and clock time, whether the organizer's copy already holds that occurrence apart or not. An update or cancellation that names an occurrence of a floating series in a time zone is matched by clock time in the same way. ALPS keeps that written clock time even if the named zone skips it when its clocks change. A reply that names an occurrence of an all-day series with a time is recorded on the occurrence of that day. This holds also in a copy that has only some occurrences of the series. ALPS leaves a reply with a malformed recurrence ID unapplied.

On an invitation or a colleague's meeting with individual exceptions, such as an occurrence answered on its own, **Edit entire series** saves the title, location, description and other details in the main series when the CalDAV server allows those edits. The saved meeting keeps the organizer's times, repeat settings, guests and revision timestamp. Individual exceptions keep their details and answers. ALPS sends nothing for these changes. [CalDAV attendee changes](https://www.rfc-editor.org/rfc/rfc6638.html#section-3.2.2.1)

### Event Classification

The editor can mark an event **Public**, **Private** or **Confidential**. **Default** clears the classification, and the preview shows any classification stored on the event. The classification travels as iCalendar `CLASS`. The calendar server determines who can see the event and what details they can see. [RFC 5545 §3.8.1.3](https://www.rfc-editor.org/rfc/rfc5545.html#section-3.8.1.3)

### Default Calendar View

**Settings > Calendar > Default calendar view** sets the view used when opening Calendar without a view in the address. While **Last used** is selected, ALPS remembers the most recently displayed view for the account, across browsers; with a fixed view selected, changing views saves nothing. The date still opens on today. Links that specify a view and date open their own destination.

### New Event Duration

**Settings > Calendar > Default event duration** sets the initial length of new timed events for this account. The default is one hour. The setting applies when opening the editor from **Add Event** or from a time slot. All-day events start with a single day, and existing events open with their saved times.

### Event Reminders

The event editor offers presets and custom display reminders before or after the event's start or end. It stores those reminders in the calendar as iCalendar `VALARM` components. ALPS keeps additional alarm types from other clients, and the calendar clients that read the event determine how to deliver its reminders. [RFC 5545 §3.6.6](https://www.rfc-editor.org/rfc/rfc5545.html#section-3.6.6)

---

## 5. Scheduling, Invitations and Tasks

**Check guest availability** in the event editor uses the signed-in calendar principal’s scheduling outbox. ALPS sends a free/busy request for the current guest list and time range. The result shows free or busy intervals and distinguishes unavailable data, permission restrictions, and servers without a compatible outbox. The editor can save the event independently of the lookup. See [RFC 6638 §5](https://www.rfc-editor.org/rfc/rfc6638.html#section-5).

### Who Sends Invitations
Who sends invitations and replies depends only on the CalDAV server:

- If the calendar home's `DAV` header (from an `OPTIONS` request) lists `calendar-auto-schedule` (RFC 6638), ALPS only writes the calendar and the server delivers the invitations and replies.
- Otherwise ALPS mails them itself as iMIP (RFC 6047), through the user's own SMTP submission server and as the user, so calendar mail needs working SMTP submission (see [MAIL_SERVER.md](MAIL_SERVER.md)).

A server that does not answer counts as not scheduling. The answer is cached per connection for 10 minutes.

When you edit an upcoming meeting you organize, ALPS asks whether to email the guests if it handles scheduling. With server scheduling, the edit saves directly and the server decides which updates to send.

The user's own addresses are their address (the sign-in address, or a bare sign-in name completed with the multi provider's `default_domain`) plus the principal's `calendar-user-address-set`. A user who signs in with a bare name organizes as that name completed with `default_domain`, or else as the first `calendar-user-address-set` entry.

A meeting's panel shows the guests' responses. Organizers also see the response beside each saved guest when editing the meeting.

On an auto-scheduling server, an organizer’s event panel also shows the **Calendar scheduling status** codes reported for each guest. The codes can describe the server’s scheduling attempt or the guest’s iTIP reply. For example, `5.1` can indicate a scheduling delivery failure or a reply that reports an unavailable service. The code alone leaves the outcome of the original submission ambiguous. [RFC 6638 §4.2](https://www.rfc-editor.org/rfc/rfc6638.html#section-4.2) · [RFC 6638 §7.3](https://www.rfc-editor.org/rfc/rfc6638.html#section-7.3) · [RFC 5546 §3.6.30](https://www.rfc-editor.org/rfc/rfc5546.html#section-3.6.30)

On a compatible auto-scheduling server, organizers can choose **Resend invitation** beside a guest in a writable upcoming event or a recurring series with one master event. The dialog names the recipient and confirms the scope. ALPS asks the server to resend to that guest using the event’s current version, including when the guest previously declined. [RFC 6638 §3.2.7](https://www.rfc-editor.org/rfc/rfc6638.html#section-3.2.7) · [RFC 6638 §7.2](https://www.rfc-editor.org/rfc/rfc6638.html#section-7.2)

When ALPS sends email for an event change, the result reports whether the SMTP server accepted the submission, including when only some submissions were confirmed. Subsequent delivery is handled by the mail system. [RFC 5321 §6.1](https://www.rfc-editor.org/rfc/rfc5321.html#section-6.1)

A meeting can have at most 200 guests. Removing an event that has ended notifies nobody, and neither does a change to one that leaves it in the past; a change that moves it to a time still to come is sent as usual. An invitation to an event that has ended cannot be answered. A repeating event with a count or an end date has ended once its last occurrence has. ALPS reads its occurrences as the calendar lists them, on the clock of the event's time zone, one at a time, and stops at the first that ends after the present. A rule with an end date and no count is read from near the present. A rule with a count is read from the series start up to the end of its count, and ALPS stops once the series proves too long to read: after 250,000 occurrences, or once the rule's periods from the series start come to more than a million days. A period shorter than a day counts as a day, and each `BYSETPOS` position counts every day again, so a plain daily or yearly rule gets there after about 2,700 years. A rule that gives no date still to come is not read from its start. On the clock it is written in, a rule's dates come round to the same days with the calendar's, which repeat every 400 years, or after a few such cycles when the rule's interval does not divide the seconds, minutes, hours, days, weeks, months or years of one. So ALPS first reads the rule on that clock, without its count or end, for one such turn and a week, up to the year 9999 at most. It starts that read at the present less the event's length, and a few days earlier for the offset of the event's time zone, or at the series start if that is later. A rule that gives no date there gives none later, whatever the changes of offset in its time zone, and its series has ended. The week covers a weekly rule's first week, which is read from the series start, so that `BYSETPOS` can pick fewer dates in it than in the same week a cycle later. A rule with an Easter offset, and one that comes round only after more than 9,600 years, are read from the start as above. A series too long to read counts as not ended, so its guests are still told of changes and its invitations can still be answered.

The event's panel offers **Join meeting** for the first attendee-facing HTTP or HTTPS `CONFERENCE` link. An HTTP or HTTPS `URL` for the event appears separately as **Event link**. The organizer can add a meeting link or edit the one shown. Clearing it removes that conference entry, so the next supported link can appear. Other conference entries and the event URL stay with the event.

The calendar grids and list mark cancelled events, tentative meetings and invitations still awaiting your answer with distinct symbols. Opening the event shows the state in words.

### Invitation inbox

The bell in the Calendar toolbar counts requests you can answer. Open **Invitation inbox** to see recent requests, updates, replies and cancellations. ALPS looks for calendar attachments in up to 100 recent Inbox messages. On an auto-scheduling server, it also reads the scheduling inbox advertised by the signed-in user's principal. When both sources carry the same revision, the server item takes precedence. A newer revision supersedes an older one for the same meeting or occurrence. Replies from different guests keep separate entries. Requests and cancellations for events that have ended are left out.

To compare each item with the calendar, ALPS looks for its copy in every calendar that holds that kind of item. A calendar is asked about up to 4 UIDs one at a time. For more, or when the server cannot match text, ALPS lists the UIDs the calendar holds and reads the matching objects in one request. Reading the inbox therefore takes a few requests per calendar, however many invitations it lists. [CalDAV calendar-query](https://www.rfc-editor.org/rfc/rfc4791.html#section-7.8), [calendar-multiget](https://www.rfc-editor.org/rfc/rfc4791.html#section-7.9)

A server that limits how many objects a query may return can refuse that listing or cut it short with a 507 response. ALPS then checks UIDs in inbox order and shares a budget of 100 such queries across calendars on each inbox read. If a calendar cannot be checked, ALPS leaves out invitations whose status could not be confirmed and reports a partial inbox. Answering a listed invitation still looks for its copy in every calendar.

The inbox shows how many listed requests can be answered. For an email invitation, open **Review invitation** to see time conflicts and answer from the inbox. If you have more than one writable destination for a new invitation, choose where to file it before answering. An existing copy stays in its calendar. The invitation title opens the original message in Mail. Calendar changes from the inbox require an explicit action. An emailed reply to your meeting that ALPS cannot record stays listed and is marked as one that cannot be acted on.

For a server request with a current writable copy that still needs an answer, the inbox offers RSVP on that copy. Updates, replies and cancellations that the server has received are shown for review without applying them to the calendar again. The inbox indicates when a source could not be read. [RFC 6638 §2.2](https://www.rfc-editor.org/rfc/rfc6638.html#section-2.2)

### Invitations in Mail
A message with a calendar part (`text/calendar`, `application/ics` or an `.ics` attachment, up to 1 MiB) gets a banner in the reader. The banner lets the user accept, mark tentative or decline, or apply an update, and lists up to 5 busy events that overlap the invitation. It is served by `GET /calendar/invitation`, `POST /calendar/invitation/respond` and `POST /calendar/invitation/apply`.

- The message is always read from the user's mailbox.
- An invitation or cancellation for a meeting the user organizes changes nothing and sends nothing.
- When the message comes from the organizer (an update or cancellation) or from the attendee (a reply to the user's meeting), and the receiving mail server's authentication checks did not fail it, it is applied as soon as it is opened, unless the event has ended. With a server that schedules on its own, replies are left to the server. Set `authserv_ids` in `[provider.imap]` (or in each IMAP backend under `multi`) so that ALPS reads your own mail server's verdict (see [CONFIGURATION.md](CONFIGURATION.md)).
- An organizer’s update of one occurrence of an all-day series, or of that occurrence and the following ones, is matched by date, including when the organizer’s app wrote the recurrence ID with a time. ALPS stores it as a date and keeps the attendee’s response and local reminders on it. The copy keeps naming the day as a date when a later update names it with a time, so either form applies. A copy that holds only that occurrence matches it by date too, whichever form the copy and the update name it in, a date or a time at midnight. Such a copy keeps a stored date. Its original occurrence date also guides matching when a UTC time could name either of two days. When matching selects a different day than that time would identify on its own, ALPS stores the confirmed date so later updates still find it. In other cases the copy uses the day as named in the update. A change from that day on answers for every day it covers, that day included, so it takes the response and reminders that governed the later days, not the ones given for that day alone. If the change is older than the existing change for that day or the range that governs it, the invitation is shown as outdated and leaves the calendar as it was.
- A cancellation the calendar already reflects is shown as cancelled and is not applied again. That holds once it has been applied, and when another app has already excluded or cancelled its occurrences. The invitation inbox leaves it out, as it does a cancellation whose event is gone. Applying a cancellation again never excludes an occurrence twice. ALPS reads the days of a series and the occurrences it excludes once for all the occurrences a cancellation names. A copy that holds only detached occurrences knows its days by the occurrences it still holds, so a cancellation from a day on reads them as the items before it left them. In a floating series, the cancellation and exclusions are matched by their written date and clock time, and so are the moved occurrences a cancellation of an occurrence and the following ones removes: it removes those from its own date and clock time on, whatever time zone it names.
- Anything else, including a published (`PUBLISH`) event, waits for the user.
- For a full-series update or the cancellation of one occurrence in an all-day series, ALPS matches the occurrence by date, including when the organizer’s app wrote the recurrence ID with a time. So does the cancellation of a day and the following ones, which ALPS stores as a date. An attendee’s response and local reminders stay with the occurrence or range they were set for. Canceling only the first day of a range removes that day, and the range change still applies to later occurrences. An update of only the first day of a range is shown as one ALPS cannot apply: one recurrence ID names one stored event, so that day cannot be kept apart from the range. The range change keeps applying to that day and the later occurrences, and nothing in the calendar changes.
- An app can write a day of an all-day series as a UTC time, the midnight of that day in its own zone: the 23rd in Berlin is 22:00 UTC on the 22nd. For a value at exactly midnight UTC, ALPS uses its UTC date. A value before 10:00 UTC uses its UTC date, because only a zone west of UTC reaches midnight then. A value after 12:00 UTC uses the next day, because only a zone east of UTC does. Between 10:00 and 12:00, where zones on both sides reach midnight, ALPS checks which of those days the series has. When the calendar holds only detached occurrences, their original recurrence dates supply those days, whether each is written as a date or as a time with a zone or without one; one written as a UTC time is itself read against these days. ALPS checks only the period that holds the day for an open-ended rule, so the check costs the same however long ago the series started and stops after that period even when no day matches; a listing reads the series once for all its exclusions. For a rule with a count, ALPS first rules out patterns that can never match. To rule a pattern out, it reads a wider form of the rule, without its count, end or interval, whole 400-year cycles later as in listings, and gives up within two cycles. An Easter-relative rule is read in its actual years here as in listings, so ruling out its pattern can read up to the year 9999. ALPS then counts from the start only towards a day the rule reaches without its count, and no further than that day, within an expansion limit of 250,000 occurrences and a fixed amount of work. The work is the number of periods from the start to the day, times the days in a period (1 for a daily rule; 7, 31 or 366 for a weekly, monthly or yearly one), times one more than the number of values in the rule's lists, and is at most a million: about 2,700 years of a plain daily rule, or 680 of a daily rule with three lists. ALPS does not look for a day further from the start in the rule. A rule that repeats daily or weekly is read one year at a time, at about the cost of a yearly rule, except in a week that runs into the next year: ALPS reads that week by itself, and does not look in an Easter-relative rule for a day of it. A rule that repeats more often than daily gives times rather than days, so ALPS does not consult it for an all-day series. It uses the nearer midnight if it finds both days or neither. It stores a cancellation of that day as a date. An extra date (RDATE) written as a UTC time adds its day by the same offsets, and between 10:00 and 12:00 UTC by the nearer midnight alone, since the series cannot say whether it has the day the extra date itself adds. ALPS lists that occurrence on its day, and an exclusion, a moved occurrence or a change from that day on applies to it, whichever form names the day. An extra date specified as a period uses its start to identify the day and retains its duration.

### Tasks
Tasks are the VTODOs in the same calendars, served at `GET`/`POST /calendar/tasks`, `POST /calendar/tasks/{path}/edit`, `/complete` and `/respond`, and `DELETE /calendar/tasks/{path}`. Without the caldav plugin there are no tasks.

A task opens in a narrow panel: beside the list on the Tasks page, and in Calendar beside the calendar, its toolbar in line with the calendar's, when its chip is clicked. The panel first shows the task to be read: its list, due date, repeat, priority, status, reminders, assignees and notes, with a box beside the title that ticks it off. The pen in the panel's toolbar opens the editor in the panel, and Save or Cancel at its foot ends the edit; after a save the panel shows the task as stored. The bin in the toolbar deletes the task while it is read; the editor has no Delete. The close button is there only while the task is read; in the editor, Cancel returns to the task as stored, or closes the panel for a new task. `Escape` does what Cancel does in the editor, and what the close button does outside it. **Add Task** opens the panel straight in the editor. Save on a task without a title says so beside the title, and Save keeps the focus while it saves. Cancel, `Escape` and opening another task each ask before they discard unsaved changes. An unsaved edit is still there after a visit to another page; while it is open, the app's automatic reload for a new build waits, and the browser asks before the tab is closed or reloaded. On a phone the panel takes the whole screen, with a back arrow that leaves the edit and then the panel. The address names the open task, on the Tasks page (`#/tasks/all?task=…`) and in Calendar beside the view (`?task=…`): the browser's Back, a phone's included, closes the panel as its close button does, and a link opens the task. Opening another task takes the same history entry, and closing the panel leaves none behind. A read-only task opens to be read only.

Use a list's menu on the Tasks page to rename it or delete it. Deleting a list removes all its tasks. If its collection also holds events, the confirmation says that its calendar events will be deleted too. The default list can be renamed when writable. The management menu is available for owned, writable lists.

Once a task has a due date, its editor can add display reminders before or after the due time. Clearing the due date requires resolving any alarms that use it. Alarms imported from other clients keep their existing properties. [RFC 5545 §3.8.6.3](https://www.rfc-editor.org/rfc/rfc5545.html#section-3.8.6.3)
