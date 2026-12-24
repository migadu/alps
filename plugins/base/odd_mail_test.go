package alpsbase

import (
	"context"
	"fmt"
	"hash/fnv"
	"net/http"
	"slices"
	"strings"
	"testing"

	"github.com/migadu/go-imap"
	"github.com/migadu/go-imap/imapserver"
)

// oddMail is a message as some program writes it, and what the reader shows of
// it. Nothing a message holds may go missing: a part is in the body, or listed
// as an attachment, or another version of what is shown.
type oddMail struct {
	name string
	// mime is the message from its Content-Type on.
	mime string
	// html and text are the two views.
	html, text shownBody
	// files are the paths of the attachments listed, in both views.
	files []string
}

// shownBody is what a view shows: texts it has, in their order, and texts it
// does not have.
type shownBody struct {
	isHTML bool
	has    []string
	hasNot []string
}

func plainBody(has ...string) shownBody { return shownBody{has: has} }
func htmlBody(has ...string) shownBody  { return shownBody{isHTML: true, has: has} }

func (b shownBody) without(texts ...string) shownBody {
	b.hasNot = append(slices.Clone(b.hasNot), texts...)
	return b
}

// leaf is one MIME part: its header lines, and its body.
func leaf(header, body string) string {
	return strings.ReplaceAll(header, "\n", "\r\n") + "\r\n\r\n" + body
}

func plainPart(body string) string { return leaf("Content-Type: text/plain; charset=utf-8", body) }
func htmlPart(body string) string  { return leaf("Content-Type: text/html; charset=utf-8", body) }

// multipartOf is a multipart of the given subtype, and any parameters after it.
func multipartOf(subtype string, parts ...string) string {
	hash := fnv.New64a()
	fmt.Fprint(hash, subtype, parts)
	boundary := fmt.Sprintf("=_%x", hash.Sum64())
	subtype, params, _ := strings.Cut(subtype, ";")
	var b strings.Builder
	fmt.Fprintf(&b, "Content-Type: multipart/%s; boundary=\"%s\"", subtype, boundary)
	if params != "" {
		fmt.Fprintf(&b, "; %s", params)
	}
	b.WriteString("\r\n\r\nThis is a multi-part message in MIME format.\r\n")
	for _, p := range parts {
		fmt.Fprintf(&b, "--%s\r\n%s\r\n", boundary, p)
	}
	fmt.Fprintf(&b, "--%s--\r\n", boundary)
	return b.String()
}

const photoBytes = "Content-Transfer-Encoding: base64"

func photoPart(header string) string {
	return leaf("Content-Type: image/jpeg"+header+"\n"+photoBytes, "/9j/4AAQSkZJRg==")
}

var (
	namedPhoto = photoPart("; name=\"photo.jpg\"\nContent-Disposition: inline; filename=\"photo.jpg\"")
	footer     = plainPart("_______________\r\nEngines mailing list\r\nhttps://lists.example.org/engines\r\n")
)

