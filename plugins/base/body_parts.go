package alpsbase

import (
	"slices"
	"strings"

	"github.com/migadu/go-imap"
)

// maxBodyParts is how many parts of a message its body is put together from.
// They are read in one FETCH, whose command names each of them, and a message
// may hold any number. Those past it are listed as attachments.
const maxBodyParts = 64

// bodyPart is a text part shown as the message's body, or as a piece of it.
type bodyPart struct {
	path []int
	part *imap.BodyStructureSinglePart
	html bool
}

// bodyViews are the parts the reader's two views show, in the order the
// message has them. Both are empty, or neither is: a message with no part of
// the one kind is shown in the other.
type bodyViews struct {
	html, text []bodyPart
}

func (v bodyViews) empty() bool {
	return len(v.html) == 0
}

func (v *bodyViews) add(more bodyViews) {
	v.html = append(v.html, more.html...)
	v.text = append(v.text, more.text...)
}

// view is the parts of one of the two views.
func (v bodyViews) view(html bool) []bodyPart {
	if html {
		return v.html
	}
	return v.text
}

func sameBodyParts(a, b []bodyPart) bool {
	return slices.EqualFunc(a, b, func(a, b bodyPart) bool { return a.part == b.part })
}

func hasHTMLPart(parts []bodyPart) bool {
	for _, p := range parts {
		if p.html {
			return true
		}
	}
	return false
}

func hasPlainPart(parts []bodyPart) bool {
	for _, p := range parts {
		if !p.html {
			return true
		}
	}
	return false
}

// messageBody is which parts of a message are its body. Every other part is
// an attachment, a resource the HTML names (resources), or another version of
// what is shown (passedOver): see IMAPMessage.attachments.
type messageBody struct {
	bodyViews
	shown map[*imap.BodyStructureSinglePart]bool
	// resources are the text parts of a multipart/related that its HTML
	// refers to by Content-ID.
	resources map[*imap.BodyStructureSinglePart]bool
	// passedOver are the children of a multipart/alternative that neither
	// view shows. What is inside one is another version of what is shown.
	passedOver map[imap.BodyStructure]bool

	// The texts to fall back on in a message with no body otherwise: one
	// with a file's name, and one of a type alps does not know.
	named, unknown *bodyPart
	// textSeen is set once a text part has been met that may be the body.
	textSeen bool
}

// body chooses the parts of the message that are its body.
//
// A multipart/mixed is read in order, its texts one after another (RFC 2046,
// section 5.1.3): Apple Mail writes the text above a photo and the text below
// it as two parts, and a mailing list adds its footer as one. Only a
// multipart/alternative holds versions to choose one of.
func (msg *IMAPMessage) body() *messageBody {
	b := &messageBody{
		shown:      map[*imap.BodyStructureSinglePart]bool{},
		resources:  map[*imap.BodyStructureSinglePart]bool{},
		passedOver: map[imap.BodyStructure]bool{},
	}
	if msg.BodyStructure == nil {
		return b
	}
	b.bodyViews = b.choose(rootPath(msg.BodyStructure), msg.BodyStructure, false)
	if b.empty() {
		only := b.named
		if only == nil {
			only = b.unknown
		}
		// A message that is one text of any type is that text.
		if root, ok := msg.BodyStructure.(*imap.BodyStructureSinglePart); ok && only == nil &&
			strings.EqualFold(root.Type, "text") && shownInline(root.Disposition()) {
			only = &bodyPart{path: rootPath(root), part: root}
		}
		if only != nil {
			b.html, b.text = []bodyPart{*only}, []bodyPart{*only}
		}
	}
	b.html = b.html[:min(len(b.html), maxBodyParts)]
	b.text = b.text[:min(len(b.text), maxBodyParts)]
	for _, p := range b.html {
		b.shown[p.part] = true
	}
	for _, p := range b.text {
		b.shown[p.part] = true
	}
	return b
}

// choose is what the two views show of part. A name does not make a file of
// a part its container says is the body (isBody): one version in a
// multipart/alternative, or the root of a multipart/related.
func (b *messageBody) choose(path []int, part imap.BodyStructure, isBody bool) bodyViews {
	switch part := part.(type) {
	case *imap.BodyStructureSinglePart:
		return b.chooseSingle(path, part, isBody)
	case *imap.BodyStructureMultiPart:
		switch strings.ToLower(part.Subtype) {
		case "alternative":
			return b.chooseAlternative(path, part)
		case "related":
			return b.chooseRelated(path, part)
		}
		var views bodyViews
		for i, child := range part.Children {
			views.add(b.choose(childPath(path, i), child, false))
		}
		return views
	}
	return bodyViews{}
}

