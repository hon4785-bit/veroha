import { createProxyHandler, loadConfig } from './proxy.mjs';

const handler = createProxyHandler(loadConfig());

export { handler };
