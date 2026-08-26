package server

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// newTestServer builds a Server over a temp artifact dir with thumbnails disabled
// (no headless Chrome in tests) and returns it plus an httptest server exercising
// the full router. The initial index is built before returning.
func newTestServer(t *testing.T) (*Server, *httptest.Server) {
	t.Helper()
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "hello.html"),
		[]byte("<!doctype html><title>Hello</title><body>hi</body>"), 0o644); err != nil {
		t.Fatal(err)
	}
	s, err := New(Config{
		Dir:      dir,
		Port:     0,
		NoThumbs: true,
		DBPath:   filepath.Join(t.TempDir(), "userdata.db"),
	})
	if err != nil {
		t.Fatalf("New: %v", err)
	}
	if err := s.index.rebuild(); err != nil {
		t.Fatalf("rebuild: %v", err)
	}
	ts := httptest.NewServer(s.registerRoutes())
	t.Cleanup(ts.Close)
	return s, ts
}

func doReq(t *testing.T, method, url, contentType string, body io.Reader) (*http.Response, []byte) {
	t.Helper()
	req, err := http.NewRequest(method, url, body)
	if err != nil {
		t.Fatal(err)
	}
	if contentType != "" {
		req.Header.Set("Content-Type", contentType)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	b, _ := io.ReadAll(resp.Body)
	return resp, b
}

func TestListAndViewSource(t *testing.T) {
	_, ts := newTestServer(t)

	resp, b := doReq(t, "GET", ts.URL+"/api/artifacts", "", nil)
	if resp.StatusCode != 200 {
		t.Fatalf("list status = %d", resp.StatusCode)
	}
	var list struct {
		Total   int              `json:"total"`
		Results []map[string]any `json:"results"`
	}
	if err := json.Unmarshal(b, &list); err != nil {
		t.Fatalf("decode list: %v (%s)", err, b)
	}
	if list.Total != 1 || list.Results[0]["name"] != "hello" {
		t.Fatalf("list = %+v", list)
	}

	resp, b = doReq(t, "GET", ts.URL+"/api/source/hello", "", nil)
	if resp.StatusCode != 200 || !strings.Contains(string(b), "<body>hi</body>") {
		t.Fatalf("source status=%d body=%q", resp.StatusCode, b)
	}

	resp, _ = doReq(t, "GET", ts.URL+"/api/source/nope", "", nil)
	if resp.StatusCode != 404 {
		t.Fatalf("missing source status = %d, want 404", resp.StatusCode)
	}
}

func TestPushCreatesArtifactAndIsVisible(t *testing.T) {
	s, ts := newTestServer(t)

	body := `{"name":"demos/app","type":"html","source":"<title>App</title>","manifest":{"tags":["demo"]}}`
	resp, b := doReq(t, "POST", ts.URL+"/api/artifacts", "application/json", strings.NewReader(body))
	if resp.StatusCode != 201 {
		t.Fatalf("push status = %d body=%s", resp.StatusCode, b)
	}

	// File and manifest landed on disk.
	if _, err := os.Stat(filepath.Join(s.dir, "demos/app.html")); err != nil {
		t.Fatalf("source not written: %v", err)
	}
	if _, err := os.Stat(filepath.Join(s.dir, "demos/app.manifest.json")); err != nil {
		t.Fatalf("manifest not written: %v", err)
	}

	// Immediately visible via list (index was rebuilt before the response).
	resp, b = doReq(t, "GET", ts.URL+"/api/artifacts?q=app", "", nil)
	var list struct {
		Total int `json:"total"`
	}
	_ = json.Unmarshal(b, &list)
	if resp.StatusCode != 200 || list.Total < 1 {
		t.Fatalf("pushed artifact not visible: status=%d total=%d", resp.StatusCode, list.Total)
	}
}

func TestPushRejectsTraversalAndBadType(t *testing.T) {
	_, ts := newTestServer(t)

	trav := `{"name":"../evil","type":"html","source":"x"}`
	if resp, _ := doReq(t, "POST", ts.URL+"/api/artifacts", "application/json", strings.NewReader(trav)); resp.StatusCode != 400 {
		t.Fatalf("traversal status = %d, want 400", resp.StatusCode)
	}

	badType := `{"name":"ok","type":"exe","source":"x"}`
	if resp, _ := doReq(t, "POST", ts.URL+"/api/artifacts", "application/json", strings.NewReader(badType)); resp.StatusCode != 400 {
		t.Fatalf("bad type status = %d, want 400", resp.StatusCode)
	}
}

func TestPushConflictUnlessOverwrite(t *testing.T) {
	_, ts := newTestServer(t)

	first := `{"name":"dup","type":"html","source":"<title>one</title>"}`
	if resp, b := doReq(t, "POST", ts.URL+"/api/artifacts", "application/json", strings.NewReader(first)); resp.StatusCode != 201 {
		t.Fatalf("first push = %d %s", resp.StatusCode, b)
	}

	again := `{"name":"dup","type":"html","source":"<title>two</title>"}`
	if resp, _ := doReq(t, "POST", ts.URL+"/api/artifacts", "application/json", strings.NewReader(again)); resp.StatusCode != 409 {
		t.Fatalf("conflict status = %d, want 409", resp.StatusCode)
	}

	over := `{"name":"dup","type":"html","source":"<title>two</title>","overwrite":true}`
	if resp, b := doReq(t, "POST", ts.URL+"/api/artifacts", "application/json", strings.NewReader(over)); resp.StatusCode != 201 {
		t.Fatalf("overwrite status = %d %s", resp.StatusCode, b)
	}
}

func TestPushRejectsCrossTypeCollisionAndOverwritesAcrossTypes(t *testing.T) {
	s, ts := newTestServer(t)

	first := `{"name":"dup","type":"jsx","source":"export default function Dup() {}"}`
	if resp, b := doReq(t, "POST", ts.URL+"/api/artifacts", "application/json", strings.NewReader(first)); resp.StatusCode != 201 {
		t.Fatalf("first push = %d %s", resp.StatusCode, b)
	}

	crossType := `{"name":"dup","type":"html","source":"<title>two</title>"}`
	if resp, _ := doReq(t, "POST", ts.URL+"/api/artifacts", "application/json", strings.NewReader(crossType)); resp.StatusCode != 409 {
		t.Fatalf("cross-type conflict status = %d, want 409", resp.StatusCode)
	}
	if _, err := os.Stat(filepath.Join(s.dir, "dup.html")); !os.IsNotExist(err) {
		t.Fatalf("cross-type conflict created dup.html: err=%v", err)
	}

	over := `{"name":"dup","type":"html","source":"<title>two</title>","overwrite":true}`
	if resp, b := doReq(t, "POST", ts.URL+"/api/artifacts", "application/json", strings.NewReader(over)); resp.StatusCode != 201 {
		t.Fatalf("cross-type overwrite = %d %s", resp.StatusCode, b)
	}
	if _, err := os.Stat(filepath.Join(s.dir, "dup.jsx")); !os.IsNotExist(err) {
		t.Fatalf("old cross-type source remains: err=%v", err)
	}
	if _, err := os.Stat(filepath.Join(s.dir, "dup.html")); err != nil {
		t.Fatalf("new cross-type source missing: %v", err)
	}

	resp, body := doReq(t, "GET", ts.URL+"/api/artifacts", "", nil)
	if resp.StatusCode != 200 {
		t.Fatalf("list after cross-type overwrite = %d %s", resp.StatusCode, body)
	}
	var list struct {
		Total int `json:"total"`
	}
	if err := json.Unmarshal(body, &list); err != nil {
		t.Fatal(err)
	}
	if list.Total != 2 {
		t.Fatalf("list after cross-type overwrite total = %d, want 2", list.Total)
	}
}

func TestPushInvalidManifestDoesNotLeaveSource(t *testing.T) {
	s, ts := newTestServer(t)

	bad := `{"name":"orphan","type":"html","source":"<title>Orphan</title>","manifest":{"original_date":"not-a-date"}}`
	if resp, _ := doReq(t, "POST", ts.URL+"/api/artifacts", "application/json", strings.NewReader(bad)); resp.StatusCode != 400 {
		t.Fatalf("invalid manifest status = %d, want 400", resp.StatusCode)
	}
	if _, err := os.Stat(filepath.Join(s.dir, "orphan.html")); !os.IsNotExist(err) {
		t.Fatalf("invalid manifest left source behind: err=%v", err)
	}

	good := `{"name":"orphan","type":"html","source":"<title>Orphan</title>"}`
	if resp, b := doReq(t, "POST", ts.URL+"/api/artifacts", "application/json", strings.NewReader(good)); resp.StatusCode != 201 {
		t.Fatalf("retry after invalid manifest = %d %s", resp.StatusCode, b)
	}
}

// artifactView decodes the single-artifact detail body enough for assertions.
type artifactView struct {
	Artifact struct {
		Title   string            `json:"title"`
		Tags    []string          `json:"tags"`
		Imports map[string]string `json:"imports"`
	} `json:"artifact"`
}

func getView(t *testing.T, ts *httptest.Server, name string) artifactView {
	t.Helper()
	_, b := doReq(t, "GET", ts.URL+"/api/artifact/"+name, "", nil)
	var v artifactView
	if err := json.Unmarshal(b, &v); err != nil {
		t.Fatalf("decode view: %v (%s)", err, b)
	}
	return v
}

func TestManifestPutReplaces(t *testing.T) {
	_, ts := newTestServer(t)

	put := `{"title":"Renamed","description":"d","tags":["x","y"]}`
	resp, b := doReq(t, "PUT", ts.URL+"/api/manifest/hello", "application/json", strings.NewReader(put))
	if resp.StatusCode != 200 {
		t.Fatalf("put status = %d %s", resp.StatusCode, b)
	}
	v := getView(t, ts, "hello")
	if v.Artifact.Title != "Renamed" || len(v.Artifact.Tags) != 2 {
		t.Fatalf("view after put = %+v", v.Artifact)
	}
}

func TestManifestPatchMergesAndPreserves(t *testing.T) {
	_, ts := newTestServer(t)

	// Seed tags via PUT, then PATCH only the description.
	doReq(t, "PUT", ts.URL+"/api/manifest/hello", "application/json",
		strings.NewReader(`{"title":"T","tags":["keep"]}`))
	resp, b := doReq(t, "PATCH", ts.URL+"/api/manifest/hello", "application/json",
		strings.NewReader(`{"description":"new desc"}`))
	if resp.StatusCode != 200 {
		t.Fatalf("patch status = %d %s", resp.StatusCode, b)
	}
	v := getView(t, ts, "hello")
	if len(v.Artifact.Tags) != 1 || v.Artifact.Tags[0] != "keep" {
		t.Fatalf("patch dropped preserved tags: %+v", v.Artifact)
	}
	if v.Artifact.Title != "T" {
		t.Fatalf("patch dropped preserved title: %+v", v.Artifact)
	}
}

func TestManifestInvalidIsBadRequest(t *testing.T) {
	_, ts := newTestServer(t)
	bad := `{"original_date":"not-a-date"}`
	if resp, _ := doReq(t, "PUT", ts.URL+"/api/manifest/hello", "application/json", strings.NewReader(bad)); resp.StatusCode != 400 {
		t.Fatalf("invalid manifest status = %d, want 400", resp.StatusCode)
	}
}

// newTokenServer is like newTestServer but configures a write token.
func newTokenServer(t *testing.T, token string) *httptest.Server {
	t.Helper()
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "hello.html"), []byte("<title>Hello</title>"), 0o644); err != nil {
		t.Fatal(err)
	}
	s, err := New(Config{Dir: dir, NoThumbs: true, DBPath: filepath.Join(t.TempDir(), "userdata.db"), WriteToken: token})
	if err != nil {
		t.Fatalf("New: %v", err)
	}
	if err := s.index.rebuild(); err != nil {
		t.Fatalf("rebuild: %v", err)
	}
	ts := httptest.NewServer(s.registerRoutes())
	t.Cleanup(ts.Close)
	return ts
}

