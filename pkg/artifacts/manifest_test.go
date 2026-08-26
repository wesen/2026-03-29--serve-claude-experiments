package artifacts

import (
	"os"
	"path/filepath"
	"testing"
)

func TestScannerAppliesManifestMetadata(t *testing.T) {
	t.Parallel()

	dir := t.TempDir()
	writeTestFile(t, filepath.Join(dir, "demo.jsx"), `export default function DemoApp() { return <div>Hello</div>; }`)
	writeTestFile(t, filepath.Join(dir, "demo.manifest.json"), `{
  "title": "Demo App",
  "description": "A small demo artifact.",
  "tags": ["demo", "react"],
  "original_date": "2026-03-29",
  "links": [
    { "label": "Source", "url": "https://example.com/demo" }
  ]
}`)

	arts, err := NewScanner(dir).Scan()
	if err != nil {
		t.Fatalf("Scan returned error: %v", err)
	}
	if len(arts) != 1 {
		t.Fatalf("expected 1 artifact, got %d", len(arts))
	}

	a := arts[0]
	if !a.HasManifest {
		t.Fatalf("expected artifact to report HasManifest")
	}
	if a.ManifestError != "" {
		t.Fatalf("expected no manifest error, got %q", a.ManifestError)
	}
	if a.Title != "Demo App" {
		t.Fatalf("expected manifest title override, got %q", a.Title)
	}
	if a.Description != "A small demo artifact." {
		t.Fatalf("unexpected description: %q", a.Description)
	}
	if a.OriginalDate != "2026-03-29" {
		t.Fatalf("unexpected original date: %q", a.OriginalDate)
	}
	if len(a.Tags) != 2 || a.Tags[0] != "demo" || a.Tags[1] != "react" {
		t.Fatalf("unexpected tags: %#v", a.Tags)
	}
	if len(a.Links) != 1 || a.Links[0].Label != "Source" {
		t.Fatalf("unexpected links: %#v", a.Links)
	}
}

func TestScannerKeepsArtifactWhenManifestInvalid(t *testing.T) {
	t.Parallel()

	dir := t.TempDir()
	writeTestFile(t, filepath.Join(dir, "demo.html"), "<!DOCTYPE html><html><head><title>Fallback</title></head><body>Hello</body></html>")
	writeTestFile(t, filepath.Join(dir, "demo.manifest.json"), `{
  "title": "Broken Demo",
  "original_date": "03/29/2026"
}`)

	arts, err := NewScanner(dir).Scan()
	if err != nil {
		t.Fatalf("Scan returned error: %v", err)
	}
	if len(arts) != 1 {
		t.Fatalf("expected 1 artifact, got %d", len(arts))
	}

	a := arts[0]
	if !a.HasManifest {
		t.Fatalf("expected artifact to report HasManifest")
	}
	if a.ManifestError == "" {
		t.Fatalf("expected manifest error to be recorded")
	}
	if a.Title != "Fallback" {
		t.Fatalf("expected scanner-derived title fallback, got %q", a.Title)
	}
}

func TestLoadManifestRejectsUnknownFields(t *testing.T) {
	t.Parallel()

	dir := t.TempDir()
	path := filepath.Join(dir, "demo.manifest.json")
	writeTestFile(t, path, `{
  "title": "Demo",
  "unknown": true
}`)

	_, err := loadManifest(path)
	if err == nil {
		t.Fatalf("expected error for unknown field")
	}
}

func writeTestFile(t *testing.T, path string, content string) {
	t.Helper()
	if err := os.WriteFile(path, []byte(content), 0o644); err != nil {
		t.Fatalf("writing %s: %v", path, err)
	}
}

