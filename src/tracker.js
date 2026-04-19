'use strict';

const { GitHubClient } = require('./github');
const { Storage } = require('./storage');
const { Notifier } = require('./notifier');
const { Reporter } = require('./reporter');

/**
 * Core tracker - orchestrates GitHub API, storage, notifications, and reporting
 */
class StarTracker {
  constructor(options = {}) {
    this.github = new GitHubClient(options.token);
    this.storage = new Storage(options.dataDir);
    this.reporter = new Reporter();

    const config = this.storage.loadConfig();
    this.notifier = new Notifier({
      discord: options.discordWebhook || config.notifications?.discord,
      webhook: options.webhookUrl || config.notifications?.webhook,
      email: options.email || config.notifications?.email
    });

    this.milestones = options.milestones || config.milestones || [100, 500, 1000, 5000, 10000, 50000, 100000];
  }

  /**
   * Add a repo to tracking
   */
  async addRepo(owner, repo) {
    const valid = await this.github.validateRepo(owner, repo);
    if (!valid) {
      throw new Error(`Repository ${owner}/${repo} not found or not accessible`);
    }

    const repoInfo = await this.github.getRepo(owner, repo);
    this.storage.recordSnapshot(owner, repo, {
      stars: repoInfo.stars,
      forks: repoInfo.forks,
      watchers: repoInfo.watchers,
      openIssues: repoInfo.openIssues
    });

    return repoInfo;
  }

  /**
   * Remove a repo from tracking
   */
  removeRepo(owner, repo) {
    return this.storage.removeRepo(owner, repo);
  }

  /**
   * Track all repos (fetch latest data and record snapshot)
   */
  async trackAll() {
    const repos = this.storage.getTrackedRepos();
    const results = [];

    for (const repo of repos) {
      try {
        const result = await this.track(repo.owner, repo.repo);
        results.push(result);
      } catch (err) {
        results.push({ repo: repo.key, error: err.message });
      }
    }

    return results;
  }

  /**
   * Track a single repo - fetch latest data, check milestones, notify
   */
  async track(owner, repo) {
    const previousSnapshots = this.storage.getSnapshots(owner, repo);
    const previousStars = previousSnapshots.length > 0
      ? previousSnapshots[previousSnapshots.length - 1].stars
      : 0;

    const repoInfo = await this.github.getRepo(owner, repo);

    this.storage.recordSnapshot(owner, repo, {
      stars: repoInfo.stars,
      forks: repoInfo.forks,
      watchers: repoInfo.watchers,
      openIssues: repoInfo.openIssues
    });

    // Check milestones
    const milestone = this.notifier.checkMilestone(previousStars, repoInfo.stars, this.milestones);
    if (milestone) {
      const msg = this.notifier.formatMilestoneMessage(`${owner}/${repo}`, milestone, repoInfo.stars);
      await this.notifier.notify(msg).catch(() => {});
    }

    const allSnapshots = this.storage.getSnapshots(owner, repo);
    const stats = this.reporter.calculateGrowth(allSnapshots);

    return {
      repo: `${owner}/${repo}`,
      stars: repoInfo.stars,
      previousStars,
      growth: repoInfo.stars - previousStars,
      milestone,
      stats
    };
  }

  /**
   * Get growth report for a repo
   */
  getReport(owner, repo, format = 'text') {
    const snapshots = this.storage.getSnapshots(owner, repo);
    if (snapshots.length === 0) {
      throw new Error(`No data for ${owner}/${repo}. Run track first.`);
    }

    const stats = this.reporter.calculateGrowth(snapshots);
    const trend = this.reporter.calculateTrend(snapshots);
    const prediction = this.reporter.predictStars(snapshots);

    if (format === 'json') {
      return this.reporter.generateJSONReport(`${owner}/${repo}`, stats, trend, prediction);
    }

    return this.reporter.generateTextReport(`${owner}/${repo}`, stats, trend, prediction);
  }

  /**
   * Export data
   */
  export(owner, repo, format = 'csv') {
    if (format === 'json') {
      return this.storage.exportJSON(owner, repo);
    }
    return this.storage.exportCSV(owner, repo);
  }

  /**
   * List all tracked repos with current stats
   */
  list() {
    const repos = this.storage.getTrackedRepos();
    return repos.map(repo => {
      const snapshots = repo.snapshots || [];
      const latest = snapshots.length > 0 ? snapshots[snapshots.length - 1] : null;
      return {
        repo: repo.key,
        stars: latest?.stars || 0,
        snapshots: snapshots.length,
        addedAt: repo.addedAt,
        lastUpdated: latest?.timestamp
      };
    });
  }

  /**
   * Get API rate limit info
   */
  async getRateLimit() {
    return this.github.getRateLimit();
  }
}

module.exports = { StarTracker };
