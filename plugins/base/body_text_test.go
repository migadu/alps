package alpsbase

import (
	"strings"
	"testing"
	"time"

	"golang.org/x/net/html"
)

func TestJoinBody(t *testing.T) {
	plain := func(s string) bodySegment { return bodySegment{text: s} }
	markup := func(s string) bodySegment { return bodySegment{text: s, html: true} }
	for _, tc := range []struct {
		name       string
		segments   []bodySegment
		html, text string // each view, HTML begun with "<"
	}{
		{"nothing", nil, "", ""},
		{"one text", []bodySegment{plain("\r\n  a \r\n\r\n")}, "\r\n  a \r\n\r\n", "\r\n  a \r\n\r\n"},
		{"two texts", []bodySegment{plain("a\r\n\r\n"), plain("\r\n  b")}, "a\r\n\r\n  b\r\n", "a\r\n\r\n  b\r\n"},
		{"blank texts", []bodySegment{plain(" "), plain("a"), plain("\u200b\r\n")}, "a", "a"},
		{"blank texts only", []bodySegment{plain(" "), markup("<p></p>")}, " ", " "},
		{
			"plain text around HTML",
			[]bodySegment{plain("a <b>\r\n b  c"), markup("<p>d</p>"), plain("e")},
			`<html><head></head><body><div dir="auto" style="white-space: pre-wrap; margin: 1em 0">a &lt;b&gt;<br/> b  c</div>` +
				`<p>d</p><div dir="auto" style="white-space: pre-wrap; margin: 1em 0">e</div></body></html>`,
			"a <b>\r\n b  c\r\n\r\nd\r\n\r\ne\r\n",
		},
		{
			"links in a plain text",
			[]bodySegment{markup("<p>d</p>"), plain("See (https://x.example/a_(b)?c=1&d=2), or <http://y.example>.")},
			`<html><head></head><body><p>d</p><div dir="auto" style="white-space: pre-wrap; margin: 1em 0">` +
				`See (<a href="https://x.example/a_(b)?c=1&amp;d=2">https://x.example/a_(b)?c=1&amp;d=2</a>), or &lt;` +
				`<a href="http://y.example">http://y.example</a>&gt;.</div></body></html>`,
			"d\r\n\r\nSee (https://x.example/a_(b)?c=1&d=2), or <http://y.example>.\r\n",
		},
		{
			"two documents",
			[]bodySegment{
				markup(`<!DOCTYPE html><html lang="en"><head><title>1</title><style>p{color:red}</style></head><body class="a"><p>d</p></body></html>`),
				markup(`<html><head><title>2</title><style>i{color:blue}</style></head><body style="color:green" bgcolor="black"><i>e</i></body></html>`),
			},
			`<!DOCTYPE html><html lang="en"><head><title>1</title><style>p{color:red}</style><style>i{color:blue}</style></head>` +
				`<body class="a"><p>d</p><div style="color:green"><i>e</i></div></body></html>`,
			`<!DOCTYPE html><html lang="en"><head><title>1</title><style>p{color:red}</style><style>i{color:blue}</style></head>` +
				`<body class="a"><p>d</p><div style="color:green"><i>e</i></div></body></html>`,
		},
		{"the same text twice", []bodySegment{plain("Dear Ada,\r\nit runs."), markup("<p>Dear Ada,<br>it <b>runs</b>.</p>")}, "<p>Dear Ada,<br>it <b>runs</b>.</p>", "Dear Ada,\r\nit runs."},
		{"the same text twice, HTML first", []bodySegment{markup("<p>It <b>runs</b>.</p>"), plain("It runs.")}, "<p>It <b>runs</b>.</p>", "It runs."},
		{"the same text twice, and another", []bodySegment{plain("It runs."), markup("<p>It runs.</p>"), plain("Ada")},
			`<html><head></head><body><p>It runs.</p><div dir="auto" style="white-space: pre-wrap; margin: 1em 0">Ada</div></body></html>`, "It runs.\r\n\r\nAda\r\n"},
		{"the same text twice, both plain", []bodySegment{plain("Cheers"), plain("Cheers")}, "Cheers\r\n\r\nCheers\r\n", "Cheers\r\n\r\nCheers\r\n"},
		{"more in the plain text", []bodySegment{plain("It runs well today."), markup("<b>It runs well</b>")},
			`<html><head></head><body><div dir="auto" style="white-space: pre-wrap; margin: 1em 0">It runs well today.</div><b>It runs well</b></body></html>`, "It runs well today."},
		{"another number", []bodySegment{plain("Pay €5"), markup("<b>Pay €50</b>")},
			`<html><head></head><body><div dir="auto" style="white-space: pre-wrap; margin: 1em 0">Pay €5</div><b>Pay €50</b></body></html>`, "Pay €5\r\n\r\nPay €50\r\n"},
		{"nothing but signs", []bodySegment{plain("..."), markup("!!!")},
			`<html><head></head><body><div dir="auto" style="white-space: pre-wrap; margin: 1em 0">...</div>!!!</body></html>`, "...\r\n\r\n!!!\r\n"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			for _, view := range []struct {
				preferHTML bool
				want       string
			}{{true, tc.html}, {false, tc.text}} {
				got, isHTML := joinBody(tc.segments, view.preferHTML)
				if got != view.want {
					t.Errorf("HTML view %v:\n got %q\nwant %q", view.preferHTML, got, view.want)
				}
				if want := strings.HasPrefix(view.want, "<"); isHTML != want {
					t.Errorf("HTML view %v: given as HTML %v, want %v", view.preferHTML, isHTML, want)
				}
			}
		})
	}
}

