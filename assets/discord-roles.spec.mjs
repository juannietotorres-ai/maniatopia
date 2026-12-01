import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countDiscordRoles } from './discord-roles.mjs';

test('cuenta cada miembro una sola vez y asigna @everyone a Huésped', () => {
    const result = countDiscordRoles([
        { id: 'guest', roles: [{ nombre: '@everyone' }] },
        { id: 'resident', roles: [{ nombre: '@everyone' }, { nombre: 'Morador' }] },
        { id: 'artist', roles: [{ nombre: 'Morador' }, { nombre: 'Artífice' }] },
        { id: 'sovereign', roles: [{ nombre: 'Morador' }, { nombre: 'Geosoberano' }] }
    ]);

    assert.deepEqual(result.counts, {
        Huésped: 1,
        Geosoberano: 1,
        Artífice: 1,
        Morador: 1
    });
});

test('deduplica IDs repetidos y combina sus roles antes de clasificarlos', () => {
    const result = countDiscordRoles([
        { id: 'same-member', roles: [{ nombre: 'Morador' }] },
        { id: 'same-member', roles: [{ nombre: 'Geosoberano', color: '#123abc' }] }
    ]);

    assert.deepEqual(result.counts, {
        Huésped: 0,
        Geosoberano: 1,
        Artífice: 0,
        Morador: 0
    });
    assert.deepEqual(result.colors, { Geosoberano: '#123abc' });
});

test('rechaza respuestas de miembros o roles con estructura no válida', () => {
    assert.throws(() => countDiscordRoles(null), /no es una lista/);
    assert.throws(() => countDiscordRoles([{ roles: [] }]), /miembro no válido/);
    assert.throws(() => countDiscordRoles([{ id: 'member', roles: [null] }]), /rol no válido/);
});
