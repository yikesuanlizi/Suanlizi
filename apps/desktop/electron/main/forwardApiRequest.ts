/** 安装版的 app:// 请求与开发版 Vite 使用同一个 API 路由语义，不在此启动服务。 */
export async function forwardApiRequest(
  request: Request,
  apiUrl: string,
  fetchApi: (url: string, init: RequestInit) => Promise<Response>,
): Promise<Response> {
  const source = new URL(request.url);
  let target: URL;
  try { target = new URL(apiUrl); } catch {
    return Response.json({ error: 'API_URL_INVALID', message: 'API 地址无效。' }, { status: 503 });
  }
  if (!['http:', 'https:'].includes(target.protocol)) {
    return Response.json({ error: 'API_URL_INVALID', message: 'API 地址必须使用 HTTP 或 HTTPS。' }, { status: 503 });
  }
  target.pathname = source.pathname;
  target.search = source.search;
  const headers = new Headers(request.headers);
  headers.delete('host');
  headers.delete('content-length');
  try {
    // 直接返回响应流，避免 SSE 被缓冲到任务结束才展示。
    return await fetchApi(target.toString(), {
      method: request.method,
      headers,
      signal: request.signal,
      redirect: 'error',
      ...(request.method === 'GET' || request.method === 'HEAD' ? {} : { body: await request.arrayBuffer() }),
    });
  } catch {
    return Response.json({ error: 'API_UNAVAILABLE', message: '无法连接 API 服务，请检查服务状态与 API 地址。' }, { status: 503 });
  }
}
