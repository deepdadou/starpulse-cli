'use strict';

const { StarTracker } = require('./tracker');

/**
 * CLI interface for starpulse - zero dependencies
 */
class CLI {
  constructor() {
    this.tracker = null;
  }

  _getTracker() {
    if (!this.tracker) {
      this.tracker = new StarTracker();
    }
    return this.tracker;
  }

  async run() {
    const args = process.argv.slice(2);

    if (args.length === 0) {
      this._printHelp();
      return;
    }

    const command = args[0];
    const commandArgs = args.slice(1);

    try {
      switch (command) {
        case 'add':
          await this._cmdAdd(commandArgs);
          break;
        case 'remove':
        case 'rm':
          this._cmdRemove(commandArgs);
          break;
        case 'track':
          await this._cmdTrack(commandArgs);
          break;
        case 'track-all':
          await this._cmdTrackAll();
          break;
        case 'list':
        case 'ls':
          this._cmdList();
          break;
        case 'report':
          await this._cmdReport(commandArgs);
          break;
        case 'export':
          this._cmdExport(commandArgs);
          break;
        case 'config':
          this._cmdConfig(commandArgs);
          break;
        case 'rate-limit':
          await this._cmdRateLimit();
          break;
        case 'help':
        case '--help':
        case '-h':
          this._printHelp();
          break;
        case 'version':
        case '--version':
        case '-v':
          console.log(require('../package.json').version);
          break;
        default:
          console.error(`Unknown command: ${command}`);
          this._printHelp();
          process.exit(1);
      }
    } catch (err) {
      console.error(`Error: ${err.message}`);
      process.exit(1);
    }
  }

  async _cmdAdd(args) {
    if (args.length < 1) {
      throw new Error('Usage: starpulse add <owner/repo>');
    }
    const [owner, repo] = args[0].split('/');
    if (!owner || !repo) {
      throw new Error('Invalid repo format. Use owner/repo');
    }

    const tracker = this._getTracker();
    const info = await tracker.addRepo(owner, repo);
    console.log(`✅ Now tracking ${owner}/${repo}`);
    console.log(`   ⭐ ${info.stars.toLocaleString()} stars | 🍴 ${info.forks.toLocaleString()} forks`);
  }

  _cmdRemove(args) {
    if (args.length < 1) {
      throw new Error('Usage: starpulse remove <owner/repo>');
    }
    const [owner, repo] = args[0].split('/');
    const tracker = this._getTracker();
    if (tracker.removeRepo(owner, repo)) {
      console.log(`✅ Removed ${owner}/${repo} from tracking`);
    } else {
      throw new Error(`${owner}/${repo} is not being tracked`);
    }
  }

  async _cmdTrack(args) {
    if (args.length < 1) {
      throw new Error('Usage: starpulse track <owner/repo>');
    }
    const [owner, repo] = args[0].split('/');
    const tracker = this._getTracker();
    const result = await tracker.track(owner, repo);

    const arrow = result.growth >= 0 ? '↑' : '↓';
    console.log(`⭐ ${result.repo}: ${result.stars.toLocaleString()} stars (${arrow}${result.growth >= 0 ? '+' : ''}${result.growth})`);

    if (result.milestone) {
      console.log(`🎉 Milestone reached: ${result.milestone.toLocaleString()} stars!`);
    }
  }

  async _cmdTrackAll() {
    const tracker = this._getTracker();
    const results = await tracker.trackAll();

    for (const r of results) {
      if (r.error) {
        console.log(`❌ ${r.repo}: ${r.error}`);
      } else {
        const arrow = r.growth >= 0 ? '↑' : '↓';
        console.log(`⭐ ${r.repo}: ${r.stars.toLocaleString()} stars (${arrow}${r.growth >= 0 ? '+' : ''}${r.growth})`);
        if (r.milestone) {
          console.log(`🎉 Milestone: ${r.milestone.toLocaleString()} stars!`);
        }
      }
    }
  }

  _cmdList() {
    const tracker = this._getTracker();
    const repos = tracker.list();

    if (repos.length === 0) {
      console.log('No repos tracked yet. Use `starpulse add <owner/repo>` to start.');
      return;
    }

    console.log('Tracked repositories:');
    console.log('─'.repeat(60));
    for (const r of repos) {
      console.log(`  ⭐ ${r.repo} - ${r.stars.toLocaleString()} stars (${r.snapshots} snapshots)`);
    }
  }

  async _cmdReport(args) {
    if (args.length < 1) {
      throw new Error('Usage: starpulse report <owner/repo> [text|json]');
    }
    const [owner, repo] = args[0].split('/');
    const format = args[1] || 'text';
    const tracker = this._getTracker();
    const report = tracker.getReport(owner, repo, format);
    console.log(report);
  }

  _cmdExport(args) {
    if (args.length < 1) {
      throw new Error('Usage: starpulse export <owner/repo> [csv|json]');
    }
    const [owner, repo] = args[0].split('/');
    const format = args[1] || 'csv';
    const tracker = this._getTracker();
    const data = tracker.export(owner, repo, format);
    console.log(data);
  }

  _cmdConfig(args) {
    const tracker = this._getTracker();
    const storage = tracker.storage;
    const config = storage.loadConfig();

    if (args.length === 0) {
      console.log(JSON.stringify(config, null, 2));
      return;
    }

    const [key, ...valueParts] = args;
    const value = valueParts.join(' ');

    // Navigate nested keys like notifications.discord
    const keys = key.split('.');
    let obj = config;
    for (let i = 0; i < keys.length - 1; i++) {
      if (!obj[keys[i]]) obj[keys[i]] = {};
      obj = obj[keys[i]];
    }
    obj[keys[keys.length - 1]] = value;

    storage.saveConfig(config);
    console.log(`✅ Set ${key} = ${value}`);
  }

  async _cmdRateLimit() {
    const tracker = this._getTracker();
    const limit = await tracker.getRateLimit();
    const core = limit.resources?.core || limit.rate;
    console.log(`GitHub API Rate Limit:`);
    console.log(`  Remaining: ${core.remaining}/${core.limit}`);
    console.log(`  Resets at: ${new Date(core.reset * 1000).toLocaleString()}`);
  }

  _printHelp() {
    console.log(`
⭐ StarPulse - GitHub Star Growth Tracker

Usage:
  starpulse <command> [arguments]

Commands:
  add <owner/repo>         Start tracking a repository
  remove <owner/repo>      Stop tracking a repository
  track <owner/repo>       Fetch latest data for a repo
  track-all                Fetch latest data for all tracked repos
  list                     List all tracked repositories
  report <owner/repo>      Show growth report [text|json]
  export <owner/repo>      Export data [csv|json]
  config [key] [value]     Get/set configuration
  rate-limit               Check GitHub API rate limit
  version                  Show version
  help                     Show this help

Configuration:
  starpulse config token <github-token>      Set GitHub API token
  starpulse config notifications.discord <url>  Set Discord webhook
  starpulse config notifications.webhook <url>  Set notification webhook

Examples:
  starpulse add facebook/react
  starpulse track facebook/react
  starpulse report facebook/react
  starpulse export facebook/react csv
  starpulse config token ghp_xxxxx
  starpulse track-all

Environment Variables:
  GITHUB_TOKEN    GitHub personal access token (avoids rate limits)

Data is stored in ~/.starpulse/
`);
  }
}

module.exports = { CLI };
