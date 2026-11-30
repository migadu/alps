package alps

import (
	"bufio"
	"crypto/tls"
	"fmt"
	"net"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/emersion/go-sasl"
	"github.com/migadu/alps/internal/testcert"
	"github.com/migadu/alps/provider"
)

// clientCertSMTP is a submission server, on implicit TLS or STARTTLS, that
// accepts only a client certificate clientCA signed and still asks for the
// password. presented holds the subject of the last certificate it accepted.
func clientCertSMTP(t *testing.T, implicitTLS bool, serverCA, clientCA *testcert.CA) (addr string, presented *atomic.Value) {
	t.Helper()
	presented = new(atomic.Value)
	tlsConfig := &tls.Config{
		Certificates: []tls.Certificate{serverCA.Server(t)},
		ClientAuth:   tls.RequireAndVerifyClientCert,
		ClientCAs:    clientCA.Pool,
		VerifyConnection: func(cs tls.ConnectionState) error {
			presented.Store(cs.PeerCertificates[0].Subject.CommonName)
			return nil
		},
	}
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { ln.Close() })
	go func() {
		for {
			conn, err := ln.Accept()
			if err != nil {
				return
			}
			go func(conn net.Conn) {
				defer func() { conn.Close() }()
				secure := implicitTLS
				if implicitTLS {
					tlsConn := tls.Server(conn, tlsConfig)
					if tlsConn.Handshake() != nil {
						return
					}
					conn = tlsConn
				}
				r := bufio.NewReader(conn)
				fmt.Fprint(conn, "220 mail.example ESMTP\r\n")
				for {
					line, err := r.ReadString('\n')
					if err != nil {
						return
					}
					switch verb := strings.ToUpper(strings.Fields(line)[0]); {
					case verb == "EHLO" && secure:
						fmt.Fprint(conn, "250-mail.example\r\n250 AUTH PLAIN\r\n")
					case verb == "EHLO":
						fmt.Fprint(conn, "250-mail.example\r\n250 STARTTLS\r\n")
					case verb == "STARTTLS" && !secure:
						fmt.Fprint(conn, "220 ready\r\n")
						tlsConn := tls.Server(conn, tlsConfig)
						if tlsConn.Handshake() != nil {
							return
						}
						conn, r, secure = tlsConn, bufio.NewReader(tlsConn), true
					case verb == "AUTH" && secure:
						fmt.Fprint(conn, "235 accepted\r\n")
					case verb == "QUIT":
						fmt.Fprint(conn, "221 bye\r\n")
						return
					default:
						fmt.Fprint(conn, "502 not scripted\r\n")
					}
				}
			}(conn)
		}
	}()
	return ln.Addr().String(), presented
}

// clientCertServer is a Server configured for the submission server at
// rawURL, presenting the certificate in certFile and keyFile, and trusting
// serverCA as a host whose trust store holds it would.
func clientCertServer(t *testing.T, rawURL, certFile, keyFile string, serverCA *testcert.CA) *Server {
	t.Helper()
	s := &Server{logger: NewLogger(), Options: &Options{
		SMTP:        SMTPOptions{Server: rawURL, ClientCertFile: certFile, ClientKeyFile: keyFile},
		SMTPTimeout: 5 * time.Second,
	}}
	if err := s.parseSMTPServer(); err != nil {
		t.Fatal(err)
	}
	if s.smtp.clientTLS == nil {
		t.Fatal("no client certificate was loaded")
	}
	s.smtp.clientTLS.RootCAs = serverCA.Pool
	return s
}

func TestClientCertificateIsPresentedToTheSMTPServer(t *testing.T) {
	for _, tc := range []struct {
		scheme      string
		implicitTLS bool
	}{{"smtps", true}, {"smtp", false}} {
		t.Run(tc.scheme, func(t *testing.T) {
			serverCA := testcert.NewCA(t, "server CA")
			clientCA := testcert.NewCA(t, "client CA")
			addr, presented := clientCertSMTP(t, tc.implicitTLS, serverCA, clientCA)
			certFile, keyFile := testcert.WritePEM(t, t.TempDir(), clientCA.Client(t, "alps.example"))
			s := clientCertServer(t, tc.scheme+"://"+addr, certFile, keyFile, serverCA)

			c, err := s.dialSMTP("ada")
			if err != nil {
				t.Fatalf("connect with a client certificate: %v", err)
			}
			defer c.Close()
			if err := c.Hello("localhost"); err != nil {
				t.Fatal(err)
			}
			if err := c.Auth(sasl.NewPlainClient("", "ada", "pass")); err != nil {
				t.Fatalf("the password after the certificate: %v", err)
			}
			if got, _ := presented.Load().(string); got != "alps.example" {
				t.Fatalf("the server accepted the certificate of %q, want alps.example", got)
			}
		})
	}
}