func oddMails() []oddMail {
	const list = "Engines mailing list"
	return []oddMail{
		// Texts above and below what is sent with them.
		{
			name:  "text, photo, text",
			mime:  multipartOf("mixed", plainPart("Dear all,\r\n\r\nthe engine runs.\r\n"), namedPhoto, plainPart("Sent from my phone\r\n")),
			html:  plainBody("Dear all,", "the engine runs.", "Sent from my phone"),
			text:  plainBody("Dear all,", "the engine runs.", "Sent from my phone"),
			files: []string{"2"},
		},
		{
			name: "HTML, photo, HTML as one version",
			mime: multipartOf("alternative", plainPart("Above. Below."),
				multipartOf("mixed", htmlPart("<html><head><style>p{color:red}</style></head><body><p>Above</p></body></html>"), namedPhoto,
					htmlPart("<html><head><style>i{color:blue}</style></head><body dir=\"rtl\"><i>Below</i></body></html>"))),
			html:  htmlBody("color:red", "color:blue", "<p>Above</p>", `dir="rtl"`, "<i>Below</i>"),
			text:  plainBody("Above. Below.").without("<"),
			files: []string{"2.2"},
		},
		{
			name: "photo with an ID no HTML names, between two HTML texts",
			mime: multipartOf("mixed", htmlPart("<p>Above</p>"),
				photoPart("; name=\"a.jpg\"\nContent-Disposition: inline; filename=\"a.jpg\"\nContent-ID: <A1@phone>"), htmlPart("<p>Below</p>")),
			html:  htmlBody("Above", "Below"),
			text:  htmlBody("Above", "Below"),
			files: []string{"2"},
		},
		{
			name: "photo with an ID in a message with no HTML",
			mime: multipartOf("mixed", plainPart("Above"),
				photoPart("; name=\"a.jpg\"\nContent-Disposition: inline; filename=\"a.jpg\"\nContent-ID: <A1@phone>"), plainPart("Below")),
			html:  plainBody("Above", "Below"),
			text:  plainBody("Above", "Below"),
			files: []string{"2"},
		},
		{
			name:  "inline photo with neither name nor ID",
			mime:  multipartOf("mixed", plainPart("Above"), photoPart("\nContent-Disposition: inline"), plainPart("Below")),
			html:  plainBody("Above", "Below"),
			text:  plainBody("Above", "Below"),
			files: []string{"2"},
		},
		{
			name: "image the HTML shows",
			mime: multipartOf("mixed", multipartOf("related", htmlPart(`<p>Look: <img src="cid:logo@x"></p>`),
				photoPart("\nContent-Disposition: inline; filename=\"logo.jpg\"\nContent-ID: <logo@x>")), footer),
			html: htmlBody("Look:", "cid:logo@x", list),
			text: plainBody("Look:", list).without("<p>"),
		},
		{
			name: "image named by the second of two HTML texts",
			mime: multipartOf("mixed", htmlPart("<p>One</p>"), htmlPart(`<p>Two <img src="CID:logo@x"></p>`),
				photoPart("\nContent-Disposition: inline\nContent-ID: <logo@x>")),
			html: htmlBody("One", "Two"),
			text: htmlBody("One", "Two"),
		},
		{
			name: "image whose ID begins another's",
			mime: multipartOf("related", htmlPart(`<img src="cid:image10">`),
				photoPart("; name=one.jpg\nContent-Disposition: inline\nContent-ID: <image1>"),
				photoPart("; name=ten.jpg\nContent-Disposition: inline\nContent-ID: <image10>")),
			html:  htmlBody("cid:image10"),
			text:  htmlBody("cid:image10"),
			files: []string{"2"},
		},

		// Footers.
		{
			name: "mailing list footer after a plain text",
			mime: multipartOf("mixed", plainPart("Oil the gears.\r\n"), footer),
			html: plainBody("Oil the gears.", list),
			text: plainBody("Oil the gears.", list),
		},
		{
			name: "mailing list footer after two versions",
			mime: multipartOf("mixed", multipartOf("alternative", plainPart("Oil the gears, plainly."), htmlPart("<p>Oil the <b>gears</b></p>")), footer),
			html: htmlBody("<b>gears</b>", list, `<a href="https://lists.example.org/engines">`).without("plainly"),
			text: plainBody("Oil the gears, plainly.", list).without("<"),
		},
		{
			name: "mailing list footer after an HTML text",
			mime: multipartOf("mixed", htmlPart("<p>Oil the <b>gears</b> &amp; <a href=\"https://oil.example.org/\">order</a></p>"), footer),
			html: htmlBody("<b>gears</b>", list),
			text: plainBody("Oil the gears & order", "https://oil.example.org/", list).without("<b>"),
		},
		{
			name: "disclaimer put before the message",
			mime: multipartOf("mixed", plainPart("[EXTERNAL] Take care.\r\n"), multipartOf("alternative", plainPart("Hello"), htmlPart("<p>Hello</p>"))),
			html: htmlBody("[EXTERNAL] Take care.", "<p>Hello</p>"),
			text: plainBody("[EXTERNAL] Take care.", "Hello").without("<"),
		},
		{
			name: "footer around a forwarded message",
			mime: multipartOf("mixed", plainPart("See below."), leaf("Content-Type: message/rfc822",
				"From: mary@remote.test\r\nSubject: Inner\r\nContent-Type: text/plain\r\n\r\nInner text\r\n"), footer),
			html:  plainBody("See below.", list).without("Inner text"),
			text:  plainBody("See below.", list).without("Inner text"),
			files: []string{"2"},
		},

		// Files that are texts.
		{
			name:  "text file sent inline after the text",
			mime:  multipartOf("mixed", plainPart("The notes."), leaf("Content-Type: text/plain; name=\"notes.txt\"\nContent-Disposition: inline; filename=\"notes.txt\"", "secret of steam")),
			html:  plainBody("The notes.").without("steam"),
			text:  plainBody("The notes.").without("steam"),
			files: []string{"2"},
		},
		{
			name:  "text file sent inline before the text",
			mime:  multipartOf("mixed", leaf("Content-Type: text/plain\nContent-Disposition: inline; filename=\"notes.txt\"", "secret of steam"), plainPart("The notes.")),
			html:  plainBody("The notes.").without("steam"),
			text:  plainBody("The notes.").without("steam"),
			files: []string{"1"},
		},
		{
			name:  "HTML file attached to a plain text",
			mime:  multipartOf("mixed", plainPart("The page."), leaf("Content-Type: text/html; name=\"page.html\"\nContent-Disposition: attachment; filename=\"page.html\"", "<p>steam</p>")),
			html:  plainBody("The page.").without("steam"),
			text:  plainBody("The page.").without("steam"),
			files: []string{"2"},
		},
		{
			name: "body with a name in its Content-Type",
			mime: multipartOf("mixed", leaf("Content-Type: text/plain; name=\"message.txt\"", "The body."), footer),
			html: plainBody("The body.", list),
			text: plainBody("The body.", list),
		},
		{
			name: "versions with names",
			mime: multipartOf("alternative", leaf("Content-Type: text/plain; name=\"a.txt\"\nContent-Disposition: inline; filename=\"a.txt\"", "Plainly"),
				leaf("Content-Type: text/html; name=\"a.html\"\nContent-Disposition: inline; filename=\"a.html\"", "<p>Richly</p>")),
			html: htmlBody("<p>Richly</p>").without("Plainly"),
			text: plainBody("Plainly").without("Richly"),
		},
		{
			name:  "nothing but a named inline text",
			mime:  multipartOf("mixed", leaf("Content-Type: text/plain\nContent-Disposition: inline; filename=\"report.txt\"", "All well."), namedPhoto),
			html:  plainBody("All well."),
			text:  plainBody("All well."),
			files: []string{"2"},
		},
		{
			name:  "text with a disposition no standard has",
			mime:  multipartOf("mixed", plainPart("The body."), leaf("Content-Type: text/plain\nContent-Disposition: x-later", "steam")),
			html:  plainBody("The body.").without("steam"),
			text:  plainBody("The body.").without("steam"),
			files: []string{"2"},
		},
		{
			name:  "attachment with no name",
			mime:  multipartOf("mixed", plainPart("The body."), leaf("Content-Type: text/plain\nContent-Disposition: attachment", "steam")),
			html:  plainBody("The body.").without("steam"),
			text:  plainBody("The body.").without("steam"),
			files: []string{"2"},
		},

		// A mixed where an alternative was meant.
		{
			name: "the same text twice in a mixed",
			mime: multipartOf("mixed", plainPart("Hi!\r\nHow are you?\r\nHere is the link you wanted:\r\nhttps://www.example.org\r\n"),
				htmlPart("<html><head></head><body><p>Hi!<br>How are you?<br>Here is the <a href=\"https://www.example.org/\">link</a> you wanted:</p></body></html>")),
			html: htmlBody("How are you?").without("pre-wrap"),
			text: plainBody("How are you?", "https://www.example.org").without("How are you?\nHere", "<p>"),
		},
		{
			name: "another text as HTML in a mixed",
			mime: multipartOf("mixed", plainPart("Yes, on Monday."), htmlPart("<p>Will the engine be ready, yes or no? On which day, Monday or later?</p>")),
			html: htmlBody("Yes, on Monday.", "Will the engine be ready"),
			text: plainBody("Yes, on Monday.", "Will the engine be ready").without("<p>"),
		},
		{
			name: "a link only one of the two has",
			mime: multipartOf("mixed", plainPart("Order the oil here"), htmlPart("<a href=\"https://oil.example.org\">Order the oil here</a>")),
			html: htmlBody("https://oil.example.org").without("pre-wrap"),
			text: plainBody("Order the oil here", "https://oil.example.org"),
		},

		// Versions.
		{
			name: "versions in the wrong order",
			mime: multipartOf("alternative", htmlPart("<p>Richly</p>"), plainPart("Plainly")),
			html: htmlBody("<p>Richly</p>").without("Plainly"),
			text: plainBody("Plainly").without("Richly"),
		},
		{
			name: "types in capitals",
			mime: multipartOf("ALTERNATIVE", leaf("Content-Type: TEXT/PLAIN", "Plainly"), leaf("Content-Type: Text/HTML", "<p>Richly</p>")),
			html: htmlBody("<p>Richly</p>").without("Plainly"),
			text: plainBody("Plainly").without("Richly"),
		},
		{
			name: "a version alps does not know",
			mime: multipartOf("alternative", plainPart("Plainly"), htmlPart("<p>Richly</p>"), leaf("Content-Type: text/x-amp-html", "<html amp4email>Amply</html>")),
			html: htmlBody("<p>Richly</p>").without("Amply"),
			text: plainBody("Plainly").without("Amply"),
		},
		{
			name:  "an invitation as a third version",
			mime:  multipartOf("mixed", multipartOf("alternative", plainPart("Plainly"), htmlPart("<p>Richly</p>"), leaf("Content-Type: text/calendar; method=REQUEST", "BEGIN:VCALENDAR\r\nEND:VCALENDAR")), leaf("Content-Type: application/ics; name=\"invite.ics\"\nContent-Disposition: attachment; filename=\"invite.ics\"", "BEGIN:VCALENDAR\r\nEND:VCALENDAR")),
			html:  htmlBody("<p>Richly</p>").without("VCALENDAR"),
			text:  plainBody("Plainly").without("VCALENDAR"),
			files: []string{"2"},
		},
		{
			name: "an empty HTML version",
			mime: multipartOf("alternative", plainPart("Plainly"), htmlPart("<html><head><title>x</title><style>p{}</style></head><body>&nbsp;<br></body></html>")),
			html: plainBody("Plainly"),
			text: plainBody("Plainly"),
		},
		{
			name: "an empty plain version",
			mime: multipartOf("alternative", plainPart(" \r\n"), htmlPart("<p>Richly</p>")),
			html: htmlBody("<p>Richly</p>"),
			text: htmlBody("<p>Richly</p>"),
		},
		{
			name: "one version",
			mime: multipartOf("alternative", plainPart("Plainly")),
			html: plainBody("Plainly"),
			text: plainBody("Plainly"),
		},

		// multipart/related.
		{
			name: "image first in a related",
			mime: multipartOf("related", photoPart("\nContent-Disposition: inline\nContent-ID: <logo@x>"), htmlPart(`<p>Look: <img src="cid:logo@x"></p>`)),
			html: htmlBody("Look:"),
			text: htmlBody("Look:"),
		},
		{
			name: "root named by start",
			mime: multipartOf("related; start=\"<root@x>\"", leaf("Content-Type: text/html\nContent-ID: <frame@x>", "<p>A frame</p>"),
				leaf("Content-Type: text/html\nContent-ID: <root@x>", "<p>The root</p>")),
			html:  htmlBody("The root").without("A frame"),
			text:  htmlBody("The root").without("A frame"),
			files: []string{"1"},
		},
		{
			name: "text without an ID in a related",
			mime: multipartOf("related", htmlPart(`<p>Look: <img src="cid:logo@x"></p>`), photoPart("\nContent-Disposition: inline\nContent-ID: <logo@x>"), footer),
			html: htmlBody("Look:", list),
			text: plainBody("Look:", list),
		},
		{
			name: "every part with an ID, HTML after its plain text in a related",
			mime: multipartOf("related", leaf("Content-Type: text/plain\nContent-ID: <1@x>", "Notes on steam"), leaf("Content-Type: text/html\nContent-ID: <2@x>", "<p>A page about looms</p>")),
			html: htmlBody("Notes on steam", "A page about looms"),
			text: plainBody("Notes on steam", "A page about looms"),
		},

		// Other containers.
		{
			name:  "signed",
			mime:  multipartOf("signed; micalg=pgp-sha256; protocol=\"application/pgp-signature\"", multipartOf("mixed", plainPart("I say so."), plainPart("Twice.")), leaf("Content-Type: application/pgp-signature; name=\"signature.asc\"", "-----BEGIN PGP SIGNATURE-----")),
			html:  plainBody("I say so.", "Twice.").without("SIGNATURE"),
			text:  plainBody("I say so.", "Twice.").without("SIGNATURE"),
			files: []string{"2"},
		},
		{
			name: "signed, with a mailing list footer outside",
			mime: multipartOf("mixed", multipartOf("signed", multipartOf("alternative", plainPart("Plainly"), htmlPart("<p>Richly</p>")), leaf("Content-Type: application/pgp-signature", "x")), footer),
			html: htmlBody("Richly", list), text: plainBody("Plainly", list),
			files: []string{"1.2"},
		},
		{
			name: "delivery report",
			mime: multipartOf("report; report-type=delivery-status", plainPart("It was not delivered."),
				leaf("Content-Type: message/delivery-status", "Reporting-MTA: dns; mx.example.org\r\n\r\nAction: failed\r\n"),
				leaf("Content-Type: text/rfc822-headers", "Subject: Gears\r\n")),
			html:  plainBody("It was not delivered.").without("Gears"),
			text:  plainBody("It was not delivered.").without("Gears"),
			files: []string{"2", "3"},
		},
		{
			name: "a subtype of multipart no standard has",
			mime: multipartOf("x-parcel", plainPart("One"), multipartOf("parallel", plainPart("Two"), plainPart("Three"))),
			html: plainBody("One", "Two", "Three"),
			text: plainBody("One", "Two", "Three"),
		},
		{
			name: "deeply nested",
			mime: multipartOf("mixed", multipartOf("mixed", multipartOf("related", multipartOf("alternative", plainPart("Plainly"), multipartOf("mixed", multipartOf("related", htmlPart("<p>Richly</p>")), htmlPart("<p>and more</p>"))))), footer, plainPart("The end")),
			html: htmlBody("Richly", "and more", list, "The end").without("Plainly"),
			text: plainBody("Plainly", list, "The end").without("Richly"),
		},

		// Text of other types.
		{
			name: "nothing but a text of a type alps does not know",
			mime: multipartOf("mixed", leaf("Content-Type: text/markdown", "# Steam")),
			html: plainBody("# Steam"),
			text: plainBody("# Steam"),
		},
		{
			name:  "a text of another type beside the body",
			mime:  multipartOf("mixed", plainPart("The change."), leaf("Content-Type: text/x-patch\nContent-Disposition: inline", "+steam")),
			html:  plainBody("The change.").without("+steam"),
			text:  plainBody("The change.").without("+steam"),
			files: []string{"2"},
		},
		{
			name:  "an unnamed calendar beside the body",
			mime:  multipartOf("mixed", plainPart("Come."), leaf("Content-Type: text/calendar", "BEGIN:VCALENDAR\r\nEND:VCALENDAR")),
			html:  plainBody("Come.").without("VCALENDAR"),
			text:  plainBody("Come.").without("VCALENDAR"),
			files: []string{"2"},
		},

		// Texts hard to read or to put together.
		{
			name: "each text in its own charset",
			mime: multipartOf("mixed", leaf("Content-Type: text/plain; charset=iso-8859-1", "caf\xe9"),
				leaf("Content-Type: text/plain; charset=utf-8\nContent-Transfer-Encoding: quoted-printable", "gr=C3=BC=C3=9Fe"),
				leaf("Content-Type: text/html; charset=windows-1251\nContent-Transfer-Encoding: base64", "PHA+z/Do4uXyPC9wPg==")),
			html: htmlBody("café", "grüße", "Привет"),
			text: plainBody("café", "grüße", "Привет"),
		},
		{
			name: "one text in a charset alps does not know",
			mime: multipartOf("mixed", leaf("Content-Type: text/plain; charset=x-steam", "stored bytes"), plainPart("The rest")),
			html: plainBody("stored bytes", "The rest"),
			text: plainBody("stored bytes", "The rest"),
		},
		{
			name: "one text under a transfer encoding alps does not know",
			mime: multipartOf("mixed", plainPart("The start"), leaf("Content-Type: text/plain\nContent-Transfer-Encoding: x-steam", "stored bytes")),
			html: plainBody("The start", "stored bytes"),
			text: plainBody("The start", "stored bytes"),
		},
		{
			name: "HTML that never ends, before a footer",
			mime: multipartOf("mixed", htmlPart("<table><tr><td><b>Gears<!-- no end"), footer),
			html: htmlBody("Gears", list),
			text: plainBody("Gears", list),
		},
		{
			name: "empty texts around the body",
			mime: multipartOf("mixed", plainPart("\r\n"), htmlPart("<p>The <b>body</b></p>"), htmlPart("<html><head></head><body></body></html>"), plainPart("")),
			html: htmlBody("<p>The <b>body</b></p>").without("<html>", "pre-wrap"),
			text: htmlBody("<p>The <b>body</b></p>").without("<html>", "pre-wrap"),
		},
		{
			name: "no text at all",
			mime: multipartOf("mixed", plainPart(" "), plainPart(""), namedPhoto),
			html: plainBody(), text: plainBody(),
			files: []string{"3"},
		},

		// Structures cut short.
		{
			name: "no closing boundary",
			mime: strings.TrimSuffix(strings.TrimSpace(multipartOf("mixed", plainPart("One"), plainPart("Two"))), "--"),
			html: plainBody("One", "Two"),
			text: plainBody("One", "Two"),
		},
		{
			name: "a boundary that never comes",
			mime: "Content-Type: multipart/mixed; boundary=none\r\n\r\nThe text all the same.\r\n",
			html: plainBody("The text all the same."),
			text: plainBody("The text all the same."),
		},
		{
			name: "no Content-Type on any part",
			mime: multipartOf("mixed", "\r\nOne", "\r\nTwo"),
			html: plainBody("One", "Two"),
			text: plainBody("One", "Two"),
		},

		// Messages of one part, answered as they are written.
		{
			name: "one plain text", mime: plainPart("  Indented.\r\n\r\n\r\n"),
			html: plainBody("  Indented.\r\n\r\n\r\n"), text: plainBody("  Indented.\r\n\r\n\r\n"),
		},
		{
			name: "one HTML text", mime: htmlPart("<p>Open <!-- kept -->"),
			html: htmlBody("<p>Open <!-- kept -->").without("<html>"), text: htmlBody("<p>Open <!-- kept -->").without("<html>"),
		},
		{
			name: "one calendar", mime: leaf("Content-Type: text/calendar", "BEGIN:VCALENDAR\r\nEND:VCALENDAR"),
			html: plainBody("BEGIN:VCALENDAR"), text: plainBody("BEGIN:VCALENDAR"),
		},
	}
}

