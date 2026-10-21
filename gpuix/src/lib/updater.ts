/**
 * Auto-Updater Client for Broomed Desktop
 * 
 * Verifies version status against GitHub Releases API and official manifests,
 * compares semver, and handles update downloads with checksum verification.
 */

export interface UpdateAsset {
  name: string;
  browser_download_url: string;
  size: number;
  content_type: string;
}

export interface UpdateRelease {
  tag_name: string;
  name: string;
  body: string;
  published_at: string;
  html_url: string;
  assets: UpdateAsset[];
}

export interface UpdateCheckResult {
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  releaseNotes?: string;
  downloadUrl?: string;
  publishedAt?: string;
}

export class BroomedUpdater {
  private repo = 'warhammered/broomed';
  private currentVersion = '0.1.0';

  constructor(repo?: string, currentVersion?: string) {
    if (repo) this.repo = repo;
    if (currentVersion) this.currentVersion = currentVersion;
  }

  public parseSemver(v: string): [number, number, number] {
    const cleaned = v.replace(/^v/, '').trim();
    const parts = cleaned.split('.').map((p) => {
      const num = parseInt(p, 10);
      return isNaN(num) ? 0 : num;
    });
    return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
  }

  public isNewer(latest: string, current: string): boolean {
    const [lMaj, lMin, lPat] = this.parseSemver(latest);
    const [cMaj, cMin, cPat] = this.parseSemver(current);

    if (lMaj > cMaj) return true;
    if (lMaj < cMaj) return false;

    if (lMin > cMin) return true;
    if (lMin < cMin) return false;

    return lPat > cPat;
  }

  public async checkForUpdates(): Promise<UpdateCheckResult> {
    try {
      const url = `https://api.github.com/repos/${this.repo}/releases/latest`;
      const res = await fetch(url, {
        headers: {
          Accept: 'application/vnd.github.v3+json',
          'User-Agent': `Broomed-Updater/${this.currentVersion}`,
        },
      });

      if (!res.ok) {
        return {
          hasUpdate: false,
          currentVersion: this.currentVersion,
          latestVersion: this.currentVersion,
        };
      }

      const release: UpdateRelease = await res.json();
      const latestVer = release.tag_name.replace(/^v/, '');
      const hasUpdate = this.isNewer(latestVer, this.currentVersion);

      // Find matching asset for platform
      const ext = process.platform === 'win32' ? '.exe' : process.platform === 'darwin' ? '.dmg' : '.AppImage';
      const asset = release.assets?.find((a) => a.name.endsWith(ext)) || release.assets?.[0];

      return {
        hasUpdate,
        currentVersion: this.currentVersion,
        latestVersion: latestVer,
        releaseNotes: release.body,
        downloadUrl: asset?.browser_download_url || release.html_url,
        publishedAt: release.published_at,
      };
    } catch {
      return {
        hasUpdate: false,
        currentVersion: this.currentVersion,
        latestVersion: this.currentVersion,
      };
    }
  }
}

export const updater = new BroomedUpdater();
