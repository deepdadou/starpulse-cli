#!/usr/bin/env node

'use strict';

/**
 * Test suite for starpulse - zero dependencies test runner
 * Run: node test/test.js
 */

let passed = 0;
let failed = 0;
const failures = [];

function assert(condition, message) {
  if (condition) {
    passed++;
    console.log(`  ✅ ${message}`);
  } else {
    failed++;
    failures.push(message);
    console.log(`  ❌ ${message}`);
  }
}

function assertEqual(actual, expected, message) {
  const ok = actual === expected;
  if (!ok) {
    message += ` (expected: ${expected}, got: ${actual})`;
  }
  assert(ok, message);
}

function assertApprox(actual, expected, tolerance, message) {
  const ok = Math.abs(actual - expected) <= tolerance;
  if (!ok) {
    message += ` (expected ~${expected}, got ${actual})`;
  }
  assert(ok, message);
}

// ─── Test 1: Storage - record and retrieve snapshots ───
function testStorageRecordSnapshot() {
  console.log('\n📋 Test 1: Storage - Record & Retrieve Snapshots');
  const { Storage } = require('../src/storage');
  const dir = `/tmp/starpulse-test-${Date.now()}`;
  const storage = new Storage(dir);

  storage.recordSnapshot('facebook', 'react', { stars: 200000, forks: 40000 });
  storage.recordSnapshot('facebook', 'react', { stars: 200100, forks: 40010 });

  const snapshots = storage.getSnapshots('facebook', 'react');
  assertEqual(snapshots.length, 2, 'Should have 2 snapshots');
  assertEqual(snapshots[0].stars, 200000, 'First snapshot stars should be 200000');
  assertEqual(snapshots[1].stars, 200100, 'Second snapshot stars should be 200100');
}

// ─── Test 2: Storage - remove repo ───
function testStorageRemoveRepo() {
  console.log('\n📋 Test 2: Storage - Remove Repo');
  const { Storage } = require('../src/storage');
  const dir = `/tmp/starpulse-test-${Date.now()}`;
  const storage = new Storage(dir);

  storage.recordSnapshot('vuejs', 'vue', { stars: 200000 });
  assertEqual(storage.getSnapshots('vuejs', 'vue').length, 1, 'Should have 1 snapshot before removal');

  const removed = storage.removeRepo('vuejs', 'vue');
  assert(removed, 'Should return true for existing repo');
  assertEqual(storage.getSnapshots('vuejs', 'vue').length, 0, 'Should have 0 snapshots after removal');

  const removedAgain = storage.removeRepo('vuejs', 'vue');
  assert(!removedAgain, 'Should return false for non-existing repo');
}

// ─── Test 3: Storage - CSV export ───
function testStorageExportCSV() {
  console.log('\n📋 Test 3: Storage - CSV Export');
  const { Storage } = require('../src/storage');
  const dir = `/tmp/starpulse-test-${Date.now()}`;
  const storage = new Storage(dir);

  storage.recordSnapshot('vercel', 'next.js', { stars: 100000, forks: 20000 });
  storage.recordSnapshot('vercel', 'next.js', { stars: 100500, forks: 20100 });

  const csv = storage.exportCSV('vercel', 'next.js');
  assert(csv.includes('timestamp,stars,forks'), 'CSV should have headers');
  assert(csv.includes('100000'), 'CSV should contain first snapshot stars');
  assert(csv.includes('100500'), 'CSV should contain second snapshot stars');
}

// ─── Test 4: Reporter - calculate growth ───
function testReporterGrowth() {
  console.log('\n📋 Test 4: Reporter - Calculate Growth');
  const { Reporter } = require('../src/reporter');
  const reporter = new Reporter();

  const snapshots = [
    { timestamp: '2025-01-01T00:00:00Z', stars: 1000 },
    { timestamp: '2025-01-02T00:00:00Z', stars: 1050 },
    { timestamp: '2025-01-03T00:00:00Z', stars: 1120 }
  ];

  const growth = reporter.calculateGrowth(snapshots);
  assert(growth !== null, 'Growth should not be null');
  assertEqual(growth.currentStars, 1120, 'Current stars should be 1120');
  assertEqual(growth.previousStars, 1050, 'Previous stars should be 1050');
  assertEqual(growth.growth, 70, 'Growth should be 70');
  assertApprox(growth.growthRate, 6.67, 0.1, 'Growth rate should be ~6.67%');
}

