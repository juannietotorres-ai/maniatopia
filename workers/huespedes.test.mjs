const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Cache-Control': 'no-store'
};

function json(value, status = 200) {
  return Response.json(value, { status, headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== '/api/huespedes-web') return json({ error: 'No encontrado' }, 404);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });

    try {
      if (request.method === 'GET') {
        const row = await env.DB.prepare('SELECT COUNT(*) AS total FROM huespedes_web').first();
        return json(row);
      }

      if (request.method !== 'POST' && request.method !== 'DELETE') {
        return json({ error: 'Método no permitido' }, 405);
      }

      const ip = request.headers.get('CF-Connecting-IP');
      if (!env.LIMITADOR || !ip) {
        console.error('Falta el limitador de solicitudes o la dirección de conexión.');
        return json({ error: 'Registro temporalmente no disponible' }, 503);
      }
      const limit = await env.LIMITADOR.limit({ key: ip });
      if (!limit.success) return json({ error: 'Demasiadas solicitudes' }, 429);

      const body = await request.text();
      if (body.length > 200) return json({ error: 'Solicitud demasiado grande' }, 413);
      let data;
      try {
        data = JSON.parse(body);
      } catch (error) {
        return json({ error: 'Solicitud no válida' }, 400);
      }
      if (!data || typeof data.id !== 'string' || !/^[a-f0-9]{64}$/.test(data.id)) {
        return json({ error: 'Identificador no válido' }, 400);
      }

      const sql = request.method === 'POST'
        ? 'INSERT OR IGNORE INTO huespedes_web (id) VALUES (?)'
        : 'DELETE FROM huespedes_web WHERE id = ?';
      await env.DB.prepare(sql).bind(data.id).run();
      return json({ ok: true });
    } catch (error) {
      console.error('Error al procesar Huéspedes:', error);
      return json({ error: 'No se pudo procesar la solicitud' }, 500);
    }
  }
};
