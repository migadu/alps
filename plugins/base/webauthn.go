package alpsbase

import (
	"bytes"
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/go-webauthn/webauthn/protocol"
	"github.com/go-webauthn/webauthn/webauthn"
	"github.com/migadu/alps"
	"github.com/migadu/alps/provider"
)

// CredentialDisplay is used to display credentials in the UI
type CredentialDisplay struct {
	ID      string
	Name    string
	AddedAt string
}

// WebAuthnSettingsData extends BaseRenderData with WebAuthn-specific fields
type WebAuthnSettingsData struct {
	Enabled             bool                `json:"enabled"`
	CredentialCount     int                 `json:"credentialCount"`
	Credentials         []CredentialDisplay `json:"credentials"`
	IsSecuritySettings  bool                `json:"isSecuritySettings"`
	TrustLinkedAccounts bool                `json:"trustLinkedAccounts"`
	// How many recovery codes are left to sign in with.
	RecoveryCodesLeft      int  `json:"recoveryCodesLeft"`
	RecoveryCodesAvailable bool `json:"recoveryCodesAvailable"`
	// The account's authenticator app: whether it has one, since when, and
	// whether this installation takes one at all (see totpAvailable).
	// An app whose secret this server cannot read, after a change of
	// login_key, is unreadable: it takes no code until it is added again.
	TOTPEnabled    bool   `json:"totpEnabled"`
	TOTPAddedAt    string `json:"totpAddedAt,omitempty"`
	TOTPAvailable  bool   `json:"totpAvailable"`
	TOTPUnreadable bool   `json:"totpUnreadable"`
}

// handleSetupPage shows the WebAuthn enrollment page
func handleSetupPage(ctx *alps.Context) error {
	if ctx.Session == nil {
		return alps.NewHTTPError(http.StatusUnauthorized, "not logged in")
	}

	creds, err := loadCredentials(ctx.Session)
	if err != nil {
		return keySettingsUnavailable(ctx, fmt.Errorf("failed to load credentials: %w", err))
	}

	displayCreds := make([]CredentialDisplay, len(creds.Credentials))
	for i, info := range creds.Credentials {
		displayCreds[i] = CredentialDisplay{
			ID:      base64.URLEncoding.EncodeToString(info.Credential.ID),
			Name:    info.Name,
			AddedAt: info.AddedAt,
		}
	}

	data := WebAuthnSettingsData{
		Enabled:                creds.Enabled,
		CredentialCount:        len(creds.Credentials),
		Credentials:            displayCreds,
		IsSecuritySettings:     true,
		TrustLinkedAccounts:    creds.TrustLinkedAccounts,
		RecoveryCodesLeft:      len(creds.RecoveryCodes),
		RecoveryCodesAvailable: recoveryCodesAvailable(ctx),
		TOTPEnabled:            creds.hasTOTP(),
		TOTPAvailable:          totpAvailable(ctx),
	}
	if creds.hasTOTP() {
		data.TOTPAddedAt = creds.TOTP.AddedAt
		_, err := openTOTPSecret(ctx.Session, creds.TOTP.SecretEnc)
		data.TOTPUnreadable = err != nil
	}

	return ctx.JSON(http.StatusOK, data)
}

// lacksSecondFactor reports whether this session may not change the
// account's second factors, its keys and its authenticator app: once the
// account has one, only a session that has given it may add or remove any.
// Without this, a session opened before the first was enrolled, or one that
// never gave it, could remove them or plant one of its own. A first factor
// needs no second factor, for there is none yet.
func lacksSecondFactor(ctx *alps.Context, creds *UserCredentials) bool {
	return creds.factors() > 0 && !ctx.Session.IsAuthenticated2FA()
}

// respondTwoFactorRequired refuses a change that takes the second factor, with
// a stable code for the page. Not a 401, which the page takes as the session
// having ended.
func respondTwoFactorRequired(ctx *alps.Context) error {
	return ctx.JSON(http.StatusForbidden, map[string]string{"error": "two_factor_required"})
}

