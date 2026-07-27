package artifacts

import (
	"os"
	"path/filepath"
	"sort"
	"testing"
)

func TestScanRecursesSubdirectories(t *testing.T) {
	root := t.TempDir()
	// top-level artifact keeps a bare name
	writeFile(t, filepath.Join(root, "top.jsx"), "export default function Top(){ return <div/>; }")
	// nested artifacts (mirrors the claude-download layout) get relative-path names
	nested := filepath.Join(root, "abc123", "artifacts")
	if err := os.MkdirAll(nested, 0o755); err != nil {
		t.Fatal(err)
	}
	writeFile(t, filepath.Join(nested, "Calendar.jsx"), "export default function Calendar(){ return <div/>; }")
	writeFile(t, filepath.Join(nested, "page.html"), "<title>My Page</title>")
	// noise dir should be skipped
	nm := filepath.Join(root, "node_modules")
	if err := os.MkdirAll(nm, 0o755); err != nil {
		t.Fatal(err)
	}
	writeFile(t, filepath.Join(nm, "ignored.jsx"), "export default function X(){ return <div/>; }")

	arts, err := NewScanner(root).Scan()
	if err != nil {
		t.Fatalf("Scan: %v", err)
	}
	got := make([]string, 0, len(arts))
	for _, a := range arts {
		got = append(got, a.Name)
	}
	sort.Strings(got)
	want := []string{"abc123/artifacts/Calendar", "abc123/artifacts/page", "top"}
	if len(got) != len(want) {
		t.Fatalf("names = %v, want %v", got, want)
	}
	for i := range want {
		if got[i] != want[i] {
			t.Fatalf("names = %v, want %v", got, want)
		}
	}

	// FindByName resolves a nested key
	a, err := NewScanner(root).FindByName("abc123/artifacts/Calendar")
	if err != nil {
		t.Fatalf("FindByName nested: %v", err)
	}
	if a.Title != "Calendar" || a.Type != "jsx" {
		t.Fatalf("nested artifact wrong: %+v", a)
	}
}

func TestScanDiscoversTSX(t *testing.T) {
	root := t.TempDir()
	// A TSX file with TypeScript annotations must be discovered as type "tsx".
	writeFile(t, filepath.Join(root, "typed-counter.tsx"),
		`import { useState } from "react";
export default function TypedCounter(): JSX.Element {
  const [n, setN] = useState<number>(0);
  return <button onClick={() => setN((c: number) => c + 1)}>{n}</button>;
}`)

	arts, err := NewScanner(root).Scan()
	if err != nil {
		t.Fatalf("Scan: %v", err)
	}
	if len(arts) != 1 {
		t.Fatalf("expected 1 artifact, got %d: %+v", len(arts), arts)
	}
	a := arts[0]
	if a.Type != "tsx" {
		t.Fatalf("expected type tsx, got %q", a.Type)
	}
	if a.Title != "TypedCounter" {
		t.Fatalf("expected title TypedCounter (regex stops before return-type annotation), got %q", a.Title)
	}
	if a.Filename != "typed-counter.tsx" {
		t.Fatalf("expected filename typed-counter.tsx, got %q", a.Filename)
	}
}

func writeFile(t *testing.T, path, content string) {
	t.Helper()
	if err := os.WriteFile(path, []byte(content), 0o644); err != nil {
		t.Fatal(err)
	}
}
