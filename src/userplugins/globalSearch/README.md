# GlobalSearch

GlobalSearch adds a simple global Discord message search to Vencord userplugins.

## What it does

- Registers a global hotkey to search your Discord messages.
- Uses Discord's authenticated client-side session to call `/api/v9/users/@me/messages/search/tabs`.
- Logs the full API response to the console.
- Shows a basic alert with result counts for messages, media, pins, links, and files.

## Hotkey

- **macOS:** `Cmd+Shift+K`
- **Windows/Linux:** `Ctrl+Shift+K`

## Limitations

- Uses basic `prompt()` and `alert()` dialogs for input and output.
- Does not include a rich or clickable result list yet.