func doReqAuth(t *testing.T, method, url, token, body string) int {
	t.Helper()
	req, err := http.NewRequest(method, url, strings.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Content-Type", "application/json")
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	return resp.StatusCode
}

func TestWriteTokenGate(t *testing.T) {
	ts := newTokenServer(t, "s3cret")
	man := `{"title":"T"}`

	// Reads stay open without a token.
	if code := doReqAuth(t, "GET", ts.URL+"/api/artifacts", "", ""); code != 200 {
		t.Fatalf("list without token = %d, want 200", code)
	}
	// Write without a token is forbidden.
	if code := doReqAuth(t, "PUT", ts.URL+"/api/manifest/hello", "", man); code != 403 {
		t.Fatalf("write without token = %d, want 403", code)
	}
	// Write with the wrong token is forbidden.
	if code := doReqAuth(t, "PUT", ts.URL+"/api/manifest/hello", "wrong", man); code != 403 {
		t.Fatalf("write with wrong token = %d, want 403", code)
	}
	// Write with the correct token succeeds.
	if code := doReqAuth(t, "PUT", ts.URL+"/api/manifest/hello", "s3cret", man); code != 200 {
		t.Fatalf("write with correct token = %d, want 200", code)
	}
}

func TestManifestOnMissingArtifactIs404(t *testing.T) {
	_, ts := newTestServer(t)
	resp, body := doReq(t, "PUT", ts.URL+"/api/manifest/ghost", "application/json", bytes.NewReader([]byte(`{"title":"x"}`)))
	if resp.StatusCode != 404 {
		t.Fatalf("manifest on missing artifact = %d, want 404", resp.StatusCode)
	}
	if ct := resp.Header.Get("Content-Type"); !strings.HasPrefix(ct, "application/json") {
		t.Fatalf("missing-artifact 404 Content-Type = %q, want application/json (plaintext 404 is the bug)", ct)
	}
	var e struct {
		Error string `json:"error"`
	}
	if err := json.Unmarshal(body, &e); err != nil {
		t.Fatalf("missing-artifact 404 body is not JSON: %v (body=%q)", err, body)
	}
	if !strings.Contains(e.Error, "ghost") {
		t.Fatalf("missing-artifact 404 error = %q, want it to name the artifact", e.Error)
	}
}

// TestAPINotFoundResponsesAreJSON asserts every /api handler that can 404 on a
// missing artifact emits the JSON {"error":...} shape (Content-Type
// application/json) instead of Go's default-mux plaintext "404 page not found".
// The plaintext form made a normal "not found" indistinguishable from a routing
// miss, which broke the CLI's error decoding and misled operators.
func TestAPINotFoundResponsesAreJSON(t *testing.T) {
	_, ts := newTestServer(t)

	cases := []struct {
		name, method, path string
		body               string
	}{
		{"get artifact", "GET", "/api/artifact/ghost", ""},
		{"get source", "GET", "/api/source/ghost", ""},
		{"patch manifest", "PATCH", "/api/manifest/ghost", `{"tags":["x"]}`},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			var bodyReader io.Reader
			if c.body != "" {
				bodyReader = strings.NewReader(c.body)
			}
			resp, body := doReq(t, c.method, ts.URL+c.path, "application/json", bodyReader)
			if resp.StatusCode != 404 {
				t.Fatalf("%s: status = %d, want 404", c.name, resp.StatusCode)
			}
			if ct := resp.Header.Get("Content-Type"); !strings.HasPrefix(ct, "application/json") {
				t.Fatalf("%s: Content-Type = %q, want application/json (body=%q)", c.name, ct, body)
			}
			if strings.Contains(string(body), "404 page not found") {
				t.Fatalf("%s: got default-mux plaintext 404 (body=%q)", c.name, body)
			}
		})
	}
}

