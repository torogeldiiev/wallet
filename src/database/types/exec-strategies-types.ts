export interface IExecStrategy<T extends (...args: any[]) => any> {
  exec(...args: Parameters<T>): Promise<ReturnType<T>>;
}

export class ClearStrategy<T extends (...args: any[]) => any> implements IExecStrategy<T> {
  constructor(private readonly execFun: T) {}

  exec(...args: Parameters<T>): Promise<ReturnType<T>> {
    return Promise.resolve(this.execFun(...args));
  }
}
