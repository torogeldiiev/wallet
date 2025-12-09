import { Injectable } from '@nestjs/common';
import * as promClient from 'prom-client';
import { IMetricsSender } from '../database/types/metrics-types';

@Injectable()
export class PrometheusService implements IMetricsSender {
  private readonly register: promClient.Registry;
  private readonly queryDurationHistogram: promClient.Histogram<string>;
  private readonly queryCounter: promClient.Counter<string>;
  private readonly poolStatsGauge: promClient.Gauge<string>;

  constructor() {
    this.register = new promClient.Registry();
    promClient.collectDefaultMetrics({ register: this.register });

    // Database query duration histogram
    this.queryDurationHistogram = new promClient.Histogram({
      name: 'db_query_duration_seconds',
      help: 'Database query duration in seconds',
      labelNames: ['pool', 'status'],
      buckets: [0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
      registers: [this.register],
    });

    // Database query counter
    this.queryCounter = new promClient.Counter({
      name: 'db_query_total',
      help: 'Total number of database queries',
      labelNames: ['pool', 'status'],
      registers: [this.register],
    });

    // Connection pool stats
    this.poolStatsGauge = new promClient.Gauge({
      name: 'db_pool_connections',
      help: 'Database connection pool statistics',
      labelNames: ['pool', 'state'],
      registers: [this.register],
    });
  }

  send(metric: {
    name: string;
    value: number;
    type: string;
    labels?: Record<string, string>;
  }): void {
    const labels = metric.labels || {};
    const pool = labels.pool || 'default';

    switch (metric.name) {
      case 'query':
        this.queryDurationHistogram.observe(
          { pool, status: 'success' },
          metric.value / 1000, // Convert ms to seconds
        );
        break;
      case 'query_count':
        this.queryCounter.inc({ pool, status: labels.status || 'total' });
        break;
      default:
        // Handle other metrics if needed
        break;
    }
  }

  getMetrics(): Promise<string> {
    return this.register.metrics();
  }

  getRegister(): promClient.Registry {
    return this.register;
  }

  updatePoolStats(
    poolName: string,
    stats: {
      total: number;
      idle: number;
      waiting: number;
    },
  ): void {
    this.poolStatsGauge.set({ pool: poolName, state: 'total' }, stats.total);
    this.poolStatsGauge.set({ pool: poolName, state: 'idle' }, stats.idle);
    this.poolStatsGauge.set({ pool: poolName, state: 'waiting' }, stats.waiting);
  }
}
