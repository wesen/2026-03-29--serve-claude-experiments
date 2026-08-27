package cmds

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/go-go-golems/glazed/pkg/cmds/fields"
	"github.com/go-go-golems/glazed/pkg/cmds/schema"
	"github.com/go-go-golems/glazed/pkg/cmds/values"
)

// hideTestServer runs an httptest server that records the last PATCH it received
// (method, path, Authorization header, and the decoded JSON body) and responds
// with the applied artifact view. It lets the hide/unhide verb tests assert
// exactly what the verb sent without touching a real server.
type hideTestServer struct {
	t          *testing.T
	srv        *httptest.Server
	token      string
	gotPath    string
	gotEscaped string
	gotAuth    string
	gotBody    map[string]any
}

func newHideTestServer(t *testing.T, token string) *hideTestServer {
	t.Helper()
	h := &hideTestServer{t: t, token: token}
	h.srv = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h.gotPath = r.URL.Path
		h.gotEscaped = r.URL.EscapedPath()
		h.gotAuth = r.Header.Get("Authorization")
		if r.Body != nil {
			b, _ := io.ReadAll(r.Body)
			_ = json.Unmarshal(b, &h.gotBody)
		}
		// Echo the hidden flag back as the applied artifact view, matching the
		// server's writeManifestAndRespond shape.
		hidden := false
		if h.gotBody != nil {
			if v, ok := h.gotBody["hidden"].(bool); ok {
				hidden = v
			}
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]any{
			"artifact": map[string]any{"name": "abc/artifacts/Demo", "hidden": hidden},
		})
	}))
	t.Cleanup(h.srv.Close)
	return h
}

// runHideVerb builds the hide/unhide verb, injects the test server's base URL
// and token into the parsed values, and runs it into a buffer. It mirrors how
// cli.BuildCobraCommand would populate the connection section.
func runHideVerb(t *testing.T, cmd *ArtifactHideCommand, api, token, name string) string {
	t.Helper()
	// Default section holds --name.
	defSection, err := schema.NewSection(schema.DefaultSlug, "",
		schema.WithFields(fields.New("name", fields.TypeString, fields.WithDefault(""))),
	)
	if err != nil {
		t.Fatal(err)
	}
	defVals, err := values.NewSectionValues(defSection, values.WithFieldValue("name", name))
	if err != nil {
		t.Fatal(err)
	}
	// Connection section holds --api / --token.
	connSection, err := newConnectionSection()
	if err != nil {
		t.Fatal(err)
	}
	connVals, err := values.NewSectionValues(connSection,
		values.WithFieldValue("api", api),
		values.WithFieldValue("token", token),
	)
	if err != nil {
		t.Fatal(err)
	}
	vals := values.New(values.WithSectionValues(schema.DefaultSlug, defVals), values.WithSectionValues(connectionSlug, connVals))

	var out bytes.Buffer
	if err := cmd.RunIntoWriter(context.Background(), vals, &out); err != nil {
		t.Fatalf("RunIntoWriter: %v", err)
	}
	return out.String()
}

func TestHideCommandSendsHiddenTrueAndBearer(t *testing.T) {
	h := newHideTestServer(t, "s3cret")
	cmd, err := NewArtifactHideCommand()
	if err != nil {
		t.Fatalf("NewArtifactHideCommand: %v", err)
	}
	out := runHideVerb(t, cmd, h.srv.URL, "s3cret", "abc/artifacts/Demo")

	if h.gotBody["hidden"] != true {
		t.Fatalf("hide body = %v, want hidden:true", h.gotBody)
	}
	if h.gotAuth != "Bearer s3cret" {
		t.Fatalf("hide Authorization = %q, want Bearer s3cret", h.gotAuth)
	}
	if h.gotPath != "/api/manifest/abc/artifacts/Demo" {
		t.Fatalf("hide path = %q, want /api/manifest/abc/artifacts/Demo", h.gotPath)
	}
	if out != "hidden abc/artifacts/Demo (hidden=true)\n" {
		t.Fatalf("hide output = %q", out)
	}
}

func TestUnhideCommandSendsHiddenFalseAndBearer(t *testing.T) {
	h := newHideTestServer(t, "s3cret")
	cmd, err := NewArtifactUnhideCommand()
	if err != nil {
		t.Fatalf("NewArtifactUnhideCommand: %v", err)
	}
	out := runHideVerb(t, cmd, h.srv.URL, "s3cret", "abc/artifacts/Demo")

	if h.gotBody["hidden"] != false {
		t.Fatalf("unhide body = %v, want hidden:false", h.gotBody)
	}
	if h.gotAuth != "Bearer s3cret" {
		t.Fatalf("unhide Authorization = %q, want Bearer s3cret", h.gotAuth)
	}
	if out != "un-hidden abc/artifacts/Demo (hidden=false)\n" {
		t.Fatalf("unhide output = %q", out)
	}
}

func TestHideCommandEscapesNestedNameSegments(t *testing.T) {
	// A name with a space in a segment must be per-segment URL-escaped while the
	// separating slashes are preserved, so the server's {name...} wildcard matches.
	h := newHideTestServer(t, "")
	cmd, err := NewArtifactHideCommand()
	if err != nil {
		t.Fatalf("NewArtifactHideCommand: %v", err)
	}
	_ = runHideVerb(t, cmd, h.srv.URL, "", "abc/artifacts/My Demo")
	if h.gotEscaped != "/api/manifest/abc/artifacts/My%20Demo" {
		t.Fatalf("escaped path = %q, want /api/manifest/abc/artifacts/My%%20Demo", h.gotEscaped)
	}
}