// handleSetupBegin initiates WebAuthn registration
func handleSetupBegin(ctx *alps.Context) error {
	if ctx.Session == nil {
		return alps.NewHTTPError(http.StatusUnauthorized, "not logged in")
	}

	creds, err := loadCredentials(ctx.Session)
	if err != nil {
		return keySettingsUnavailable(ctx, fmt.Errorf("failed to load credentials: %w", err))
	}
	if lacksSecondFactor(ctx, creds) {
		return respondTwoFactorRequired(ctx)
	}

	// Generate user ID if this is first registration
	if len(creds.UserID) == 0 {
		creds.UserID = make([]byte, 32)
		if _, err := rand.Read(creds.UserID); err != nil {
			return fmt.Errorf("failed to generate user ID: %v", err)
		}
	}

	user := &webauthnUser{
		username:    ctx.Session.Username(),
		credentials: creds,
	}

	// Build exclusion list from existing credentials
	var exclusions []protocol.CredentialDescriptor
	for _, credInfo := range creds.Credentials {
		exclusions = append(exclusions, protocol.CredentialDescriptor{
			Type:         protocol.PublicKeyCredentialType,
			CredentialID: credInfo.Credential.ID,
			Transport:    credInfo.Credential.Transport,
		})
	}

	// Begin registration with explicit exclusions
	rpID, origin, err := ctx.WebAuthnParty()
	if err != nil {
		return err
	}
	options, session, err := ctx.Server.WebAuthn.BeginRegistration(user, webauthn.WithExclusions(exclusions),
		webauthn.WithRegistrationRelyingPartyID(rpID), webauthn.WithRegistrationOrigin(origin))
	if err != nil {
		return fmt.Errorf("failed to begin registration: %v", err)
	}

	// Store session data
	sessionDataBytes, err := json.Marshal(session)
	if err != nil {
		return fmt.Errorf("failed to marshal session: %v", err)
	}

	if err := saveSessionData(ctx.Session, &sessionData{
		Challenge: string(sessionDataBytes),
		UserID:    creds.UserID,
	}); err != nil {
		return fmt.Errorf("failed to save session: %v", err)
	}

	ctx.Response.Header().Set("Content-Type", "application/json")
	return json.NewEncoder(ctx.Response).Encode(options)
}

