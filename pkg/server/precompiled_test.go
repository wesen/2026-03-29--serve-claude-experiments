package server

import (
	"html/template"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/go-go-golems/serve-artifacts/pkg/artifacts"
	"github.com/go-go-golems/serve-artifacts/pkg/jsx"
)

func TestPrecompiledBundleResolve(t *testing.T) {
	t.Parallel()

	dir := t.TempDir()
	source := `export default function DemoApp() { return <div>Hello</div>; }`
	path := filepath.Join(dir, "demo.jsx")
	if err := os.WriteFile(path, []byte(source), 0o644); err != nil {
		t.Fatalf("writing source file: %v", err)
	}

	artifact := &artifacts.Artifact{
		Name: "demo",
		Type: "jsx",
		Path: path,
	}

	t.Run("matching hash", func(t *testing.T) {
		t.Parallel()

		bundle := &precompiledBundle{
			entries: map[string]jsx.BundleEntry{
				"demo": {
					Name:         "demo",
					ScriptFile:   "demo.js",
					SourceSHA256: jsx.SourceSHA256([]byte(source)),
				},
			},
		}

		entry, err := bundle.resolve(artifact)
		if err != nil {
			t.Fatalf("resolve returned error: %v", err)
		}
		if entry == nil || entry.Name != "demo" {
			t.Fatalf("expected matching entry, got %#v", entry)
		}
	})

	t.Run("mismatched hash", func(t *testing.T) {
		t.Parallel()

		bundle := &precompiledBundle{
			entries: map[string]jsx.BundleEntry{
				"demo": {
					Name:         "demo",
					ScriptFile:   "demo.js",
					SourceSHA256: "not-a-real-hash",
				},
			},
		}

		entry, err := bundle.resolve(artifact)
		if err != nil {
			t.Fatalf("resolve returned error: %v", err)
		}
		if entry != nil {
			t.Fatalf("expected nil entry for mismatched hash, got %#v", entry)
		}
	})
}

func TestHandleViewSwitchesBetweenPrecompiledAndFallback(t *testing.T) {
	t.Parallel()

	dir := t.TempDir()
	source := `export default function DemoApp() { return <div>Hello</div>; }`
	path := filepath.Join(dir, "demo.jsx")
	if err := os.WriteFile(path, []byte(source), 0o644); err != nil {
		t.Fatalf("writing source file: %v", err)
	}

	jsxHostTmpl, err := template.New("jsx-host.html").ParseFS(templateFS, "templates/jsx-host.html")
	if err != nil {
		t.Fatalf("parsing template: %v", err)
	}

	newServer := func(hash string) *Server {
		return &Server{
			scanner:         artifacts.NewScanner(dir),
			precompiled:     &precompiledBundle{entries: map[string]jsx.BundleEntry{"demo": {Name: "demo", ScriptFile: "demo.js", SourceSHA256: hash}}},
			jsxHostTemplate: jsxHostTmpl,
		}
	}

	t.Run("precompiled mode", func(t *testing.T) {
		t.Parallel()

		req := httptest.NewRequest("GET", "/view/demo", nil)
		req.SetPathValue("name", "demo")
		rec := httptest.NewRecorder()

		newServer(jsx.SourceSHA256([]byte(source))).handleView(rec, req)
		body := rec.Body.String()
		if !strings.Contains(body, `src="/compiled/demo"`) {
			t.Fatalf("expected compiled script src, got %q", body)
		}
		if strings.Contains(body, "babel.min.js") {
			t.Fatalf("did not expect Babel in precompiled mode, got %q", body)
		}
	})

	t.Run("fallback mode", func(t *testing.T) {
		t.Parallel()

		req := httptest.NewRequest("GET", "/view/demo", nil)
		req.SetPathValue("name", "demo")
		rec := httptest.NewRecorder()

		newServer("stale-hash").handleView(rec, req)
		body := rec.Body.String()
		// Fallback now fetches /jsx/... via an inline module script (Babel.transform),
		// not a <script src=...> tag. The template escapes slashes, so check for
		// the path components and the explicit transform call.
		if !strings.Contains(body, `jsx`) || !strings.Contains(body, `demo`) {
			t.Fatalf("expected fallback fetch /jsx/demo, got %q", body)
		}
		if !strings.Contains(body, `Babel.transform`) {
			t.Fatalf("expected explicit Babel.transform in fallback, got %q", body)
		}
		if !strings.Contains(body, "babel.min.js") {
			t.Fatalf("expected Babel in fallback mode, got %q", body)
		}
	})
}

