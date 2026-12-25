package alpsbase

import (
	"bufio"
	"bytes"
	"io"
	"regexp"
	"slices"
	"strings"
	"unicode"

	"github.com/emersion/go-message"
	"github.com/emersion/go-message/textproto"
	"golang.org/x/net/html"
	"golang.org/x/net/html/atom"
)

// bodySegment is the text of one part of a message's body.
type bodySegment struct {
	text string
	html bool
}

// joinBody is a body of several parts as one text: HTML when isHTML says so,
// else plain text. In the HTML view, any HTML makes it HTML, with the plain
// texts converted. In the text view, any plain text makes it plain, with the
// HTML converted.
//
// Parts with nothing in them are left out, and so is one of two neighbours
// that are the same text as plain text and as HTML: see sameText. A text left
// on its own is answered as it is written.
func joinBody(segments []bodySegment, preferHTML bool) (text string, isHTML bool) {
	if len(segments) == 0 {
		return "", false
	}
	var kept []bodySegment
	for _, s := range segments {
		if !blankSegment(s) {
			kept = append(kept, s)
		}
	}
	if len(kept) == 0 {
		return segments[0].text, segments[0].html
	}
	isPlain := func(s bodySegment) bool { return !s.html }
	isMarkup := func(s bodySegment) bool { return s.html }
	isHTML = slices.ContainsFunc(kept, isMarkup) && (preferHTML || !slices.ContainsFunc(kept, isPlain))
	kept = withoutRepeats(kept, isHTML)
	switch {
	case len(kept) == 1 && kept[0].html == isHTML:
		return kept[0].text, isHTML
	case isHTML:
		return joinHTML(kept), true
	default:
		return joinPlain(kept), false
	}
}

// segmentText is the text of a part as far as it can be decoded: its transfer
// encoding undone and its charset converted where alps knows them, else as it
// is stored, as /raw answers it. It reports false for a part the server did
// not send (nil), and for one nothing could be read of.
func segmentText(headerData, bodyData []byte, remaining int64) (string, bool) {
	if headerData == nil || bodyData == nil {
		return "", false
	}
	h, err := textproto.ReadHeader(bufio.NewReader(bytes.NewReader(headerData)))
	if err != nil {
		return "", false
	}
	entity, err := message.New(message.Header{Header: h}, bytes.NewReader(bodyData))
	if err != nil && !message.IsUnknownCharset(err) && !message.IsUnknownEncoding(err) {
		return "", false
	}
	text, err := io.ReadAll(io.LimitReader(entity.Body, remaining+1))
	if int64(len(text)) > remaining || err != nil && len(text) == 0 {
		return "", false
	}
	decoded := strings.ToValidUTF8(string(text), "\uFFFD")
	return decoded, int64(len(decoded)) <= remaining
}

func blankSegment(s bodySegment) bool {
	if s.html {
		return blankHTML(s.text)
	}
	return blankText(s.text)
}

// blankText reports whether s has nothing to see in it: white space, and the
// invisible characters newsletters pad with.
func blankText(s string) bool {
	for _, r := range s {
		switch {
		case unicode.IsSpace(r), unicode.IsControl(r), unicode.Is(unicode.Cf, r):
		case r == '\u034f': // combining grapheme joiner
		default:
			return false
		}
	}
	return true
}

// blankHTML reports whether a document shows nothing: no text, and no element
// or background that draws. It stops at the first thing that is shown.
func blankHTML(doc string) bool {
	z := html.NewTokenizer(strings.NewReader(doc))
	unseen := ""
	for {
		switch z.Next() {
		case html.ErrorToken:
			return true
		case html.TextToken:
			text := string(z.Text())
			if unseen == "" && !blankText(text) {
				return false
			}
			if unseen == "style" && strings.Contains(strings.ToLower(text), "url(") {
				return false
			}
		case html.StartTagToken, html.SelfClosingTagToken:
			t := z.Token()
			switch t.Data {
			case "img", "image", "svg", "picture", "video", "audio", "object", "embed", "iframe", "canvas",
				"hr", "input", "button", "select", "meter", "progress":
				return false
			case "style", "script", "title":
				unseen = t.Data
			}
			for _, a := range t.Attr {
				if a.Key == "background" || a.Key == "style" && strings.Contains(strings.ToLower(a.Val), "url(") {
					return false
				}
			}
		case html.EndTagToken:
			if name, _ := z.TagName(); string(name) == unseen {
				unseen = ""
			}
		}
	}
}

