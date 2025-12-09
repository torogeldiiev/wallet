export interface IMetricsSender {
  send(metric: {
    name: string;
    value: number;
    type: string;
    labels?: Record<string, string>;
  }): void;
}