func (m oddMail) raw() string {
	return "From: Charles <charles@remote.test>\r\nTo: " + testUser + "\r\nSubject: " + m.name + "\r\n" +
		"Date: Tue, 03 Jan 2006 15:04:05 +0000\r\nMIME-Version: 1.0\r\n" + m.mime
}

// openedOddMail is what the reader is answered.
type openedOddMail struct {
	Part *struct {
		MIMEType string
		Path     []int
	}
	Body        *string
	Attachments []struct{ Path []int }
	HasHTML     bool
	HasText     bool
}

func (m oddMail) check(t *testing.T, s *testServer, uid, view string) {
	t.Helper()
	r := s.do("GET", "/mailboxes/INBOX/messages/"+uid+"?view="+view, nil)
	s.expect(r, http.StatusOK)
	var opened openedOddMail
	r.json(t, &opened)

	want := m.html
	if view == "text" {
		want = m.text
	}
	if opened.Part == nil || opened.Body == nil {
		t.Fatalf("%s view: the answer has no body: %s", view, r.body)
	}
	kind := "text"
	if want.isHTML {
		kind = "HTML"
	}
	if isHTML := strings.EqualFold(opened.Part.MIMEType, "text/html"); isHTML != want.isHTML {
		t.Errorf("%s view: the body is given as %s, want %s", view, opened.Part.MIMEType, kind)
	}
	rest := *opened.Body
	for _, text := range want.has {
		_, after, found := strings.Cut(rest, text)
		if !found {
			t.Errorf("%s view: %q is not in the body, or not in its place:\n%s", view, text, *opened.Body)
			continue
		}
		rest = after
	}
	for _, text := range want.hasNot {
		if strings.Contains(*opened.Body, text) {
			t.Errorf("%s view: %q is in the body:\n%s", view, text, *opened.Body)
		}
	}
	var listed []string
	for _, a := range opened.Attachments {
		listed = append(listed, formatPartPath(a.Path))
	}
	if !slices.Equal(listed, m.files) {
		t.Errorf("%s view: the attachments are parts %v, want %v", view, listed, m.files)
	}
	if opened.HasHTML == false && want.isHTML {
		t.Errorf("%s view: the message is said to have no HTML", view)
	}
	if opened.HasText == false && !want.isHTML {
		t.Errorf("%s view: the message is said to have no plain text", view)
	}
}