// withoutRepeats drops one of two neighbours that are the same text twice, as
// plain text and as HTML: a program that builds a multipart/mixed where it
// meant a multipart/alternative sends that. The one dropped is the one whose
// every word the other has; with nothing between them, it is the one of the
// other kind than the view. The HTML view keeps all HTML, which has more to
// it than its words.
func withoutRepeats(segments []bodySegment, isHTML bool) []bodySegment {
	kept := segments[:1:1]
	for _, s := range segments[1:] {
		last := &kept[len(kept)-1]
		if last.html == s.html {
			kept = append(kept, s)
			continue
		}
		own, other := *last, s
		if last.html != isHTML {
			own, other = s, *last
		}
		ownWords, otherWords := wordsOf(own), wordsOf(other)
		switch {
		case ownWords.hold(otherWords):
			*last = own
		case !isHTML && otherWords.hold(ownWords):
			*last = other
		default:
			kept = append(kept, s)
		}
	}
	return kept
}

// segmentWords is what a text says, without its layout.
type segmentWords struct {
	words []string
	links map[string]bool
}

// hold reports whether w is the same text as other, with everything other
// says in it: other's words one after another, and every address it links to.
// A text more than twice as long is another text, which quotes the shorter
// one or happens to have its few words.
func (w segmentWords) hold(other segmentWords) bool {
	if len(other.words) == 0 || len(w.words) > 2*len(other.words) || len(other.words) > len(w.words) {
		return false
	}
	for link := range other.links {
		if !w.links[link] {
			return false
		}
	}
	return strings.Contains(" "+strings.Join(w.words, " ")+" ", " "+strings.Join(other.words, " ")+" ")
}

func wordsOf(s bodySegment) segmentWords {
	text := s.text
	w := segmentWords{links: map[string]bool{}}
	link := func(target string) {
		target, _ = strings.CutPrefix(strings.ToLower(target), "mailto:")
		w.links[strings.TrimRight(target, "/")] = true
	}
	if s.html {
		text = textOfHTML(text, func(href string) string {
			link(href)
			return ""
		})
	}
	text = textLink.ReplaceAllStringFunc(text, func(found string) string {
		target, rest := cutLinkEnd(found)
		link(target)
		return " " + rest
	})
	w.words = strings.FieldsFunc(strings.ToLower(text), func(r rune) bool {
		return unicode.IsSpace(r) || unicode.IsPunct(r) || unicode.IsControl(r) || unicode.In(r, unicode.Cf, unicode.Sm, unicode.Sk)
	})
	return w
}

// textLink is a web address in plain text, with whatever punctuation follows
// it: see cutLinkEnd.
var textLink = regexp.MustCompile("(?i)\\b(?:https?://|mailto:)[^\\s<>\"`]+")

// cutLinkEnd parts an address from the punctuation of the sentence around it.
// A closing bracket stays with an address that opens it. The brackets are
// counted once, so that a long run of them costs one pass.
func cutLinkEnd(found string) (target, rest string) {
	var count [256]int
	for i := range len(found) {
		count[found[i]]++
	}
	openerOf := [256]byte{')': '(', ']': '[', '}': '{'}
	end := len(found)
	for end > 0 {
		c := found[end-1]
		if opener := openerOf[c]; opener != 0 {
			if count[c] <= count[opener] {
				break
			}
			count[c]--
		} else if !strings.ContainsRune(".,;:!?'*", rune(c)) {
			break
		}
		end--
	}
	return found[:end], found[end:]
}

// joinPlain is the segments one after another, an empty line between them.
func joinPlain(segments []bodySegment) string {
	texts := make([]string, 0, len(segments))
	for _, s := range segments {
		text := s.text
		if s.html {
			text = textOfHTML(text, func(href string) string { return " <" + href + ">" })
		}
		texts = append(texts, trimBlankLines(text))
	}
	return strings.Join(texts, "\r\n\r\n") + "\r\n"
}

// trimBlankLines cuts the empty lines around a text, but not the spaces that
// indent its first line.
func trimBlankLines(s string) string {
	s = strings.TrimRightFunc(s, unicode.IsSpace)
	for {
		line, rest, found := strings.Cut(s, "\n")
		if !found || strings.TrimSpace(line) != "" {
			return s
		}
		s = rest
	}
}

