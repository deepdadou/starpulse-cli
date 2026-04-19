'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');

/**
 * Local storage for star tracking data - zero dependencies
 * Stores historical snapshots as JSON files
 */
class Storage {
  constructor(dir = null) {
    this.dir = dir || path.join(os.homedir(), '.starpulse');
    this.dataFile = path.join(this.dir, 'data.json');
    this.configFile = path.join(this.dir, 'config.json');
    this._ensureDir();
  }

  _ensureDir() {
    if (!fs.existsSync(this.dir)) {
      fs.mkdirSync(this.dir, { recursive: true });
    }
  }

  /**
   * Load all tracking data
   */
  loadData() {
    try {
      if (fs.existsSync(this.dataFile)) {
        return JSON.parse(fs.readFileSync(this.dataFile, 'utf8'));
      }
    } catch (e) {
      console.error(`Warning: Failed to load data: ${e.message}`);
    }
    return { repos: {} };
  }

  /**
   * Save all tracking data
   */
  saveData(data) {
    fs.writeFileSync(this.dataFile, JSON.stringify(data, null, 2), 'utf8');
  }

  /**
   * Record a snapshot for a repo
   */
  recordSnapshot(owner, repo, snapshot) {
    const data = this.loadData();
    const key = `${owner}/${repo}`;

    if (!data.repos[key]) {
      data.repos[key] = {
        owner,
        repo,
        addedAt: new Date().toISOString(),
        snapshots: []
      };
    }

    data.repos[key].snapshots.push({
      timestamp: new Date().toISOString(),
      ...snapshot
    });

    // Keep max 10000 snapshots per repo to prevent unbounded growth
    if (data.repos[key].snapshots.length > 10000) {
      data.repos[key].snapshots = data.repos[key].snapshots.slice(-10000);
    }

    this.saveData(data);
    return data.repos[key];
  }

  /**
   * Get snapshots for a repo
   */
  getSnapshots(owner, repo) {
    const data = this.loadData();
    const key = `${owner}/${repo}`;
    return data.repos[key]?.snapshots || [];
  }

  /**
   * Get all tracked repos
   */
  getTrackedRepos() {
    const data = this.loadData();
    return Object.keys(data.repos).map(key => ({
      key,
      ...data.repos[key]
    }));
  }

  /**
   * Remove a repo from tracking
   */
  removeRepo(owner, repo) {
    const data = this.loadData();
    const key = `${owner}/${repo}`;
    if (data.repos[key]) {
      delete data.repos[key];
      this.saveData(data);
      return true;
    }
    return false;
  }

  /**
   * Load config
   */
  loadConfig() {
    try {
      if (fs.existsSync(this.configFile)) {
        return JSON.parse(fs.readFileSync(this.configFile, 'utf8'));
      }
    } catch (e) {
      console.error(`Warning: Failed to load config: ${e.message}`);
    }
    return {
      token: null,
      notifications: {
        discord: null,
        email: null,
        webhook: null
      },
      milestones: [100, 500, 1000, 5000, 10000, 50000, 100000]
    };
  }

  /**
   * Save config
   */
  saveConfig(config) {
    fs.writeFileSync(this.configFile, JSON.stringify(config, null, 2), 'utf8');
  }

  /**
   * Export data as CSV
   */
  exportCSV(owner, repo) {
    const snapshots = this.getSnapshots(owner, repo);
    if (snapshots.length === 0) return '';

    const headers = ['timestamp', 'stars', 'forks', 'watchers', 'openIssues'];
    const rows = snapshots.map(s =>
      headers.map(h => s[h] ?? '').join(',')
    );

    return [headers.join(','), ...rows].join('\n');
  }

  /**
   * Export data as JSON (pretty)
   */
  exportJSON(owner, repo) {
    const snapshots = this.getSnapshots(owner, repo);
    return JSON.stringify(snapshots, null, 2);
  }
}

module.exports = { Storage };