// openOddMails opens every message of the table in both views.
func openOddMails(t *testing.T, s *testServer, mails []oddMail) {
	uids := map[string]string{}
	for page := 0; ; page++ {
		r := s.do("GET", fmt.Sprintf("/mailboxes/INBOX?page=%d", page), nil)
		s.expect(r, http.StatusOK)
		var listed mailboxPage
		r.json(t, &listed)
		if len(listed.Messages) == 0 {
			break
		}
		for _, m := range listed.Messages {
			uids[m.Envelope.Subject] = m.UID
		}
	}
	for _, m := range mails {
		t.Run(m.name, func(t *testing.T) {
			uid := uids[m.name]
			if uid == "" {
				t.Fatal("the message is not listed")
			}
			m.check(t, s, uid, "html")
			m.check(t, s, uid, "text")
		})
	}
}

// Every part of a message is shown or listed, however the message is built.
// Of the texts of a multipart/mixed, only the last was shown, and the others
// were nowhere: a letter with a photo in it opened as the signature under the
// photo, or as nothing when that was empty.
func TestHTTP_OddMailIsShownWhole(t *testing.T) {
	mails := oddMails()
	t.Run("imap", func(t *testing.T) {
		t.Parallel()
		ps := newPartsServer(t, testUser)
		for _, m := range mails {
			ps.deliver(testUser, "INBOX", m.raw())
		}
		ps.login()
		openOddMails(t, ps.testServer, mails)
	})
	t.Run("maildir", func(t *testing.T) {
		t.Parallel()
		s := newTestServer(t)
		for _, m := range mails {
			if _, _, _, err := s.store.AppendMessage("INBOX", rawMessage(m.raw()), 0); err != nil {
				t.Fatal(err)
			}
		}
		s.login()
		openOddMails(t, s, mails)
	})
}