func TestManifestImportsValidatedAndApplied(t *testing.T) {
	t.Parallel()

	dir := t.TempDir()
	writeTestFile(t, filepath.Join(dir, "demo.jsx"), `export default function Demo(){ return <div/>; }`)
	writeTestFile(t, filepath.Join(dir, "demo.manifest.json"), `{
  "title": "Demo",
  "imports": {
    "@duckdb/duckdb-wasm": "https://esm.sh/@duckdb/duckdb-wasm@1.29.0",
    "my-lib": "./vendor/my-lib.js"
  }
}`)

	arts, err := NewScanner(dir).Scan()
	if err != nil {
		t.Fatalf("Scan: %v", err)
	}
	if len(arts) != 1 {
		t.Fatalf("expected 1 artifact, got %d", len(arts))
	}
	a := arts[0]
	if a.ManifestError != "" {
		t.Fatalf("unexpected manifest error: %q", a.ManifestError)
	}
	if len(a.Imports) != 2 {
		t.Fatalf("expected 2 imports, got %d: %#v", len(a.Imports), a.Imports)
	}
	if a.Imports["@duckdb/duckdb-wasm"] != "https://esm.sh/@duckdb/duckdb-wasm@1.29.0" {
		t.Fatalf("unexpected duckdb url: %q", a.Imports["@duckdb/duckdb-wasm"])
	}
	if a.Imports["my-lib"] != "./vendor/my-lib.js" {
		t.Fatalf("unexpected my-lib url: %q", a.Imports["my-lib"])
	}
}

func TestManifestImportsRejectsBadEntries(t *testing.T) {
	t.Parallel()

	cases := []struct {
		name string
		json string
	}{
		{
			name: "absolute specifier with scheme",
			json: `{"title":"D","imports":{"https://evil.com/x":"https://esm.sh/x"}}`,
		},
		{
			name: "non-http scheme",
			json: `{"title":"D","imports":{"my-lib":"file:///etc/passwd"}}`,
		},
		{
			name: "blank value",
			json: `{"title":"D","imports":{"my-lib":""}}`,
		},
	}
	for _, c := range cases {
		c := c
		t.Run(c.name, func(t *testing.T) {
			t.Parallel()
			dir := t.TempDir()
			path := filepath.Join(dir, "demo.manifest.json")
			writeTestFile(t, path, c.json)
			_, err := loadManifest(path)
			if err == nil {
				t.Fatalf("expected error for %s", c.name)
			}
		})
	}
}

func TestManifestHiddenRoundTrips(t *testing.T) {
	t.Parallel()

	dir := t.TempDir()
	path := filepath.Join(dir, "demo.manifest.json")

	// hidden:true round-trips through WriteManifest -> LoadManifest.
	if err := WriteManifest(path, &ArtifactManifest{Title: "Hidden One", Hidden: true}); err != nil {
		t.Fatalf("WriteManifest: %v", err)
	}
	m, err := LoadManifest(path)
	if err != nil {
		t.Fatalf("LoadManifest: %v", err)
	}
	if !m.Hidden {
		t.Fatalf("expected hidden=true, got false")
	}

	// hidden is omitted from JSON when false (default), so old manifests that
	// never set it stay valid and visible.
	dir2 := t.TempDir()
	path2 := filepath.Join(dir2, "demo.manifest.json")
	writeTestFile(t, path2, `{"title":"Visible One"}`)
	m2, err := loadManifest(path2)
	if err != nil {
		t.Fatalf("loadManifest without hidden: %v", err)
	}
	if m2.Hidden {
		t.Fatalf("expected hidden=false by default, got true")
	}
}

func TestScannerAppliesHiddenFlag(t *testing.T) {
	t.Parallel()

	dir := t.TempDir()
	writeTestFile(t, filepath.Join(dir, "visible.html"), `<!DOCTYPE html><title>Visible</title><body>v</body>`)
	writeTestFile(t, filepath.Join(dir, "visible.manifest.json"), `{"title":"Visible"}`)
	writeTestFile(t, filepath.Join(dir, "secret.html"), `<!DOCTYPE html><title>Secret</title><body>s</body>`)
	writeTestFile(t, filepath.Join(dir, "secret.manifest.json"), `{"title":"Secret","hidden":true}`)

	arts, err := NewScanner(dir).Scan()
	if err != nil {
		t.Fatalf("Scan: %v", err)
	}
	if len(arts) != 2 {
		t.Fatalf("expected 2 artifacts, got %d", len(arts))
	}
	byName := map[string]Artifact{}
	for _, a := range arts {
		byName[a.Name] = a
	}
	if byName["visible"].Hidden {
		t.Fatalf("visible artifact should not be hidden")
	}
	if !byName["secret"].Hidden {
		t.Fatalf("secret artifact should be hidden")
	}
	// Scan returns hidden artifacts too: the write API must be able to find them
	// to un-hide them. FindByName mirrors that.
	art, err := NewScanner(dir).FindByName("secret")
	if err != nil {
		t.Fatalf("FindByName(secret): %v", err)
	}
	if !art.Hidden {
		t.Fatalf("FindByName(secret).Hidden = false, want true")
	}
}
