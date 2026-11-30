// Node stand-in for the Workers runtime module, so @sleeksky/sky/standalone loads in tests.
export class WorkerEntrypoint {
  constructor(public ctx?: unknown, public env?: unknown) {}
}
export class DurableObject {
  constructor(public ctx?: unknown, public env?: unknown) {}
}
