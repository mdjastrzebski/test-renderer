import packageJson from "../package.json" with { type: "json" };
import { logger } from "./logger.ts";

type Semver = { major: number; minor: number; patch: number };

function getSupportedReactRange(): string {
  const supportedReactRange = packageJson.testRenderer?.supportedReactRange;

  if (typeof supportedReactRange !== "string" || supportedReactRange.trim() === "") {
    throw new Error("package.json must define testRenderer.supportedReactRange");
  }

  return supportedReactRange;
}

function parseSemver(version: string): Semver {
  const match = /^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/.exec(version);

  if (!match) {
    throw new Error(`Unsupported semver format: ${version}`);
  }

  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
  };
}

function compareSemver(left: Semver, right: Semver): number {
  if (left.major !== right.major) {
    return left.major - right.major;
  }

  if (left.minor !== right.minor) {
    return left.minor - right.minor;
  }

  return left.patch - right.patch;
}

function incrementCaretUpperBound(version: Semver): Semver {
  if (version.major > 0) {
    return {
      major: version.major + 1,
      minor: 0,
      patch: 0,
    };
  }

  return {
    major: 0,
    minor: version.minor + 1,
    patch: 0,
  };
}

function incrementTildeUpperBound(version: Semver): Semver {
  return {
    major: version.major,
    minor: version.minor + 1,
    patch: 0,
  };
}

function parseExclusiveUpperBounds(range: string): Semver[] {
  const upperBounds: Semver[] = [];
  const lessThanMatches = range.matchAll(/<\s*(\d+\.\d+\.\d+(?:[-+][^\s|]+)?)/g);

  for (const match of lessThanMatches) {
    upperBounds.push(parseSemver(match[1]));
  }

  const caretMatches = range.matchAll(/\^(\d+\.\d+\.\d+(?:[-+][^\s|]+)?)/g);
  for (const match of caretMatches) {
    upperBounds.push(incrementCaretUpperBound(parseSemver(match[1])));
  }

  const tildeMatches = range.matchAll(/~(\d+\.\d+\.\d+(?:[-+][^\s|]+)?)/g);
  for (const match of tildeMatches) {
    upperBounds.push(incrementTildeUpperBound(parseSemver(match[1])));
  }

  return upperBounds;
}

function getSupportedReactCeiling(range: string): Semver {
  const upperBounds = parseExclusiveUpperBounds(range);

  if (upperBounds.length === 0) {
    throw new Error(`Could not derive a supported React ceiling from range: ${range}`);
  }

  return upperBounds.reduce((lowest, candidate) =>
    compareSemver(candidate, lowest) < 0 ? candidate : lowest,
  );
}

function formatSemver(version: Semver): string {
  return `${version.major}.${version.minor}.${version.patch}`;
}

function getSupportedLinesLabel(upperBound: Semver): string {
  if (upperBound.patch === 0 && upperBound.minor > 0) {
    return `React ${upperBound.major}.0.x through ${upperBound.major}.${upperBound.minor - 1}.x`;
  }

  if (upperBound.minor === 0 && upperBound.patch === 0) {
    return `React ${upperBound.major - 1}.x`;
  }

  return `React versions <${formatSemver(upperBound)}`;
}

async function getLatestReactVersion(): Promise<string> {
  const overriddenVersion = process.env.REACT_RELEASE_GUARD_LATEST;

  if (overriddenVersion) {
    return overriddenVersion;
  }

  const response = await fetch("https://registry.npmjs.org/react");

  if (!response.ok) {
    throw new Error(
      `Failed to fetch react package metadata: ${response.status} ${response.statusText}`,
    );
  }

  return parseLatestVersion(await response.json());
}

function parseLatestVersion(metadata: unknown): string {
  if (typeof metadata === "object" && metadata !== null && "dist-tags" in metadata) {
    const distTags = metadata["dist-tags"];
    if (typeof distTags === "object" && distTags !== null && "latest" in distTags) {
      const { latest } = distTags;
      if (typeof latest === "string") {
        return latest;
      }
    }
  }

  throw new Error("Missing dist-tags.latest in react package metadata");
}

async function main() {
  const latestVersion = await getLatestReactVersion();
  const parsedLatest = parseSemver(latestVersion);
  const peerRange = packageJson.peerDependencies?.react ?? "<missing>";
  const supportedReactRange = getSupportedReactRange();
  const supportedReactCeiling = getSupportedReactCeiling(supportedReactRange);
  const supportedLinesLabel = getSupportedLinesLabel(supportedReactCeiling);

  if (compareSemver(parsedLatest, supportedReactCeiling) < 0) {
    logger.info(
      `React ${latestVersion} is still within the supported window (${supportedLinesLabel}).`,
    );
    return;
  }

  const failureLines = [
    `React ${latestVersion} has been released on npm, but this repository currently supports only ${supportedLinesLabel}.`,
    `A plain npm install of test-renderer is no longer safely constrained for the newest React release.`,
    `Current peerDependencies.react: ${peerRange}`,
    `Configured supportedReactRange: ${supportedReactRange}`,
    `Current derived React ceiling: <${formatSemver(supportedReactCeiling)}`,
    `Update testRenderer.supportedReactRange or tighten peerDependencies.react before relying on latest again.`,
  ];

  throw new Error(failureLines.join("\n"));
}

main().catch((error: unknown) => {
  logger.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
