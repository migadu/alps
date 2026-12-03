package main

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/migadu/alps/internal/connerr"
	"github.com/migadu/go-imap"
	"github.com/migadu/go-imap/imapclient"
	"github.com/migadu/go-managesieve/managesieveclient"
)

// The control API is what browser tests call to put an account into a known
// state or to read what the stack saw. It works through the same protocols alps
// uses, as the account itself, so a reset cannot reach anything the
// account could not.
//
//	GET    /healthz
//	GET    /outbox           every accepted submission, oldest first
//	DELETE /outbox
//	POST   /reset/settings   {"username","password"}  drop alps's IMAP METADATA
//	POST   /reset/sieve      {"username","password"}  deactivate and delete every script
//	POST   /reset/dav        {"username"}             drop the calendars made, empty the rest and the address book
//	POST   /mailbox/create       {"username","password","mailbox"}  CREATE, and nothing else
//	POST   /mailbox/subscribe    {"username","password","mailbox"}
//	POST   /mailbox/unsubscribe  {"username","password","mailbox"}
//	POST   /mailbox/append       {"username","password","mailbox","raw"}  APPEND a message

// settingsRoot is where alps keeps its per-account state.
const settingsRoot = "/private/vendor/alps"

type account struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

type control struct {
	creds     *credentials
	outbox    *outbox
	dav       *davStore
	sieveAddr string
}

func (c *control) handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) {
		writeJSON(w, map[string]string{"status": "ok"})
	})
	mux.HandleFunc("GET /outbox", func(w http.ResponseWriter, _ *http.Request) {
		writeJSON(w, c.outbox.list())
	})
	mux.HandleFunc("DELETE /outbox", func(w http.ResponseWriter, _ *http.Request) {
		c.outbox.clear()
		w.WriteHeader(http.StatusNoContent)
	})
	mux.HandleFunc("POST /reset/settings", c.withAccount(c.resetSettings))
	mux.HandleFunc("POST /reset/sieve", c.withAccount(c.resetSieve))
	mux.HandleFunc("POST /reset/dav", c.withAccount(func(_ context.Context, a account) error {
		c.dav.dropUser(a.Username)
		return nil
	}))
	mux.HandleFunc("POST /mailbox/{verb}", c.mailbox)
	mux.HandleFunc("POST /mailbox/append", c.appendMessage)
	return mux
}

// mailboxVerbs are what another client does to a folder behind alps's back.
// A folder made by CREATE alone is left as the IMAP server leaves a new
// folder, which on sora is unsubscribed.
var mailboxVerbs = map[string]func(client *imapclient.Client, name string) *imapclient.Command{
	"create":      func(client *imapclient.Client, name string) *imapclient.Command { return client.Create(name, nil) },
	"subscribe":   (*imapclient.Client).Subscribe,
	"unsubscribe": (*imapclient.Client).Unsubscribe,
}

