//go:build openbsd

package main

import (
	"archive/zip"
	"bytes"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestPledgeKeepsNamedTimeZones(t *testing.T) {
	const utc = "/usr/share/zoneinfo/UTC"
	const zone = "Europe/Berlin"
	if dir, child := pledgedChild(); child {
		if err := restrictProcess(pledgeEnforce, filepath.Join(dir, "tmp"), nil); err != nil {
			t.Fatal(err)
		}
		// Loading a zone can succeed from embedded data even if its file is hidden.
		if _, err := os.ReadFile(utc); err != nil {
			t.Errorf("system zoneinfo: %v", err)
		}
		loc, err := time.LoadLocation(zone)
		if err != nil {
			t.Fatal(err)
		}
		if _, offset := time.Date(2025, time.January, 1, 9, 0, 0, 0, loc).Zone(); offset != 0 {
			t.Errorf("%s offset = %d, want the UTC override from ZONEINFO", zone, offset)
		}
		source := os.Getenv("ZONEINFO")
		if filepath.Ext(source) != ".zip" {
			source = filepath.Join(source, zone)
		}
		if f, err := os.OpenFile(source, os.O_WRONLY, 0); err == nil {
			f.Close()
			t.Error("ZONEINFO must be read-only")
		}
		if _, err := os.ReadFile(filepath.Join(dir, "config.toml")); !os.IsNotExist(err) {
			t.Errorf("reading a file beside ZONEINFO: %v, want it hidden", err)
		}
		return
	}

	// Give Berlin UTC rules so a fallback to the built-in rules is visible.
	data, err := os.ReadFile(utc)
	if os.IsNotExist(err) {
		t.Skip(err)
	}
	if err != nil {
		t.Fatal(err)
	}
	dir := pledgeTestDir(t)
	zones := filepath.Join(dir, "zoneinfo")
	if err := os.MkdirAll(filepath.Join(zones, "Europe"), 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(zones, zone), data, 0o600); err != nil {
		t.Fatal(err)
	}
	var buf bytes.Buffer
	archive := zip.NewWriter(&buf)
	file, err := archive.CreateHeader(&zip.FileHeader{Name: zone, Method: zip.Store})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := file.Write(data); err != nil {
		t.Fatal(err)
	}
	if err := archive.Close(); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(zones+".zip", buf.Bytes(), 0o600); err != nil {
		t.Fatal(err)
	}
	for _, path := range []string{zones, zones + ".zip"} {
		t.Setenv("ZONEINFO", path)
		if out, err := runPledgedChild(t, dir); err != nil {
			t.Errorf("ZONEINFO=%s: %v\n%s", path, err, out)
		}
	}
}