func (b *messageBody) chooseSingle(path []int, part *imap.BodyStructureSinglePart, isBody bool) bodyViews {
	if !strings.EqualFold(part.Type, "text") || !shownInline(part.Disposition()) {
		return bodyViews{}
	}
	first := !b.textSeen
	b.textSeen = true

	p := bodyPart{path: path, part: part}
	switch strings.ToLower(part.Subtype) {
	case "plain":
	case "html":
		p.html = true
	default:
		// Any other is read as plain text when there is nothing else to show
		// (RFC 2046, section 4.1.4), unless it is data for a program.
		if b.unknown == nil && part.Filename() == "" && !isTextData(part.Subtype) {
			b.unknown = &p
		}
		return bodyViews{}
	}
	// A text with a file name is a file sent along, as Apple Mail sends
	// notes.txt inline. Some programs name the body itself, but in its
	// Content-Type, and the body comes first.
	named := part.Filename() != ""
	if named && first {
		disp := part.Disposition()
		named = disp != nil && disp.Params["filename"] != ""
	}
	if named && !isBody {
		if b.named == nil {
			b.named = &p
		}
		return bodyViews{}
	}
	return bodyViews{html: []bodyPart{p}, text: []bodyPart{p}}
}

// chooseAlternative picks, for each view, the version of its kind. The last
// one a reader can show is the best (RFC 2046, section 5.1.4). A version may
// be a multipart of its own, as Apple Mail's HTML around a photo is.
func (b *messageBody) chooseAlternative(path []int, part *imap.BodyStructureMultiPart) bodyViews {
	versions := make([]bodyViews, len(part.Children))
	html, text, any := -1, -1, -1
	plainOnly := false
	for i, child := range part.Children {
		v := b.choose(childPath(path, i), child, true)
		versions[i] = v
		if v.empty() {
			continue
		}
		any = i
		if hasHTMLPart(v.html) {
			html = i
		}
		// A version all of plain text comes before one that has some.
		if only := !hasHTMLPart(v.text); hasPlainPart(v.text) && (only || !plainOnly) {
			text, plainOnly = i, only
		}
	}
	if any < 0 {
		return bodyViews{}
	}
	if html < 0 {
		html = any
	}
	if text < 0 {
		text = any
	}
	for i, child := range part.Children {
		if i != html && i != text {
			b.passedOver[child] = true
		}
	}
	return bodyViews{html: versions[html].html, text: versions[text].text}
}

// chooseRelated shows the root of a multipart/related: the part its start
// parameter names, or else the first (RFC 2387). The others are what the root
// refers to, by Content-ID. A text without one cannot be referred to, so it is
// shown too, as is any text when the root has no HTML to refer to it with.
func (b *messageBody) chooseRelated(path []int, part *imap.BodyStructureMultiPart) bodyViews {
	if len(part.Children) == 0 {
		return bodyViews{}
	}
	root := 0
	if part.Extended != nil {
		if start := bareContentID(part.Extended.Params["start"]); start != "" {
			for i, child := range part.Children {
				if single, ok := child.(*imap.BodyStructureSinglePart); ok && bareContentID(single.ID) == start {
					root = i
					break
				}
			}
		}
	}
	shown := make([]bodyViews, len(part.Children))
	shown[root] = b.choose(childPath(path, root), part.Children[root], true)
	rootHTML := hasHTMLPart(shown[root].html)
	var views bodyViews
	for i, child := range part.Children {
		if i != root {
			single, ok := child.(*imap.BodyStructureSinglePart)
			if ok && rootHTML && single.ID != "" && strings.EqualFold(single.Type, "text") {
				b.resources[single] = true
				continue
			}
			shown[i] = b.choose(childPath(path, i), child, false)
		}
		views.add(shown[i])
	}
	return views
}

// rootPath is the path of a message's whole structure: that of part 1 for a
// message that is not a multipart, which has only the one (RFC 3501, section
// 6.4.5).
func rootPath(structure imap.BodyStructure) []int {
	if _, ok := structure.(*imap.BodyStructureSinglePart); ok {
		return []int{1}
	}
	return nil
}

func childPath(path []int, i int) []int {
	return append(path[:len(path):len(path)], i+1)
}

func bareContentID(id string) string {
	return strings.Trim(strings.TrimSpace(id), "<>")
}

// shownInline reports whether a part is to be shown with the message. One
// with a disposition alps does not know is an attachment (RFC 2183, section
// 2.8).
func shownInline(disp *imap.BodyStructureDisposition) bool {
	if disp == nil {
		return true
	}
	value := strings.TrimSpace(disp.Value)
	return value == "" || strings.EqualFold(value, "inline")
}

// isTextData reports whether a subtype of text is data for a program, which is
// no use as the text of a message.
func isTextData(subtype string) bool {
	switch strings.ToLower(subtype) {
	case "calendar", "vcard", "x-vcard", "directory", "css", "csv", "javascript", "rfc822-headers", "xml":
		return true
	}
	return false
}
