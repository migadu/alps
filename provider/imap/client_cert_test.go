package imap

import (
	"context"
	"crypto/tls"
	"crypto/x509"
	"errors"
	"net"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/migadu/alps/internal/testcert"
	"github.com/migadu/alps/provider"
	"github.com/migadu/go-imap"
	"github.com/migadu/go-imap/imapserver"
	"github.com/migadu/go-imap/imapserver/imapmemserver"
)

// serveClientCertIMAP runs an IMAP server, on implicit TLS or STARTTLS, that
// accepts only a client certificate clientCA signed, and still asks for the
// password. presented holds the subject of the last certificate it accepted.
func serveClientCertIMAP(t *testing.T, implicitTLS bool, serverCA, clientCA *testcert.CA) (addr string, presented *atomic.Value) {
	t.Helper()
	user := imapmemserver.NewUser("ada", "pass")
	if err := user.Create(context.Background(), "INBOX", nil); err != nil {
		t.Fatal(err)
	}
	mem := imapmemserver.New()
	mem.AddUser(user)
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
	srv := imapserver.New(&imapserver.Options{
		NewSession: func(*imapserver.Conn) (imapserver.Session, *imapserver.GreetingData, error) {
			return mem.NewSession(), nil, nil
		},
		Caps:      imap.CapSet{imap.CapIMAP4rev1: {}},
		TLSConfig: tlsConfig,
	})
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	if implicitTLS {
		ln = tls.NewListener(ln, tlsConfig)
	}
	go srv.Serve(ln)
	t.Cleanup(func() { srv.Close() })
	return ln.Addr().String(), presented
}

func TestClientCertificateIsPresentedToTheIMAPServer(t *testing.T) {
	for _, tc := range []struct {
		scheme      string
		implicitTLS bool
	}{{"imaps", true}, {"imap", false}} {
		t.Run(tc.scheme, func(t *testing.T) {
			serverCA := testcert.NewCA(t, "server CA")
			clientCA := testcert.NewCA(t, "client CA")
			addr, presented := serveClientCertIMAP(t, tc.implicitTLS, serverCA, clientCA)
			certFile, keyFile := testcert.WritePEM(t, t.TempDir(), clientCA.Client(t, "alps.example"))

			opts, err := (&Config{Server: tc.scheme + "://" + addr, ClientCertFile: certFile, ClientKeyFile: keyFile}).ToOptions()
			if err != nil {
				t.Fatal(err)
			}
			trustServerCA(t, opts.(*Options), serverCA.Pool)
			p, err := opts.CreateFactory(5*time.Second, false)("ada", "pass")
			if err != nil {
				t.Fatalf("sign-in with a client certificate: %v", err)
			}
			p.Close()
			if got, _ := presented.Load().(string); got != "alps.example" {
				t.Fatalf("the server accepted the certificate of %q, want alps.example", got)
			}
		})
	}
}

// The certificate is presented in addition to the password, not in its place.
func TestClientCertificateStillSignsInWithThePassword(t *testing.T) {
	serverCA := testcert.NewCA(t, "server CA")
	clientCA := testcert.NewCA(t, "client CA")
	addr, _ := serveClientCertIMAP(t, true, serverCA, clientCA)
	certFile, keyFile := testcert.WritePEM(t, t.TempDir(), clientCA.Client(t, "alps.example"))

	opts, err := (&Config{Server: "imaps://" + addr, ClientCertFile: certFile, ClientKeyFile: keyFile}).ToOptions()
	if err != nil {
		t.Fatal(err)
	}
	trustServerCA(t, opts.(*Options), serverCA.Pool)
	_, err = opts.CreateFactory(5*time.Second, false)("ada", "wrong")
	var authErr provider.AuthError
	if !errors.As(err, &authErr) {
		t.Fatalf("a wrong password with a valid certificate: %v, want the password refused", err)
	}
}

// A certificate the server's CA did not sign is refused in the handshake.
func TestClientCertificateTheServerDoesNotTrustFailsTheConnection(t *testing.T) {
	serverCA := testcert.NewCA(t, "server CA")
	addr, _ := serveClientCertIMAP(t, true, serverCA, testcert.NewCA(t, "client CA"))
	certFile, keyFile := testcert.WritePEM(t, t.TempDir(), testcert.NewCA(t, "another CA").Client(t, "alps.example"))

	opts, err := (&Config{Server: "imaps://" + addr, ClientCertFile: certFile, ClientKeyFile: keyFile}).ToOptions()
	if err != nil {
		t.Fatal(err)
	}
	trustServerCA(t, opts.(*Options), serverCA.Pool)
	if p, err := opts.CreateFactory(5*time.Second, false)("ada", "pass"); err == nil {
		p.Close()
		t.Fatal("signed in with a certificate the server does not trust")
	}
}

