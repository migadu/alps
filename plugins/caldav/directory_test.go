package alpscaldav

import (
	"encoding/xml"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"sync/atomic"
	"testing"
)

func TestGuestDirectorySearchUsesAuthorizedPrincipalCollections(t *testing.T) {
	var foreignCalls atomic.Int32
	foreign := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		foreignCalls.Add(1)
		http.Error(w, "unexpected directory target", http.StatusForbidden)
	}))
	defer foreign.Close()

	searched := make(chan string, 4)
	h := startHarness(t, harnessOptions{wrap: func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.Method == "PROPFIND" && r.URL.Path == "/" {
				body, _ := io.ReadAll(r.Body)
				if strings.Contains(string(body), "principal-collection-set") {
					w.WriteHeader(http.StatusMultiStatus)
					fmt.Fprintf(w, `<D:multistatus xmlns:D="DAV:"><D:response><D:href>/</D:href><D:propstat>
<D:prop><D:principal-collection-set><D:href>/principals/</D:href><D:href>%s/private/</D:href></D:principal-collection-set></D:prop>
<D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response></D:multistatus>`, foreign.URL)
					return
				}
				r.Body = io.NopCloser(strings.NewReader(string(body)))
			}
			if r.Method != "REPORT" || r.URL.Path != "/principals/" {
				next.ServeHTTP(w, r)
				return
			}
			var search struct {
				XMLName  xml.Name `xml:"DAV: principal-property-search"`
				Criteria []struct {
					Match string `xml:"DAV: match"`
					Prop  struct {
						Names []xml.Name `xml:",any"`
					} `xml:"DAV: prop"`
				} `xml:"DAV: property-search"`
			}
			err := xml.NewDecoder(r.Body).Decode(&search)
			if err != nil || len(search.Criteria) != 1 || len(search.Criteria[0].Prop.Names) != 1 ||
				search.Criteria[0].Match != "Day & Co" || r.Header.Get("Depth") != "0" {
				t.Errorf("invalid search: %+v, %v", search, err)
				http.Error(w, "invalid search", http.StatusBadRequest)
				return
			}
			field := search.Criteria[0].Prop.Names[0]
			searched <- field.Space + " " + field.Local
			w.WriteHeader(http.StatusMultiStatus)
			if field.Local == "displayname" {
				io.WriteString(w, `<D:multistatus xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav">
<D:response><D:href>/principals/ada/</D:href><D:propstat><D:prop>
<D:displayname>Ada Day</D:displayname><C:calendar-user-type>INDIVIDUAL</C:calendar-user-type>
<C:calendar-user-address-set><D:href>mailto:ada%40example.test</D:href><D:href>urn:uuid:8319</D:href></C:calendar-user-address-set>
</D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>
<D:response><D:href>/principals/room/</D:href><D:propstat><D:prop><D:displayname>Meeting room</D:displayname>
<C:calendar-user-type>ROOM</C:calendar-user-type><C:calendar-user-address-set><D:href>mailto:room@example.test</D:href></C:calendar-user-address-set>
</D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>
</D:multistatus>`)
				return
			}
			io.WriteString(w, `<D:multistatus xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav">
<D:response><D:href>/principals/ada/</D:href><D:propstat><D:prop><D:displayname>Ada Day</D:displayname>
<C:calendar-user-address-set><D:href>mailto:ADA@example.test</D:href></C:calendar-user-address-set>
</D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>
<D:response><D:href>/principals/bo/</D:href><D:propstat><D:prop><D:displayname>Bo Day</D:displayname>
<C:calendar-user-address-set><D:href>mailto:bo@example.test</D:href></C:calendar-user-address-set>
</D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>
<D:response><D:href>/principals/unavailable/</D:href><D:propstat><D:prop><D:displayname>Unavailable</D:displayname>
<C:calendar-user-address-set><D:href>mailto:unavailable@example.test</D:href></C:calendar-user-address-set>
</D:prop><D:status>HTTP/1.1 403 Forbidden</D:status></D:propstat></D:response>
</D:multistatus>`)
		})
	}})

	response := h.do(http.MethodGet, "/calendar/directory?query=Day+%26+Co", nil)
	h.expect(response, http.StatusOK)
	type person struct{ Name, Address string }
	var result struct{ People []person }
	h.decode(response, &result)
	want := []person{{"Ada Day", "ada@example.test"}, {"Bo Day", "bo@example.test"}}
	if !reflect.DeepEqual(result.People, want) {
		t.Errorf("directory = %+v, want %+v", result.People, want)
	}
	fields := map[string]bool{}
	for len(searched) > 0 {
		fields[<-searched] = true
	}
	if !fields["DAV: displayname"] || !fields["urn:ietf:params:xml:ns:caldav calendar-user-address-set"] {
		t.Errorf("directory searched %v", fields)
	}
	if foreignCalls.Load() != 0 {
		t.Error("an outside collection was requested")
	}

	response = h.do(http.MethodGet, "/calendar/directory?query=Day+%26+Co&resources=1", nil)
	h.expect(response, http.StatusOK)
	var withResources struct {
		People []struct{ Name, Address, UserType string }
	}
	h.decode(response, &withResources)
	for _, person := range withResources.People {
		if person.Address == "room@example.test" && person.UserType == "ROOM" {
			return
		}
	}
	t.Errorf("directory with resources = %+v", withResources.People)
}

func TestGuestDirectoryUnavailableLeavesAnEmptyResult(t *testing.T) {
	h := newHarness(t)
	response := h.do(http.MethodGet, "/calendar/directory?query=Ada", nil)
	h.expect(response, http.StatusOK)
	var result struct{ People []string }
	h.decode(response, &result)
	if result.People == nil || len(result.People) != 0 {
		t.Errorf("unavailable directory response = %+v", result)
	}
}
