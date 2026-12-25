package alpsbase

import (
	"strings"
	"testing"
)

func TestSanitizeSVGRemovesScript(t *testing.T) {
	// The avatar is also served with a sandboxing CSP and nosniff; this is the
	// layer underneath, so each way of spelling script in SVG is checked.
	inputs := map[string]string{
		"script element":         `<svg><script>alert(1)</script><rect/></svg>`,
		"script with attributes": `<svg><script type="text/ecmascript">alert(1)</script></svg>`,
		"closing tag with space": `<svg><script>alert(1)</script ></svg>`,
		"self-closing script":    `<svg><script href="https://evil.example/x.js"/></svg>`,
		"unclosed script":        `<svg><script>alert(1)</svg>`,
		"double-quoted handler":  `<svg onload="alert(1)"></svg>`,
		"single-quoted handler":  `<svg onload='alert(1)'></svg>`,
		"unquoted handler":       `<svg onload=alert(1)></svg>`,
		"handler with spaces":    `<svg onload = "alert(1)"></svg>`,
		"handler on a new line":  "<svg\nonclick\n=\n'alert(1)'></svg>",
		"javascript URL":         `<svg><a href="javascript:alert(1)"><text>x</text></a></svg>`,
		"upper case":             `<SVG ONLOAD="alert(1)"><SCRIPT>alert(1)</SCRIPT></SVG>`,
	}
	for name, in := range inputs {
		out := strings.ToLower(string(sanitizeSVG([]byte(in))))
		for _, marker := range []string{"<script", "onload", "onclick", "javascript:"} {
			if strings.Contains(out, marker) {
				t.Errorf("%s: %q survived in %q", name, marker, out)
			}
		}
	}
}

func TestSanitizeSVGKeepsAnOrdinaryLogo(t *testing.T) {
	logo := `<svg xmlns="http://www.w3.org/2000/svg" version="1.2" baseProfile="tiny-ps"><title>Brand</title>` +
		`<polygon points="0,0 10,0 5,8" fill="#c00"/><path d="M0 0h10" stroke="#000" transform="rotate(10)"/></svg>`
	if got := string(sanitizeSVG([]byte(logo))); got != logo {
		t.Errorf("an ordinary logo was changed:\n%s", got)
	}
}

func TestSanitizeSVGRequiresOneStaticLogo(t *testing.T) {
	for _, raw := range []string{
		`<svg><title>unclosed</svg>`, `<svg/><svg/>`, `<svg/>text`, `<html/>`,
		`<svg xmlns="https://example.com"/>`, `<svg x="1" x="2"/>`,
		`<!DOCTYPE svg><svg/>`, `<?xml-stylesheet href="remote.css"?><svg/>`,
		`<svg><foreignObject/></svg>`, `<svg><animate attributeName="href"/></svg>`,
		`<svg><use href="data:text/html,hi"/></svg>`,
		`<svg><use xmlns:xlink="http://www.w3.org/1999/xlink" xlink:href="https://example.org"/></svg>`,
		`<svg><a href="jav&#97;script:alert(1)"/></svg>`,
		`<svg><handler/></svg>`,
		`<svg><listener/></svg>`,
		`<svg><style>@import url("https://example.org/a.css");</style></svg>`,
		`<svg><style><![CDATA[@import "https://example.org/a.css";]]></style></svg>`,
		`<svg><rect style="background-image:url(https://example.org/x)"/></svg>`,
		`<svg><rect style="background:ur/**/l(https://example.org/x)"/></svg>`,
		`<svg><rect style="background:\75rl(https://example.org/x)"/></svg>`,
		`<svg><rect fill="url(https://example.org/grad#g)"/></svg>`,
		`<svg>` + strings.Repeat("x", 1<<20) + `</svg>`,
	} {
		if got := sanitizeSVG([]byte(raw)); got != nil {
			t.Errorf("accepted %.80q", raw)
		}
	}
	for _, raw := range []string{
		`<?xml version="1.0" encoding="UTF-8"?>` + bimiLogo,
		`<svg><defs><path id="letter"/></defs><use href="#letter"/></svg>`,
		`<svg><defs><linearGradient id="g"/></defs><rect fill="url(#g)"/></svg>`,
		`<svg><style>.a{fill:#000;clip-path:url(#c)}</style><rect class="a"/></svg>`,
	} {
		if got := string(sanitizeSVG([]byte(raw))); got != raw {
			t.Errorf("changed %q", raw)
		}
	}
}