// handleSetupFinish completes WebAuthn registration
func handleSetupFinish(ctx *alps.Context) error {
	if ctx.Session == nil {
		return alps.NewHTTPError(http.StatusUnauthorized, "not logged in")
	}

	return ctx.Session.WithWebAuthnRecord(func(record *alps.WebAuthnRecord) error {

		// Checked again, not only at the beginning: a key may have been enrolled
		// elsewhere since this session began its own.
		creds, err := readCredentials(record.Read)
		if err != nil {
			return keySettingsUnavailable(ctx, fmt.Errorf("failed to load credentials: %w", err))
		}
		if lacksSecondFactor(ctx, creds) {
			return respondTwoFactorRequired(ctx)
		}

		// Parse request body first to get the name and transports before FinishRegistration consumes it
		var requestData struct {
			ID         string   `json:"id"`
			RawID      string   `json:"rawId"`
			Type       string   `json:"type"`
			Transports []string `json:"transports"`
			Response   struct {
				AttestationObject string `json:"attestationObject"`
				ClientDataJSON    string `json:"clientDataJSON"`
			} `json:"response"`
			Name string `json:"name"`
		}
		if err := json.NewDecoder(ctx.Request.Body).Decode(&requestData); err != nil {
			return fmt.Errorf("failed to decode request: %v", err)
		}

		// Reconstruct the request body WITHOUT the name field for FinishRegistration
		// Keep transports as it's part of the WebAuthn spec
		credentialData := map[string]interface{}{
			"id":         requestData.ID,
			"rawId":      requestData.RawID,
			"type":       requestData.Type,
			"transports": requestData.Transports,
			"response": map[string]interface{}{
				"attestationObject": requestData.Response.AttestationObject,
				"clientDataJSON":    requestData.Response.ClientDataJSON,
			},
		}
		requestBody, err := json.Marshal(credentialData)
		if err != nil {
			return fmt.Errorf("failed to marshal request: %v", err)
		}
		ctx.Request.Body = io.NopCloser(bytes.NewReader(requestBody))

		// Load session data
		sessionDataStored, err := loadSessionData(ctx.Session)
		if err != nil {
			return fmt.Errorf("failed to load session: %v", err)
		}

		var session webauthn.SessionData
		if err := json.Unmarshal([]byte(sessionDataStored.Challenge), &session); err != nil {
			return fmt.Errorf("failed to unmarshal session: %v", err)
		}
		if !ctx.MatchesWebAuthnOrigin(session.Origin) {
			return alps.NewHTTPError(http.StatusForbidden, "WebAuthn origin mismatch")
		}

		creds.UserID = sessionDataStored.UserID

		user := &webauthnUser{
			username:    ctx.Session.Username(),
			credentials: creds,
		}

		credential, err := ctx.Server.WebAuthn.FinishRegistration(user, session, ctx.Request)
		if err != nil {
			return fmt.Errorf("failed to finish registration: %v", err)
		}

		// Manually set transports from the browser response
		// FinishRegistration doesn't preserve them, so we need to set them ourselves
		if len(requestData.Transports) > 0 {
			credential.Transport = make([]protocol.AuthenticatorTransport, len(requestData.Transports))
			for i, t := range requestData.Transports {
				credential.Transport[i] = protocol.AuthenticatorTransport(t)
			}
		}

		// Use the name from the request
		credName := requestData.Name
		if credName == "" {
			credName = fmt.Sprintf("Security Key %d", len(creds.Credentials)+1)
		}

		// The first factor turns the second factor on, and comes with the
		// recovery codes that stand in for it when it is not at hand (see
		// webauthn_recovery.go). They are in this answer alone. A key added to
		// an account with an authenticator app comes with none.
		var codes []string
		if creds.factors() == 0 && recoveryCodesAvailable(ctx) {
			var hashes []string
			if codes, hashes, err = newRecoveryCodes(); err != nil {
				return err
			}
			creds.RecoveryCodes = hashes
		}

		// Add new credential with metadata
		creds.Credentials = append(creds.Credentials, CredentialInfo{
			Credential: *credential,
			Name:       credName,
			AddedAt:    time.Now().Format(time.RFC3339),
		})
		creds.Enabled = true

		if err := saveCredentials(record.Write, creds); err != nil {
			return keySettingsUnavailable(ctx, fmt.Errorf("failed to save credentials: %w", err))
		}
		logKeyChange(ctx, "security key added", creds.Credentials[len(creds.Credentials)-1], len(creds.Credentials))
		if codes != nil {
			logRecoveryCodesCreated(ctx)
		}

		if err := clearSessionData(ctx.Session); err != nil {
			return fmt.Errorf("failed to clear session: %v", err)
		}

		// Elevate the session to 2FA authenticated since the user proved physical presence
		ctx.Session.SetAuthenticated2FA(true)

		// Every other session of the account was opened without this key, or
		// before the account had one, and is asked for it before it goes on.
		ctx.Server.Sessions.RequireSecondFactor(ctx.Session.Username())

		vouchInLoginToken(ctx)

		answer := map[string]interface{}{"success": true}
		if codes != nil {
			answer["recovery_codes"] = codes
		}
		ctx.Response.Header().Set("Content-Type", "application/json")
		return json.NewEncoder(ctx.Response).Encode(answer)
	})
}

// vouchInLoginToken has the browser's login token say that the second factor
// was given, after this session enrolled one, so that a session restored from
// the token is not asked for it again.
//
// Only a token that is this session's own is marked: for its account, and
// with its password. The token is a cookie of its own beside the session's,
// and a token for another account says nothing about that account's second
// factor, whatever this session has just shown about its own.
func vouchInLoginToken(ctx *alps.Context) {
	tokenUser, tokenPass, _, persistent := ctx.GetLoginToken()
	if tokenUser == "" || tokenPass == "" {
		return
	}
	if !strings.EqualFold(tokenUser, ctx.Session.Username()) || !ctx.Session.CheckPassword(tokenPass) {
		return
	}
	ctx.SetLoginToken(tokenUser, tokenPass, true, persistent)
}

// deleteCredentialRequest is the body of a security key removal.
type deleteCredentialRequest struct {
	CurrentPassword string `json:"current_password"`
}

