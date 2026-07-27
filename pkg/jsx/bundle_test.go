package jsx

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestGenerateBundle(t *testing.T) {
	t.Parallel()

	sourceDir := t.TempDir()
	outputDir := t.TempDir()

	source := `export default function DemoApp() {
  return <div>Hello</div>;
}`
	if err := os.WriteFile(filepath.Join(sourceDir, "demo.jsx"), []byte(source), 0o644); err != nil {
		t.Fatalf("writing source file: %v", err)
	}

	manifest, err := GenerateBundle(sourceDir, outputDir)
	if err != nil {
		t.Fatalf("GenerateBundle returned error: %v", err)
	}
	if len(manifest.Entries) != 1 {
		t.Fatalf("expected one manifest entry, got %d", len(manifest.Entries))
	}
	entry := manifest.Entries[0]
	if entry.Name != "demo" {
		t.Fatalf("expected entry name demo, got %q", entry.Name)
	}
	if entry.SourceSHA256 != SourceSHA256([]byte(source)) {
		t.Fatalf("unexpected source hash: %q", entry.SourceSHA256)
	}

	compiledBytes, err := os.ReadFile(filepath.Join(outputDir, entry.ScriptFile))
	if err != nil {
		t.Fatalf("reading compiled output: %v", err)
	}
	compiled := string(compiledBytes)
	for _, want := range []string{
		`import React from "react";`,
		`import { createRoot as __artifactCreateRoot } from "react-dom/client";`,
		`React.createElement("div", null, "Hello")`,
	} {
		if !strings.Contains(compiled, want) {
			t.Fatalf("expected compiled output to contain %q, got %q", want, compiled)
		}
	}

	manifestBytes, err := os.ReadFile(filepath.Join(outputDir, "manifest.json"))
	if err != nil {
		t.Fatalf("reading manifest: %v", err)
	}
	if !strings.Contains(string(manifestBytes), `"name": "demo"`) {
		t.Fatalf("expected manifest to contain entry for demo, got %q", string(manifestBytes))
	}
}

func TestGenerateBundleCompilesTSX(t *testing.T) {
	t.Parallel()

	sourceDir := t.TempDir()
	outputDir := t.TempDir()

	// TSX source with TypeScript annotations that must be stripped, including a
	// deliberate type violation (assigning a string to a number) that proves
	// types are erased, not enforced.
	source := `import { useState } from "react";
interface Props { label: string; }
export default function TypedDemo(props: Props): JSX.Element {
  const [n, setN] = useState<number>(0);
  const bad: number = "not a number";
  return <button onClick={() => setN((c: number) => c + 1)}>{props.label}: {n} {bad}</button>;
}`
	if err := os.WriteFile(filepath.Join(sourceDir, "typed-demo.tsx"), []byte(source), 0o644); err != nil {
		t.Fatalf("writing source file: %v", err)
	}

	manifest, err := GenerateBundle(sourceDir, outputDir)
	if err != nil {
		t.Fatalf("GenerateBundle returned error: %v", err)
	}
	if len(manifest.Entries) != 1 {
		t.Fatalf("expected one manifest entry, got %d", len(manifest.Entries))
	}
	entry := manifest.Entries[0]
	if entry.Name != "typed-demo" {
		t.Fatalf("expected entry name typed-demo, got %q", entry.Name)
	}

	compiledBytes, err := os.ReadFile(filepath.Join(outputDir, entry.ScriptFile))
	if err != nil {
		t.Fatalf("reading compiled output: %v", err)
	}
	compiled := string(compiledBytes)
	// JSX transformed to React.createElement and React import injected.
	for _, want := range []string{
		`import React from "react";`,
		`React.createElement("button"`,
		`useState(0)`,
	} {
		if !strings.Contains(compiled, want) {
			t.Fatalf("expected compiled output to contain %q, got %q", want, compiled)
		}
	}
	// TypeScript-only syntax must be stripped: no interface, no type annotations.
	for _, banned := range []string{"interface Props", `: number`, `: string`, "JSX.Element"} {
		if strings.Contains(compiled, banned) {
			t.Fatalf("expected TS syntax %q to be stripped, but it appears in: %q", banned, compiled)
		}
	}
}