func TestPushAcceptsTSX(t *testing.T) {
	s, ts := newTestServer(t)

	src := `import { useState } from "react";
export default function PushedTSX(): JSX.Element {
  const [n, setN] = useState<number>(0);
  return <button onClick={() => setN((c: number) => c + 1)}>{n}</button>;
}`
	body := `{"name":"demos/pushed","type":"tsx","source":` + jsonString(src) + `}`
	resp, b := doReq(t, "POST", ts.URL+"/api/artifacts", "application/json", strings.NewReader(body))
	if resp.StatusCode != 201 {
		t.Fatalf("push tsx status = %d body=%s", resp.StatusCode, b)
	}
	if _, err := os.Stat(filepath.Join(s.dir, "demos/pushed.tsx")); err != nil {
		t.Fatalf("tsx source not written at .tsx: %v", err)
	}
	// Visible via list with type tsx.
	resp, b = doReq(t, "GET", ts.URL+"/api/artifacts?q=pushed&type=tsx", "", nil)
	if resp.StatusCode != 200 {
		t.Fatalf("list status = %d", resp.StatusCode)
	}
	if !strings.Contains(string(b), "demos/pushed") {
		t.Fatalf("pushed tsx not in list: %s", b)
	}
}

// jsonString returns a JSON-quoted string for source embedding.
func jsonString(s string) string {
	b, _ := json.Marshal(s)
	return string(b)
}