func TestTextOfHTML(t *testing.T) {
	for doc, want := range map[string]string{
		"":                                    "",
		"a  b\n c":                            "a b c",
		"a<br>b<br/>c":                        "a\nb\nc",
		"<p>a</p><p>b":                        "a\n\nb",
		"<div>a</div>b":                       "a\nb",
		"<div><div>a</div></div><div>b</div>": "a\nb\n",
		"<title>t</title><style>s{}</style><script>x()</script>a": "a",
		"<!-- a -->b &amp; c&nbsp;d":                              "b & c\u00a0d",
		"<ul><li>a<li>b</ul>":                                     "- a\n- b\n",
		"<table><tr><td>a</td><td>b</td></tr><tr><td>c</table>":   "a b\nc\n",
		"a <pre>  b\r\n   c</pre> d":                              "a\n\n  b\n   c\n\nd",
		`<a href="https://x.example">here</a>.`:                   "here <https://x.example>.",
		`<a href="https://x.example">https://x.example</a>`:       "https://x.example",
		`<a href="#top">up</a> <a href="javascript:x()">x</a>`:    "up x",
		`<a href="mailto:ada@x.example">Ada`:                      "Ada <mailto:ada@x.example>",
		`<img src="cid:x" alt="A chart"> <img src="y">`:           "A chart",
		"a<hr>b": "a\n----------\nb",
	} {
		if got := textOfHTML(doc, func(href string) string { return " <" + href + ">" }); got != want {
			t.Errorf("%s:\n got %q\nwant %q", doc, got, want)
		}
	}
}

func TestBlankHTML(t *testing.T) {
	for doc, want := range map[string]bool{
		"": true,
		"<html><head><title>Gears</title><style>p{}</style></head><body><p>&nbsp;</p>\r\n<!-- x --></body></html>": true,
		"<p>&zwnj;&#847;</p>":                true,
		`<a href="https://x.example"></a>`:   true,
		"<p>.</p>":                           false,
		`<img src="cid:x">`:                  false,
		"<hr>":                               false,
		`<table background="cid:x"></table>`: false,
		`<div style="background-image: URL(cid:x)"></div>`:            false,
		`<style>div{background:url(https://x.example/a.png)}</style>`: false,
		"<style>p{}</style>a": false,
	} {
		if got := blankHTML(doc); got != want {
			t.Errorf("%s: blank %v, want %v", doc, got, want)
		}
	}
}

