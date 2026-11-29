package multi

import (
	"fmt"
	"strings"
	"testing"

	"github.com/BurntSushi/toml"
	"github.com/migadu/alps/internal/testcert"
	"github.com/migadu/alps/provider"
)

// A backend's own IMAP table takes the client certificate keys of
// [provider.imap]. Each backend presents only the certificate it names.
func TestBackendsTakeAClientCertificate(t *testing.T) {
	certFile, keyFile := testcert.WritePEM(t, t.TempDir(), testcert.NewCA(t, "client CA").Client(t, "alps.example"))
	for _, table := range []string{`[domains."example.test"]`, "[default]", "[[routes]]\ndomains = [\"example.test\"]"} {
		t.Run(strings.SplitN(table, "\n", 2)[0], func(t *testing.T) {
			load := func(certFile string) error {
				var raw toml.Primitive
				meta, err := toml.Decode(fmt.Sprintf("%s\ntype = \"imap\"\nserver = \"imaps://mail.example.test\"\nclient_cert_file = %q\nclient_key_file = %q\n", table, certFile, keyFile), &raw)
				if err != nil {
					t.Fatal(err)
				}
				cfg, err := provider.LoadConfig("multi", &meta, &raw)
				if err != nil {
					t.Fatal(err)
				}
				_, err = cfg.ToOptions()
				for _, key := range meta.Undecoded() {
					t.Errorf("%v was not read", key)
				}
				return err
			}
			if err := load(certFile); err != nil {
				t.Fatalf("a backend with a client certificate: %v", err)
			}
			if err := load(certFile + ".missing"); err == nil || !strings.Contains(err.Error(), "load client certificate") {
				t.Fatalf("a backend whose certificate cannot be read: %v", err)
			}
		})
	}
}
