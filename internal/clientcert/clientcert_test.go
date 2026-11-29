package clientcert

import (
	"crypto/tls"
	"net"
	"path/filepath"
	"strings"
	"testing"

	"github.com/migadu/alps/internal/testcert"
)

func TestLoadNamesNoCertificateWithoutFiles(t *testing.T) {
	cert, err := Load("", "")
	if err != nil || cert != nil {
		t.Fatalf("Load(\"\", \"\") = %v, %v; want nil, nil", cert, err)
	}
	if Config(nil) != nil {
		t.Fatal("Config(nil) presents a certificate")
	}
}

func TestLoadNeedsBothFiles(t *testing.T) {
	certFile, keyFile := testcert.WritePEM(t, t.TempDir(), testcert.NewCA(t, "client CA").Client(t, "alps"))
	if _, err := Load(certFile, ""); err == nil || !strings.Contains(err.Error(), "client_key_file") {
		t.Errorf("a certificate without its key: %v", err)
	}
	if _, err := Load("", keyFile); err == nil || !strings.Contains(err.Error(), "client_cert_file") {
		t.Errorf("a key without its certificate: %v", err)
	}
	if _, err := Load(filepath.Join(t.TempDir(), "missing.crt"), keyFile); err == nil {
		t.Error("loaded a certificate file that does not exist")
	}
}

func TestLoadRefusesAKeyOfAnotherCertificate(t *testing.T) {
	ca := testcert.NewCA(t, "client CA")
	certFile, _ := testcert.WritePEM(t, t.TempDir(), ca.Client(t, "alps"))
	_, otherKey := testcert.WritePEM(t, t.TempDir(), ca.Client(t, "other"))
	if _, err := Load(certFile, otherKey); err == nil {
		t.Fatal("loaded a certificate with a key that is not its own")
	}
}

// The server lists, as the CAs it accepts, one that did not issue the
// certificate. crypto/tls on its own would then send no certificate at all;
// the configured one is presented, and the server judges it.
func TestConfigPresentsTheCertificateTheServerAsksFor(t *testing.T) {
	serverCA := testcert.NewCA(t, "server CA")
	clientCA := testcert.NewCA(t, "client CA")
	certFile, keyFile := testcert.WritePEM(t, t.TempDir(), clientCA.Client(t, "alps"))
	cert, err := Load(certFile, keyFile)
	if err != nil {
		t.Fatal(err)
	}

	clientConn, serverConn := net.Pipe()
	defer clientConn.Close()
	defer serverConn.Close()
	server := tls.Server(serverConn, &tls.Config{
		Certificates: []tls.Certificate{serverCA.Server(t)},
		ClientAuth:   tls.RequireAnyClientCert,
		ClientCAs:    testcert.NewCA(t, "unrelated CA").Pool,
	})
	served := make(chan error, 1)
	go func() { served <- server.Handshake() }()

	config := Config(cert)
	config.RootCAs = serverCA.Pool
	config.ServerName = "localhost"
	client := tls.Client(clientConn, config)
	if err := client.Handshake(); err != nil {
		t.Fatalf("client handshake: %v", err)
	}
	if err := <-served; err != nil {
		t.Fatalf("server handshake: %v", err)
	}
	peers := server.ConnectionState().PeerCertificates
	if len(peers) == 0 || peers[0].Subject.CommonName != "alps" {
		t.Fatalf("the server received %v, want the certificate of alps", peers)
	}
}
