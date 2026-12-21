package maildir

import (
	"os"
	"path/filepath"
	"testing"
)

func TestDeleteMailboxIfEmptyKeepsDeliveries(t *testing.T) {
	for _, dir := range []string{"tmp", "new", "cur"} {
		t.Run(dir, func(t *testing.T) {
			root := t.TempDir()
			p := NewProvider(root, "ada")
			if err := p.CreateMailbox("Work"); err != nil {
				t.Fatal(err)
			}
			path := filepath.Join(root, ".Work", dir, "delivery")
			if err := os.WriteFile(path, []byte("message"), 0o600); err != nil {
				t.Fatal(err)
			}
			if deleted, err := p.DeleteMailboxIfEmpty("Work"); deleted || err != nil {
				t.Fatalf("deleted %v, err %v", deleted, err)
			}
			if _, err := os.Stat(path); err != nil {
				t.Fatal(err)
			}
		})
	}
}
