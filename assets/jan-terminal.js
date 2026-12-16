(function () {
    const endpoint = document.currentScript.dataset.driveEndpoint;
    const boxButton = document.getElementById('jan-box-button');
    if (!boxButton || boxButton.dataset.terminalReady) return;
    const dialog = document.getElementById('jan-terminal');
    const output = document.getElementById('jan-terminal-content');
    const form = document.getElementById('jan-terminal-prompt');
    const input = document.getElementById('jan-terminal-input');
    const prompt = document.getElementById('jan-terminal-path');
    const folderMime = 'application/vnd.google-apps.folder';
    const boot = 'Microsoft(R) MS-DOS(R) Version Phantasías® 1981-2026.\nCajón de sastre\nType "HELP" for a list of commands.\n\n\n\n';
    const help = [
        ['DIR', 'Displays a list of files and subdirectories in a directory.'],
        ['DIR /P', 'Pauses after each screen.'],
        ['DIR /W', 'Uses wide list format.'],
        ['CD [FOLDER]', 'Enters a subdirectory.'],
        ['CD..', 'Goes up to the parent directory.'],
        ['TREE', 'Graphically displays the directory structure of a path.'],
        ['TYPE [FILE]', 'Displays the contents of a text file.'],
        ['DOWNLOAD [FILE]', 'Downloads the specified file to your computer.']
    ];
    let path = [];
    let pages = [];
    let busy = false;
    let generation = 0;

    function currentPath() {
        return 'C:\\' + path.map((folder) => folder.name).join('\\');
    }

    function updatePrompt() {
        prompt.textContent = pages.length ? '-- More -- ' : currentPath() + '>';
    }

    function show(text) {
        output.textContent = text;
        output.scrollTop = 0;
    }

    async function list(folders = path) {
        if (!endpoint) throw new Error('El servicio de Google Drive todavía no está configurado.');
        const url = new URL(endpoint, location.href);
        url.searchParams.set('path', JSON.stringify(folders.map((folder) => folder.id)));
        const response = await fetch(url);
        if (!response.ok) throw new Error(`No se pudo consultar Google Drive (HTTP ${response.status}).`);
        const data = await response.json();
        if (!Array.isArray(data.files)) throw new Error('La respuesta de Google Drive no es válida.');
        return data.files.sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));
    }

    async function readTextFile(file) {
        const url = new URL(endpoint, location.href);
        url.searchParams.set('path', JSON.stringify(path.map((folder) => folder.id)));
        url.searchParams.set('file', file.id);
        const response = await fetch(url);
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || `No se pudo leer el archivo (HTTP ${response.status}).`);
        if (typeof data.content !== 'string') throw new Error('La respuesta de Google Drive no es válida.');
        return data.content;
    }

    function findEntry(files, name, isFolder) {
        const matches = files.filter((file) =>
            (file.mimeType === folderMime) === isFolder &&
            file.name.toLocaleLowerCase('es') === name.toLocaleLowerCase('es'));
        if (!matches.length) throw new Error(isFolder ? 'Directorio no encontrado.' : 'Archivo no encontrado.');
        if (matches.length > 1) throw new Error('Hay varios elementos con ese nombre en este directorio.');
        return matches[0];
    }

    function directoryLines(files, wide) {
        if (!files.length) return ['Directory is empty.'];
        const names = files.map((file) => file.mimeType === folderMime ? `[${file.name}]` : file.name);
        if (!wide) return files.map((file) => (file.mimeType === folderMime ? '<DIR>  ' : '       ') + file.name);
        const columns = Math.max(1, Math.floor(output.clientWidth / (parseFloat(getComputedStyle(output).fontSize) * 0.6)));
        const longest = Math.max(...names.map((name) => name.length));
        if (longest * 2 + 3 > columns) return names;
        const lines = [];
        for (let i = 0; i < names.length; i += 2) {
            lines.push(names[i + 1] ? names[i].padEnd(longest + 3) + names[i + 1] : names[i]);
        }
        return lines;
    }

    async function tree(folders, prefix = '') {
        const children = (await list(folders)).filter((file) => file.mimeType === folderMime);
        const lines = [];
        for (let i = 0; i < children.length; i++) {
            const child = children[i];
            const last = i === children.length - 1;
            lines.push(prefix + (last ? '└── ' : '├── ') + child.name);
            lines.push(...await tree([...folders, child], prefix + (last ? '    ' : '│   ')));
        }
        return lines;
    }

    function pageOutput(lines) {
        const style = getComputedStyle(output);
        const height = output.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) - parseFloat(style.lineHeight);
        const measure = document.createElement('div');
        measure.style.cssText = 'position:fixed;left:-10000px;top:0;visibility:hidden;white-space:pre-wrap;overflow-wrap:anywhere;';
        measure.style.width = (output.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)) + 'px';
        measure.style.font = style.font;
        document.body.appendChild(measure);
        pages = [];
        let current = [];
        let used = 0;
        lines.forEach((line) => {
            measure.textContent = line || '\u00a0';
            const lineHeight = measure.getBoundingClientRect().height;
            if (current.length && used + lineHeight > height) {
                pages.push(current.join('\n'));
                current = [];
                used = 0;
            }
            current.push(line);
            used += lineHeight;
        });
        measure.remove();
        if (current.length) pages.push(current.join('\n'));
        show(pages.shift() || '');
        updatePrompt();
    }

    function safeDownloadLink(file) {
        if (!file.webContentLink) throw new Error('Este archivo no tiene un enlace de descarga disponible.');
        const url = new URL(file.webContentLink);
        if (url.protocol !== 'https:' || !['drive.google.com', 'docs.google.com'].includes(url.hostname)) {
            throw new Error('El enlace de descarga no es válido.');
        }
        return url.href;
    }

    boxButton.addEventListener('click', () => {
        generation++;
        path = [];
        pages = [];
        busy = false;
        input.disabled = false;
        input.value = '';
        updatePrompt();
        show(boot);
        dialog.showModal();
        input.focus();
    });

    document.getElementById('jan-terminal-power').addEventListener('click', () => dialog.close());
    dialog.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            event.preventDefault();
            dialog.close();
        }
    });
    dialog.addEventListener('close', () => {
        generation++;
        boxButton.focus();
    });

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (busy) return;
        if (pages.length) {
            show(pages.shift());
            input.value = '';
            updatePrompt();
            return;
        }

        const command = input.value.trim();
        input.value = '';
        if (!command) return;
        const match = command.match(/^(\S+)(?:\s+([\s\S]*))?$/);
        const name = match[1].toUpperCase();
        const argument = (match[2] || '').trim().replace(/^"(.*)"$/, '$1');
        const run = generation;
        let downloadWindow = null;
        if (name === 'DOWNLOAD' && argument && endpoint) {
            downloadWindow = window.open('about:blank', '_blank');
            if (downloadWindow) downloadWindow.opener = null;
        }
        busy = true;
        input.disabled = true;
        try {
            if (name === 'HELP' && !argument) {
                const columns = output.clientWidth / (parseFloat(getComputedStyle(output).fontSize) * 0.6);
                show(help.map(([command, description]) =>
                    (columns < 50 ? command + ' ' : command.padEnd(17)) + description).join('\n'));
            } else if (name === 'DIR' && ['', '/P', '/W'].includes(argument.toUpperCase())) {
                const files = await list();
                if (run !== generation) return;
                const lines = [`Directory of ${currentPath()}`, '', ...directoryLines(files, argument.toUpperCase() === '/W')];
                if (argument.toUpperCase() === '/P') pageOutput(lines);
                else show(lines.join('\n'));
            } else if ((name === 'CD..' && !argument) || (name === 'CD' && argument === '..')) {
                path.pop();
                show('');
                updatePrompt();
            } else if (name === 'CD' && argument) {
                const folder = findEntry(await list(), argument, true);
                if (run !== generation) return;
                path.push(folder);
                show('');
                updatePrompt();
            } else if (name === 'TREE' && !argument) {
                const lines = await tree(path);
                if (run !== generation) return;
                show([currentPath(), ...lines].join('\n'));
            } else if (name === 'TYPE') {
                if (!argument) {
                    show('Uso: TYPE [ARCHIVO]');
                } else {
                    const file = findEntry(await list(), argument, false);
                    if (run !== generation) return;
                    const content = await readTextFile(file);
                    if (run !== generation) return;
                    show(content);
                }
            } else if (name === 'DOWNLOAD' && argument) {
                if (!endpoint) throw new Error('El servicio de Google Drive todavía no está configurado.');
                if (!downloadWindow) throw new Error('Permite las ventanas emergentes para descargar archivos.');
                const file = findEntry(await list(), argument, false);
                const link = safeDownloadLink(file);
                if (run !== generation) {
                    downloadWindow.close();
                    return;
                }
                downloadWindow.location.replace(link);
                downloadWindow = null;
                show('Abriendo la descarga de ' + file.name);
            } else {
                show('Comando no reconocido. Escribe HELP para ver los comandos.');
            }
        } catch (error) {
            if (downloadWindow) downloadWindow.close();
            if (run === generation) {
                console.error('Error en el cajón de sastre:', error);
                show('Error: ' + error.message);
            }
        } finally {
            if (run === generation) {
                busy = false;
                input.disabled = false;
                if (dialog.open) input.focus();
            }
        }
    });
    boxButton.dataset.terminalReady = 'true';
    boxButton.disabled = false;
})();
