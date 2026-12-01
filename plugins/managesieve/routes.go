package managesieve

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"

	"github.com/migadu/alps"
	"github.com/migadu/go-managesieve/managesieve"
	"github.com/migadu/go-managesieve/managesieveclient"
)

// defaultScriptName is the name alps uses when creating a script for an
// account that has none active. When a script is active, alps edits that one
// in place rather than creating a separate script.
const defaultScriptName = "alps-filters"

type ScriptPayload struct {
	Content string `json:"content"`
}

// sieveError logs what actually happened and answers with a stable slug.
//
// Every 500 in this file returned err.Error() in the body. For connectClient
// that renders the ManageSieve host, port and TLS failure verbatim; for the rest
// it relays the server's own protocol response. Neither is something the user
// can act on, and both describe the deployment to anyone who can reach the web
// UI — the shape 6cdf808 corrected for the mailbox verbs.
//
// The script VALIDATION errors are deliberately left as they are: those are
// returned by the server against content the user just typed, and they
// are the whole point of the editor.
func sieveError(ctx *alps.Context, op string, err error) error {
	ctx.Server.Logger().Printf("managesieve: failed to %s: %v", op, err)
	return ctx.JSON(http.StatusInternalServerError, map[string]string{"error": "sieve_unavailable"})
}

// Script refusals are diagnostics for the editor; transport errors remain opaque.
func scriptValidationError(ctx *alps.Context, op string, err error) error {
	if refused := sieveRefusal(err); refused != nil && refused.Code != "TRYLATER" {
		message := refused.Message
		if message == "" {
			message = "The server refused the script"
		}
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "Invalid Sieve script: " + message})
	}
	return sieveError(ctx, op, err)
}

func activeScript(scripts []managesieve.ScriptInfo) string {
	for _, s := range scripts {
		if s.Active {
			return s.Name
		}
	}
	return ""
}

// sieveExtensions is the server's SIEVE capability as a list: the extensions a
// script may require. The page reads it to offer only what the server runs —
// an auto-reply needs "vacation", and its dates "date" and "relational" — and
// it is never nil, so a server that advertises nothing answers [] and not null.
func sieveExtensions(c *managesieveclient.Client) []string {
	return append([]string{}, strings.Fields(c.Capabilities()["SIEVE"])...)
}

func (p *plugin) handleGetScript(ctx *alps.Context) error {
	c, err := p.connectClient(ctx)
	if err != nil {
		return sieveError(ctx, "connect to the sieve server", err)
	}
	defer closeClient(c)

	extensions := sieveExtensions(c)
	requestCtx := ctx.Request.Context()

	scripts, err := listScripts(requestCtx, c)
	if err != nil {
		return sieveError(ctx, "list scripts", err)
	}

	// Load the currently active script, whatever its name. This surfaces
	// filters created outside alps (e.g. an existing "catchall") instead of
	// showing "No rules defined". If nothing is active there's nothing to show.
	name := activeScript(scripts)
	if name == "" {
		return ctx.JSON(http.StatusOK, map[string]any{"content": "", "extensions": extensions})
	}

	content, err := getScript(requestCtx, c, name)
	if err != nil {
		return sieveError(ctx, "get script", err)
	}

	return ctx.JSON(http.StatusOK, map[string]any{"content": content, "extensions": extensions})
}

// The largest Sieve script this endpoint will read. Real filter sets are a few
// kilobytes; the ManageSieve server enforces its own MAXSCRIPTSIZE on top. The
// point of the cap here is that json.Decode on an unbounded body buffers
// whatever is sent before anything gets to judge it — the same gap 6fd59a1
// closed on the attachment and compose routes.
const maxScriptBytes = 1 << 20

