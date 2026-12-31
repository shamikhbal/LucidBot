import type { MobileEventName, MobileEventProperties } from "./events";

export interface MobileAnalyticsScope {
  track<N extends MobileEventName>(name: N, properties: MobileEventProperties<N>): void;
}

export class MobileAnalytics implements MobileAnalyticsScope {
  scope(): MobileAnalyticsScope {
    return this;
  }

  track<N extends MobileEventName>(_name: N, _properties: MobileEventProperties<N>): void {}

  async operation<N extends MobileEventName, T>(
    _name: N,
    _properties: MobileEventProperties<N>,
    run: () => Promise<T>,
    _failed?: (error: unknown) => MobileEventProperties<N>,
  ): Promise<T> {
    return run();
  }
}