// textOfHTML is a document as plain text. link is what follows the text of a
// link to a web or mail address that the text itself does not show.
//
// It reads the document as a list of tags, not as a tree, so that no nesting
// is too deep for it.
func textOfHTML(doc string, link func(href string) string) string {
	var out []byte
	pre, space, unseen := 0, false, ""
	var href string
	linkFrom := -1

	newlines := func() int {
		n := 0
		for n < len(out) && out[len(out)-1-n] == '\n' {
			n++
		}
		return n
	}
	// breakLine ends the line, and leaves blank lines empty after it.
	breakLine := func(blank int) {
		space = false
		if len(out) == 0 {
			return
		}
		for n := newlines(); n < 1+blank; n++ {
			out = append(out, '\n')
		}
	}
	write := func(text string) {
		if pre > 0 {
			out = append(out, strings.ReplaceAll(text, "\r\n", "\n")...)
			return
		}
		for _, r := range text {
			switch r {
			case ' ', '\t', '\r', '\n', '\f':
				space = true
				continue
			}
			if space && len(out) > 0 && out[len(out)-1] != '\n' {
				out = append(out, ' ')
			}
			space = false
			out = append(out, string(r)...)
		}
	}
	endLink := func() {
		if linkFrom >= 0 && !strings.Contains(string(out[min(linkFrom, len(out)):]), href) {
			out = append(out, link(href)...)
		}
		linkFrom = -1
	}

	z := html.NewTokenizer(strings.NewReader(doc))
	for {
		kind := z.Next()
		switch kind {
		case html.ErrorToken:
			endLink()
			return string(out)
		case html.TextToken:
			if unseen == "" {
				write(string(z.Text()))
			}
		case html.StartTagToken, html.SelfClosingTagToken:
			t := z.Token()
			switch t.DataAtom {
			case atom.Style, atom.Script, atom.Title:
				unseen = t.Data
			case atom.Br:
				space = false
				out = append(out, '\n')
			case atom.Hr:
				breakLine(0)
				out = append(out, "----------\n"...)
			case atom.Li:
				breakLine(0)
				out = append(out, "- "...)
			case atom.Td, atom.Th:
				space = true
			case atom.Img:
				write(attrOf(t, "alt"))
			case atom.A:
				endLink()
				if target := attrOf(t, "href"); textLink.MatchString(target) && textLink.FindStringIndex(target)[0] == 0 {
					href, linkFrom = target, len(out)
				}
			case atom.Pre:
				breakLine(1)
				if kind == html.StartTagToken {
					pre++
				}
			default:
				if blank, ok := blockTags[t.DataAtom]; ok {
					breakLine(blank)
				}
			}
		case html.EndTagToken:
			t := z.Token()
			if t.Data == unseen {
				unseen = ""
			}
			switch t.DataAtom {
			case atom.A:
				endLink()
			case atom.Pre:
				pre = max(pre-1, 0)
				breakLine(1)
			default:
				if blank, ok := blockTags[t.DataAtom]; ok {
					breakLine(blank)
				}
			}
		}
	}
}

// blockTags are the elements that begin and end a line, with the number of
// empty lines around each.
var blockTags = map[atom.Atom]int{
	atom.Address: 0, atom.Article: 0, atom.Aside: 0, atom.Blockquote: 1, atom.Center: 0, atom.Dd: 0,
	atom.Div: 0, atom.Dl: 1, atom.Dt: 0, atom.Fieldset: 0, atom.Figcaption: 0, atom.Figure: 1,
	atom.Footer: 0, atom.Form: 0, atom.H1: 1, atom.H2: 1, atom.H3: 1, atom.H4: 1, atom.H5: 1, atom.H6: 1,
	atom.Header: 0, atom.Li: 0, atom.Main: 0, atom.Nav: 0, atom.Ol: 0, atom.P: 1, atom.Section: 0,
	atom.Table: 0, atom.Tr: 0, atom.Ul: 0,
}

func attrOf(t html.Token, name string) string {
	for _, a := range t.Attr {
		if a.Key == name {
			return strings.TrimSpace(a.Val)
		}
	}
	return ""
}

// joinHTML is the segments as one document: the first one that is HTML, with
// what the others hold before and after its own content.
//
// Each document is read into a tree and written out again whole. Put together
// as text, one that leaves a comment, a style or a table open would take the
// texts after it in, and none of them would be seen.
func joinHTML(segments []bodySegment) string {
	docs := make([]*html.Node, len(segments))
	first := -1
	for i, s := range segments {
		if s.html {
			docs[i] = parseSegment(s.text)
			if first < 0 && docs[i] != nil {
				first = i
			}
		}
	}
	var doc *html.Node
	if first >= 0 {
		doc = docs[first]
	} else {
		// No HTML could be read as a tree: every text goes into a document
		// of alps's own.
		doc = parseSegment("")
	}
	head, body := childElement(doc, atom.Head), childElement(doc, atom.Body)
	before := body.FirstChild
	for i, s := range segments {
		if i == first {
			before = nil
			continue
		}
		var piece *html.Node
		if docs[i] != nil {
			piece = embeddedSegment(docs[i], head)
		} else {
			text := s.text
			if s.html {
				text = textOfHTML(text, func(href string) string { return " <" + href + ">" })
			}
			piece = plainSegment(text)
		}
		body.InsertBefore(piece, before)
	}
	var out strings.Builder
	if err := html.Render(&out, doc); err != nil {
		// Only a tree parseSegment does not make cannot be written.
		return "<pre>" + html.EscapeString(joinPlain(segments)) + "</pre>"
	}
	return out.String()
}

