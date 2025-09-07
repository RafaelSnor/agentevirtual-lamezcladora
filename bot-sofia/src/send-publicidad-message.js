// --- PUBLICIDAD: función para enviar mensajes desde otros módulos ---
let sock;
let sockReadyPromise = null;

function setSockInstance(instance) {
    sock = instance;
}

function getSockReady() {
    if (sock && sock.user) return Promise.resolve(sock);
    if (!sockReadyPromise) {
        sockReadyPromise = new Promise((resolve) => {
            const check = () => {
                if (sock && sock.user) resolve(sock);
                else setTimeout(check, 500);
            };
            check();
        });
    }
    return sockReadyPromise;
}

/**
 * Enviar mensaje de publicidad a un número
 * @param {string} jid - número destino (ej: 51991893321@s.whatsapp.net)
 * @param {object} opts - { texto, imagen, enlace }
 */
async function sendPublicidadMessage(jid, opts) {
    const sockInstance = await getSockReady();
    const msg = { text: opts.texto };
    // Si hay imagen, enviar como imagen con caption
    if (opts.imagen) {
        msg.image = { url: opts.imagen };
        msg.caption = opts.texto + (opts.enlace ? `\n${opts.enlace}` : '');
        delete msg.text;
    } else if (opts.enlace) {
        msg.text += `\n${opts.enlace}`;
    }
    await sockInstance.sendMessage(jid, msg);
}

module.exports = {
    sendPublicidadMessage,
    setSockInstance
}; 