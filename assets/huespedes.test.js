(function () {
    'use strict';

    const key = 'maniatopia-huespedes-prueba-v1';
    const dismissedKey = 'maniatopia-huespedes-aviso-prueba';
    const api = 'https://maniatopia-huespedes-prueba.maniatopiamail.workers.dev/api/huespedes-web';
    const pages = [
        'index.test.html', 'donde-estoy.test.html', 'que-es-maniatopia.test.html',
        'universos.test.html', 'janspace.test.html', 'Shepherd.test.html',
        'universos-amigos.test.html', 'sctactics.test.html', 'contacto.test.html',
        'creditosyrecursos.test.html'
    ];
    const name = decodeURIComponent(location.pathname.split('/').pop()) || 'index.test.html';
    let state;
    try {
        state = JSON.parse(localStorage.getItem(key) || 'null');
    } catch (error) {
        console.error('No se pudo leer el progreso de Huéspedes:', error);
        return;
    }

    const style = document.createElement('link');
    style.rel = 'stylesheet';
    style.href = 'assets/huespedes.test.css';
    document.head.appendChild(style);

    const consent = document.createElement('dialog');
    consent.className = 'huesped-dialog';
    consent.setAttribute('aria-labelledby', 'huesped-consent-title');
    consent.innerHTML = '<p id="huesped-consent-title"><em>¿Nos permite recordar su recorrido por Maniatopia para ofrecerle hospedaje? Nada de disparatadas burocracias ni trucos para sacaros las perras, solo un mero juego de la web.</em></p>' +
        '<details class="huesped-details"><summary>Permisos</summary>' +
        '<p>La web está alojada en GitHub Pages; su código tiene licencia MIT.</p>' +
        '<p>Información de prueba, pendiente de revisar: guardaremos en este navegador las páginas visitadas y las acciones indicadas. Si acepta hospedarse, enviaremos un identificador aleatorio a Cloudflare para contarle. Puede retirar el permiso desde Contacto.</p></details>' +
        '<p class="huesped-status" role="status"></p><div class="huesped-actions"><button type="button" data-choice="allow">Aceptar</button><button type="button" data-choice="deny">Rechazar</button></div>';
    document.body.appendChild(consent);

    const invite = document.createElement('dialog');
    invite.className = 'huesped-dialog';
    invite.setAttribute('aria-labelledby', 'huesped-invite-title');
    invite.innerHTML = '<p id="huesped-invite-title"><em>Parece usted interesado en el lugar. ¿Gustaría de hospedarse?</em></p>' +
        '<p class="huesped-status" role="status"></p><div class="huesped-actions"><button type="button" data-choice="yes">Sí</button><button type="button" data-choice="no">No</button></div>';
    document.body.appendChild(invite);

    function save() {
        try {
            localStorage.setItem(key, JSON.stringify(state));
            return true;
        } catch (error) {
            console.error('No se pudo guardar el progreso de Huéspedes:', error);
            return false;
        }
    }

    function errorIn(dialog, message) {
        dialog.querySelector('.huesped-status').textContent = message;
    }

    function newState() {
        return { consent: true, pages: [], actions: [], about: false, letter: false, joined: false };
    }

    function eligible() {
        return pages.every(page => state.pages.includes(page)) ||
            (state.about && state.letter) || state.actions.length >= 2;
    }

    function showInvitation() {
        if (!state || !state.consent || state.joined || !eligible() || consent.open || invite.open) return;
        try {
            if (sessionStorage.getItem(dismissedKey)) return;
        } catch (error) {
            console.error('No se pudo comprobar el aviso de Huéspedes:', error);
            return;
        }
        invite.showModal();
    }

    function update(field, value) {
        if (!state || !state.consent) return;
        if (Array.isArray(state[field])) {
            if (!state[field].includes(value)) state[field].push(value);
        } else {
            state[field] = value;
        }
        if (save()) showInvitation();
    }

    function recordCurrentPage() {
        if (pages.includes(name)) update('pages', name);
    }

    consent.addEventListener('cancel', function (event) { event.preventDefault(); });
    consent.addEventListener('click', function (event) {
        const choice = event.target.dataset.choice;
        if (choice === 'allow') {
            state = newState();
            if (!save()) {
                errorIn(consent, 'No se pudo guardar el permiso en este navegador.');
                return;
            }
            consent.close();
            recordCurrentPage();
            document.dispatchEvent(new Event('huesped-consentido'));
        } else if (choice === 'deny') {
            state = { consent: false };
            if (!save()) {
                errorIn(consent, 'No se pudo guardar su elección en este navegador.');
                return;
            }
            consent.close();
        }
    });

    invite.addEventListener('cancel', function (event) {
        event.preventDefault();
        invite.querySelector('[data-choice="no"]').click();
    });
    invite.addEventListener('click', async function (event) {
        const choice = event.target.dataset.choice;
        if (choice === 'no') {
            try {
                sessionStorage.setItem(dismissedKey, '1');
                invite.close();
            } catch (error) {
                console.error('No se pudo recordar la respuesta:', error);
                errorIn(invite, 'No se pudo guardar su respuesta durante esta sesión.');
            }
        } else if (choice === 'yes') {
            const button = invite.querySelector('[data-choice="yes"]');
            button.disabled = true;
            try {
                if (!state.id) {
                    const bytes = crypto.getRandomValues(new Uint8Array(32));
                    state.id = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
                    if (!save()) throw new Error('No se pudo conservar el identificador');
                }
                const response = await fetch(api, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ id: state.id })
                });
                if (!response.ok) throw new Error('Error HTTP ' + response.status);
                state.joined = true;
                if (!save()) throw new Error('No se pudo conservar el registro local');
                invite.close();
                document.dispatchEvent(new Event('huespedes-actualizados'));
            } catch (error) {
                console.error('No se pudo registrar el Huésped:', error);
                errorIn(invite, 'No se pudo completar el registro. Inténtelo de nuevo.');
            } finally {
                button.disabled = false;
            }
        }
    });

    if (name === 'contacto.test.html') {
        const main = document.querySelector('main') || document.body;
        const button = document.createElement('button');
        const privacy = document.createElement('dialog');
        privacy.className = 'huesped-dialog';
        privacy.setAttribute('aria-labelledby', 'huesped-privacy-title');
        privacy.innerHTML = '<p id="huesped-privacy-title">Preferencias de Huéspedes</p>' +
            '<p>Puede conservar su permiso o retirarlo. Al retirarlo, se elimina el progreso de este navegador y, si se registró, se solicita borrar su registro.</p>' +
            '<p class="huesped-status" role="status"></p><div class="huesped-actions"><button type="button" data-choice="keep">Conservar</button><button type="button" data-choice="withdraw">Retirar permiso</button></div>';
        document.body.appendChild(privacy);
        button.type = 'button';
        button.className = 'huesped-privacy-button';
        button.textContent = 'Preferencias de Huéspedes';
        button.addEventListener('click', function () {
            if (!state || (!state.consent && !state.id)) {
                errorIn(consent, '');
                consent.showModal();
            } else {
                errorIn(privacy, '');
                privacy.showModal();
            }
        });
        privacy.addEventListener('click', async function (event) {
            const choice = event.target.dataset.choice;
            if (choice === 'keep') {
                privacy.close();
                return;
            }
            if (choice !== 'withdraw') return;
            const withdraw = privacy.querySelector('[data-choice="withdraw"]');
            withdraw.disabled = true;
            state.consent = false;
            if (!save()) {
                errorIn(privacy, 'No se pudo guardar su elección. Inténtelo de nuevo.');
                withdraw.disabled = false;
                return;
            }
            if (state.id) {
                try {
                    const response = await fetch(api, {
                        method: 'DELETE',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ id: state.id })
                    });
                    if (!response.ok) throw new Error('Error HTTP ' + response.status);
                } catch (error) {
                    console.error('No se pudo retirar el registro de Huésped:', error);
                    errorIn(privacy, 'No se pudo retirar el registro. Inténtelo de nuevo.');
                    withdraw.disabled = false;
                    return;
                }
            }
            try {
                state = { consent: false };
                if (!save()) throw new Error('No se pudo guardar la retirada');
                sessionStorage.removeItem(dismissedKey);
                privacy.close();
                document.dispatchEvent(new Event('huespedes-actualizados'));
            } catch (error) {
                console.error('No se pudieron actualizar las preferencias:', error);
                errorIn(privacy, 'No se pudieron actualizar las preferencias.');
            } finally {
                withdraw.disabled = false;
            }
        });
        main.appendChild(button);
    }

    document.addEventListener('click', function (event) {
        if (!(event.target instanceof Element)) return;
        const link = event.target.closest('a[href]');
        if (!link || !state || !state.consent) return;
        const href = link.getAttribute('href');
        if (href && href.includes('1tiCb6cT5QSwajiZgl6S2QtG0R_yy7G1Z')) update('actions', 'juego');
        if (href === 'LICENSE') update('actions', 'licencia');
        if (href && href.startsWith('https://discord.gg/5DcmSMQNVa')) update('actions', 'discord-prelado');
    }, true);

    if (name === 'que-es-maniatopia.test.html') {
        const content = document.getElementById('pages');
        const seen = new Set();
        let total = 0;
        function observePage() {
            if (!state || !state.consent || !content.clientWidth) return;
            const count = Math.ceil(content.scrollWidth / content.clientWidth);
            if (count !== total) {
                total = count;
                seen.clear();
            }
            seen.add(Math.round(content.scrollLeft / content.clientWidth));
            if (seen.size >= total && total > 1) update('about', true);
        }
        content.addEventListener('scroll', observePage, { passive: true });
        window.addEventListener('resize', observePage);
        document.addEventListener('huesped-consentido', observePage);
        document.addEventListener('huesped-pagina-texto', observePage);
        observePage();
        document.fonts.ready.then(observePage);
    }

    if (name === 'donde-estoy.test.html') {
        const letter = document.getElementById('letter-scroll');
        const dialog = document.getElementById('letter-dialog');
        function observeLetter() {
            if (dialog.open && letter.scrollHeight - letter.clientHeight - letter.scrollTop <= 2) {
                update('letter', true);
            }
        }
        letter.addEventListener('scroll', observeLetter, { passive: true });
        document.getElementById('letter-button').addEventListener('click', function () {
            requestAnimationFrame(observeLetter);
        });
    }

    if (!state) consent.showModal();
    else if (state.consent) {
        recordCurrentPage();
        showInvitation();
    }
})();