func TestManifestPatchSetsAndClearsImports(t *testing.T) {
	_, ts := newTestServer(t)

	// Seed a manifest with imports via PATCH.
	resp, b := doReq(t, "PATCH", ts.URL+"/api/manifest/hello", "application/json",
		strings.NewReader(`{"imports":{"@duckdb/duckdb-wasm":"https://esm.sh/@duckdb/duckdb-wasm@1.29.0"}}`))
	if resp.StatusCode != 200 {
		t.Fatalf("patch imports status = %d %s", resp.StatusCode, b)
	}
	v := getView(t, ts, "hello")
	if len(v.Artifact.Imports) != 1 || v.Artifact.Imports["@duckdb/duckdb-wasm"] == "" {
		t.Fatalf("patch did not set imports: %+v", v.Artifact)
	}

	// Clear imports by replacing with an empty map.
	resp, b = doReq(t, "PATCH", ts.URL+"/api/manifest/hello", "application/json",
		strings.NewReader(`{"imports":{}}`))
	if resp.StatusCode != 200 {
		t.Fatalf("patch clear imports status = %d %s", resp.StatusCode, b)
	}
	v = getView(t, ts, "hello")
	if len(v.Artifact.Imports) != 0 {
		t.Fatalf("patch did not clear imports: %+v", v.Artifact)
	}
}

