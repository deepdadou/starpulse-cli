'use strict';

/**
 * Analytics and reporting engine - zero dependencies
 * Calculates growth rates, trends, predictions, and generates reports
 */
class Reporter {
  /**
   * Calculate growth between two snapshots
   */
  calculateGrowth(snapshots) {
    if (!snapshots || snapshots.length < 2) {
      return null;
    }

    const sorted = [...snapshots].sort((a, b) =>
      new Date(a.timestamp) - new Date(b.timestamp)
    );

    const latest = sorted[sorted.length - 1];
    const previous = sorted[sorted.length - 2];
    const first = sorted[0];

    const growth = latest.stars - previous.stars;
    const growthRate = previous.stars > 0
      ? (growth / previous.stars) * 100
      : 0;

    const totalGrowth = latest.stars - first.stars;
    const totalGrowthRate = first.stars > 0
      ? (totalGrowth / first.stars) * 100
      : 0;

    const timeDiff = new Date(latest.timestamp) - new Date(previous.timestamp);
    const daysDiff = timeDiff / (1000 * 60 * 60 * 24);

    const dailyRate = daysDiff > 0 ? growth / daysDiff : 0;

    return {
      currentStars: latest.stars,
      previousStars: previous.stars,
      growth,
      growthRate: Math.round(growthRate * 100) / 100,
      totalGrowth,
      totalGrowthRate: Math.round(totalGrowthRate * 100) / 100,
      dailyRate: Math.round(dailyRate * 100) / 100,
      period: this._formatPeriod(new Date(previous.timestamp), new Date(latest.timestamp)),
      lastUpdated: latest.timestamp
    };
  }

  /**
   * Calculate trend over time (daily, weekly, monthly breakdowns)
   */
  calculateTrend(snapshots, period = 'daily') {
    if (!snapshots || snapshots.length < 2) return [];

    const sorted = [...snapshots].sort((a, b) =>
      new Date(a.timestamp) - new Date(b.timestamp)
    );

    const groups = this._groupByPeriod(sorted, period);
    const trend = [];

    const keys = Object.keys(groups).sort();
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      const group = groups[key];
      const startStars = group[0].stars;
      const endStars = group[group.length - 1].stars;
      const growth = endStars - startStars;

      let prevGrowth = 0;
      if (i > 0) {
        const prevGroup = groups[keys[i - 1]];
        prevGrowth = prevGroup[prevGroup.length - 1].stars - prevGroup[0].stars;
      }

      trend.push({
        period: key,
        startStars,
        endStars,
        growth,
        changeFromPrevious: i > 0 ? growth - prevGrowth : 0
      });
    }

