import { EnvironmentProviders, Provider } from '@angular/core';
import { provideRouter, Routes, withHashLocation } from '@angular/router';

export interface CoreOptions {
  routes: Routes;
}

export function provideCore(
  options: CoreOptions,
): (Provider | EnvironmentProviders)[] {
  return [
    provideRouter(options.routes, withHashLocation()),
  ];
}
