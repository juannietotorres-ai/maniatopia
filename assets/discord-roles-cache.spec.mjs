import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as official from './discord-roles.mjs';
import * as trial from './discord-roles.test.mjs';

for (const [version, { cacheDiscordRoles, readCachedDiscordRoles }] of [['oficial', official], ['prueba', trial]]) {
    test(`${version}: recupera la última lectura guardada, incluidos los colores`, () => {
        let value = null;
        const storage = {
            getItem: () => value,
            setItem: (key, data) => { value = data; }
        };
        const result = {
            counts: { Huésped: 0, Geosoberano: 3, Artífice: 2, Morador: 1 },
            colors: { Geosoberano: '#123abc' }
        };
        assert.equal(readCachedDiscordRoles(storage), null);
        cacheDiscordRoles(storage, result);
        assert.deepEqual(readCachedDiscordRoles(storage), result);
    });

    test(`${version}: rechaza lecturas corruptas o incompletas sin impedir la actualización`, () => {
        const originalError = console.error;
        console.error = () => {};
        try {
            assert.equal(readCachedDiscordRoles({ getItem: () => '{' }), null);
            assert.equal(readCachedDiscordRoles({ getItem: () => '{"counts":{"Huésped":1},"colors":{}}' }), null);
            assert.equal(readCachedDiscordRoles({ getItem: () => { throw new Error('denegado'); } }), null);
            assert.doesNotThrow(() => cacheDiscordRoles({ setItem: () => { throw new Error('denegado'); } }, {}));
        } finally {
            console.error = originalError;
        }
    });
}