// confirmCurrentPassword checks that whoever asks for a change to the
// account's second factor knows its password, and writes the refusal when they
// do not. It reports whether the request may go on.
//
// The session alone is not enough: a browser left signed in, or a session
// taken over, would otherwise strip the very factor meant to stand in its way.
// The password is checked against the one the session signed in with, as the
// password plugin does before a change, so it never leaves this process and
// the check cannot fail for want of a server. Each attempt counts against the
// login rate limits for the account and the address it comes from: guessing
// the password here is no different from guessing it at the login form, and
// gets no budget of its own.
//
// The refusals carry stable codes the page translates: password_required (400),
// wrong_password (403) and rate_limited (429). Never a 401, which the page
// takes as the session having ended.
func confirmCurrentPassword(ctx *alps.Context, password string) (bool, error) {
	if password == "" {
		return false, ctx.JSON(http.StatusBadRequest, map[string]string{"error": "password_required"})
	}

	username := ctx.Session.Username()
	if allowed, _, retryAfter := ctx.Server.RateLimiter.CheckLoginAllowed(ctx.Request, username); !allowed {
		ctx.Server.Logger().Printf("WebAuthn: password confirmation rate limited for %s", username)
		seconds := ctx.RetryAfter(retryAfter)
		return false, ctx.JSON(http.StatusTooManyRequests, map[string]interface{}{
			"error":       "rate_limited",
			"retry_after": seconds,
		})
	}

	ok := ctx.Session.CheckPassword(password)
	ctx.Server.RateLimiter.RecordLoginAttempt(ctx.Request, username, ok)
	if !ok {
		ctx.Server.Logger().Printf("WebAuthn: password confirmation refused for %s", username)
		return false, ctx.JSON(http.StatusForbidden, map[string]string{"error": "wrong_password"})
	}
	return true, nil
}

// handleDeleteCredential removes one of the account's security keys. It takes
// a session that has given the second factor, and then the account's password
// (see confirmCurrentPassword). Removing the last one turns the second factor
// off, unless the account has an authenticator app.
func handleDeleteCredential(ctx *alps.Context) error {
	if ctx.Session == nil {
		return alps.NewHTTPError(http.StatusUnauthorized, "not logged in")
	}

	return ctx.Session.WithWebAuthnRecord(func(record *alps.WebAuthnRecord) error {

		credID := ctx.Param("id")
		if credID == "" {
			return alps.NewHTTPError(http.StatusBadRequest, "missing credential ID")
		}

		// Decode the credential ID from base64 URL encoding
		credIDBytes, err := base64.URLEncoding.DecodeString(credID)
		if err != nil {
			return alps.NewHTTPError(http.StatusBadRequest, "invalid credential ID")
		}

		// No body at all is a request without a password, the way a page from
		// before the password was asked for sends it, and is answered as one.
		var req deleteCredentialRequest
		if err := ctx.BindJSON(&req); err != nil && !errors.Is(err, io.EOF) {
			return ctx.RespondBindError(err)
		}
		// The keys cannot be read or written: an outage, answered as one with a
		// code of its own, so the page does not mistake it for a wrong password.
		creds, err := readCredentials(record.Read)
		if err != nil {
			ctx.Server.Logger().Errorf("WebAuthn delete: failed to load credentials for user %s: %v", ctx.Session.Username(), err)
			return ctx.JSON(http.StatusServiceUnavailable, map[string]string{"error": "keys_unavailable"})
		}
		// Checked before the password, so that a session without the second
		// factor cannot use this to find out whether a password is right.
		if lacksSecondFactor(ctx, creds) {
			return respondTwoFactorRequired(ctx)
		}
		if ok, err := confirmCurrentPassword(ctx, req.CurrentPassword); !ok {
			return err
		}

		// Find and remove the credential. The capacity is not one less than the
		// count: for an account with no keys that was -1, and a panic.
		found := false
		var removed CredentialInfo
		newCreds := make([]CredentialInfo, 0, len(creds.Credentials))
		for _, info := range creds.Credentials {
			if string(info.Credential.ID) != string(credIDBytes) {
				newCreds = append(newCreds, info)
			} else {
				found = true
				removed = info
			}
		}

		if !found {
			return alps.NewHTTPError(http.StatusNotFound, "credential not found")
		}

		creds.Credentials = newCreds

		creds.noFactorLeft()

		if err := saveCredentials(record.Write, creds); err != nil {
			ctx.Server.Logger().Errorf("WebAuthn delete: failed to save credentials for user %s: %v", ctx.Session.Username(), err)
			return ctx.JSON(http.StatusServiceUnavailable, map[string]string{"error": "keys_unavailable"})
		}
		logKeyChange(ctx, "security key removed", removed, len(newCreds))

		return ctx.JSON(http.StatusOK, map[string]interface{}{"success": true})
	})
}