func (c *control) mailbox(w http.ResponseWriter, r *http.Request) {
	verb, ok := mailboxVerbs[r.PathValue("verb")]
	if !ok {
		http.NotFound(w, r)
		return
	}
	var req struct {
		account
		Mailbox string `json:"mailbox"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.Username == "" || req.Mailbox == "" {
		http.Error(w, "expected {\"username\", \"password\", \"mailbox\"}", http.StatusBadRequest)
		return
	}
	client, err := c.creds.login(req.Username, req.Password)
	if err != nil {
		http.Error(w, fmt.Sprintf("imap login: %v", err), http.StatusInternalServerError)
		return
	}
	defer client.Close()
	defer client.Logout()
	if err := verb(client, req.Mailbox).Wait(); err != nil {
		http.Error(w, fmt.Sprintf("%s %q: %v", r.PathValue("verb"), req.Mailbox, err), http.StatusInternalServerError)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (c *control) appendMessage(w http.ResponseWriter, r *http.Request) {
	var req struct {
		account
		Mailbox string `json:"mailbox"`
		Raw     string `json:"raw"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.Username == "" || req.Mailbox == "" || req.Raw == "" {
		http.Error(w, "expected {\"username\", \"password\", \"mailbox\", \"raw\"}", http.StatusBadRequest)
		return
	}
	client, err := c.creds.login(req.Username, req.Password)
	if err != nil {
		http.Error(w, fmt.Sprintf("imap login: %v", err), http.StatusInternalServerError)
		return
	}
	defer client.Close()
	defer client.Logout()

	cmd := client.Append(req.Mailbox, int64(len(req.Raw)), nil)
	if _, err := cmd.Write([]byte(req.Raw)); err != nil {
		_ = cmd.Close()
		http.Error(w, fmt.Sprintf("append %q: %v", req.Mailbox, err), http.StatusInternalServerError)
		return
	}
	if err := cmd.Close(); err != nil {
		http.Error(w, fmt.Sprintf("append %q: %v", req.Mailbox, err), http.StatusInternalServerError)
		return
	}
	if _, err := cmd.Wait(); err != nil {
		http.Error(w, fmt.Sprintf("append %q: %v", req.Mailbox, err), http.StatusInternalServerError)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (c *control) withAccount(fn func(context.Context, account) error) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var a account
		if err := json.NewDecoder(r.Body).Decode(&a); err != nil || a.Username == "" {
			http.Error(w, "expected {\"username\", \"password\"}", http.StatusBadRequest)
			return
		}
		err := fn(r.Context(), a)
		if droppedConnection(err) {
			// sora ends every login in flight on a node whenever it ends any
			// account's sessions, as its credential-change poll does a few
			// seconds after a test deletes an account: the login succeeds and
			// the connection closes before the next command. A reset is the
			// same however often it runs, so it runs once more (#982).
			err = fn(r.Context(), a)
		}
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	}
}

// droppedConnection reports whether err is the server closing the connection,
// rather than an answer it gave.
func droppedConnection(err error) bool {
	return connerr.IsDropped(err)
}

// resetSettings removes every METADATA entry alps wrote, so the next
// session starts from its defaults.
func (c *control) resetSettings(_ context.Context, a account) error {
	client, err := c.creds.login(a.Username, a.Password)
	if err != nil {
		return fmt.Errorf("imap login: %w", err)
	}
	defer client.Close()
	defer client.Logout()

	data, err := client.GetMetadata("", []string{settingsRoot}, &imap.GetMetadataOptions{
		Depth: imap.GetMetadataDepthInfinity,
	}).Wait()
	if err != nil {
		return fmt.Errorf("getmetadata: %w", err)
	}

	entries := make(map[string]*[]byte)
	for name := range data.Entries {
		if name == settingsRoot || strings.HasPrefix(name, settingsRoot+"/") {
			entries[name] = nil
		}
	}
	if len(entries) == 0 {
		return nil
	}
	if err := client.SetMetadata("", entries).Wait(); err != nil {
		return fmt.Errorf("setmetadata: %w", err)
	}
	return nil
}

// resetSieve leaves the account with no scripts at all. The active one has to
// be switched off first: a server refuses to delete the script it is running.
func (c *control) resetSieve(ctx context.Context, a account) error {
	ctx, cancel := context.WithTimeout(ctx, 15*time.Second)
	defer cancel()
	client, err := managesieveclient.Dial(ctx, c.sieveAddr, managesieveclient.Options{})
	if err != nil {
		return fmt.Errorf("managesieve dial: %w", err)
	}
	defer client.Close()

	if err := client.AuthenticatePlain(ctx, "", a.Username, a.Password); err != nil {
		return err
	}
	if err := client.SetActive(ctx, ""); err != nil {
		return fmt.Errorf("setactive: %w", err)
	}
	scripts, err := client.ListScripts(ctx)
	if err != nil {
		return err
	}
	for _, s := range scripts {
		if err := client.DeleteScript(ctx, s.Name); err != nil {
			return fmt.Errorf("deletescript %q: %w", s.Name, err)
		}
	}
	return nil
}

func writeJSON(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(v)
}
