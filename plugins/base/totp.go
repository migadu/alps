package alpsbase

import (
	"errors"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/migadu/alps"
)

// An authenticator app is a second factor beside the security keys: the app
// and the account share a secret, and the app's code of the moment (see
// totp_code.go) answers a sign-in that waits for the second factor, as a key
// does. An account has at most one, beside any number of keys, and either
// answers the sign-in.
//
// The secret is kept in the account's WebAuthn record, as it is: a code can
// only be checked against the secret itself. Whoever can read the account's
// record can make its codes, which is said in docs/WEBAUTHN.md.
//
// A code can be guessed, as a key's signature cannot, so each try counts
// against the login limits, as a recovery code does. And it can be overheard,
// so each is taken once: the record keeps the step of the last code taken,
// and takes none from that step or before it.

// totpNow is the clock the codes are read against. A test moves it.
var totpNow = time.Now

// totpSetupData is the session data that holds a secret between the answer
// that shows it and the code that proves the app has it. Nothing is written
// to the account's record until then.
const totpSetupData = "totp_setup"

// A secret shown and never proven is forgotten after this long.
const totpSetupLifetime = 15 * time.Minute

type totpSetup struct {
	secret string
	begun  time.Time
}

// totpAvailable reports whether this installation takes an authenticator app.
// A code is taken once, which the record must say on every node at once: that
// takes what spending a recovery code takes, so the two are available
// together (see recoveryCodesAvailable).
func totpAvailable(ctx *alps.Context, pending ...*alps.Session) bool {
	return recoveryCodesAvailable(ctx, pending...)
}

func totpUnavailable(ctx *alps.Context) error {
	return ctx.JSON(http.StatusServiceUnavailable, map[string]string{"error": "totp_unavailable"})
}

// totpIssuer is the name the app shows the account under: the one the
// security keys show, [webauthn] display_name.
func totpIssuer(ctx *alps.Context) string {
	if wa := ctx.Server.WebAuthn; wa != nil && wa.Config != nil && wa.Config.RPDisplayName != "" {
		return wa.Config.RPDisplayName
	}
	return "Alps Webmail"
}

// handleTOTPBegin makes the secret for a new authenticator app, and answers
// with it, and with the address a QR code carries it in. The account's record
// is not written: handleTOTPFinish does that, once the app has given a code.
//
// The refusals carry stable codes for the page: two_factor_required (403),
// totp_exists (409), totp_unavailable (503) and keys_unavailable (503).
func handleTOTPBegin(ctx *alps.Context) error {
	if ctx.Session == nil {
		return alps.NewHTTPError(http.StatusUnauthorized, "not logged in")
	}

	creds, err := loadCredentials(ctx.Session)
	if err != nil {
		return keySettingsUnavailable(ctx, err)
	}
	if lacksSecondFactor(ctx, creds) {
		return respondTwoFactorRequired(ctx)
	}
	if !totpAvailable(ctx) {
		return totpUnavailable(ctx)
	}
	if creds.hasTOTP() {
		return ctx.JSON(http.StatusConflict, map[string]string{"error": "totp_exists"})
	}

	secret, err := newTOTPSecret()
	if err != nil {
		return err
	}
	ctx.Session.SetData(totpSetupData, &totpSetup{secret: secret, begun: totpNow()})

	return ctx.JSON(http.StatusOK, map[string]interface{}{
		"secret": secret,
		"uri":    totpURI(totpIssuer(ctx), ctx.Session.Username(), secret),
		"digits": totpDigits,
		"period": totpPeriod,
	})
}

// totpCodeRequest is the body of a code given, to finish adding the app or to
// sign in.
type totpCodeRequest struct {
	Code string `json:"code"`
}

