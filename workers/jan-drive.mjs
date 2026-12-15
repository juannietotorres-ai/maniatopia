const ROOT_FOLDER = '1kQMqh7qo5zfjpa0PNvCgBjwWsr0RqKeq';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const ALLOWED_ORIGINS = new Set([
    'https://maniatopia.com',
    'https://www.maniatopia.com',
    'null'
]);

function allowedOrigin(origin) {
    if (ALLOWED_ORIGINS.has(origin)) return true;
    try {
        const url = new URL(origin);
        return url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname);
    } catch {
        return false;
    }
}

async function listFolder(folderId, apiKey) {
    const files = [];
    let pageToken;
    do {
        const url = new URL('https://www.googleapis.com/drive/v3/files');
        url.searchParams.set('key', apiKey);
        url.searchParams.set('q', `'${folderId}' in parents and trashed = false`);
        url.searchParams.set('fields', 'nextPageToken,files(id,name,mimeType,webContentLink)');
        url.searchParams.set('pageSize', '1000');
        if (pageToken) url.searchParams.set('pageToken', pageToken);
        const response = await fetch(url);
        if (!response.ok) throw new Error(`Google Drive respondió con HTTP ${response.status}`);
        const data = await response.json();
        if (!Array.isArray(data.files)) throw new Error('Respuesta de Google Drive no válida');
        files.push(...data.files);
        pageToken = data.nextPageToken;
    } while (pageToken);
    return files;
}

export default {
    async fetch(request, env) {
        const origin = request.headers.get('Origin');
        const headers = { 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8' };
        if (origin && allowedOrigin(origin)) headers['Access-Control-Allow-Origin'] = origin;
        const respond = (body, status = 200) => new Response(JSON.stringify(body), { status, headers });
        if (origin && !allowedOrigin(origin)) return respond({ error: 'Origen no permitido.' }, 403);
        if (request.method !== 'GET') return respond({ error: 'Método no permitido.' }, 405);
        if (!env.DRIVE_API_KEY) return respond({ error: 'Google Drive no está configurado.' }, 503);

        let path;
        try {
            path = JSON.parse(new URL(request.url).searchParams.get('path') || '[]');
        } catch {
            return respond({ error: 'Ruta no válida.' }, 400);
        }
        if (!Array.isArray(path) || path.length > 32 ||
            path.some((id) => typeof id !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(id))) {
            return respond({ error: 'Ruta no válida.' }, 400);
        }

        try {
            let files = await listFolder(ROOT_FOLDER, env.DRIVE_API_KEY);
            for (const id of path) {
                if (!files.some((file) => file.id === id && file.mimeType === FOLDER_MIME)) {
                    return respond({ error: 'Directorio no encontrado.' }, 404);
                }
                files = await listFolder(id, env.DRIVE_API_KEY);
            }
            return respond({ files });
        } catch {
            console.error('Error al consultar Google Drive.');
            return respond({ error: 'No se pudo consultar Google Drive.' }, 502);
        }
    }
};
