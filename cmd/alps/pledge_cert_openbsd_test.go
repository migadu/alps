//go:build openbsd

package main

import (
	"crypto/x509"
	"encoding/pem"
	"os"
	"path/filepath"
	"testing"

	"github.com/migadu/alps/internal/testcert"
)

func TestPledgeKeepsConfiguredCARoots(t *testing.T) {
	const bundle = "mail-ca.pem"
	if dir, child := pledgedChild(); child {
		ca := testcert.NewCA(t, "Mail CA")
		server := ca.Server(t)
		path := filepath.Join(dir, bundle)
		data := pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: ca.Cert.Raw})
		if err := os.WriteFile(path, data, 0o600); err != nil {
			t.Fatal(err)
		}
		if err := restrictProcess(pledgeEnforce, filepath.Join(dir, "tmp"), nil); err != nil {
			t.Fatal(err)
		}
		if _, err := os.ReadFile(path); !os.IsNotExist(err) {
			t.Errorf("reading the CA bundle: %v, want it hidden", err)
		}
		// With Roots unset, Verify uses the system roots loaded before unveil.
		if _, err := server.Leaf.Verify(x509.VerifyOptions{DNSName: "localhost"}); err != nil {
			t.Fatal(err)
		}
		return
	}

	// Go loads the system roots once per process. Point the unused source at
	// a missing path so neither case depends on the host's default roots.
	for _, source := range []string{"SSL_CERT_FILE", "SSL_CERT_DIR"} {
		dir := pledgeTestDir(t)
		t.Setenv("SSL_CERT_FILE", filepath.Join(dir, "missing.pem"))
		t.Setenv("SSL_CERT_DIR", filepath.Join(dir, "missing"))
		if source == "SSL_CERT_FILE" {
			t.Setenv(source, filepath.Join(dir, bundle))
		} else {
			t.Setenv(source, dir)
		}
		if out, err := runPledgedChild(t, dir); err != nil {
			t.Errorf("%s: %v\n%s", source, err, out)
		}
	}
}