func TestHandleViewTSXFallbackSetsPresets(t *testing.T) {
	t.Parallel()

	dir := t.TempDir()
	source := `import { useState } from "react";
export default function TypedDemo(): JSX.Element {
  const [n, setN] = useState<number>(0);
  return <button onClick={() => setN((c: number) => c + 1)}>{n}</button>;
}`
	path := filepath.Join(dir, "typed-demo.tsx")
	if err := os.WriteFile(path, []byte(source), 0o644); err != nil {
		t.Fatalf("writing source file: %v", err)
	}

	jsxHostTmpl, err := template.New("jsx-host.html").ParseFS(templateFS, "templates/jsx-host.html")
	if err != nil {
		t.Fatalf("parsing template: %v", err)
	}

	t.Run("fallback sets typescript preset", func(t *testing.T) {
		srv := &Server{
			scanner:         artifacts.NewScanner(dir),
			precompiled:     &precompiledBundle{entries: map[string]jsx.BundleEntry{}},
			jsxHostTemplate: jsxHostTmpl,
		}
		req := httptest.NewRequest("GET", "/view/typed-demo", nil)
		req.SetPathValue("name", "typed-demo")
		rec := httptest.NewRecorder()
		srv.handleView(rec, req)
		body := rec.Body.String()
		// The fallback path fetches /jsx/... and transforms with Babel.transform
		// explicitly (not via a data-presets script tag), so check for the fetch
		// URL and the presets value embedded in the inline module script. The
		// template escapes forward slashes in JS strings, so match accordingly.
		if !strings.Contains(body, `typed-demo`) || !strings.Contains(body, `jsx`) {
			t.Fatalf("expected fallback fetch /jsx/ src, got %q", body)
		}
		if !strings.Contains(body, `typescript,react`) {
			t.Fatalf("expected typescript,react presets in fallback, got %q", body)
		}
		if !strings.Contains(body, `Babel.transform`) {
			t.Fatalf("expected explicit Babel.transform in fallback, got %q", body)
		}
	})

	t.Run("precompiled mode omits presets", func(t *testing.T) {
		srv := &Server{
			scanner:         artifacts.NewScanner(dir),
			precompiled:     &precompiledBundle{entries: map[string]jsx.BundleEntry{"typed-demo": {Name: "typed-demo", ScriptFile: "typed-demo.js", SourceSHA256: jsx.SourceSHA256([]byte(source))}}},
			jsxHostTemplate: jsxHostTmpl,
		}
		req := httptest.NewRequest("GET", "/view/typed-demo", nil)
		req.SetPathValue("name", "typed-demo")
		rec := httptest.NewRecorder()
		srv.handleView(rec, req)
		body := rec.Body.String()
		if !strings.Contains(body, `src="/compiled/typed-demo"`) {
			t.Fatalf("expected compiled src, got %q", body)
		}
		if strings.Contains(body, "data-presets") {
			t.Fatalf("did not expect data-presets in precompiled mode, got %q", body)
		}
		if strings.Contains(body, "babel.min.js") {
			t.Fatalf("did not expect Babel in precompiled mode, got %q", body)
		}
	})
}

func TestHandleViewMergesManifestImportsIntoImportMap(t *testing.T) {
	t.Parallel()

	dir := t.TempDir()
	source := `export default function Demo(){ return <div/>; }`
	if err := os.WriteFile(filepath.Join(dir, "demo.jsx"), []byte(source), 0o644); err != nil {
		t.Fatalf("writing source: %v", err)
	}
	// Manifest declaring an extra import-map entry.
	manifest := `{"title":"Demo","imports":{"@duckdb/duckdb-wasm":"https://esm.sh/@duckdb/duckdb-wasm@1.29.0"}}`
	if err := os.WriteFile(filepath.Join(dir, "demo.manifest.json"), []byte(manifest), 0o644); err != nil {
		t.Fatalf("writing manifest: %v", err)
	}

	jsxHostTmpl, err := template.New("jsx-host.html").ParseFS(templateFS, "templates/jsx-host.html")
	if err != nil {
		t.Fatalf("parsing template: %v", err)
	}

	t.Run("extra import present in host page", func(t *testing.T) {
		srv := &Server{
			scanner:         artifacts.NewScanner(dir),
			precompiled:     &precompiledBundle{entries: map[string]jsx.BundleEntry{}},
			jsxHostTemplate: jsxHostTmpl,
		}
		req := httptest.NewRequest("GET", "/view/demo", nil)
		req.SetPathValue("name", "demo")
		rec := httptest.NewRecorder()
		srv.handleView(rec, req)
		body := rec.Body.String()
		// The declared import must appear as a clean (unescaped) JSON entry.
		if !strings.Contains(body, `"@duckdb/duckdb-wasm": "https://esm.sh/@duckdb/duckdb-wasm@1.29.0"`) {
			t.Fatalf("expected extra import-map entry in host page, got:\n%s", body)
		}
		// Must not be HTML-escaped (the template.HTML fix).
		if strings.Contains(body, "&#34;@duckdb") {
			t.Fatalf("import-map entry was HTML-escaped (should be template.HTML): got %q", body)
		}
	})

	t.Run("artifact without imports has no extra entry", func(t *testing.T) {
		dir2 := t.TempDir()
		if err := os.WriteFile(filepath.Join(dir2, "plain.jsx"), []byte(source), 0o644); err != nil {
			t.Fatalf("writing source: %v", err)
		}
		srv := &Server{
			scanner:         artifacts.NewScanner(dir2),
			precompiled:     &precompiledBundle{entries: map[string]jsx.BundleEntry{}},
			jsxHostTemplate: jsxHostTmpl,
		}
		req := httptest.NewRequest("GET", "/view/plain", nil)
		req.SetPathValue("name", "plain")
		rec := httptest.NewRecorder()
		srv.handleView(rec, req)
		body := rec.Body.String()
		if strings.Contains(body, "duckdb") {
			t.Fatalf("plain artifact should not contain duckdb import, got:\n%s", body)
		}
		// The import map should still close cleanly (no dangling comma).
		if !strings.Contains(body, `"date-fns": "https://esm.sh/date-fns@3"`) {
			t.Fatalf("expected shared import map entries, got:\n%s", body)
		}
	})
}
