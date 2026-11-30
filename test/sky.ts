// A SKY binding for tests: init says AI is available (when `ai`), and AI calls go on to the (mocked) global fetch.
import { forgetSkyInfo } from '@sleeksky/sky';
export function fakeSky(ai = true) {
  forgetSkyInfo();
  return {
    fetch: (input: RequestInfo | URL, init?: RequestInit) => {
      const u = new URL(String(input instanceof Request ? input.url : input));
      if (u.hostname === 'sky' && u.pathname === '/api/app/init')
        return Promise.resolve(Response.json({ app: { id: 'local', name: 'Test', subdomain: null, product: null, account: null }, services: ai ? ['ai'] : [], allowance: null, storage: 'ok', managed: [], ttl: 300 }));
      return fetch(input, init);
    },
  };
}
