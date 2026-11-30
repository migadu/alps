package alpscaldav

import (
	"errors"
	"net/url"
	"slices"
	"strings"

	"github.com/emersion/go-ical"
)

// A browser action opens a web URL. Other conference URIs remain in iCalendar.
func webMeetingURL(u *url.URL) bool {
	return u != nil && (u.Scheme == "https" || u.Scheme == "http") && u.Hostname() != "" && u.User == nil
}

func webLinkOf(prop *ical.Prop) string {
	if prop != nil {
		if u, err := prop.URI(); err == nil && webMeetingURL(u) {
			return u.String()
		}
	}
	return ""
}

// Select only an attendee-facing web conference. The other entries, including
// moderator links and telephone dial-ins, retain their place in the event.
func preferredConference(props ical.Props) (int, string) {
	for i, prop := range props[ical.PropConference] {
		moderator := slices.ContainsFunc(prop.Params[ical.ParamFeature], func(feature string) bool {
			return strings.EqualFold(feature, "MODERATOR")
		})
		if href := webLinkOf(&prop); !moderator && href != "" {
			return i, href
		}
	}
	return -1, ""
}

func eventLinks(props ical.Props) (conference *string, eventURL string) {
	if _, href := preferredConference(props); href != "" {
		conference = &href
	}
	return conference, webLinkOf(props.Get(ical.PropURL))
}

func setConferenceLink(props ical.Props, value string) error {
	links := props[ical.PropConference]
	index, _ := preferredConference(props)
	value = strings.TrimSpace(value)
	if value == "" {
		if index >= 0 {
			props[ical.PropConference] = slices.Delete(links, index, index+1)
		}
		return nil
	}

	u, err := url.Parse(value)
	if err != nil || !webMeetingURL(u) {
		return errors.New("a meeting link must be an HTTP or HTTPS URL")
	}
	if index < 0 {
		index = len(links)
		links = append(links, *ical.NewProp(ical.PropConference))
	}
	link := &links[index]
	if link.Params == nil {
		link.Params = make(ical.Params)
	}
	link.SetURI(u)
	// RFC 7986 §5.11 explicitly requires VALUE=URI for CONFERENCE.
	link.Params.Set(ical.ParamValue, string(ical.ValueURI))
	props[ical.PropConference] = links
	return nil
}
