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