// photoLetter is a text around a photo, with a mailing list's footer.
var photoLetter = oddMail{name: "Letter", mime: multipartOf("mixed", plainPart("Above\n"), namedPhoto,
	leaf("Content-Type: text/plain; charset=utf-8\nContent-Transfer-Encoding: base64", "QmVsb3cNCg=="), footer)}

// openedText opens the message as the reader does, and answers its body.
func openedText(t *testing.T, s *testServer, uid, view string) (string, []string) {
	t.Helper()
	r := s.do("GET", "/mailboxes/INBOX/messages/"+uid+"?view="+view, nil)
	s.expect(r, http.StatusOK)
	var opened openedOddMail
	r.json(t, &opened)
	if opened.Body == nil {
		t.Fatalf("the answer has no body: %s", r.body)
	}
	var files []string
	for _, a := range opened.Attachments {
		files = append(files, formatPartPath(a.Path))
	}
	return *opened.Body, files
}

const photoLetterText = "Above\r\n\r\nBelow\r\n\r\n_______________\r\nEngines mailing list\r\nhttps://lists.example.org/engines\r\n"

// A body of several parts is read in one FETCH, as one of one part is, and
// not at all once the session holds it, in either view.
func TestHTTP_ABodyOfSeveralPartsIsOneFetch(t *testing.T) {
	for _, binary := range []bool{false, true} {
		t.Run(fmt.Sprintf("binary=%v", binary), func(t *testing.T) {
			caps := imap.CapSet{imap.CapIMAP4rev1: {}}
			if binary {
				caps[imap.CapBinary] = struct{}{}
			}
			ps := newPartsServerWith(t, caps, testUser)
			ps.deliver(testUser, "INBOX", photoLetter.raw())
			ps.login()
			if sent := ps.openListed("html"); sent["FETCH"] != 1 {
				t.Errorf("opening the message sent %v, want one FETCH", sent)
			}
			before := ps.commands.snapshot()
			for _, view := range []string{"html", "text"} {
				if got, _ := openedText(t, ps.testServer, "1", view); got != photoLetterText {
					t.Errorf("%s view: the body reads %q, want %q", view, got, photoLetterText)
				}
			}
			if sent := ps.commands.since(before)["FETCH"]; sent != 0 {
				t.Errorf("opening the message again sent %d FETCH, want none", sent)
			}

			// With one part gone from the cache, the body is read again whole.
			ps.forget("message:INBOX:1:[3]")
			before = ps.commands.snapshot()
			if got, _ := openedText(t, ps.testServer, "1", "html"); got != photoLetterText {
				t.Errorf("the body reads %q without a part in the cache", got)
			}
			if sent := ps.commands.since(before)["FETCH"]; sent != 1 {
				t.Errorf("reading the body again sent %d FETCH, want one", sent)
			}

			// Its parts are kept as /raw reads them.
			r := ps.do("GET", "/mailboxes/INBOX/messages/1/raw?part=3", nil)
			ps.expect(r, http.StatusOK)
			if string(r.body) != "Below\r\n" {
				t.Errorf("/raw?part=3 reads %q", r.body)
			}
		})
	}
}

