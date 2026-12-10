# Keyboard shortcuts

Press `?`, or choose **Keyboard shortcuts** from the account menu in the header, to open the keyboard shortcut list. The menu item remains available even when character shortcuts are disabled. Close the list with **Close** or `Escape`; focus returns to the previous control, or to the account-menu button when opened from that menu.

| Key | Action |
| --- | --- |
| `?` | Show the shortcut list |
| `q` | Mark messages as read |
| `z` | Archive messages |
| `ArrowDown` / `ArrowUp` | Move the focused row in the message list |
| `Enter` | Open the focused row |
| `Space` | Select or deselect the focused row, then move to the next row |

`q` and `z` act on checked messages first. With no selection, they act on the focused row while the message list has keyboard focus, or on the open message or conversation in the reader. A collapsed conversation row represents its messages together; an expanded row represents that message alone. In a reader conversation, `q` also marks unread Sent replies read, while `z` archives only messages in the viewed folder. `q` always marks mail read: pressing it again does not mark mail unread. Archive uses the account's Archive folder and offers the same undo action as the Archive button; it is unavailable in Archive, Trash and Drafts.

When the reader toolbar, `z`, or dragging a row to a folder removes the open message, the reader opens the row below it. The row leaves the list and the next message opens at once, without waiting for the server; if the server refuses, the row comes back and the reader returns to the message, unless you have opened another one since. In split layouts the list takes keyboard focus on that row, so `ArrowDown`, `Enter`, `Space` and `z` carry on from there. In full-width layouts, including mobile, focus goes to the reader itself while it shows the next message. When the reader closes, focus goes to the list. If you move focus to another control while the write is pending, that control keeps focus. **Settings > Reading > After Deleting or Moving** can make it the row above instead, or return to the message list. With no row on the chosen side, the reader takes the one on the other side, and closes when the page holds no other. The reader stays on the same page. The **Mark as Read** delay applies to the message that opens.

A card's Delete in a conversation takes the card away at once too, and brings it back if the server refuses. Deleting the open card in a conversation keeps the conversation open if the reader can open another card. If no such card remains, the **After Deleting or Moving** setting applies. Filing away checked rows closes the reader. Checked rows, a selection of every message in the folder included, leave the list at once as well, and come back checked if the server refuses.

Character shortcuts do not act while typing in a field or composing text with an input method. Menus, dialogs, composers and attachment previews keep their own keys. Mail actions are available only in Messages, and ignore held keys and Ctrl, Command, Alt or Shift combinations. The Shift needed to type `?` is allowed.

## Calendar

| Key | Action |
| --- | --- |
| `d`, `w`, `m`, `y`, `a` | Open Day, Week, Month, Year, or Agenda |
| `t` | Open Today in Day view |
| `c` | Create an event |
| `/` | Focus calendar search |
| `ArrowLeft` / `ArrowRight` | Move to the previous or next period when focus is outside calendar controls |

The period arrows follow the reading direction. Each navigation shortcut uses the date selected by the preceding command. The Calendar shortcut list is available through `?` and the account menu while Calendar is open.

## Tasks, events and contacts

For a task open beside the Tasks list or the Calendar grid, an event open beside the Calendar grid, and the contact open beside the Contacts list, `Escape` does in the editor what Cancel does: it returns to the item as stored, or closes a new one, and asks first when the editor holds unsaved changes. While a task or an event is read, it closes the panel as the close button does; while a contact is read, it returns to the list. The event editor's keys are its own: the Calendar's character shortcuts do not act while the focus is in it. An open menu or dialog, the Settings window and a floating composer take the key before the panel does.

An editor opens with the focus in its first field. An event or a task opened from the grid with `Enter` or `Space` leaves the focus on it. When an edit ends, the focus goes to the panel's pen, to edit again; when the panel closes, it goes back to the list row or the grid's event or task that opened it. Neither happens when the focus has moved outside the panel. On a phone, where the panel takes the list's place, the back arrow takes the focus as the panel opens, unless an editor opens with it.

The **Enable character shortcuts** switch controls `?` and the character keys listed for Mail and Calendar. It is on by default, and the account's choice is saved in `base.settings.ui.keyboardShortcuts` through IMAP METADATA. Like other interface preferences, the browser also remembers the choice while settings load. Arrow keys, `Enter`, `Space` and `Escape` remain available when character shortcuts are off.