// logKeyChange logs a key added to the account or removed from it, as a
// sign-in is logged: who, from where, in which session and browser. With the
// key's name and transports, and the number of keys the account has after the
// change, so that the log says when the second factor was turned on or off,
// and from where. The account's record keeps only when a key was added.
func logKeyChange(ctx *alps.Context, msg string, key CredentialInfo, keys int) {
	transports := make([]string, len(key.Credential.Transport))
	for i, t := range key.Credential.Transport {
		transports[i] = string(t)
	}
	ctx.Server.Logger().Slog().Info(msg,
		"user", ctx.Session.Username(),
		"ip", ctx.ClientIP(),
		"session", ctx.Session.ID(),
		"key", key.Name,
		"transports", transports,
		"keys", keys,
		"agent", ctx.Request.UserAgent())
}

// waysBesideAKey is what a pending sign-in can be answered with in a key's
// place: a recovery code, and the authenticator app's code when the account
// has an app whose secret can be read here.
func waysBesideAKey(ctx *alps.Context, session *alps.Session, creds *UserCredentials) verifyOptions {
	ways := verifyOptions{
		RecoveryCodesAvailable: recoveryCodesAvailable(ctx, session),
		TOTPAvailable:          creds.hasTOTP() && totpAvailable(ctx, session),
	}
	if ways.TOTPAvailable {
		_, err := openTOTPSecret(session, creds.TOTP.SecretEnc)
		ways.TOTPAvailable = err == nil
	}
	return ways
}

// secondFactorAwaited answers a password that was accepted for an account
// with a second factor: "requires_2fa", and, when no key will be asked for
// and the authenticator app's code is the way in, "second_factor": "totp".
// The page that took the password then shows the code's page at once, not
// the key's page first. It is a hint: /webauthn/verify/begin decides, and a
// record that cannot be read here leaves the hint out.
func secondFactorAwaited(ctx *alps.Context, pending *alps.Session) map[string]interface{} {
	answer := map[string]interface{}{"requires_2fa": true}
	creds, err := loadCredentials(pending)
	if err != nil || !waysBesideAKey(ctx, pending, creds).TOTPAvailable {
		return answer
	}
	if len(creds.Credentials) > 0 {
		if _, _, err := ctx.WebAuthnParty(); err == nil {
			return answer
		}
	}
	answer["second_factor"] = "totp"
	return answer
}

