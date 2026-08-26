package artifacts

import (
	"encoding/json"
	"fmt"
	"net/url"
	"os"
	"strings"
	"time"
)

const manifestSuffix = ".manifest.json"

type ArtifactLink struct {
	Label string `json:"label"`
	URL   string `json:"url"`
}

type ArtifactManifest struct {
	Title        string         `json:"title"`
	Description  string         `json:"description"`
	Tags         []string       `json:"tags"`
	OriginalDate string         `json:"original_date"`
	Links        []ArtifactLink `json:"links"`
	// Imports declares extra import-map entries merged into the JSX/TSX host
	// page for this artifact only. Keys are bare module specifiers (e.g.
	// "@duckdb/duckdb-wasm"); values are absolute URLs (http/https) or relative
	// paths the server serves. This lets an artifact pull in a third-party
	// dependency without editing the shared host template.
	Imports map[string]string `json:"imports"`
	// Hidden removes the artifact from the public site: it is excluded from the
	// index, search, search-index, and every per-request render route (which
	// return 404), while remaining manageable through the write API (manifest
	// PUT/PATCH, push) so it can be un-hidden. Default false keeps every
	// existing manifest visible with no migration.
	Hidden bool `json:"hidden"`
}

func isManifestFile(name string) bool {
	return strings.HasSuffix(name, manifestSuffix)
}

func loadManifest(path string) (*ArtifactManifest, error) {
	f, err := os.Open(path)
	if err != nil {
		return nil, fmt.Errorf("opening manifest: %w", err)
	}
	defer f.Close()

	var manifest ArtifactManifest
	dec := json.NewDecoder(f)
	dec.DisallowUnknownFields()
	if err := dec.Decode(&manifest); err != nil {
		return nil, fmt.Errorf("decoding manifest: %w", err)
	}
	if dec.More() {
		return nil, fmt.Errorf("decoding manifest: unexpected trailing JSON content")
	}
	if err := validateManifest(&manifest); err != nil {
		return nil, err
	}
	return &manifest, nil
}

func validateManifest(m *ArtifactManifest) error {
	if strings.TrimSpace(m.Title) == "" && m.Title != "" {
		return fmt.Errorf("validating manifest: title must not be blank")
	}

	normalizedTags := make([]string, 0, len(m.Tags))
	for _, tag := range m.Tags {
		trimmed := strings.TrimSpace(tag)
		if trimmed == "" {
			return fmt.Errorf("validating manifest: tags must not contain blank values")
		}
		normalizedTags = append(normalizedTags, trimmed)
	}
	m.Tags = normalizedTags

	if m.OriginalDate != "" {
		if _, err := time.Parse("2006-01-02", m.OriginalDate); err != nil {
			return fmt.Errorf("validating manifest: original_date must use YYYY-MM-DD: %w", err)
		}
	}

	for i, link := range m.Links {
		if strings.TrimSpace(link.Label) == "" {
			return fmt.Errorf("validating manifest: links[%d].label must not be blank", i)
		}
		if strings.TrimSpace(link.URL) == "" {
			return fmt.Errorf("validating manifest: links[%d].url must not be blank", i)
		}
		u, err := url.Parse(link.URL)
		if err != nil {
			return fmt.Errorf("validating manifest: links[%d].url parse error: %w", i, err)
		}
		if u.Scheme != "http" && u.Scheme != "https" {
			return fmt.Errorf("validating manifest: links[%d].url must use http or https", i)
		}
		m.Links[i].Label = strings.TrimSpace(link.Label)
		m.Links[i].URL = strings.TrimSpace(link.URL)
	}

	m.Title = strings.TrimSpace(m.Title)
	m.Description = strings.TrimSpace(m.Description)

	// Imports: keys are bare module specifiers (non-empty, no scheme), values
	// are absolute http/https URLs or relative paths. Reject blanks and
	// non-http(s) absolute URLs so a manifest can't point at file:// etc.
	for spec, target := range m.Imports {
		spec = strings.TrimSpace(spec)
		target = strings.TrimSpace(target)
		if spec == "" || target == "" {
			return fmt.Errorf("validating manifest: imports entries must have non-empty specifier and URL")
		}
		if strings.Contains(spec, ":") {
			return fmt.Errorf("validating manifest: import specifier %q must be a bare module specifier, not an absolute URL", spec)
		}
		if u, err := url.Parse(target); err == nil && u.IsAbs() {
			if u.Scheme != "http" && u.Scheme != "https" {
				return fmt.Errorf("validating manifest: import %q URL must use http or https, got scheme %q", spec, u.Scheme)
			}
		}
		m.Imports[spec] = target
	}

	return nil
}

func applyManifest(a *Artifact, m *ArtifactManifest) {
	if m.Title != "" {
		a.Title = m.Title
	}
	a.Description = m.Description
	a.Tags = append([]string(nil), m.Tags...)
	a.OriginalDate = m.OriginalDate
	a.Links = append([]ArtifactLink(nil), m.Links...)
	if len(m.Imports) > 0 {
		a.Imports = make(map[string]string, len(m.Imports))
		for k, v := range m.Imports {
			a.Imports[k] = v
		}
	}
	a.Hidden = m.Hidden
}