// A run of brackets after an address is trimmed in one pass: counted again for
// each one, a megabyte of them held the reader for half a minute.
func TestALongRunOfBracketsCostsOnePass(t *testing.T) {
	start := time.Now()
	run := bodySegment{text: "https://x.example/" + strings.Repeat(")", 1<<20)}
	joined, _ := joinBody([]bodySegment{run, {text: "<p>a</p>", html: true}}, true)
	if !strings.Contains(joined, `<a href="https://x.example/">`) {
		t.Error("the address is not a link")
	}
	if took := time.Since(start); took > 5*time.Second {
		t.Errorf("the body took %v to put together", took)
	}
}

// visibleText is what a browser that runs no script shows of a document.
func visibleText(t *testing.T, doc string) string {
	t.Helper()
	root, err := html.ParseWithOptions(strings.NewReader(doc), html.ParseOptionEnableScripting(false))
	if err != nil {
		t.Fatalf("the document cannot be read: %v", err)
	}
	var b strings.Builder
	for n := range root.Descendants() {
		if n.Type != html.TextNode {
			continue
		}
		hidden := false
		for p := range n.Ancestors() {
			switch p.Data {
			case "style", "script", "title", "template", "head", "iframe", "noembed", "noframes", "textarea", "xmp":
				hidden = true
			}
		}
		if !hidden {
			b.WriteString(n.Data)
		}
	}
	return b.String()
}

// A document that ends in the middle of something does not take in the texts
// around it.
func FuzzJoinBodyKeepsTheTextsAroundHTML(f *testing.F) {
	for _, doc := range []string{
		"<p>a</p>", "a", "<!-- open", "<![CDATA[ open", "<style>p{", "<script>x(", "<title>open", "<textarea>open", "<xmp>open",
		"<plaintext>open", "<noscript><!-- open</noscript>", "<head><noscript><style>p{</noscript>", "<noscript>&lt;!--", "<iframe>open", "<noframes>open", "<template>open",
		"<table><tr><td>open", "<table><b>open", "<select><option>open", "<svg><style>&lt;/style>&lt;!--", "<svg><title>open", "<math><mtext><table><mglyph><style><!--</style>",
		"<a href=\"open", "<a href='x'>open<a>", "<b><i><u>open</b>", "<frameset><frame src=x>", "</body></html>after", "<body><body style='x'>", "<button>open<button>",
		"<form><form>open", "<!DOCTYPE \"'>x", "<div hidden>open", "\x00<\x00p>", "<p>\xff\xfe", "<details><summary>open", "<ruby><rt>open", "<object><param>open",
		strings.Repeat("<div>", 600) + "deep", strings.Repeat("<b>", 200) + "deep", "<table>" + strings.Repeat("<tr><td><table>", 100) + "deep",
	} {
		f.Add(doc, "<p>b</p>")
		f.Add("<p>b</p>", doc)
	}
	f.Fuzz(func(t *testing.T, a, b string) {
		const before, middle, after = "textbefore0", "textmiddle1", "textafter2"
		for _, segments := range [][]bodySegment{
			{{text: before}, {text: a, html: true}, {text: middle}, {text: b, html: true}, {text: after}},
			{{text: before}, {text: a, html: true}, {text: b, html: true}, {text: after}},
		} {
			for _, preferHTML := range []bool{true, false} {
				joined, isHTML := joinBody(segments, preferHTML)
				shown := joined
				if isHTML {
					shown = visibleText(t, joined)
				}
				for _, s := range segments {
					if s.html {
						continue
					}
					_, rest, found := strings.Cut(shown, s.text)
					if !found {
						t.Fatalf("%s is not shown, or not in its place, of %q and %q:\n%s", s.text, a, b, joined)
					}
					shown = rest
				}
			}
		}
	})
}