// handleTOTPFinish adds the authenticator app whose secret handleTOTPBegin
// made, once the app's code shows that it has the secret. That code is taken
// as any other: it does not sign in afterwards.
//
// As a first key does, an app added to an account without a second factor
// turns the second factor on, comes with the recovery codes, and asks the
// account's other sessions for it.
//
// The refusals, besides those of handleTOTPBegin: code_required (400),
// no_setup (400, when no secret is waiting, or it waited too long) and
// wrong_code (400).
func handleTOTPFinish(ctx *alps.Context) error {
	if ctx.Session == nil {
		return alps.NewHTTPError(http.StatusUnauthorized, "not logged in")
	}

	var req totpCodeRequest
	if err := ctx.BindJSON(&req); err != nil {
		return ctx.RespondBindError(err)
	}
	if strings.TrimSpace(req.Code) == "" {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "code_required"})
	}

	return ctx.Session.WithWebAuthnRecord(func(record *alps.WebAuthnRecord) error {
		// Checked again, not only at the beginning: a factor may have been
		// enrolled elsewhere since this session began its own.
		creds, err := readCredentials(record.Read)
		if err != nil {
			return keySettingsUnavailable(ctx, err)
		}
		if lacksSecondFactor(ctx, creds) {
			return respondTwoFactorRequired(ctx)
		}
		if !totpAvailable(ctx) {
			return totpUnavailable(ctx)
		}
		if creds.hasTOTP() {
			return ctx.JSON(http.StatusConflict, map[string]string{"error": "totp_exists"})
		}

		now := totpNow()
		stored, _ := ctx.Session.GetData(totpSetupData)
		setup, _ := stored.(*totpSetup)
		if setup == nil || now.Sub(setup.begun) > totpSetupLifetime {
			ctx.Session.ClearData(totpSetupData)
			return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "no_setup"})
		}
		step, ok := matchTOTP(setup.secret, req.Code, now)
		if !ok {
			return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "wrong_code"})
		}

		var codes []string
		if creds.factors() == 0 && recoveryCodesAvailable(ctx) {
			var hashes []string
			if codes, hashes, err = newRecoveryCodes(); err != nil {
				return err
			}
			creds.RecoveryCodes = hashes
		}
		creds.TOTP = &TOTPInfo{
			Secret:   setup.secret,
			AddedAt:  now.Format(time.RFC3339),
			LastStep: step,
		}
		creds.Enabled = true

		if err := saveCredentials(record.Write, creds); err != nil {
			return keySettingsUnavailable(ctx, err)
		}
		ctx.Session.ClearData(totpSetupData)
		logTOTPChange(ctx, "authenticator app added", len(creds.Credentials))
		if codes != nil {
			logRecoveryCodesCreated(ctx)
		}

		// As after a key is added: this session has shown that it holds the
		// factor, every other session of the account is asked for it, and the
		// login token says that it was given.
		ctx.Session.SetAuthenticated2FA(true)
		ctx.Server.Sessions.RequireSecondFactor(ctx.Session.Username())
		tokenUser, tokenPass, _, isPersistent := ctx.GetLoginToken()
		if tokenUser != "" && tokenPass != "" {
			ctx.SetLoginToken(tokenUser, tokenPass, true, isPersistent)
		}

		answer := map[string]interface{}{"success": true}
		if codes != nil {
			answer["recovery_codes"] = codes
		}
		return ctx.JSON(http.StatusOK, answer)
	})
}

// totpDeleteRequest is the body of an authenticator app's removal.
type totpDeleteRequest struct {
	CurrentPassword string `json:"current_password"`
}