// A certificate the server's CA did not sign is refused in the handshake.
func TestClientCertificateTheSMTPServerDoesNotTrustFailsTheConnection(t *testing.T) {
	serverCA := testcert.NewCA(t, "server CA")
	addr, _ := clientCertSMTP(t, true, serverCA, testcert.NewCA(t, "client CA"))
	certFile, keyFile := testcert.WritePEM(t, t.TempDir(), testcert.NewCA(t, "another CA").Client(t, "alps.example"))
	s := clientCertServer(t, "smtps://"+addr, certFile, keyFile, serverCA)
	c, err := s.dialSMTP("ada")
	if err == nil {
		// TLS 1.3 reports the server's refusal on the first read.
		err = c.Hello("localhost")
		c.Close()
	}
	if err == nil {
		t.Fatal("a certificate the server does not trust was accepted")
	}
}

func TestSMTPClientCertificateConfiguration(t *testing.T) {
	certFile, keyFile := testcert.WritePEM(t, t.TempDir(), testcert.NewCA(t, "client CA").Client(t, "alps.example"))
	for _, tc := range []struct {
		name     string
		smtp     SMTPOptions
		wantErr  string
		wantCert bool
	}{
		{"smtps", SMTPOptions{Server: "smtps://smtp.example.com", ClientCertFile: certFile, ClientKeyFile: keyFile}, "", true},
		{"smtp with STARTTLS", SMTPOptions{Server: "smtp://smtp.example.com", ClientCertFile: certFile, ClientKeyFile: keyFile}, "", true},
		{"insecure has no effect on smtps", SMTPOptions{Server: "smtps://smtp.example.com", Insecure: true, ClientCertFile: certFile, ClientKeyFile: keyFile}, "", true},
		{"none", SMTPOptions{Server: "smtps://smtp.example.com"}, "", false},
		{"plaintext scheme", SMTPOptions{Server: "smtp+insecure://smtp.example.com", ClientCertFile: certFile, ClientKeyFile: keyFile}, "needs a TLS connection", false},
		{"plaintext option", SMTPOptions{Server: "smtp://smtp.example.com", Insecure: true, ClientCertFile: certFile, ClientKeyFile: keyFile}, "needs a TLS connection", false},
		{"certificate without key", SMTPOptions{Server: "smtps://smtp.example.com", ClientCertFile: certFile}, "client_key_file", false},
		{"key without certificate", SMTPOptions{Server: "smtps://smtp.example.com", ClientKeyFile: keyFile}, "client_cert_file", false},
		{"missing file", SMTPOptions{Server: "smtps://smtp.example.com", ClientCertFile: certFile + ".missing", ClientKeyFile: keyFile}, "load client certificate", false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			s := &Server{logger: NewLogger(), Options: &Options{SMTP: tc.smtp}}
			err := s.parseSMTPServer()
			if tc.wantErr != "" {
				if err == nil || !strings.Contains(err.Error(), tc.wantErr) || !strings.Contains(err.Error(), "[smtp]") {
					t.Fatalf("parseSMTPServer() = %v, want an [smtp] error naming %q", err, tc.wantErr)
				}
				return
			}
			if err != nil {
				t.Fatal(err)
			}
			if got := s.smtp.clientTLS != nil; got != tc.wantCert {
				t.Fatalf("certificate loaded = %v, want %v", got, tc.wantCert)
			}
		})
	}
}

// smtpRouter routes each login's submission to the server it names.
type smtpRouter map[string]string

func (smtpRouter) Type() string { return "smtp-router" }
func (smtpRouter) CreateFactory(time.Duration, bool) provider.AuthenticatedProviderFactory {
	return nil
}
func (r smtpRouter) ServiceURL(service, username string) string {
	if service == provider.ServiceSMTP {
		return r[username]
	}
	return ""
}
func (smtpRouter) ServiceOptions(string, string) map[string]interface{} { return nil }

// The [smtp] certificate goes to the [smtp] server alone: a multi backend that
// names another submission server sends it none, and one that names the same
// server presents it there as well.
func TestSMTPClientCertificateStaysWithTheSMTPServer(t *testing.T) {
	certFile, keyFile := testcert.WritePEM(t, t.TempDir(), testcert.NewCA(t, "client CA").Client(t, "alps.example"))
	s := &Server{logger: NewLogger(), Options: &Options{
		SMTP: SMTPOptions{Server: "smtps://smtp.example.com", ClientCertFile: certFile, ClientKeyFile: keyFile},
		Provider: smtpRouter{
			"same@example.com":  "smtps://smtp.example.com:465",
			"other@example.org": "smtps://smtp.example.org",
			"port@example.com":  "smtp://smtp.example.com",
		},
	}}
	if err := s.parseSMTPServer(); err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		username, host string
		cert           bool
	}{
		{"global@example.com", "smtp.example.com:465", true},
		{"same@example.com", "smtp.example.com:465", true},
		{"other@example.org", "smtp.example.org:465", false},
		{"port@example.com", "smtp.example.com:587", false},
	} {
		host, _, _, clientTLS, err := s.smtpTarget(tc.username)
		if err != nil {
			t.Fatal(err)
		}
		if host != tc.host || (clientTLS != nil) != tc.cert {
			t.Errorf("%s: dials %s presenting a certificate %v, want %s and %v", tc.username, host, clientTLS != nil, tc.host, tc.cert)
		}
	}
}