func TestManifestPatchRejectsBadImports(t *testing.T) {
	_, ts := newTestServer(t)
	// A non-http scheme value must be rejected by validation.
	resp, _ := doReq(t, "PATCH", ts.URL+"/api/manifest/hello", "application/json",
		strings.NewReader(`{"imports":{"my-lib":"file:///etc/passwd"}}`))
	if resp.StatusCode != 400 {
		t.Fatalf("bad imports status = %d, want 400", resp.StatusCode)
	}
}

// listTotal decodes the {total, results} list shape enough to assert counts.
func listTotal(t *testing.T, ts *httptest.Server, path string) int {
	t.Helper()
	resp, b := doReq(t, "GET", ts.URL+path, "", nil)
	if resp.StatusCode != 200 {
		t.Fatalf("list %s status = %d body=%s", path, resp.StatusCode, b)
	}
	var list struct {
		Total   int              `json:"total"`
		Results []map[string]any `json:"results"`
	}
	if err := json.Unmarshal(b, &list); err != nil {
		t.Fatalf("decode list: %v (%s)", err, b)
	}
	return list.Total
}

// doReqAuthRaw is doReq but with an optional bearer token; it returns the full
// response and body so tests can assert both status and JSON for gated requests.
func doReqAuthRaw(t *testing.T, method, url, token string, body io.Reader) (*http.Response, []byte) {
	t.Helper()
	req, err := http.NewRequest(method, url, body)
	if err != nil {
		t.Fatal(err)
	}
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	b, _ := io.ReadAll(resp.Body)
	return resp, b
}

