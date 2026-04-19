'use strict';

const https = require('https');
const http = require('http');

/**
 * Notification system - zero dependencies
 * Supports Discord webhooks, generic webhooks, and extensible channels
 */
class Notifier {
  constructor(config = {}) {
    this.discordWebhook = config.discord || null;
    this.genericWebhook = config.webhook || null;
    this.emailConfig = config.email || null;
  }

  /**
   * Send a notification through all configured channels
   */
  async notify(message, options = {}) {
    const results = [];

    if (this.discordWebhook) {
      results.push(await this.sendDiscord(message, options));
    }

    if (this.genericWebhook) {
      results.push(await this.sendWebhook(message, options));
    }

    return results;
  }

  /**
   * Send Discord webhook notification
   */
  async sendDiscord(message, options = {}) {
    const payload = {
      username: options.username || 'StarPulse',
      avatar_url: options.avatarUrl || 'https://github.com/fluidicon.png',
      content: typeof message === 'string' ? message : undefined,
      embeds: typeof message === 'object' ? [message] : undefined
    };

    try {
      await this._httpPost(this.discordWebhook, payload);
      return { channel: 'discord', success: true };
    } catch (err) {
      return { channel: 'discord', success: false, error: err.message };
    }
  }

  /**
   * Send generic webhook notification
   */
  async sendWebhook(message, options = {}) {
    const payload = {
      timestamp: new Date().toISOString(),
      source: 'starpulse',
      message: typeof message === 'string' ? message : undefined,
      data: typeof message === 'object' ? message : undefined,
      ...options.extra
    };

    try {
      await this._httpPost(this.genericWebhook, payload);
      return { channel: 'webhook', success: true };
    } catch (err) {
      return { channel: 'webhook', success: false, error: err.message };
    }
  }

  /**
   * Check if a milestone was reached
   */
  checkMilestone(previousStars, currentStars, milestones = [100, 500, 1000, 5000, 10000, 50000, 100000]) {
    for (const milestone of milestones) {
      if (previousStars < milestone && currentStars >= milestone) {
        return milestone;
      }
    }
    return null;
  }

  /**
   * Format milestone notification
   */
  formatMilestoneMessage(repo, milestone, currentStars) {
    return {
      title: '⭐ Milestone Reached!',
      description: `**${repo}** just hit **${milestone.toLocaleString()}** stars! (Currently at ${currentStars.toLocaleString()})`,
      color: 15844367, // gold
      fields: [
        { name: 'Repository', value: repo, inline: true },
        { name: 'Milestone', value: `${milestone.toLocaleString()} ⭐`, inline: true },
        { name: 'Current Stars', value: currentStars.toLocaleString(), inline: true }
      ],
      timestamp: new Date().toISOString()
    };
  }

  /**
   * Format growth report notification
   */
  formatGrowthMessage(repo, stats) {
    const trend = stats.growthRate > 0 ? '📈' : stats.growthRate < 0 ? '📉' : '➡️';
    return {
      title: `${trend} Star Growth Report: ${repo}`,
      description: `Star count: ${stats.currentStars.toLocaleString()} | Growth: ${stats.growth >= 0 ? '+' : ''}${stats.growth} (${stats.growthRate >= 0 ? '+' : ''}${stats.growthRate.toFixed(2)}%)`,
      color: stats.growthRate > 0 ? 3066993 : stats.growthRate < 0 ? 15158332 : 9807270,
      fields: [
        { name: 'Current Stars', value: stats.currentStars.toLocaleString(), inline: true },
        { name: 'Previous Stars', value: stats.previousStars.toLocaleString(), inline: true },
        { name: 'Growth', value: `${stats.growth >= 0 ? '+' : ''}${stats.growth}`, inline: true },
        { name: 'Growth Rate', value: `${stats.growthRate >= 0 ? '+' : ''}${stats.growthRate.toFixed(2)}%`, inline: true },
        { name: 'Period', value: stats.period || 'N/A', inline: true }
      ],
      timestamp: new Date().toISOString()
    };
  }

  /**
   * Internal HTTP POST
   */
  _httpPost(url, data) {
    return new Promise((resolve, reject) => {
      const parsedUrl = new URL(url);
      const isHttps = parsedUrl.protocol === 'https:';
      const lib = isHttps ? https : http;
      const body = JSON.stringify(data);

      const req = lib.request({
        hostname: parsedUrl.hostname,
        port: parsedUrl.port || (isHttps ? 443 : 80),
        path: parsedUrl.pathname + parsedUrl.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
          'User-Agent': 'starpulse/1.0.0'
        }
      }, (res) => {
        let responseData = '';
        res.on('data', chunk => { responseData += chunk; });
        res.on('end', () => {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve({ status: res.statusCode, data: responseData });
          } else {
            reject(new Error(`Webhook error: ${res.statusCode} ${responseData}`));
          }
        });
      });

      req.on('error', reject);
      req.write(body);
      req.end();
    });
  }
}

module.exports = { Notifier };
