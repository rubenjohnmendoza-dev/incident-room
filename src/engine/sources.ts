import data from "../../data/sources.json" with { type: "json" };

export interface Source { readonly project: string; readonly path: string; readonly title: string; readonly quote: string; readonly line: number }
export const PROJECTS: Readonly<Record<string, { readonly name: string; readonly repo: string; readonly commit: string }>> = data.projects;
export const SOURCES: Readonly<Record<string, Source>> = data.sources;

/** A link to the exact line, at the commit that was read. */
export function linkTo(id: string): string {
  const source = SOURCES[id]!, { repo, commit } = PROJECTS[source.project]!;
  return `https://github.com/${repo}/blob/${commit}/${source.path}${source.path.endsWith(".md") ? "?plain=1" : ""}#L${source.line}`;
}
