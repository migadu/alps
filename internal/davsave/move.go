package davsave

import (
	"context"
	"fmt"
	"io"
	"net/http"
)

// Move moves a single DAV resource, conditional on its strong ETag and on
// there being no destination resource. The generic client's MOVE does not
// accept an If-Match precondition.
func Move(ctx context.Context, hc *http.Client, source, destination, etag string) error {
	if !Strong(etag) {
		return fmt.Errorf("davsave: MOVE requires a strong ETag")
	}
	req, err := http.NewRequestWithContext(ctx, "MOVE", source, nil)
	if err != nil {
		return err
	}
	req.Header.Set("If-Match", `"`+Unquote(etag)+`"`)
	req.Header.Set("Destination", destination)
	req.Header.Set("Overwrite", "F")
	resp, err := hc.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 64<<10))
	switch resp.StatusCode {
	case http.StatusCreated, http.StatusNoContent:
		return nil
	case http.StatusPreconditionFailed:
		return ErrConflict
	default:
		return &StatusError{Method: req.Method, Code: resp.StatusCode, Status: resp.Status}
	}
}