func (p *plugin) handlePutScript(ctx *alps.Context) error {
	ctx.Request.Body = http.MaxBytesReader(ctx.Response, ctx.Request.Body, maxScriptBytes)

	var payload ScriptPayload
	if err := json.NewDecoder(ctx.Request.Body).Decode(&payload); err != nil {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "Invalid request payload"})
	}

	c, err := p.connectClient(ctx)
	if err != nil {
		return sieveError(ctx, "connect to the sieve server", err)
	}
	defer closeClient(c)
	requestCtx := ctx.Request.Context()

	// From here the save runs to the end even when the browser stops waiting
	// for the answer (the tab is closed, the page's time limit passes, a proxy
	// drops the connection); each command is still bound by its own timeout.
	// The client closes the session when its context ends, and a save stopped
	// between two commands left the rules stored but not switched on, so the
	// page showed none and the next save went to a new script, or switched
	// off but not emptied.
	saveCtx := context.WithoutCancel(requestCtx)

	if strings.TrimSpace(payload.Content) == "" {
		scripts, err := listScripts(saveCtx, c)
		if err != nil {
			return sieveError(ctx, "list scripts", err)
		}
		active := activeScript(scripts)
		// Deactivate script if empty
		if err := sieveCommand(saveCtx, func(opCtx context.Context) error {
			return c.SetActive(opCtx, "")
		}); err != nil {
			return sieveError(ctx, "deactivate script", err)
		}
		// And empty it: the rules were removed, and rules left in a script that
		// is switched off read as filters paused elsewhere, which a later save
		// keeps (see scriptNameToCreate). Filtering is off either way, so a
		// server that refuses the empty script only costs the next save a new
		// name.
		if active != "" {
			if err := sieveCommand(saveCtx, func(opCtx context.Context) error {
				return c.PutScript(opCtx, active, "")
			}); err != nil {
				ctx.Server.Logger().Printf("managesieve: failed to empty the deactivated script %q: %v", active, err)
			}
		}

		return ctx.JSON(http.StatusOK, map[string]string{"message": "Script deactivated successfully"})
	}

	if err := validateForServer(payload.Content, sieveExtensions(c)); err != nil {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "Invalid Sieve script: " + err.Error()})
	}

	// PUTSCRIPT validates with the server's complete grammar and extensions.
	// Edit the currently active script in place rather than creating a
	// separate one. Only fall back to a name of alps's own when the account
	// has no active script.
	scripts, err := listScripts(saveCtx, c)
	if err != nil {
		return sieveError(ctx, "list scripts", err)
	}
	name := activeScript(scripts)
	if name == "" {
		if name, err = scriptNameToCreate(saveCtx, c, scripts); err != nil {
			return sieveError(ctx, "get script", err)
		}
	}

	// Upload the script
	if err := sieveCommand(saveCtx, func(opCtx context.Context) error {
		return c.PutScript(opCtx, name, payload.Content)
	}); err != nil {
		return scriptValidationError(ctx, "upload script", err)
	}

	// Activate it
	if err := sieveCommand(saveCtx, func(opCtx context.Context) error {
		return c.SetActive(opCtx, name)
	}); err != nil {
		return sieveError(ctx, "activate script", err)
	}

	return ctx.JSON(http.StatusOK, map[string]string{"message": "Script saved and activated successfully"})
}

// scriptNameToCreate is the name to save the filters under when no script is
// active: alps-filters, or, when that holds rules, alps-filters-2, -3 and so
// on, the first that is not stored or holds nothing.
//
// With no script active the page shows no rules, as handleGetScript reads
// only the active script, and a save to alps-filters replaced whatever it
// held with the rules on the page: filters paused from another client, or by
// an administrator, were lost unseen. Those are left as they are, switched
// off, and the rules saved go beside them. alps empties a script it switches
// off itself, so that one is used again.
func scriptNameToCreate(ctx context.Context, c *managesieveclient.Client, scripts []managesieve.ScriptInfo) (string, error) {
	stored := make(map[string]bool, len(scripts))
	for _, s := range scripts {
		stored[s.Name] = true
	}
	for n := 1; ; n++ {
		name := defaultScriptName
		if n > 1 {
			name = fmt.Sprintf("%s-%d", defaultScriptName, n)
		}
		if !stored[name] {
			return name, nil
		}
		content, err := getScript(ctx, c, name)
		if err != nil {
			return "", err
		}
		if strings.TrimSpace(content) == "" {
			return name, nil
		}
	}
}

func (p *plugin) handleValidate(ctx *alps.Context) error {
	ctx.Request.Body = http.MaxBytesReader(ctx.Response, ctx.Request.Body, maxScriptBytes)

	var payload ScriptPayload
	if err := json.NewDecoder(ctx.Request.Body).Decode(&payload); err != nil {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "Invalid request payload"})
	}

	c, err := p.connectClient(ctx)
	if err != nil {
		return sieveError(ctx, "connect to the sieve server", err)
	}
	defer closeClient(c)

	caps := c.Capabilities()
	allowed := strings.Fields(caps["SIEVE"])
	if _, modern := caps["VERSION"]; modern {
		if err := validateForServer(payload.Content, allowed); err != nil {
			return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "Invalid Sieve script: " + err.Error()})
		}
		if err := sieveCommand(ctx.Request.Context(), func(opCtx context.Context) error {
			return c.CheckScript(opCtx, payload.Content)
		}); err != nil {
			return scriptValidationError(ctx, "validate script", err)
		}
	} else if err := ValidateScript(payload.Content, allowed); err != nil {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "Invalid Sieve script: " + err.Error()})
	}

	return ctx.JSON(http.StatusOK, map[string]string{"message": "Script is valid"})
}
