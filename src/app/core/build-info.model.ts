export interface BuildInfo {
  version: string; // package.json version
  buildNumber: number; // git rev-list --count HEAD (monotonic build number)
  commit: string; // short sha
  branch: string;
  lastRelease: string | null; // nearest vX.Y.Z tag reachable from HEAD, e.g. 'v0.5.2'
  commitsSinceRelease: number; // git rev-list --count <lastRelease>..HEAD (0 if none/untagged)
  dirty: boolean; // uncommitted changes at build time
  builtAt: string; // ISO timestamp of the build
}
