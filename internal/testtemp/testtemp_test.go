package testtemp

import (
	"os"
	"os/exec"
	"path/filepath"
	"testing"
)

func TestMain(m *testing.M) {
	Run(m)
}

func TestRunUsesGOTMPDIR(t *testing.T) {
	const child = "ALPS_TEST_TEMP_CHILD"
	if os.Getenv(child) == "1" {
		dir := os.TempDir()
		if filepath.Dir(dir) != os.Getenv("GOTMPDIR") {
			t.Fatalf("temp directory = %q, want a private directory under GOTMPDIR", dir)
		}
		if err := os.WriteFile(filepath.Join(dir, "upload"), nil, 0600); err != nil {
			t.Fatal(err)
		}
		return
	}

	// Only Go's test scratch directory is available to the child.
	root := t.TempDir()
	missing := filepath.Join(root, "missing")
	binary, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	cmd := exec.CommandContext(t.Context(), binary, "-test.run=^"+t.Name()+"$")
	cmd.Env = append(os.Environ(), child+"=1", "GOTMPDIR="+root, "TMPDIR="+missing, "TMP="+missing, "TEMP="+missing)
	if out, err := cmd.CombinedOutput(); err != nil {
		t.Fatalf("child: %v\n%s", err, out)
	}
	if entries, err := os.ReadDir(root); err != nil || len(entries) != 0 {
		t.Fatalf("want an empty GOTMPDIR after cleanup, got %v, %v", entries, err)
	}
}