// parseSegment reads a document, and takes out of it what would be read
// another way once other texts follow it. It returns nil for one that cannot
// be read, as it is nested too deep, or that has frames for a body.
func parseSegment(text string) *html.Node {
	// The reader's frame runs no script, so it reads a <noscript> as markup.
	doc, err := html.ParseWithOptions(strings.NewReader(text), html.ParseOptionEnableScripting(false))
	if err != nil || childElement(doc, atom.Head) == nil || childElement(doc, atom.Body) == nil {
		return nil
	}
	var drop []*html.Node
	for n := range doc.Descendants() {
		switch {
		case n.Type == html.CommentNode:
			drop = append(drop, n)
		case n.Type != html.ElementNode || n.Namespace != "":
		case n.DataAtom == atom.Plaintext:
			// It has no end: all that follows it is its text.
			n.Data, n.DataAtom = "pre", atom.Pre
		case n.DataAtom == atom.Noscript:
			// Its text would be written unescaped.
			n.Data, n.DataAtom = "div", atom.Div
			if n.Parent.DataAtom == atom.Head {
				drop = append(drop, n)
			}
		}
	}
	for _, n := range drop {
		n.Parent.RemoveChild(n)
	}
	return doc
}

// childElement is the head or the body of a document.
func childElement(doc *html.Node, name atom.Atom) *html.Node {
	for root := range doc.ChildNodes() {
		if root.DataAtom != atom.Html {
			continue
		}
		for n := range root.ChildNodes() {
			if n.DataAtom == name {
				return n
			}
		}
	}
	return nil
}

// embeddedSegment is the content of doc's body in a block of its own, which
// takes the body's look. Its styles go into head.
func embeddedSegment(doc, head *html.Node) *html.Node {
	piece := &html.Node{Type: html.ElementNode, Data: "div", DataAtom: atom.Div}
	body := childElement(doc, atom.Body)
	for _, a := range body.Attr {
		switch a.Key {
		case "style", "class", "dir", "lang":
			piece.Attr = append(piece.Attr, a)
		}
	}
	for n := range moved(childElement(doc, atom.Head)) {
		if n.DataAtom == atom.Style || n.DataAtom == atom.Link {
			head.AppendChild(n)
		}
	}
	for n := range moved(body) {
		piece.AppendChild(n)
	}
	return piece
}

// moved takes the children of n out of it, one after another.
func moved(n *html.Node) func(yield func(*html.Node) bool) {
	return func(yield func(*html.Node) bool) {
		for child := n.FirstChild; child != nil; child = n.FirstChild {
			n.RemoveChild(child)
			if !yield(child) {
				return
			}
		}
	}
}

// plainSegment is a plain text as HTML: its lines and spaces kept, its web
// addresses links, and its direction that of its own first letter.
func plainSegment(text string) *html.Node {
	piece := &html.Node{Type: html.ElementNode, Data: "div", DataAtom: atom.Div, Attr: []html.Attribute{
		{Key: "dir", Val: "auto"},
		{Key: "style", Val: "white-space: pre-wrap; margin: 1em 0"},
	}}
	text = strings.ReplaceAll(trimBlankLines(text), "\r\n", "\n")
	for i, line := range strings.Split(text, "\n") {
		if i > 0 {
			piece.AppendChild(&html.Node{Type: html.ElementNode, Data: "br", DataAtom: atom.Br})
		}
		appendText := func(s string) {
			if s != "" {
				piece.AppendChild(&html.Node{Type: html.TextNode, Data: s})
			}
		}
		from := 0
		for _, at := range textLink.FindAllStringIndex(line, -1) {
			target, _ := cutLinkEnd(line[at[0]:at[1]])
			if target == "" {
				continue
			}
			appendText(line[from:at[0]])
			from = at[0] + len(target)
			a := &html.Node{Type: html.ElementNode, Data: "a", DataAtom: atom.A, Attr: []html.Attribute{{Key: "href", Val: target}}}
			a.AppendChild(&html.Node{Type: html.TextNode, Data: target})
			piece.AppendChild(a)
		}
		appendText(line[from:])
	}
	return piece
}

// idsNamedIn is a test of whether a body refers to a part by its Content-ID.
func idsNamedIn(body bodySegment) func(id string) bool {
	if !body.html {
		return func(string) bool { return false }
	}
	doc := strings.ToLower(html.UnescapeString(body.text))
	return func(id string) bool {
		rest := doc
		for found := id != ""; found; {
			_, rest, found = strings.Cut(rest, "cid:"+strings.ToLower(id))
			// The whole ID, not the start of a longer one.
			if found && (rest == "" || strings.ContainsRune("\"'` \t\r\n\f)<>,", rune(rest[0]))) {
				return true
			}
		}
		return false
	}
}
