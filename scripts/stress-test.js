#!/usr/bin/env node

/**
 * Stress Testing Script for Wallet Microservice
 *
 * Usage:
 *   node scripts/stress-test.js [options]
 *
 * Options:
 *   --requests <number>    Total number of requests (default: 100)
 *   --concurrency <number> Concurrent requests (default: 10)
 *   --endpoint <string>   Endpoint to test: deposit, withdraw, transfer, all (default: all)
 *   --base-url <string>   Base URL (default: http://localhost:3000)
 *   --delay <number>      Delay between batches in ms (default: 100)
 */

const http = require('http');
const https = require('https');
const { URL } = require('url');

const config = {
  requests: 100,
  concurrency: 10,
  endpoint: 'all',
  baseUrl: 'http://localhost:3000',
  delay: 100,
};

process.argv.slice(2).forEach((arg, index, arr) => {
  if (arg.startsWith('--')) {
    const key = arg.slice(2);
    const value = arr[index + 1];
    if (key === 'requests') config.requests = parseInt(value, 10);
    if (key === 'concurrency') config.concurrency = parseInt(value, 10);
    if (key === 'endpoint') config.endpoint = value;
    if (key === 'base-url') config.baseUrl = value;
    if (key === 'delay') config.delay = parseInt(value, 10);
  }
});

const stats = {
  total: 0,
  success: 0,
  failed: 0,
  errors: [],
  responseTimes: [],
  statusCodes: {},
};

