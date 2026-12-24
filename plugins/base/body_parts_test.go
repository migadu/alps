package alpsbase

import (
	"fmt"
	"math/rand/v2"
	"slices"
	"strings"
	"testing"

	"github.com/migadu/go-imap"
)

// randomStructure is a message's structure as no program would write it, and
// as some do. Every part in it is one of its own.
func randomStructure(r *rand.Rand, depth int) imap.BodyStructure {
	pick := func(from ...string) string { return from[r.IntN(len(from))] }
	if depth == 0 || r.IntN(3) == 0 {
		mediaType := pick("text/plain", "text/plain", "TEXT/Plain", "text/html", "text/html", "Text/HTML", "text/calendar",
			"text/x-steam", "text/", "image/png", "application/pdf", "message/rfc822", "message/delivery-status")
		part := &imap.BodyStructureSinglePart{Params: map[string]string{}}
		part.Type, part.Subtype, _ = strings.Cut(mediaType, "/")
		if r.IntN(4) == 0 {
			part.ID = fmt.Sprintf("<%d@x>", r.IntN(4))
		}
		if r.IntN(5) == 0 {
			part.Params["name"] = "name.txt"
		}
		if r.IntN(2) == 0 {
			disp := &imap.BodyStructureDisposition{Value: pick("inline", "INLINE", "attachment", "Attachment", "", "x-steam"), Params: map[string]string{}}
			if r.IntN(3) == 0 {
				disp.Params["filename"] = "file.txt"
			}
			part.Extended = &imap.BodyStructureSinglePartExt{Disposition: disp}
		}
		return part
	}
	multi := &imap.BodyStructureMultiPart{Subtype: pick("mixed", "mixed", "alternative", "Alternative", "related", "RELATED", "signed", "report", "digest", "x-steam", "")}
	if r.IntN(4) == 0 {
		multi.Extended = &imap.BodyStructureMultiPartExt{Params: map[string]string{"start": fmt.Sprintf("<%d@x>", r.IntN(4))}}
	}
	for range r.IntN(5) {
		multi.Children = append(multi.Children, randomStructure(r, depth-1))
	}
	return multi
}

// describe writes a structure on one line, for a test that fails on it.
func describe(part imap.BodyStructure) string {
	switch part := part.(type) {
	case *imap.BodyStructureSinglePart:
		s := part.Type + "/" + part.Subtype
		if part.ID != "" {
			s += " id=" + part.ID
		}
		if name := part.Params["name"]; name != "" {
			s += " name"
		}
		if disp := part.Disposition(); disp != nil {
			s += fmt.Sprintf(" disp=%q%v", disp.Value, disp.Params)
		}
		return s
	case *imap.BodyStructureMultiPart:
		var children []string
		for _, child := range part.Children {
			children = append(children, describe(child))
		}
		start := ""
		if part.Extended != nil {
			start = " start=" + part.Extended.Params["start"]
		}
		return part.Subtype + start + "{" + strings.Join(children, ", ") + "}"
	}
	return "?"
}