    return trend;
  }

  /**
   * Predict future star count based on linear regression
   */
  predictStars(snapshots, daysAhead = 30) {
    if (!snapshots || snapshots.length < 3) return null;

    const sorted = [...snapshots].sort((a, b) =>
      new Date(a.timestamp) - new Date(b.timestamp)
    );

    // Simple linear regression
    const n = sorted.length;
    const xs = sorted.map((s, i) => i);
    const ys = sorted.map(s => s.stars);

    const sumX = xs.reduce((a, b) => a + b, 0);
    const sumY = ys.reduce((a, b) => a + b, 0);
    const sumXY = xs.reduce((a, x, i) => a + x * ys[i], 0);
    const sumXX = xs.reduce((a, x) => a + x * x, 0);

    const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
    const intercept = (sumY - slope * sumX) / n;

    // Calculate average time between snapshots (in days)
    const avgTimeDiff = (new Date(sorted[sorted.length - 1].timestamp) - new Date(sorted[0].timestamp)) / (n - 1) / (1000 * 60 * 60 * 24);
    const snapshotsAhead = Math.ceil(daysAhead / Math.max(avgTimeDiff, 0.1));

    const predictedIndex = n - 1 + snapshotsAhead;
    const predicted = Math.max(0, Math.round(slope * predictedIndex + intercept));

    return {
      currentStars: sorted[sorted.length - 1].stars,
      predictedStars: predicted,
      daysAhead,
      dailyGrowthRate: Math.round(slope / Math.max(avgTimeDiff, 0.1) * 100) / 100,
      confidence: this._calculateConfidence(sorted)
    };
  }

  /**
   * Generate a text report
   */
  generateTextReport(repo, stats, trend = null, prediction = null) {
    const lines = [];
    lines.push('═══════════════════════════════════════');
    lines.push(`  ⭐ StarPulse Report: ${repo}`);
    lines.push('═══════════════════════════════════════');
    lines.push('');

    if (stats) {
      const arrow = stats.growth >= 0 ? '↑' : '↓';
      lines.push(`  Current Stars:  ${stats.currentStars.toLocaleString()}`);
      lines.push(`  Growth:         ${arrow} ${stats.growth >= 0 ? '+' : ''}${stats.growth} (${stats.growthRate >= 0 ? '+' : ''}${stats.growthRate}%)`);
      lines.push(`  Daily Rate:     ${stats.dailyRate} stars/day`);
      lines.push(`  Total Growth:   ${stats.totalGrowth >= 0 ? '+' : ''}${stats.totalGrowth} (${stats.totalGrowthRate >= 0 ? '+' : ''}${stats.totalGrowthRate}%)`);
      lines.push(`  Period:         ${stats.period}`);
      lines.push('');
    }

    if (trend && trend.length > 0) {
      lines.push('  ─── Trend ───');
      trend.slice(-7).forEach(t => {
        const bar = this._sparkline(t.growth);
        lines.push(`  ${t.period}: ${t.startStars} → ${t.endStars} (${t.growth >= 0 ? '+' : ''}${t.growth}) ${bar}`);
      });
      lines.push('');
    }

    if (prediction) {
      lines.push('  ─── Prediction ───');
      lines.push(`  In ${prediction.daysAhead} days: ~${prediction.predictedStars.toLocaleString()} stars`);
      lines.push(`  Daily growth rate: ${prediction.dailyGrowthRate} stars/day`);
      lines.push(`  Confidence: ${prediction.confidence}`);
      lines.push('');
    }

    lines.push('═══════════════════════════════════════');
    return lines.join('\n');
  }

  /**
   * Generate JSON report
   */
  generateJSONReport(repo, stats, trend = null, prediction = null) {
    return JSON.stringify({
      repo,
      generatedAt: new Date().toISOString(),
      stats,
      trend,
      prediction
    }, null, 2);
  }

  // ─── Private helpers ───

  _groupByPeriod(snapshots, period) {
    const groups = {};
    for (const s of snapshots) {
      const d = new Date(s.timestamp);
      let key;
      if (period === 'daily') {
        key = d.toISOString().split('T')[0];
      } else if (period === 'weekly') {
        const weekStart = new Date(d);
        weekStart.setDate(d.getDate() - d.getDay());
        key = weekStart.toISOString().split('T')[0];
      } else if (period === 'monthly') {
        key = d.toISOString().substring(0, 7);
      } else {
        key = d.toISOString().split('T')[0];
      }
      if (!groups[key]) groups[key] = [];
      groups[key].push(s);
    }
    return groups;
  }

  _formatPeriod(start, end) {
    const diff = end - start;
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    if (days > 0) return `${days}d ${hours}h`;
    return `${hours}h`;
  }

  _sparkline(value) {
    if (value > 100) return '█████';
    if (value > 50) return '████';
    if (value > 20) return '███';
    if (value > 10) return '██';
    if (value > 0) return '█';
    if (value === 0) return '·';
    if (value > -10) return '▁';
    if (value > -20) return '▂';
    return '▃';
  }

  _calculateConfidence(snapshots) {
    const n = snapshots.length;
    if (n < 5) return 'Low';
    if (n < 15) return 'Medium';
    if (n < 30) return 'Good';
    return 'High';
  }
}

module.exports = { Reporter };