// From a link, which no listing has read, and from a server that will not
// send the parts as BINARY.
func TestHTTP_ABodyOfSeveralPartsOpensFromALink(t *testing.T) {
	t.Run("stored", func(t *testing.T) {
		ps := newPartsServer(t, testUser)
		ps.deliver(testUser, "INBOX", photoLetter.raw())
		ps.login()
		if got, _ := openedText(t, ps.testServer, "1", "html"); got != photoLetterText {
			t.Errorf("the body reads %q, want %q", got, photoLetterText)
		}
	})
	t.Run("binary refused", func(t *testing.T) {
		s := newIMAPTestServerWith(t, imap.CapSet{imap.CapIMAP4rev1: {}, imap.CapBinary: {}},
			func(session imapserver.Session) imapserver.Session { return refusesBinary{session} }, photoLetter.raw())
		s.login()
		if got, _ := openedText(t, s, "1", "html"); got != photoLetterText {
			t.Errorf("the body reads %q, want %q", got, photoLetterText)
		}
	})
}

// withholdsPart is a session that answers a FETCH without part 3.
type withholdsPart struct{ imapserver.Session }

func (s withholdsPart) Fetch(ctx context.Context, w *imapserver.FetchWriter, numSet imap.NumSet, options *imap.FetchOptions) error {
	kept := *options
	kept.BodySection = slices.DeleteFunc(slices.Clone(options.BodySection), func(section *imap.FetchItemBodySection) bool {
		return slices.Equal(section.Part, []int{3})
	})
	return s.Session.Fetch(ctx, w, numSet, &kept)
}

