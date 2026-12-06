const rolePriority = ['Geosoberano', 'Artífice', 'Morador'];
const roleNames = ['Huésped', ...rolePriority];

export function countDiscordRoles(members) {
    if (!Array.isArray(members)) {
        throw new TypeError('La respuesta de miembros no es una lista');
    }

    const rolesByMember = new Map();
    const colors = {};

    for (const member of members) {
        if (!member || typeof member.id !== 'string' || !member.id || !Array.isArray(member.roles)) {
            throw new TypeError('La respuesta contiene un miembro no válido');
        }

        let roles = rolesByMember.get(member.id);
        if (!roles) {
            roles = new Set();
            rolesByMember.set(member.id, roles);
        }

        for (const role of member.roles) {
            if (!role || typeof role.nombre !== 'string') {
                throw new TypeError('La respuesta contiene un rol no válido');
            }

            roles.add(role.nombre);
            if (rolePriority.includes(role.nombre) &&
                typeof role.color === 'string' &&
                /^#[0-9a-f]{6}$/i.test(role.color) &&
                !colors[role.nombre]) {
                colors[role.nombre] = role.color;
            }
        }
    }

    const counts = Object.fromEntries(roleNames.map(role => [role, 0]));
    for (const roles of rolesByMember.values()) {
        // @everyone is implicit; higher roles replace Huésped in this exclusive tally.
        const role = rolePriority.find(name => roles.has(name)) || 'Huésped';
        counts[role] += 1;
    }

    return { counts, colors };
}

const cacheKey = 'maniatopiaDiscordRoleCountsV1';

export function readCachedDiscordRoles(storage) {
    try {
        const raw = storage.getItem(cacheKey);
        if (raw === null) return null;
        const result = JSON.parse(raw);
        if (!result || !result.counts || !result.colors ||
            !roleNames.every(role => Number.isSafeInteger(result.counts[role]) && result.counts[role] >= 0) ||
            !rolePriority.every(role => result.colors[role] === undefined ||
                (typeof result.colors[role] === 'string' && /^#[0-9a-f]{6}$/i.test(result.colors[role])))) {
            throw new TypeError('Los roles guardados no son válidos');
        }
        return result;
    } catch (error) {
        console.error('No se pudieron leer los roles guardados:', error);
        return null;
    }
}

export function cacheDiscordRoles(storage, result) {
    try {
        storage.setItem(cacheKey, JSON.stringify(result));
    } catch (error) {
        console.error('No se pudieron guardar los roles de Discord:', error);
    }
}
