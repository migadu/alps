package alpsbase

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/mail"
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/migadu/alps"
	"github.com/migadu/alps/provider"
)

// trustedSendersKey is the entry of the senders whose remote content loads
// without asking. It is kept apart from the settings record, which must stay
// small.
const trustedSendersKey = "base.trusted_senders"

const (
	maxTrustedSenders       = 200
	maxTrustedSenderAddress = 254 // runes
	maxTrustedSenderName    = 256 // runes, as an identity's; a longer one is cut
	// maxTrustedSendersEntry is the most the entry takes, as it is stored.
	// sora accepts values of up to 64 KiB.
	maxTrustedSendersEntry = 48 << 10
)

type trustedSender struct {
	Address string `json:"address"`
	Name    string `json:"name,omitempty"`
}

type trustedSendersRecord struct {
	Senders []trustedSender `json:"senders"`
}

func registerTrustedSendersRoutes(p *alps.GoPlugin) {
	p.GET("/settings/trusted-senders", handleTrustedSenders)
	p.POST("/settings/trusted-senders", handleTrustedSenders)
	p.DELETE("/settings/trusted-senders/{address}", handleTrustedSenders)
}

// readTrustedSenders reads the list fresh, so that a change adds to what
// another session wrote. One that is missing or unreadable is empty.
func readTrustedSenders(store provider.Store) (trustedSendersRecord, error) {
	var record trustedSendersRecord
	err := provider.GetFresh(store, trustedSendersKey, &record)
	var typeErr *json.UnmarshalTypeError
	var syntaxErr *json.SyntaxError
	switch {
	case errors.Is(err, provider.ErrNoStoreEntry), errors.As(err, &typeErr), errors.As(err, &syntaxErr):
		return trustedSendersRecord{}, nil
	case err != nil:
		return trustedSendersRecord{}, err
	}
	return record, nil
}

// bareAddress returns the address s holds when s is one address and nothing
// else: no display name, no angle brackets, no list.
func bareAddress(s string) (string, bool) {
	s = strings.TrimSpace(s)
	if s == "" || utf8.RuneCountInString(s) > maxTrustedSenderAddress {
		return "", false
	}
	parsed, err := mail.ParseAddress(s)
	if err != nil || parsed.Address != s {
		return "", false
	}
	return s, true
}

// truncateRunes returns s cut to at most n runes.
func truncateRunes(s string, n int) string {
	for i := range s {
		if n == 0 {
			return s[:i]
		}
		n--
	}
	return s
}

func handleTrustedSenders(ctx *alps.Context) error {
	refuse := func(status int, code string) error {
		return ctx.JSON(status, map[string]string{"error": code})
	}
	store := ctx.Session.Store()
	record, err := readTrustedSenders(store)
	if err != nil {
		ctx.Server.Logger().Printf("Failed to read the trusted senders of %s: %v", ctx.Session.Username(), err)
		return refuse(http.StatusBadGateway, "trusted_senders_unavailable")
	}
	same := func(address string) func(trustedSender) bool {
		return func(s trustedSender) bool { return strings.EqualFold(s.Address, address) }
	}

	changed := false
	switch ctx.Request.Method {
	case http.MethodPost:
		var input trustedSender
		decoder := json.NewDecoder(ctx.MaxBytesReader(4 << 10))
		if err := decoder.Decode(&input); err != nil {
			return refuse(http.StatusBadRequest, "trusted_sender_invalid")
		}
		if err := decoder.Decode(new(any)); err != io.EOF {
			return refuse(http.StatusBadRequest, "trusted_sender_invalid")
		}
		address, ok := bareAddress(input.Address)
		if !ok {
			return refuse(http.StatusBadRequest, "trusted_sender_invalid")
		}
		name := truncateRunes(strings.TrimSpace(input.Name), maxTrustedSenderName)
		if slices.ContainsFunc(record.Senders, same(address)) {
			return refuse(http.StatusConflict, "trusted_sender_exists")
		}
		if len(record.Senders) >= maxTrustedSenders {
			return refuse(http.StatusBadRequest, "trusted_senders_full")
		}
		record.Senders = append(record.Senders, trustedSender{Address: address, Name: name})
		if raw, err := json.Marshal(record); err != nil {
			return err
		} else if len(raw) > maxTrustedSendersEntry {
			return refuse(http.StatusBadRequest, "trusted_senders_full")
		}
		changed = true
	case http.MethodDelete:
		// Removing an address that is not there leaves the entry alone.
		before := len(record.Senders)
		record.Senders = slices.DeleteFunc(record.Senders, same(ctx.Param("address")))
		changed = len(record.Senders) != before
	}

	if changed {
		if err := store.Put(trustedSendersKey, record); errors.Is(err, provider.ErrStoreRefused) {
			return refuse(http.StatusBadRequest, "trusted_senders_full")
		} else if err != nil {
			ctx.Server.Logger().Printf("Failed to save the trusted senders of %s: %v", ctx.Session.Username(), err)
			return refuse(http.StatusBadGateway, "trusted_senders_unavailable")
		}
	}
	if record.Senders == nil {
		record.Senders = []trustedSender{}
	}
	return ctx.JSON(http.StatusOK, map[string]any{"senders": record.Senders, "limit": maxTrustedSenders})
}