// TestHideViaPatchRemovesFromPublicRoutes hides hello via PATCH and asserts every
// public listing and per-request render route returns 404 / excludes it.
func TestHideViaPatchRemovesFromPublicRoutes(t *testing.T) {
	_, ts := newTestServer(t)

	if resp, b := doReq(t, "PATCH", ts.URL+"/api/manifest/hello", "application/json",
		strings.NewReader(`{"hidden":true}`)); resp.StatusCode != 200 {
		t.Fatalf("patch hidden status = %d body=%s", resp.StatusCode, b)
	}

	// Listings exclude it.
	if got := listTotal(t, ts, "/api/artifacts"); got != 0 {
		t.Fatalf("list total = %d, want 0 (hello hidden)", got)
	}
	_, b := doReq(t, "GET", ts.URL+"/search-index.json", "", nil)
	if strings.Contains(string(b), "hello") {
		t.Fatalf("search-index.json includes hidden artifact: %s", b)
	}

	// Every public render route 404s for the hidden artifact.
	for _, path := range []string{
		"/api/artifact/hello",
		"/view/hello",
		"/artifact/hello",
		"/raw/hello",
		"/api/source/hello",
		"/thumb/hello",
	} {
		resp, _ := doReq(t, "GET", ts.URL+path, "", nil)
		if resp.StatusCode != 404 {
			t.Fatalf("%s: hidden artifact status = %d, want 404", path, resp.StatusCode)
		}
	}
}

// TestHideViaPushManifest verifies a push can create an already-hidden artifact.
func TestHideViaPushManifest(t *testing.T) {
	_, ts := newTestServer(t)

	body := `{"name":"demos/secret","type":"html","source":"<title>Secret</title>","manifest":{"hidden":true}}`
	resp, b := doReq(t, "POST", ts.URL+"/api/artifacts", "application/json", strings.NewReader(body))
	if resp.StatusCode != 201 {
		t.Fatalf("push hidden status = %d body=%s", resp.StatusCode, b)
	}
	if got := listTotal(t, ts, "/api/artifacts"); got != 1 { // only the seeded hello.html
		t.Fatalf("list total = %d, want 1 (pushed artifact is hidden)", got)
	}
	resp, _ = doReq(t, "GET", ts.URL+"/api/artifact/demos/secret", "", nil)
	if resp.StatusCode != 404 {
		t.Fatalf("hidden pushed artifact detail status = %d, want 404", resp.StatusCode)
	}
}

// TestUnhideViaPatchRevealsArtifact hides then un-hides via the write API.
func TestUnhideViaPatchRevealsArtifact(t *testing.T) {
	_, ts := newTestServer(t)

	doReq(t, "PATCH", ts.URL+"/api/manifest/hello", "application/json",
		strings.NewReader(`{"hidden":true}`))
	if got := listTotal(t, ts, "/api/artifacts"); got != 0 {
		t.Fatalf("after hide, list total = %d, want 0", got)
	}
	resp, _ := doReq(t, "GET", ts.URL+"/api/artifact/hello", "", nil)
	if resp.StatusCode != 404 {
		t.Fatalf("hidden detail status = %d, want 404", resp.StatusCode)
	}

	resp, b := doReq(t, "PATCH", ts.URL+"/api/manifest/hello", "application/json",
		strings.NewReader(`{"hidden":false}`))
	if resp.StatusCode != 200 {
		t.Fatalf("un-hide patch status = %d body=%s", resp.StatusCode, b)
	}
	if got := listTotal(t, ts, "/api/artifacts"); got != 1 {
		t.Fatalf("after un-hide, list total = %d, want 1", got)
	}
	resp, _ = doReq(t, "GET", ts.URL+"/api/artifact/hello", "", nil)
	if resp.StatusCode != 200 {
		t.Fatalf("un-hidden detail status = %d, want 200", resp.StatusCode)
	}
}