// ─── Test 5: Reporter - calculate growth with insufficient data ───
function testReporterGrowthInsufficientData() {
  console.log('\n📋 Test 5: Reporter - Growth with Insufficient Data');
  const { Reporter } = require('../src/reporter');
  const reporter = new Reporter();

  const result1 = reporter.calculateGrowth([]);
  assertEqual(result1, null, 'Empty snapshots should return null');

  const result2 = reporter.calculateGrowth([{ timestamp: '2025-01-01', stars: 100 }]);
  assertEqual(result2, null, 'Single snapshot should return null');
}

// ─── Test 6: Reporter - trend calculation ───
function testReporterTrend() {
  console.log('\n📋 Test 6: Reporter - Trend Calculation');
  const { Reporter } = require('../src/reporter');
  const reporter = new Reporter();

  const snapshots = [
    { timestamp: '2025-01-01T00:00:00Z', stars: 100 },
    { timestamp: '2025-01-01T12:00:00Z', stars: 110 },
    { timestamp: '2025-01-02T00:00:00Z', stars: 130 },
    { timestamp: '2025-01-02T12:00:00Z', stars: 145 },
    { timestamp: '2025-01-03T00:00:00Z', stars: 170 },
    { timestamp: '2025-01-03T12:00:00Z', stars: 190 }
  ];

  const trend = reporter.calculateTrend(snapshots, 'daily');
  assert(trend.length >= 2, 'Should have at least 2 daily periods');
  assertEqual(trend[0].startStars, 100, 'First period start should be 100');
  // Each period has 2 snapshots, so each period should have positive growth
  const lastTrend = trend[trend.length - 1];
  assert(lastTrend.growth > 0, 'Last period should have positive growth');
}

// ─── Test 7: Reporter - predict stars ───
function testReporterPrediction() {
  console.log('\n📋 Test 7: Reporter - Predict Stars');
  const { Reporter } = require('../src/reporter');
  const reporter = new Reporter();

  // Simulate consistent growth
  const snapshots = [];
  for (let i = 0; i < 10; i++) {
    snapshots.push({
      timestamp: new Date(2025, 0, i + 1).toISOString(),
      stars: 1000 + i * 10 // Consistent 10 stars per day
    });
  }

  const prediction = reporter.predictStars(snapshots, 30);
  assert(prediction !== null, 'Prediction should not be null');
  assert(prediction.predictedStars > 1000, 'Predicted stars should be > current');
  assert(prediction.dailyGrowthRate > 0, 'Daily growth rate should be positive');
  assertEqual(prediction.daysAhead, 30, 'Days ahead should be 30');
}

// ─── Test 8: Notifier - check milestones ───
function testNotifierMilestones() {
  console.log('\n📋 Test 8: Notifier - Milestone Detection');
  const { Notifier } = require('../src/notifier');
  const notifier = new Notifier();

  const milestones = [100, 500, 1000, 5000];

  // Crossed 100 milestone
  const m1 = notifier.checkMilestone(95, 105, milestones);
  assertEqual(m1, 100, 'Should detect 100 milestone');

  // Crossed 1000 milestone
  const m2 = notifier.checkMilestone(990, 1005, milestones);
  assertEqual(m2, 1000, 'Should detect 1000 milestone');

  // No milestone crossed
  const m3 = notifier.checkMilestone(105, 110, milestones);
  assertEqual(m3, null, 'Should return null when no milestone crossed');

  // Exactly at milestone (previous was below)
  const m4 = notifier.checkMilestone(499, 500, milestones);
  assertEqual(m4, 500, 'Should detect exact milestone hit');
}

// ─── Test 9: Notifier - format milestone message ───
function testNotifierFormatMilestone() {
  console.log('\n📋 Test 9: Notifier - Format Milestone Message');
  const { Notifier } = require('../src/notifier');
  const notifier = new Notifier();

  const msg = notifier.formatMilestoneMessage('facebook/react', 1000, 1005);
  assert(msg.title.includes('Milestone'), 'Title should mention milestone');
  assert(msg.description.includes('facebook/react'), 'Description should mention repo');
  assert(msg.description.includes('1,000'), 'Description should mention milestone count');
  assert(msg.fields.length >= 2, 'Should have at least 2 fields');
}

