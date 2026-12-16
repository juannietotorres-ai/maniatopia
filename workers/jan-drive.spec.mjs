import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker from './jan-drive.mjs';

const root = '1kQMqh7qo5zfjpa0PNvCgBjwWsr0RqKeq';
const folderMime = 'application/vnd.google-apps.folder';
const env = { DRIVE_API_KEY: 'test-key' };

test('lista todas las páginas y solo navega por descendientes de la carpeta raíz', async (t) => {
    const calls = [];
    t.mock.method(globalThis, 'fetch', async (url) => {
        const query = url.searchParams.get('q');
        calls.push(query);
        if (query.includes(root) && !url.searchParams.has('pageToken')) {
            return Response.json({ files: [{ id: 'child', name: 'Carpeta', mimeType: folderMime }], nextPageToken: 'next' });
        }
        if (query.includes(root)) return Response.json({ files: [{ id: 'other', name: 'Archivo', mimeType: 'text/plain' }] });
        return Response.json({ files: [{ id: 'nested', name: 'Contenido', mimeType: 'text/plain' }] });
    });
    const response = await worker.fetch(new Request('https://worker.example/?path=%5B%22child%22%5D', {
        headers: { Origin: 'https://maniatopia.com' }
    }), env);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('access-control-allow-origin'), 'https://maniatopia.com');
    assert.deepEqual((await response.json()).files.map((file) => file.name), ['Contenido']);
    assert.equal(calls.length, 3);

    const rejected = await worker.fetch(new Request('https://worker.example/?path=%5B%22unrelated%22%5D'), env);
    assert.equal(rejected.status, 404);
    assert.equal(calls.length, 5);
});

test('rechaza orígenes, rutas y configuración no válidos', async () => {
    const denied = await worker.fetch(new Request('https://worker.example/', {
        headers: { Origin: 'https://example.com' }
    }), env);
    assert.equal(denied.status, 403);
    const invalid = await worker.fetch(new Request('https://worker.example/?path=%5B%22bad%2Fid%22%5D'), env);
    assert.equal(invalid.status, 400);
    const missing = await worker.fetch(new Request('https://worker.example/'), {});
    assert.equal(missing.status, 503);
});

test('lee solo archivos de texto que estén en la carpeta solicitada', async (t) => {
    const calls = [];
    t.mock.method(globalThis, 'fetch', async (url) => {
        calls.push(url);
        if (url.searchParams.get('q')) {
            if (url.searchParams.get('q').includes(root)) {
                return Response.json({
                    files: [{ id: 'folder', name: 'Carpeta', mimeType: folderMime }]
                });
            }
            return Response.json({
                files: [
                    { id: 'plain-text', name: 'nota.txt', mimeType: 'text/plain' },
                    { id: 'document', name: 'nota Google', mimeType: 'application/vnd.google-apps.document' },
                    { id: 'binary', name: 'imagen.png', mimeType: 'image/png' }
                ]
            });
        }
        if (url.pathname.endsWith('/export')) return new Response('Texto de Google Docs');
        return new Response('Primera línea\nSegunda línea');
    });
    const path = encodeURIComponent(JSON.stringify(['folder']));

    const textResponse = await worker.fetch(new Request(`https://worker.example/?path=${path}&file=plain-text`), env);
    assert.equal(textResponse.status, 200);
    assert.deepEqual(await textResponse.json(), { content: 'Primera línea\nSegunda línea' });
    assert.equal(calls[2].searchParams.get('alt'), 'media');

    const documentResponse = await worker.fetch(new Request(`https://worker.example/?path=${path}&file=document`), env);
    assert.equal(documentResponse.status, 200);
    assert.deepEqual(await documentResponse.json(), { content: 'Texto de Google Docs' });
    assert.equal(calls[5].searchParams.get('mimeType'), 'text/plain');

    const binaryResponse = await worker.fetch(new Request(`https://worker.example/?path=${path}&file=binary`), env);
    assert.equal(binaryResponse.status, 415);
    assert.deepEqual(await binaryResponse.json(), { error: 'TYPE solo puede mostrar archivos de texto.' });

    const missingResponse = await worker.fetch(new Request(`https://worker.example/?path=${path}&file=missing`), env);
    assert.equal(missingResponse.status, 404);
});

test('comunica los fallos de Google Drive sin exponer la clave', async (t) => {
    t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 403 }));
    t.mock.method(console, 'error', () => {});
    const response = await worker.fetch(new Request('https://worker.example/'), env);
    assert.equal(response.status, 502);
    assert.doesNotMatch(await response.text(), /test-key/);
});
