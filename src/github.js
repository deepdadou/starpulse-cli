'use strict';

const https = require('https');
const http = require('http');

/**
 * GitHub API client - zero dependencies
 * Uses native https module for all network requests
 */
class GitHubClient {
  constructor(token = null) {
    this.token = token;
    this.baseUrl = 'api.github.com';
    this.rateLimitRemaining = 60;
    this.rateLimitReset = 0;
  }

  /**
   * Make an HTTP/HTTPS request
   */
  _request(url, options = {}) {
    return new Promise((resolve, reject) => {
      const parsedUrl = new URL(url);
      const isHttps = parsedUrl.protocol === 'https:';
      const lib = isHttps ? https : http;

      const reqOptions = {
        hostname: parsedUrl.hostname,
        port: parsedUrl.port || (isHttps ? 443 : 80),
        path: parsedUrl.pathname + parsedUrl.search,
        method: options.method || 'GET',
        headers: {
          'User-Agent': 'starpulse/1.0.0',
          'Accept': 'application/vnd.github.v3+json',
          ...options.headers
        }
      };

      if (this.token) {
        reqOptions.headers['Authorization'] = `Bearer ${this.token}`;
      }

      const req = lib.request(reqOptions, (res) => {
        let data = '';
        res.on('data', chunk => { data += chunk; });
        res.on('end', () => {
          // Track rate limits
          if (res.headers['x-ratelimit-remaining']) {
            this.rateLimitRemaining = parseInt(res.headers['x-ratelimit-remaining'], 10);
          }
          if (res.headers['x-ratelimit-reset']) {
            this.rateLimitReset = parseInt(res.headers['x-ratelimit-reset'], 10);
          }

          if (res.statusCode >= 200 && res.statusCode < 300) {
            try {
              resolve({ data: JSON.parse(data), headers: res.headers, status: res.statusCode });
            } catch (e) {
              resolve({ data: data, headers: res.headers, status: res.statusCode });
            }
          } else {
            const err = new Error(`GitHub API error: ${res.statusCode}`);
            err.status = res.statusCode;
            err.data = data;
            reject(err);
          }
        });
      });

      req.on('error', reject);
      req.end();
    });
  }

  /**
   * Fetch repository info including star count
   */
  async getRepo(owner, repo) {
    const url = `https://${this.baseUrl}/repos/${owner}/${repo}`;
    const result = await this._request(url);
    return {
      fullName: result.data.full_name,
      stars: result.data.stargazers_count,
      forks: result.data.forks_count,
      watchers: result.data.watchers_count,
      openIssues: result.data.open_issues_count,
      description: result.data.description,
      language: result.data.language,
      createdAt: result.data.created_at,
      updatedAt: result.data.updated_at,
      pushedAt: result.data.pushed_at
    };
  }

  /**
   * Fetch stargazers with timestamps (for growth analysis)
   * GitHub returns stargazers in reverse chronological order
   */
  async getStargazers(owner, repo, page = 1, perPage = 100) {
    const url = `https://${this.baseUrl}/repos/${owner}/${repo}/stargazers?page=${page}&per_page=${perPage}`;
    const result = await this._request(url);
    return result.data.map(s => ({
      login: s.login,
      starredAt: s.starred_at || null
    }));
  }

  /**
   * Get rate limit status
   */
  async getRateLimit() {
    const url = `https://${this.baseUrl}/rate_limit`;
    const result = await this._request(url);
    return result.data;
  }

  /**
   * Validate that a repo exists and is accessible
   */
  async validateRepo(owner, repo) {
    try {
      await this.getRepo(owner, repo);
      return true;
    } catch (err) {
      if (err.status === 404) return false;
      throw err;
    }
  }
}

module.exports = { GitHubClient };