// A part of the body the server does not send does not keep the others from
// being shown, and is listed, so that the reader knows of it.
func TestHTTP_APartOfTheBodyThatCannotBeReadIsListed(t *testing.T) {
	s := newIMAPTestServerWith(t, imap.CapSet{imap.CapIMAP4rev1: {}},
		func(session imapserver.Session) imapserver.Session { return withholdsPart{session} }, photoLetter.raw())
	s.login()
	got, files := openedText(t, s, "1", "html")
	if want := strings.Replace(photoLetterText, "Below\r\n\r\n", "", 1); got != want {
		t.Errorf("the body reads %q, want %q", got, want)
	}
	if !slices.Equal(files, []string{"2", "3"}) {
		t.Errorf("the attachments are parts %v, want the photo and the text not read", files)
	}
}

// A message may hold more texts than one FETCH names.
func TestHTTP_AMessageOfManyTextsOpens(t *testing.T) {
	var parts []string
	for i := range 300 {
		parts = append(parts, plainPart(fmt.Sprintf("Text %d.", i)))
	}
	ps := newPartsServer(t, testUser)
	ps.deliver(testUser, "INBOX", oddMail{name: "Many", mime: multipartOf("mixed", parts...)}.raw())
	ps.login()
	got, files := openedText(t, ps.testServer, "1", "html")
	shown := strings.Count(got, "Text ")
	if shown < 10 || shown+len(files) != len(parts) {
		t.Errorf("%d texts are shown and %d listed, of %d", shown, len(files), len(parts))
	}
}