// handleVerifyBegin initiates WebAuthn authentication during login
func handleVerifyBegin(ctx *alps.Context) error {
	// Get pending 2FA session cookie
	pendingCookie, err := ctx.Cookie("alps_2fa_pending")
	if err != nil || pendingCookie == nil {
		return alps.NewHTTPError(http.StatusUnauthorized, "no pending 2FA session")
	}

	// Get the temporary session using the token
	session, err := ctx.Server.Sessions.Get(pendingCookie.Value)
	if err != nil {
		return alps.NewHTTPError(http.StatusUnauthorized, "invalid 2FA session")
	}

	// Load user credentials from IMAP METADATA. Failing to is an outage, not
	// a refusal: the page says so and stays on the key, and the pending sign-in
	// is kept for the next try.
	creds, err := loadCredentials(session)
	if err != nil {
		ctx.Server.Logger().Errorf("WebAuthn begin: failed to load credentials for user %s: %v", session.Username(), err)
		return alps.NewHTTPError(http.StatusServiceUnavailable, "security keys unavailable")
	}

	if !creds.Enabled || creds.factors() == 0 {
		return alps.NewHTTPError(http.StatusBadRequest, "2FA not enabled")
	}

	// What stands in for a key, or beside one. An account with an
	// authenticator app and no key is answered with these alone, and so is
	// one whose keys cannot be asked for on this site while its app can.
	others := waysBesideAKey(ctx, session, creds)
	if len(creds.Credentials) == 0 {
		return ctx.JSON(http.StatusOK, others)
	}

	user := &webauthnUser{
		username:    session.Username(),
		credentials: creds,
	}

	rpID, origin, err := ctx.WebAuthnParty()
	if err != nil {
		if others.TOTPAvailable {
			return ctx.JSON(http.StatusOK, others)
		}
		return err
	}
	options, webauthnSession, err := ctx.Server.WebAuthn.BeginLogin(user,
		webauthn.WithLoginRelyingPartyID(rpID), webauthn.WithLoginOrigin(origin),
		webauthn.WithUserVerification(protocol.VerificationDiscouraged))
	if err != nil {
		return fmt.Errorf("failed to begin login: %v", err)
	}

	// Store session data in IMAP METADATA
	sessionDataBytes, err := json.Marshal(webauthnSession)
	if err != nil {
		return fmt.Errorf("failed to marshal session: %v", err)
	}

	if err := saveSessionData(session, &sessionData{
		Challenge: string(sessionDataBytes),
	}); err != nil {
		return fmt.Errorf("failed to save session: %v", err)
	}

	ctx.Response.Header().Set("Content-Type", "application/json")
	return json.NewEncoder(ctx.Response).Encode(struct {
		*protocol.CredentialAssertion
		verifyOptions
	}{options, others})
}

// verifyOptions is what the answer that begins the second factor says beside
// the key's challenge: what else the sign-in can be answered with.
type verifyOptions struct {
	RecoveryCodesAvailable bool `json:"recoveryCodesAvailable"`
	TOTPAvailable          bool `json:"totpAvailable"`
}

// keptSignedInData is the session data that holds, while a sign-in or an
// account switch waits for the key, whether the session it opens outlives the
// browser: the "Keep me signed in" box, or the login token's copy of it on a
// switch. It is kept with the pending session, which only the browser holding
// the pending cookie reaches, so the session issued once the key is given
// follows the box of the sign-in that asked for the key, and no other.
const keptSignedInData = "2fa_kept_signed_in"

// handleVerifyFinish completes WebAuthn authentication during login
func handleVerifyFinish(ctx *alps.Context) error {
	// Get pending 2FA session cookie
	pendingCookie, err := ctx.Cookie("alps_2fa_pending")
	if err != nil || pendingCookie == nil {
		return alps.NewHTTPError(http.StatusUnauthorized, "no pending 2FA session")
	}

	// Get the temporary session
	session, err := ctx.Server.Sessions.Get(pendingCookie.Value)
	if err != nil {
		return alps.NewHTTPError(http.StatusUnauthorized, "invalid 2FA session")
	}

	return session.WithWebAuthnRecord(func(record *alps.WebAuthnRecord) error {
		// The challenge handed out by begin. Without one there is no ceremony to
		// finish, which the page answers by running a new one.
		sessionDataStored, err := loadSessionData(session)
		if err != nil {
			return alps.NewHTTPError(http.StatusBadRequest, "no verification in progress")
		}

		var sessionData webauthn.SessionData
		if err := json.Unmarshal([]byte(sessionDataStored.Challenge), &sessionData); err != nil {
			return fmt.Errorf("failed to unmarshal session: %v", err)
		}
		if !ctx.MatchesWebAuthnOrigin(sessionData.Origin) {
			return alps.NewHTTPError(http.StatusForbidden, "WebAuthn origin mismatch")
		}

		// Load credentials. Failing to is an outage, and must not read as a key
		// that was refused: both were a 500, and the page told someone whose key
		// works that its verification had failed.
		creds, err := readCredentials(record.Read)
		if err != nil {
			ctx.Server.Logger().Errorf("WebAuthn verify: failed to load credentials for user %s: %v", session.Username(), err)
			return alps.NewHTTPError(http.StatusServiceUnavailable, "security keys unavailable")
		}

		user := &webauthnUser{
			username:    session.Username(),
			credentials: creds,
		}

		// Verify WebAuthn assertion. A 400 rather than a 401, which says the
		// pending sign-in itself is gone.
		credential, err := ctx.Server.WebAuthn.FinishLogin(user, sessionData, ctx.Request)
		if err != nil {
			ctx.Server.Logger().Slog().Warn("sign-in failed",
				"user", session.Username(),
				"ip", ctx.ClientIP(),
				"reason", "second factor refused",
				"session", session.ID(),
				"error", err.Error())
			return alps.NewHTTPError(http.StatusBadRequest, "verification failed")
		}
		recordKeyUse(ctx, session, record, creds, credential)

		return completeSecondFactor(ctx, session, map[string]interface{}{}, "factor", "security key")
	})
}

