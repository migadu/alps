package managesieve

import (
	"bufio"
	"crypto/tls"
	"errors"
	"fmt"
	"net"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"

	"github.com/migadu/alps"
	"github.com/migadu/alps/internal/testcert"
	"github.com/migadu/alps/provider/maildir"
)

// startTLSSieve is a ManageSieve server that offers STARTTLS and upgrades with
// cert. authenticated reports whether a client sent AUTHENTICATE.
func startTLSSieve(t *testing.T, cert tls.Certificate) (addr string, authenticated *atomic.Bool) {
	t.Helper()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { ln.Close() })
	authenticated = new(atomic.Bool)
	caps := "\"IMPLEMENTATION\" \"fake\"\r\n\"SASL\" \"PLAIN\"\r\n\"STARTTLS\"\r\nOK \"ready\"\r\n"
	go func() {
		for {
			conn, err := ln.Accept()
			if err != nil {
				return
			}
			go func(conn net.Conn) {
				defer func() { conn.Close() }()
				r, w := bufio.NewReader(conn), bufio.NewWriter(conn)
				fmt.Fprint(w, caps)
				w.Flush()
				for {
					line, err := r.ReadString('\n')
					if err != nil {
						return
					}
					switch strings.ToUpper(strings.Fields(line)[0]) {
					case "STARTTLS":
						fmt.Fprint(w, "OK \"begin\"\r\n")
						w.Flush()
						tlsConn := tls.Server(conn, &tls.Config{Certificates: []tls.Certificate{cert}})
						if err := tlsConn.Handshake(); err != nil {
							return
						}
						conn = tlsConn
						r, w = bufio.NewReader(conn), bufio.NewWriter(conn)
						fmt.Fprint(w, strings.Replace(caps, "\"STARTTLS\"\r\n", "", 1))
					case "AUTHENTICATE":
						authenticated.Store(true)
						fmt.Fprint(w, "OK \"signed in\"\r\n")
					case "LOGOUT":
						fmt.Fprint(w, "OK\r\n")
						w.Flush()
						return
					default:
						fmt.Fprint(w, "NO \"not scripted\"\r\n")
					}
					w.Flush()
				}
			}(conn)
		}
	}()
	return ln.Addr().String(), authenticated
}

// The +insecure schemes let ALPS sign in to a server that offers no STARTTLS.
// A server that does offer it is upgraded as on every other scheme: its
// certificate is verified, and the password goes only to a server the host
// trusts, as with imap+insecure:// and smtp+insecure://, which never relax
// certificate checks either.
func TestStartTLSVerifiesTheCertificateOnEveryScheme(t *testing.T) {
	base := t.TempDir()
	passwd := filepath.Join(base, "passwd")
	if err := os.WriteFile(passwd, []byte(testUser+":{PLAIN}"+testPassword+"\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	store := maildir.NewProvider(filepath.Join(base, testUser), testUser)
	if err := store.CreateMailbox("INBOX"); err != nil {
		t.Fatal(err)
	}
	options, err := (&maildir.Config{Path: filepath.Join(base, "%u"), AuthPasswdFile: passwd}).ToOptions()
	if err != nil {
		t.Fatal(err)
	}
	server, err := alps.New(alps.NewLogger(), &alps.Options{Provider: options, SMTP: alps.SMTPOptions{Server: "smtps://smtp.example.test"}, EnabledPlugins: []string{"base"}})
	if err != nil {
		t.Fatal(err)
	}
	defer server.Close()
	session, err := server.Sessions.Put(testUser, testPassword)
	if err != nil {
		t.Fatal(err)
	}

	// A CA no host trusts, as a self-signed certificate would be.
	untrusted := testcert.NewCA(t, "untrusted test CA").Server(t)
	for _, scheme := range []string{"managesieves", "managesieve", "sieve", "managesieve+insecure", "sieve+insecure"} {
		t.Run(scheme, func(t *testing.T) {
			addr, authenticated := startTLSSieve(t, untrusted)
			endpoint, err := parseSieveURL(scheme + "://" + addr)
			if err != nil {
				t.Fatal(err)
			}
			p := &plugin{srv: server, url: endpoint.url, insecure: endpoint.insecure}
			req := httptest.NewRequestWithContext(t.Context(), "GET", "/managesieve/script", nil)
			c, err := p.signIn(&alps.Context{Server: server, Session: session, Request: req}, sieveRequestBytes)
			if err == nil {
				c.Close()
				t.Fatal("signed in over a TLS connection whose certificate is not trusted")
			}
			var verifyErr *tls.CertificateVerificationError
			if !errors.As(err, &verifyErr) {
				t.Fatalf("sign-in failed with %v, want a certificate verification error", err)
			}
			if authenticated.Load() {
				t.Fatal("the password was sent to a server whose certificate is not trusted")
			}
		})
	}
}