// No part of a message goes missing, whatever its structure: each is shown,
// or listed, or there is a reason it is neither, which this test works out for
// itself.
func TestEveryPartIsShownOrListed(t *testing.T) {
	r := rand.New(rand.NewPCG(1, 2))
	for range 50_000 {
		structure := randomStructure(r, 1+r.IntN(4))
		msg := newTestMessage(structure)
		body := msg.body()

		if len(body.html) == 0 != (len(body.text) == 0) {
			t.Fatalf("one view shows %v, the other %v: %s", body.html, body.text, describe(structure))
		}
		for _, view := range [][]bodyPart{body.html, body.text} {
			for i, p := range view {
				if got := msg.PartByPath(p.path); got == nil || got.MIMEType != p.part.MediaType() {
					t.Fatalf("part %v is not at its path: %s", p.path, describe(structure))
				}
				if i > 0 && slices.Compare(view[i-1].path, p.path) >= 0 {
					t.Fatalf("part %v is shown after part %v: %s", p.path, view[i-1].path, describe(structure))
				}
				if disp := p.part.Disposition(); disp != nil && strings.EqualFold(disp.Value, "attachment") {
					t.Fatalf("part %v, an attachment, is shown: %s", p.path, describe(structure))
				}
			}
		}
		listed := map[string]bool{}
		for _, a := range msg.Attachments() {
			listed[formatPartPath(a.Path)] = true
		}
		htmlShown := hasHTMLPart(body.html)

		var check func(path []int, part imap.BodyStructure, inVersions, inRelated bool)
		check = func(path []int, part imap.BodyStructure, inVersions, inRelated bool) {
			if multi, ok := part.(*imap.BodyStructureMultiPart); ok {
				for i, child := range multi.Children {
					check(childPath(path, i), child, inVersions || strings.EqualFold(multi.Subtype, "alternative"),
						strings.EqualFold(multi.Subtype, "related"))
				}
				return
			}
			single := part.(*imap.BodyStructureSinglePart)
			isText := strings.EqualFold(single.Type, "text")
			isListed, isShown := listed[formatPartPath(path)], body.shown[single]
			if isShown && isListed && single.Filename() == "" {
				t.Fatalf("part %v is both shown and listed: %s", path, describe(structure))
			}
			if isShown || isListed {
				return
			}
			disp := single.Disposition()
			embedded := htmlShown && single.ID != "" && disp != nil && strings.EqualFold(disp.Value, "inline")
			switch {
			case isText && inVersions && single.Filename() == "":
				// Another version of what is shown.
			case embedded && (!isText || inRelated):
				// The HTML may show it. If it does not, the message lists it
				// once the HTML is read.
				unnamed := msg.attachments(nil, func(string) bool { return false })
				if !inVersions && !slices.ContainsFunc(unnamed, func(a IMAPPartNode) bool { return pathsEqual(a.Path, path) }) {
					t.Fatalf("part %v is not listed though the HTML does not name it: %s", path, describe(structure))
				}
			default:
				t.Fatalf("part %v is neither shown nor listed: %s", path, describe(structure))
			}
		}
		check(rootPath(structure), structure, false, false)
	}
}

// A message may hold more texts than one FETCH can name. The first are shown
// and the rest are listed.
func TestTextsPastTheLimitAreListed(t *testing.T) {
	multi := &imap.BodyStructureMultiPart{Subtype: "mixed"}
	for range maxBodyParts + 10 {
		multi.Children = append(multi.Children, &imap.BodyStructureSinglePart{Type: "text", Subtype: "plain"})
	}
	msg := newTestMessage(multi)
	if n := len(msg.body().html); n != maxBodyParts {
		t.Errorf("%d texts are shown, want %d", n, maxBodyParts)
	}
	files := msg.Attachments()
	if len(files) != 10 || files[0].Path[0] != maxBodyParts+1 {
		t.Errorf("the attachments are %+v, want the last ten parts", files)
	}
}

// The parts are chosen in one pass, whatever the nesting: a listing chooses
// them for every message on its page.
func TestDeepNestingIsChosenFromInOnePass(t *testing.T) {
	for _, subtype := range []string{"mixed", "alternative", "related"} {
		var structure imap.BodyStructure = &imap.BodyStructureSinglePart{Type: "text", Subtype: "html"}
		for range 1000 {
			structure = &imap.BodyStructureMultiPart{Subtype: subtype, Children: []imap.BodyStructure{structure}}
		}
		msg := newTestMessage(structure)
		if body := msg.body(); len(body.html) != 1 || len(body.html[0].path) != 1000 {
			t.Errorf("%s: the text is not found", subtype)
		}
		if files := msg.Attachments(); len(files) != 0 {
			t.Errorf("%s: %d attachments, want none", subtype, len(files))
		}
	}
}