// completeSecondFactor lets in a sign-in, or an account switch, that waited
// for the second factor and has now given it, with the key, an authenticator
// app's code or a recovery code: the session is marked as having given it and issued to the browser,
// and the pending one's cookie and data are cleared. The answer gains success
// and the username; logged is added to the sign-in's log line.
func completeSecondFactor(ctx *alps.Context, session *alps.Session, answer map[string]interface{}, logged ...any) error {
	// Success! Mark session as authenticated with 2FA
	session.SetAuthenticated2FA(true)

	// Clear session data and 2FA cookies
	if err := clearSessionData(session); err != nil {
		return fmt.Errorf("failed to clear session: %v", err)
	}

	// Clear pending 2FA cookie
	ctx.SetCookie(&http.Cookie{
		Name:     "alps_2fa_pending",
		Value:    "",
		Path:     "/",
		HttpOnly: true,
		SameSite: http.SameSiteStrictMode,
		Secure:   ctx.IsEffectiveHTTPS(),
		MaxAge:   -1,
	})

	// "Keep me signed in", as the sign-in or switch that is waiting for the
	// key left it (see keptSignedInData). Without it, the session is not kept.
	kept, _ := session.GetData(keptSignedInData)
	persistent, _ := kept.(bool)
	session.ClearData(keptSignedInData)

	// Update session cookie to reflect the 2FA authenticated state
	// This is necessary to ensure the session persists correctly
	ctx.SetSessionWithExpiry(session, persistent)

	attrs := []any{
		"user", session.Username(),
		"ip", ctx.ClientIP(),
		"session", session.ID(),
		"2fa", true,
		"remember", persistent,
		"agent", ctx.Request.UserAgent(),
	}
	ctx.Server.Logger().Slog().Info("sign-in", append(attrs, logged...)...)

	// Set login token for session restoration after server restart
	// Retrieve credentials that were stored during initial login from session memory
	if credData, ok := session.GetData("2fa_login_credentials"); ok {
		if credentials, ok := credData.(map[string]string); ok {
			username := credentials["username"]
			password := credentials["password"]
			if username != "" && password != "" {
				ctx.SetLoginToken(username, password, true, persistent)
				ctx.Server.Logger().Debugf("WebAuthn verify: updated login token for user %s", username)
			} else {
				ctx.Server.Logger().Warnf("WebAuthn verify: stored credentials empty for session")
			}
		} else {
			ctx.Server.Logger().Warnf("WebAuthn verify: stored credentials have wrong type")
		}
		// Clear stored credentials from session memory
		session.SetData("2fa_login_credentials", nil)
	} else {
		ctx.Server.Logger().Warnf("WebAuthn verify: no stored credentials found in session")
	}

	answer["success"] = true
	answer["username"] = session.Username()
	ctx.Response.Header().Set("Content-Type", "application/json")
	return json.NewEncoder(ctx.Response).Encode(answer)
}

