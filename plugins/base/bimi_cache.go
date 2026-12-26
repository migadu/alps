package alpsbase

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"io"
	"os"
	"time"
)

const (
	maxBIMISize   = 1 << 20
	bimiCacheDir  = "alps-avatars"
	bimiCacheLife = 7 * 24 * time.Hour
)

// The first three hex digits select one of 4096 files, so the cache has
// a fixed bound without a directory scan per write or a counter to keep in
// sync across processes. The full digest in the file identifies whose answer
// it is. Two names sharing a slot can only evict each other.
type bimiCache struct {
	root *os.Root
	key  [sha256.Size]byte
	slot string
}

func newBIMICache(root *os.Root, selector, domain string) bimiCache {
	key := sha256.Sum256([]byte(selector + ":" + domain))
	return bimiCache{root, key, hex.EncodeToString(key[:])[:3] + ".bimi"}
}

type bimiCacheOp uint8

const (
	bimiUpgrade bimiCacheOp = iota // only at startup, before pledge(2)
	bimiLookup
	bimiCleanup
)

// Work through the opened directory for startup, requests and cleanup. An
// unavailable or unsuitable directory simply leaves lookups uncached.
func openBIMICache(op bimiCacheOp) (*os.Root, error) {
	temp, err := os.OpenRoot(os.TempDir())
	if err != nil {
		return nil, err
	}
	defer temp.Close()
	if op == bimiLookup {
		if err := temp.Mkdir(bimiCacheDir, 0700); err != nil && !errors.Is(err, os.ErrExist) {
			return nil, err
		}
	}
	dir, err := temp.Lstat(bimiCacheDir)
	if err != nil {
		return nil, err
	}
	if !dir.IsDir() {
		return nil, errors.New("BIMI cache needs a directory")
	}
	root, err := temp.OpenRoot(bimiCacheDir)
	if err != nil {
		return nil, err
	}
	info, err := root.Stat(".")
	if err != nil || !os.SameFile(dir, info) || !privateBIMIDirectory(root, info, op) {
		root.Close()
		return nil, errors.New("BIMI cache needs a private directory")
	}
	return root, nil
}

type bimiAnswer byte

const (
	bimiMiss bimiAnswer = iota
	bimiLogoFound
	bimiNoLogo
	bimiRetry
)

func (c bimiCache) read() (bimiAnswer, []byte) {
	if c.root == nil {
		return bimiMiss, nil
	}
	info, err := c.root.Lstat(c.slot)
	if err != nil || !info.Mode().IsRegular() || time.Since(info.ModTime()) >= bimiCacheLife {
		return bimiMiss, nil
	}
	file, err := c.root.Open(c.slot)
	if err != nil {
		return bimiMiss, nil
	}
	defer file.Close()
	var header [sha256.Size + 1]byte
	if _, err := io.ReadFull(file, header[:]); err != nil || !bytes.Equal(header[:sha256.Size], c.key[:]) {
		return bimiMiss, nil
	}
	switch bimiAnswer(header[sha256.Size]) {
	case bimiLogoFound:
		body, err := io.ReadAll(io.LimitReader(file, maxBIMISize+1))
		if err == nil && len(body) > 0 && len(body) <= maxBIMISize {
			return bimiLogoFound, body
		}
	case bimiNoLogo:
		return bimiNoLogo, nil
	case bimiRetry:
		if time.Since(info.ModTime()) < bimiRetryAfter {
			return bimiRetry, nil
		}
	}
	return bimiMiss, nil
}

func (c bimiCache) write(answer bimiAnswer, body []byte) {
	if c.root == nil || len(body) > maxBIMISize {
		return
	}
	// At most one writer and one temporary file per slot. Other requests
	// can still use their own network answer while this one publishes.
	tmp := c.slot + ".tmp"
	file, err := c.root.OpenFile(tmp, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
	if err != nil {
		return
	}
	if _, err = file.Write(append(c.key[:], byte(answer))); err == nil {
		_, err = file.Write(body)
	}
	if closeErr := file.Close(); err != nil || closeErr != nil || c.root.Rename(tmp, c.slot) != nil {
		c.root.Remove(tmp)
	}
}

func cleanupBIMIAvatars() error {
	root, err := openBIMICache(bimiCleanup)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	defer root.Close()
	dir, err := root.Open(".")
	if err != nil {
		return err
	}
	defer dir.Close()
	threshold := time.Now().Add(-bimiCacheLife)
	for {
		names, err := dir.Readdirnames(128)
		for _, name := range names {
			if info, err := root.Lstat(name); err == nil && info.Mode().IsRegular() && info.ModTime().Before(threshold) {
				root.Remove(name)
			}
		}
		if err == io.EOF {
			return nil
		}
		if err != nil {
			return err
		}
	}
}