// handleTOTPDelete removes the account's authenticator app. It takes what
// removing a key takes: a session that has given the second factor, and then
// the account's password (see confirmCurrentPassword). Without a key left
// either, the second factor is off, and the record is removed.
//
// The refusals carry the codes a key's removal does, and no_totp (404) for an
// account without an app.
func handleTOTPDelete(ctx *alps.Context) error {
	if ctx.Session == nil {
		return alps.NewHTTPError(http.StatusUnauthorized, "not logged in")
	}

	return ctx.Session.WithWebAuthnRecord(func(record *alps.WebAuthnRecord) error {
		var req totpDeleteRequest
		if err := ctx.BindJSON(&req); err != nil && !errors.Is(err, io.EOF) {
			return ctx.RespondBindError(err)
		}
		creds, err := readCredentials(record.Read)
		if err != nil {
			ctx.Server.Logger().Errorf("Authenticator app removal: failed to load credentials for user %s: %v", ctx.Session.Username(), err)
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
		if !creds.hasTOTP() {
			return ctx.JSON(http.StatusNotFound, map[string]string{"error": "no_totp"})
		}

		creds.TOTP = nil
		creds.noFactorLeft()
		if err := saveCredentials(record.Write, creds); err != nil {
			ctx.Server.Logger().Errorf("Authenticator app removal: failed to save credentials for user %s: %v", ctx.Session.Username(), err)
			return ctx.JSON(http.StatusServiceUnavailable, map[string]string{"error": "keys_unavailable"})
		}
		logTOTPChange(ctx, "authenticator app removed", len(creds.Credentials))

		return ctx.JSON(http.StatusOK, map[string]interface{}{"success": true})
	})
}

// logTOTPChange logs the authenticator app added to the account or removed
// from it, as a key is logged (see logKeyChange), with the number of keys the
// account has beside it. The secret never reaches the log.
func logTOTPChange(ctx *alps.Context, msg string, keys int) {
	ctx.Server.Logger().Slog().Info(msg,
		"user", ctx.Session.Username(),
		"ip", ctx.ClientIP(),
		"session", ctx.Session.ID(),
		"keys", keys,
		"agent", ctx.Request.UserAgent())
}

// handleVerifyTOTP gives the second factor a sign-in waits for with the
// authenticator app's code.
//
// Each try counts against the login limits for the account and the address it
// comes from, as a password does. A code is taken once: the step it belongs
// to is saved before the session is let in, and a record that cannot be saved
// refuses the sign-in, rather than leave the code good for another.
//
// The refusals carry stable codes the page translates: code_required (400),
// wrong_code (400, for a code already taken too), no_totp (400, for an
// account without an app), rate_limited (429), totp_unavailable (503) and
// keys_unavailable (503). A 401 says the pending sign-in itself is gone.
func handleVerifyTOTP(ctx *alps.Context) error {
	pendingCookie, err := ctx.Cookie("alps_2fa_pending")
	if err != nil || pendingCookie == nil {
		return alps.NewHTTPError(http.StatusUnauthorized, "no pending 2FA session")
	}
	session, err := ctx.Server.Sessions.Get(pendingCookie.Value)
	if err != nil {
		return alps.NewHTTPError(http.StatusUnauthorized, "invalid 2FA session")
	}

	var req totpCodeRequest
	if err := ctx.BindJSON(&req); err != nil {
		return ctx.RespondBindError(err)
	}
	if strings.TrimSpace(req.Code) == "" {
		return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "code_required"})
	}

	if !totpAvailable(ctx, session) {
		return totpUnavailable(ctx)
	}

	return session.WithWebAuthnRecord(func(record *alps.WebAuthnRecord) error {
		username := session.Username()
		if allowed, _, retryAfter := ctx.Server.RateLimiter.CheckLoginAllowed(ctx.Request, username); !allowed {
			ctx.Server.Logger().Printf("Authenticator app: code rate limited for %s", username)
			seconds := ctx.RetryAfter(retryAfter)
			return ctx.JSON(http.StatusTooManyRequests, map[string]interface{}{
				"error":       "rate_limited",
				"retry_after": seconds,
			})
		}

		creds, err := readCredentials(record.Read)
		if err != nil {
			ctx.Server.Logger().Errorf("Authenticator app: failed to load credentials for user %s: %v", username, err)
			return ctx.JSON(http.StatusServiceUnavailable, map[string]string{"error": "keys_unavailable"})
		}
		if !creds.Enabled || !creds.hasTOTP() {
			return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "no_totp"})
		}

		step, ok := matchTOTP(creds.TOTP.Secret, req.Code, totpNow())
		ok = ok && step > creds.TOTP.LastStep
		ctx.Server.RateLimiter.RecordLoginAttempt(ctx.Request, username, ok)
		if !ok {
			ctx.Server.Logger().Slog().Warn("sign-in failed",
				"user", username,
				"ip", ctx.ClientIP(),
				"reason", "authenticator code refused",
				"session", session.ID())
			return ctx.JSON(http.StatusBadRequest, map[string]string{"error": "wrong_code"})
		}
		creds.TOTP.LastStep = step
		if err := saveCredentials(record.Write, creds); err != nil {
			ctx.Server.Logger().Errorf("Authenticator app: failed to record the code taken for user %s: %v", username, err)
			return ctx.JSON(http.StatusServiceUnavailable, map[string]string{"error": "keys_unavailable"})
		}

		return completeSecondFactor(ctx, session, map[string]interface{}{}, "factor", "authenticator app")
	})
}