// TestHideViaPatchOnJsxArtifacts covers the jsx/compiled route switches.
func TestHideViaPatchOnJsxArtifacts(t *testing.T) {
	_, ts := newTestServer(t)

	src := `export default function HiddenJsx() { return <div>hidden</div>; }`
	body := `{"name":"demos/hjsx","type":"jsx","source":` + jsonString(src) + `}`
	if resp, b := doReq(t, "POST", ts.URL+"/api/artifacts", "application/json", strings.NewReader(body)); resp.StatusCode != 201 {
		t.Fatalf("push jsx = %d %s", resp.StatusCode, b)
	}

	// Visible: /jsx serves the mounted source.
	resp, _ := doReq(t, "GET", ts.URL+"/jsx/demos/hjsx", "", nil)
	if resp.StatusCode != 200 {
		t.Fatalf("visible /jsx status = %d, want 200", resp.StatusCode)
	}

	// Hide it; /jsx now 404s.
	doReq(t, "PATCH", ts.URL+"/api/manifest/demos/hjsx", "application/json",
		strings.NewReader(`{"hidden":true}`))
	resp, _ = doReq(t, "GET", ts.URL+"/jsx/demos/hjsx", "", nil)
	if resp.StatusCode != 404 {
		t.Fatalf("hidden /jsx status = %d, want 404", resp.StatusCode)
	}
}

// TestIncludeHiddenRequiresWriteToken asserts include_hidden and the detail
// route's token exception are gated by the write token.
func TestIncludeHiddenRequiresWriteToken(t *testing.T) {
	ts := newTokenServer(t, "s3cret")

	// Hide hello with the token.
	if code := doReqAuth(t, "PATCH", ts.URL+"/api/manifest/hello", "s3cret", `{"hidden":true}`); code != 200 {
		t.Fatalf("hide with token = %d, want 200", code)
	}

	// Anonymous listing never sees the hidden artifact, even with include_hidden.
	if got := listTotal(t, ts, "/api/artifacts"); got != 0 {
		t.Fatalf("anon list total = %d, want 0", got)
	}
	if got := listTotal(t, ts, "/api/artifacts?include_hidden=true"); got != 0 {
		t.Fatalf("anon list with include_hidden = %d, want 0 (flag ignored without token)", got)
	}

	// Authenticated listing with include_hidden sees it.
	resp, b := doReqAuthRaw(t, "GET", ts.URL+"/api/artifacts?include_hidden=true", "s3cret", nil)
	if resp.StatusCode != 200 {
		t.Fatalf("auth list status = %d", resp.StatusCode)
	}
	var list struct {
		Total   int              `json:"total"`
		Results []map[string]any `json:"results"`
	}
	if err := json.Unmarshal(b, &list); err != nil {
		t.Fatalf("decode auth list: %v (%s)", err, b)
	}
	if list.Total != 1 {
		t.Fatalf("auth list with include_hidden total = %d, want 1", list.Total)
	}
	if list.Results[0]["hidden"] != true {
		t.Fatalf("auth list result hidden = %v, want true", list.Results[0]["hidden"])
	}

	// Anonymous detail 404s; authenticated detail returns the hidden artifact.
	resp, _ = doReqAuthRaw(t, "GET", ts.URL+"/api/artifact/hello", "", nil)
	if resp.StatusCode != 404 {
		t.Fatalf("anon hidden detail = %d, want 404", resp.StatusCode)
	}
	resp, b = doReqAuthRaw(t, "GET", ts.URL+"/api/artifact/hello", "s3cret", nil)
	if resp.StatusCode != 200 {
		t.Fatalf("auth hidden detail = %d, want 200", resp.StatusCode)
	}
	var wrap struct {
		Artifact struct {
			Hidden bool `json:"hidden"`
		} `json:"artifact"`
	}
	if err := json.Unmarshal(b, &wrap); err != nil {
		t.Fatalf("decode auth detail: %v (%s)", err, b)
	}
	if !wrap.Artifact.Hidden {
		t.Fatalf("auth detail hidden = false, want true (body=%s)", b)
	}

	// Un-hide with the token and confirm the anonymous listing recovers.
	doReqAuth(t, "PATCH", ts.URL+"/api/manifest/hello", "s3cret", `{"hidden":false}`)
	if got := listTotal(t, ts, "/api/artifacts"); got != 1 {
		t.Fatalf("after un-hide, anon list total = %d, want 1", got)
	}
}
