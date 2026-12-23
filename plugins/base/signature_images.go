package alpsbase

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"errors"
	"image"
	"image/jpeg"
	"image/png"
	"slices"
	"strings"
)

const (
	// The images a composition carries from its signature, as data URLs.
	maxSignatureImages = maxSignatureEntry
	// What the browser scales a logo to: twice the size it is first shown at,
	// for a sharp picture on a dense screen.
	maxSignatureImageWidth  = 640
	maxSignatureImageHeight = 320
)

// signatureImages reads the small images copied into a composition from its
// signature. They belong to this message, even if the account's signature
// has changed since the composer opened. Subsequent saves use the draft parts.
func signatureImages(raw, html string) ([]*imapAttachment, error) {
	invalid := errors.New("invalid signature image")
	var images map[string]string
	// Allow room for the generated content IDs around the signature data.
	if len(raw) > maxSignatureImages+2048 || json.Unmarshal([]byte(raw), &images) != nil || len(images) == 0 {
		return nil, invalid
	}
	var parts []*imapAttachment
	remaining := maxSignatureImages
	cids := make([]string, 0, len(images))
	for cid := range images {
		cids = append(cids, cid)
	}
	slices.Sort(cids)
	for _, cid := range cids {
		src := images[cid]
		remaining -= len(src)
		if remaining < 0 || !inlineUploadID.MatchString(cid) || !strings.Contains(html, `src="cid:`+cid+`"`) {
			return nil, invalid
		}
		header, encoded, ok := strings.Cut(src, ",")
		if !ok {
			return nil, invalid
		}
		data, err := base64.StdEncoding.DecodeString(encoded)
		if err != nil {
			return nil, invalid
		}
		var config image.Config
		node := &IMAPPartNode{}
		switch header {
		case "data:image/png;base64":
			config, err = png.DecodeConfig(bytes.NewReader(data))
			node.MIMEType, node.Filename = "image/png", "signature.png"
		case "data:image/jpeg;base64":
			config, err = jpeg.DecodeConfig(bytes.NewReader(data))
			node.MIMEType, node.Filename = "image/jpeg", "signature.jpg"
		default:
			return nil, invalid
		}
		if err != nil || config.Width <= 0 || config.Height <= 0 || config.Width > maxSignatureImageWidth || config.Height > maxSignatureImageHeight {
			return nil, invalid
		}
		parts = append(parts, &imapAttachment{Node: node, CID: cid, Inline: true, Body: data})
	}
	return parts, nil
}