// recordKeyUse keeps what a sign-in learnt about the key it was given: the
// count of signatures the key reports, which FinishLogin has checked against
// the stored one, and its flags. A key's count only goes up, so a count that
// does not means that another authenticator may hold a copy of the key.
// FinishLogin marks the credential so, for this sign-in alone (see
// WebAuthnCredentials): each such sign-in is logged, and the mark is kept
// with the key. The sign-in goes ahead regardless: a key's own counter can be
// at fault.
//
// The record is saved only when the sign-in changed it: a key that always
// reports a count of 0, as many passkeys do, changes nothing. Failing to save
// is logged and is no reason to refuse a key that verified.
func recordKeyUse(ctx *alps.Context, session *alps.Session, record *alps.WebAuthnRecord, creds *UserCredentials, credential *webauthn.Credential) {
	for i := range creds.Credentials {
		stored := &creds.Credentials[i]
		if !bytes.Equal(stored.Credential.ID, credential.ID) {
			continue
		}
		if credential.Authenticator.CloneWarning {
			ctx.Server.Logger().Slog().Warn("security key may have been copied",
				"user", session.Username(),
				"ip", ctx.ClientIP(),
				"session", session.ID(),
				"key", stored.Name)
		}
		was := stored.Credential
		credential.Authenticator.CloneWarning = credential.Authenticator.CloneWarning || was.Authenticator.CloneWarning
		if credential.Authenticator.SignCount == was.Authenticator.SignCount &&
			credential.Authenticator.CloneWarning == was.Authenticator.CloneWarning &&
			sameFlags(credential.Flags, was.Flags) {
			return
		}
		stored.Credential = *credential
		if err := saveCredentials(record.Write, creds); err != nil {
			ctx.Server.Logger().Errorf("WebAuthn verify: failed to save the key's signature count for user %s: %v", session.Username(), err)
		}
		return
	}
}

// sameFlags is whether two sets of a key's flags say the same. Their raw byte
// is left out, as the stored record does not keep it.
func sameFlags(a, b webauthn.CredentialFlags) bool {
	return a.UserPresent == b.UserPresent &&
		a.UserVerified == b.UserVerified &&
		a.BackupEligible == b.BackupEligible &&
		a.BackupState == b.BackupState
}

// trustRequest is the body of a change to trust in linked accounts.
type trustRequest struct {
	Trust           bool   `json:"trust"`
	CurrentPassword string `json:"current_password"`
}

// handleLinkedAccountsTrust turns trust in linked accounts on or off.
//
// Trust lets a linked account that gave its own second factor switch to this
// one without giving this one's, so turning it on is as strong a change as
// removing a key, and asks as much: the account must have a second factor,
// the session must have given it, and the account's password must be given again (see
// confirmCurrentPassword). Any session of the account could turn it on before,
// with no key and no password. Turning it off waives nothing, so the session
// is enough.
//
// The refusals carry stable codes for the page, besides the password's:
// no_security_key (409) and two_factor_required (403).
func handleLinkedAccountsTrust(ctx *alps.Context) error {
	if ctx.Session == nil {
		return alps.NewHTTPError(http.StatusUnauthorized, "not logged in")
	}

	return ctx.Session.WithWebAuthnRecord(func(record *alps.WebAuthnRecord) error {

		var req trustRequest
		if err := ctx.BindJSON(&req); err != nil {
			return ctx.RespondBindError(err)
		}

		creds, err := readCredentials(record.Read)
		if err != nil {
			return keySettingsUnavailable(ctx, fmt.Errorf("failed to load credentials: %w", err))
		}

		if req.Trust {
			if creds.factors() == 0 {
				return ctx.JSON(http.StatusConflict, map[string]string{"error": "no_security_key"})
			}
			// Checked before the password, so that a session without the second
			// factor cannot use this to find out whether a password is right.
			if !ctx.Session.IsAuthenticated2FA() {
				return respondTwoFactorRequired(ctx)
			}
			if ok, err := confirmCurrentPassword(ctx, req.CurrentPassword); !ok {
				return err
			}
		}

		creds.setTrust(req.Trust)
		if err := saveCredentials(record.Write, creds); err != nil {
			return keySettingsUnavailable(ctx, fmt.Errorf("failed to save credentials: %w", err))
		}

		return ctx.JSON(http.StatusOK, map[string]interface{}{"ok": true})
	})
}

// keySettingsUnavailable keeps transient record failures distinct from a
// rejected ceremony and logs the wrapped cause without exposing it to the page.
func keySettingsUnavailable(ctx *alps.Context, err error) error {
	var authErr provider.AuthError
	if errors.As(err, &authErr) {
		return err
	}
	ctx.Server.Logger().Errorf("WebAuthn settings for %s: %v", ctx.Session.Username(), err)
	return ctx.JSON(http.StatusServiceUnavailable, map[string]string{"error": "keys_unavailable"})
}
