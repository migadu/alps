package alpscaldav

import (
	"net/http"
	"path"
	"strings"

	"github.com/migadu/alps"
	"github.com/migadu/go-webdav/caldav"
)

func normalizeDAVPath(raw string) string {
	return path.Clean("/" + strings.TrimPrefix(raw, "/"))
}

var errCalendarReadOnly = alps.NewHTTPError(http.StatusForbidden, "calendar is read-only")

// requireReadableCalendarPath checks that a read names one of the user's
// calendars (including read-only ones), and returns its normalized path.
func requireReadableCalendarPath(raw string, calendars []caldav.Calendar) (string, error) {
	if raw == "" {
		return "", alps.NewHTTPError(http.StatusBadRequest, "missing calendar path")
	}
	if len(calendars) == 0 {
		return "", alps.NewHTTPError(http.StatusForbidden, "path is not one of your calendars")
	}

	cleaned := normalizeDAVPath(raw)
	for _, cal := range calendars {
		if normalizeDAVPath(cal.Path) == cleaned {
			return cleaned, nil
		}
	}
	return "", alps.NewHTTPError(http.StatusForbidden, "path is not one of your calendars")
}

// requireCalendarPath checks that a write names one of the user's writable
// calendars, and returns its normalized path.
//
// `DELETE /calendar/calendars/{path}` hands its argument to a DELETE, which
// removes a resource and everything under it. The only guard was a string test
// for a name ending in "default" — which is the name-based reasoning this review
// has corrected three times elsewhere, and it does nothing at all about a path
// pointing somewhere other than a calendar.
func requireCalendarPath(raw string, calendars []caldav.Calendar) (string, error) {
	cleaned, err := requireReadableCalendarPath(raw, calendars)
	if err != nil {
		return "", err
	}
	for _, cal := range calendars {
		if normalizeDAVPath(cal.Path) == cleaned {
			if cal.ReadOnly {
				return "", errCalendarReadOnly
			}
			return cleaned, nil
		}
	}
	return "", alps.NewHTTPError(http.StatusForbidden, "path is not one of your calendars")
}

// requireReadableCalendarObjectPath checks that a read names an object inside
// one of the user's calendars (including read-only ones).
func requireReadableCalendarObjectPath(raw string, calendars []caldav.Calendar) (string, error) {
	if raw == "" {
		return "", alps.NewHTTPError(http.StatusBadRequest, "missing object path")
	}
	if len(calendars) == 0 {
		return "", alps.NewHTTPError(http.StatusForbidden, "path is outside your calendars")
	}

	cleaned := normalizeDAVPath(raw)
	for _, cal := range calendars {
		base := normalizeDAVPath(cal.Path) + "/"
		// `cleaned+"/" == base` is the collection itself; strictly inside only.
		if strings.HasPrefix(cleaned+"/", base) && cleaned+"/" != base {
			return cleaned, nil
		}
	}
	return "", alps.NewHTTPError(http.StatusForbidden, "path is outside your calendars")
}

// requireCalendarObjectPath checks that a write names an object inside one of
// the user's writable calendars.
//
// Same reasoning as carddav's requireObjectPath: the "delete one event" route
// also reached a DELETE, so an unconstrained path turned it into "delete the
// whole calendar". The collection itself is rejected — deleting a calendar is
// what the route above is for, and it has its own rules.
func requireCalendarObjectPath(raw string, calendars []caldav.Calendar) (string, error) {
	cleaned, err := requireReadableCalendarObjectPath(raw, calendars)
	if err != nil {
		return "", err
	}
	for _, cal := range calendars {
		base := normalizeDAVPath(cal.Path) + "/"
		if strings.HasPrefix(cleaned+"/", base) && cleaned+"/" != base {
			if cal.ReadOnly {
				return "", errCalendarReadOnly
			}
			return cleaned, nil
		}
	}
	return "", alps.NewHTTPError(http.StatusForbidden, "path is outside your calendars")
}