func TestClientCertificateConfiguration(t *testing.T) {
	certFile, keyFile := testcert.WritePEM(t, t.TempDir(), testcert.NewCA(t, "client CA").Client(t, "alps.example"))
	for _, tc := range []struct {
		name    string
		config  Config
		wantErr string
	}{
		{"imaps", Config{Server: "imaps://mail.example.com", ClientCertFile: certFile, ClientKeyFile: keyFile}, ""},
		{"imap with STARTTLS", Config{Server: "imap://mail.example.com", ClientCertFile: certFile, ClientKeyFile: keyFile}, ""},
		{"insecure has no effect on imaps", Config{Server: "imaps://mail.example.com", Insecure: true, ClientCertFile: certFile, ClientKeyFile: keyFile}, ""},
		{"plaintext scheme", Config{Server: "imap+insecure://mail.example.com", ClientCertFile: certFile, ClientKeyFile: keyFile}, "needs a TLS connection"},
		{"plaintext option", Config{Server: "imap://mail.example.com", Insecure: true, ClientCertFile: certFile, ClientKeyFile: keyFile}, "needs a TLS connection"},
		{"certificate without key", Config{Server: "imaps://mail.example.com", ClientCertFile: certFile}, "client_key_file"},
		{"key without certificate", Config{Server: "imaps://mail.example.com", ClientKeyFile: keyFile}, "client_cert_file"},
		{"missing file", Config{Server: "imaps://mail.example.com", ClientCertFile: certFile + ".missing", ClientKeyFile: keyFile}, "load client certificate"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			opts, err := tc.config.ToOptions()
			if tc.wantErr == "" {
				if err != nil {
					t.Fatal(err)
				}
				if opts.(*Options).clientTLS == nil {
					t.Fatal("the certificate was not loaded")
				}
				return
			}
			if err == nil || !strings.Contains(err.Error(), tc.wantErr) {
				t.Fatalf("ToOptions() = %v, want an error naming %q", err, tc.wantErr)
			}
		})
	}
	opts, err := (&Config{Server: "imaps://mail.example.com"}).ToOptions()
	if err != nil {
		t.Fatal(err)
	}
	if opts.(*Options).clientTLS != nil {
		t.Fatal("a configuration without a certificate presents one")
	}
}

// Options built directly, not through Config.ToOptions, still read the
// certificate, and still refuse one for a connection without TLS.
func TestClientCertificateOfOptionsBuiltDirectly(t *testing.T) {
	serverCA := testcert.NewCA(t, "server CA")
	clientCA := testcert.NewCA(t, "client CA")
	addr, presented := serveClientCertIMAP(t, true, serverCA, clientCA)
	certFile, keyFile := testcert.WritePEM(t, t.TempDir(), clientCA.Client(t, "alps.example"))

	plain := &Options{Config: &Config{Server: "imap+insecure://" + addr, ClientCertFile: certFile, ClientKeyFile: keyFile}}
	if _, err := plain.CreateFactory(time.Second, false)("ada", "pass"); err == nil || !strings.Contains(err.Error(), "needs a TLS connection") {
		t.Fatalf("a certificate for a plaintext connection: %v", err)
	}

	// Load the certificate as CreateFactory would, then trust the test CA.
	direct := &Options{Config: &Config{Server: "imaps://" + addr, ClientCertFile: certFile, ClientKeyFile: keyFile}}
	clientTLS, err := loadClientTLS(direct.Config, true, false)
	if err != nil {
		t.Fatal(err)
	}
	clientTLS.RootCAs = serverCA.Pool
	direct.clientTLS = clientTLS
	p, err := direct.CreateFactory(5*time.Second, false)("ada", "pass")
	if err != nil {
		t.Fatal(err)
	}
	p.Close()
	if got, _ := presented.Load().(string); got != "alps.example" {
		t.Fatalf("the server accepted the certificate of %q, want alps.example", got)
	}
}

// trustServerCA makes the connections of opts trust pool, as a host whose
// trust store holds the mail server's CA would.
func trustServerCA(t *testing.T, opts *Options, pool *x509.CertPool) {
	t.Helper()
	if opts.clientTLS == nil {
		t.Fatal("no client certificate was loaded")
	}
	opts.clientTLS.RootCAs = pool
}
