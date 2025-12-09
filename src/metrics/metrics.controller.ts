import { Controller, Get } from '@nestjs/common';
import { PrometheusService } from './prometheus.service';
import { DatabaseService } from '../database/database.service';

@Controller('metrics')
export class MetricsController {
  constructor(
    private readonly prometheusService: PrometheusService,
    private readonly databaseService: DatabaseService,
  ) {}

  @Get()
  async getMetrics() {
    return await this.prometheusService.getMetrics();
  }

  @Get('stats')
  async getStats() {
    const poolStats = this.databaseService.getPoolStats();
    return {
      database: poolStats,
      timestamp: new Date().toISOString(),
    };
  }
}
