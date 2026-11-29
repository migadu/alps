package main

import (
	"fmt"
	"os"
	"path/filepath"
	"testing"

	"github.com/migadu/alps/internal/testcert"
	"github.com/migadu/alps/provider/imap"
)

func TestConfigCarriesClientCertificates(t *testing.T) {
	dir := t.TempDir()
	certFile, keyFile := testcert.WritePEM(t, dir, testcert.NewCA(t, "client CA").Client(t, "alps.example"))
	path := filepath.Join(dir, "alps.toml")
	config := fmt.Sprintf("[smtp]\nserver = \"smtps://smtp.example.com:465\"\nclient_cert_file = %q\nclient_key_file = %q\n"+
		"[provider.imap]\nserver = \"imaps://imap.example.com:993\"\nclient_cert_file = %q\nclient_key_file = %q\n",
		certFile, keyFile, certFile, keyFile)
	if err := os.WriteFile(path, []byte(config), 0o600); err != nil {
		t.Fatal(err)
	}
	c, err := LoadConfig(path)
	if err != nil {
		t.Fatal(err)
	}
	opts, err := c.ToOptions()
	if err != nil {
		t.Fatal(err)
	}
	if keys := c.UnknownKeys(); len(keys) > 0 {
		t.Fatalf("keys reported unknown: %v", keys)
	}
	if opts.SMTP.ClientCertFile != certFile || opts.SMTP.ClientKeyFile != keyFile {
		t.Fatalf("[smtp] certificate %q and key %q, want %q and %q", opts.SMTP.ClientCertFile, opts.SMTP.ClientKeyFile, certFile, keyFile)
	}
	imapOpts, ok := opts.Provider.(*imap.Options)
	if !ok {
		t.Fatalf("Options have unexpected type: %T", opts.Provider)
	}
	if imapOpts.ClientCertFile != certFile || imapOpts.ClientKeyFile != keyFile {
		t.Fatalf("[provider.imap] certificate %q and key %q, want %q and %q", imapOpts.ClientCertFile, imapOpts.ClientKeyFile, certFile, keyFile)
	}
}