function generateId(prefix = '') {
  return `${prefix}${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

function makeRequest(url, method = 'GET', body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const startTime = Date.now();
    const urlObj = new URL(url);
    const isHttps = urlObj.protocol === 'https:';
    const client = isHttps ? https : http;

    const options = {
      hostname: urlObj.hostname,
      port: urlObj.port || (isHttps ? 443 : 80),
      path: urlObj.pathname + urlObj.search,
      method,
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
    };

    const req = client.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => {
        data += chunk;
      });
      res.on('end', () => {
        const responseTime = Date.now() - startTime;
        stats.responseTimes.push(responseTime);
        stats.statusCodes[res.statusCode] = (stats.statusCodes[res.statusCode] || 0) + 1;

        if (res.statusCode >= 200 && res.statusCode < 300) {
          stats.success++;
          resolve({ status: res.statusCode, data, responseTime });
        } else {
          stats.failed++;
          stats.errors.push({
            status: res.statusCode,
            url,
            error: data,
          });
          reject(new Error(`HTTP ${res.statusCode}: ${data}`));
        }
      });
    });

    req.on('error', (error) => {
      stats.failed++;
      stats.errors.push({ url, error: error.message });
      reject(error);
    });

    if (body) {
      req.write(JSON.stringify(body));
    }

    req.end();
  });
}

async function testDeposit(walletId, amount, idempotencyKey) {
  const url = `${config.baseUrl}/wallet/${walletId}/deposit`;
  return makeRequest(url, 'POST', { amount }, { 'Idempotency-Key': idempotencyKey });
}

async function testWithdraw(walletId, amount, idempotencyKey) {
  const url = `${config.baseUrl}/wallet/${walletId}/withdraw`;
  return makeRequest(url, 'POST', { amount }, { 'Idempotency-Key': idempotencyKey });
}

async function testTransfer(fromWalletId, toWalletId, amount, idempotencyKey) {
  const url = `${config.baseUrl}/wallet/${fromWalletId}/transfer`;
  return makeRequest(url, 'POST', { toWalletId, amount }, { 'Idempotency-Key': idempotencyKey });
}

async function testGetBalance(walletId) {
  const url = `${config.baseUrl}/wallet/${walletId}`;
  return makeRequest(url, 'GET');
}

async function runBatch(_batchNumber, batchSize, endpoint) {
  const promises = [];
  const walletIds = ['user-123', 'user-456', 'user-789', 'user-abc', 'user-xyz'];

  for (let i = 0; i < batchSize; i++) {
    const walletId = walletIds[Math.floor(Math.random() * walletIds.length)];
    const idempotencyKey = generateId(`stress-${endpoint}-`);
    const amount = Math.random() * 100 + 1; // Random amount between 1-101

    let promise;
    if (endpoint === 'deposit') {
      promise = testDeposit(walletId, amount, idempotencyKey);
    } else if (endpoint === 'withdraw') {
      promise = testWithdraw(walletId, amount, idempotencyKey);
    } else if (endpoint === 'transfer') {
      const toWalletId = walletIds[Math.floor(Math.random() * walletIds.length)];
      promise = testTransfer(walletId, toWalletId, amount, idempotencyKey);
    } else if (endpoint === 'balance') {
      promise = testGetBalance(walletId);
    } else {
      // Random endpoint
      const endpoints = ['deposit', 'withdraw', 'transfer'];
      const randomEndpoint = endpoints[Math.floor(Math.random() * endpoints.length)];
      if (randomEndpoint === 'deposit') {
        promise = testDeposit(walletId, amount, idempotencyKey);
      } else if (randomEndpoint === 'withdraw') {
        promise = testWithdraw(walletId, amount, idempotencyKey);
      } else {
        const toWalletId = walletIds[Math.floor(Math.random() * walletIds.length)];
        promise = testTransfer(walletId, toWalletId, amount, idempotencyKey);
      }
    }

    promises.push(
      promise
        .then(() => {
          stats.total++;
          process.stdout.write('.');
        })
        .catch((error) => {
          stats.total++;
          process.stdout.write('F');
        })
    );
  }

  await Promise.all(promises);
}

function calculateStats() {
  const sorted = [...stats.responseTimes].sort((a, b) => a - b);
  const avg = sorted.reduce((a, b) => a + b, 0) / sorted.length;
  const min = sorted[0] || 0;
  const max = sorted[sorted.length - 1] || 0;
  const median = sorted[Math.floor(sorted.length / 2)] || 0;
  const p95 = sorted[Math.floor(sorted.length * 0.95)] || 0;
  const p99 = sorted[Math.floor(sorted.length * 0.99)] || 0;

  return {
    avg: Math.round(avg),
    min,
    max,
    median,
    p95,
    p99,
  };
}

function printResults() {
  console.log('\n\n=== Stress Test Results ===\n');
  console.log(`Total Requests: ${stats.total}`);
  console.log(`Successful: ${stats.success} (${((stats.success / stats.total) * 100).toFixed(2)}%)`);
  console.log(`Failed: ${stats.failed} (${((stats.failed / stats.total) * 100).toFixed(2)}%)`);
  console.log(`\nResponse Time Statistics (ms):`);

  if (stats.responseTimes.length > 0) {
    const timeStats = calculateStats();
    console.log(`  Average: ${timeStats.avg}ms`);
    console.log(`  Min: ${timeStats.min}ms`);
    console.log(`  Max: ${timeStats.max}ms`);
    console.log(`  Median: ${timeStats.median}ms`);
    console.log(`  P95: ${timeStats.p95}ms`);
    console.log(`  P99: ${timeStats.p99}ms`);
  }

  console.log(`\nStatus Codes:`);
  Object.entries(stats.statusCodes)
    .sort(([a], [b]) => parseInt(a) - parseInt(b))
    .forEach(([code, count]) => {
      console.log(`  ${code}: ${count}`);
    });

  if (stats.errors.length > 0) {
    console.log(`\nFirst 10 Errors:`);
    stats.errors.slice(0, 10).forEach((error, index) => {
      console.log(`  ${index + 1}. ${error.status || 'N/A'}: ${error.error || error.message}`);
    });
  }
}

async function main() {
  console.log('=== Wallet Microservice Stress Test ===\n');
  console.log(`Configuration:`);
  console.log(`  Requests: ${config.requests}`);
  console.log(`  Concurrency: ${config.concurrency}`);
  console.log(`  Endpoint: ${config.endpoint}`);
  console.log(`  Base URL: ${config.baseUrl}`);
  console.log(`  Delay: ${config.delay}ms\n`);
  console.log('Running tests...\n');

  const startTime = Date.now();
  const batches = Math.ceil(config.requests / config.concurrency);

  for (let i = 0; i < batches; i++) {
    const batchSize = Math.min(config.concurrency, config.requests - stats.total);
    if (batchSize <= 0) break;

    await runBatch(i + 1, batchSize, config.endpoint);

    if (i < batches - 1 && config.delay > 0) {
      await new Promise((resolve) => setTimeout(resolve, config.delay));
    }
  }

  const totalTime = Date.now() - startTime;
  const rps = (stats.total / (totalTime / 1000)).toFixed(2);

  printResults();
  console.log(`\nTotal Time: ${(totalTime / 1000).toFixed(2)}s`);
  console.log(`Requests per Second: ${rps}`);
  console.log('\n=== Test Complete ===\n');
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});

