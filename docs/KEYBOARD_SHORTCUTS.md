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

When the open message is deleted or moved away, by the reader's toolbar, a card's Delete, `z`, or dragging its row to a folder, the reader opens the row below it, and the list's focused row moves there with it, so `ArrowDown`, `Enter` and `z` carry on from that message. **Settings > Reading > After Deleting or Moving** can make it the row above instead, or return to the message list. With no row on the chosen side, the reader takes the one on the other side, and closes when the page holds no other. It does not go to another page. Filing away checked rows closes the reader. The message opened this way is marked read after the **Mark as Read** delay, as any other.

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

The **Enable character shortcuts** switch controls `?` and the character keys listed for Mail and Calendar. It is on by default, and the account's choice is saved in `base.settings.ui.keyboardShortcuts` through IMAP METADATA. Like other interface preferences, the browser also remembers the choice while settings load. Arrow keys, `Enter`, `Space` and `Escape` remain available when character shortcuts are off.