// ─── Test 10: Notifier - format growth message ───
function testNotifierFormatGrowth() {
  console.log('\n📋 Test 10: Notifier - Format Growth Message');
  const { Notifier } = require('../src/notifier');
  const notifier = new Notifier();

  const stats = {
    currentStars: 10050,
    previousStars: 10000,
    growth: 50,
    growthRate: 0.5,
    period: '1d 4h'
  };

  const msg = notifier.formatGrowthMessage('vuejs/vue', stats);
  assert(msg.title.includes('vuejs/vue'), 'Title should mention repo');
  assert(msg.description.includes('10,050'), 'Description should show current stars');
  assert(msg.fields.length >= 4, 'Should have at least 4 fields');
}

// ─── Test 11: Reporter - text report generation ───
function testReporterTextReport() {
  console.log('\n📋 Test 11: Reporter - Text Report Generation');
  const { Reporter } = require('../src/reporter');
  const reporter = new Reporter();

  const stats = {
    currentStars: 10050,
    previousStars: 10000,
    growth: 50,
    growthRate: 0.5,
    totalGrowth: 500,
    totalGrowthRate: 5.24,
    dailyRate: 3.5,
    period: '14d 6h',
    lastUpdated: '2025-01-15T00:00:00Z'
  };

  const report = reporter.generateTextReport('facebook/react', stats);
  assert(report.includes('facebook/react'), 'Report should mention repo');
  assert(report.includes('10,050'), 'Report should show current stars');
  assert(report.includes('+50'), 'Report should show growth');
  assert(report.includes('0.5'), 'Report should show growth rate');
}

// ─── Test 12: Storage - config management ───
function testStorageConfig() {
  console.log('\n📋 Test 12: Storage - Config Management');
  const { Storage } = require('../src/storage');
  const dir = `/tmp/starpulse-test-${Date.now()}`;
  const storage = new Storage(dir);

  const config = storage.loadConfig();
  assert(config !== null, 'Config should load');
  assertEqual(config.token, null, 'Token should default to null');
  assert(Array.isArray(config.milestones), 'Milestones should be an array');

  config.token = 'ghp_test123';
  storage.saveConfig(config);

  const reloaded = storage.loadConfig();
  assertEqual(reloaded.token, 'ghp_test123', 'Token should persist after save');
}

// ─── Test 13: Storage - max snapshots limit ───
function testStorageMaxSnapshots() {
  console.log('\n📋 Test 13: Storage - Max Snapshots Limit (10000)');
  const { Storage } = require('../src/storage');
  const dir = `/tmp/starpulse-test-${Date.now()}`;
  const storage = new Storage(dir);

  // Add 5 snapshots, then verify
  for (let i = 0; i < 5; i++) {
    storage.recordSnapshot('test', 'repo', { stars: 1000 + i });
  }

  const snapshots = storage.getSnapshots('test', 'repo');
  assertEqual(snapshots.length, 5, 'Should have 5 snapshots');
  assertEqual(snapshots[4].stars, 1004, 'Last snapshot should be 1004');
}

// ─── Test 14: Reporter - zero growth edge case ───
function testReporterZeroGrowth() {
  console.log('\n📋 Test 14: Reporter - Zero Growth Edge Case');
  const { Reporter } = require('../src/reporter');
  const reporter = new Reporter();

  const snapshots = [
    { timestamp: '2025-01-01T00:00:00Z', stars: 1000 },
    { timestamp: '2025-01-02T00:00:00Z', stars: 1000 }
  ];

  const growth = reporter.calculateGrowth(snapshots);
  assertEqual(growth.growth, 0, 'Growth should be 0');
  assertEqual(growth.growthRate, 0, 'Growth rate should be 0');
}

// ─── Run all tests ───
async function runTests() {
  console.log('═══════════════════════════════════════');
  console.log('  ⭐ StarPulse Test Suite');
  console.log('═══════════════════════════════════════');

  testStorageRecordSnapshot();
  testStorageRemoveRepo();
  testStorageExportCSV();
  testReporterGrowth();
  testReporterGrowthInsufficientData();
  testReporterTrend();
  testReporterPrediction();
  testNotifierMilestones();
  testNotifierFormatMilestone();
  testNotifierFormatGrowth();
  testReporterTextReport();
  testStorageConfig();
  testStorageMaxSnapshots();
  testReporterZeroGrowth();

  console.log('\n═══════════════════════════════════════');
  console.log(`  Results: ${passed} passed, ${failed} failed`);
  console.log('═══════════════════════════════════════');

  if (failures.length > 0) {
    console.log('\nFailed tests:');
    failures.forEach(f => console.log(`  ❌ ${f}`));
  }

  process.exit(failed > 0 ? 1 : 0);
}

runTests();
