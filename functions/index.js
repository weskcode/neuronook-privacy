import counter from '../src/_data/counter.js';
import homeTest from '../src/_data/homeTest.js';
import { SECURITY_HEADERS, optionAt } from './_lib/request.js';

export async function onRequest({ request, env, next }) {
  if (!counter.on || (request.method !== 'GET' && request.method !== 'HEAD')) return next();
  let page;
  try {
    const arm = optionAt(Date.now(), homeTest.arms);
    if (arm !== homeTest.arms[0]) {
      const url = new URL(request.url);
      url.pathname = `/home/${arm}/`;
      page = await env.ASSETS.fetch(new Request(url, request));
    }
  } catch (error) {
    console.error('home test failed', error.message);
  }
  if (!page || (page.status !== 200 && page.status !== 304)) page = await next();
  const response = new Response(page.body, page);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) response.headers.set(name, value);
  response.headers.set('Cache-Control', 'private, max-age=0, must-revalidate');
  return response;
}
