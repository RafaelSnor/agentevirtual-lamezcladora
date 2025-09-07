const fs = require('fs');
const path = require('path');
// Asume que esta función está implementada y disponible
const { sendPublicidadMessage } = require('./send-publicidad-message');

const CONFIG_PATH = path.join(__dirname, 'publicidad-config.json');
function getConfig() {
    return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
}

const USERS_FILE = path.join(__dirname, 'user-interactions.json');
const ENVIADOS_FILE = path.join(__dirname, 'mensajes_enviados.json');

function cargarUsuarios() {
    const data = JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
    return data.interactions.map(u => ({
        phoneNumber: u.phoneNumber,
        mensajes: u.messages
    }));
}

function cargarEnviados() {
    if (!fs.existsSync(ENVIADOS_FILE)) return {};
    return JSON.parse(fs.readFileSync(ENVIADOS_FILE, 'utf8'));
}

function guardarEnviados(data) {
    fs.writeFileSync(ENVIADOS_FILE, JSON.stringify(data, null, 2), 'utf8');
}

function horaPreferida(mensajes) {
    if (!mensajes || mensajes.length === 0) return null;
    const horas = mensajes.map(m => {
        const d = new Date(m.timestamp);
        return d.getHours() + d.getMinutes() / 60;
    });
    const media = horas.reduce((a, b) => a + b, 0) / horas.length;
    return Math.round(media);
}

function puedeEnviar(ultimoEnvio, frecuenciaDias, soloUnaVez) {
    if (!ultimoEnvio) return true;
    if (soloUnaVez) return false;
    const ahora = Date.now();
    const diff = (ahora - new Date(ultimoEnvio).getTime()) / (1000 * 60 * 60 * 24);
    return diff >= frecuenciaDias;
}

function dentroRangoHorario(horaPref, rango) {
    const ahora = new Date();
    const hora = ahora.getHours();
    if (horaPref) {
        return hora === horaPref;
    }
    return hora >= rango.inicio && hora < rango.fin;
}

function obtenerMensajeActivo() {
    const CONFIG = getConfig();
    const activos = CONFIG.mensajes.filter(m => m.activo);
    if (activos.length === 0) return null;
    return activos[Math.floor(Math.random() * activos.length)];
}

async function enviarPublicidad() {
    const CONFIG = getConfig();
    const usuarios = cargarUsuarios();
    const enviados = cargarEnviados();
    let enviadosEnEstaEjecucion = 0;
    const ahora = new Date();
    // --- NUEVO: lógica especial para número de prueba ---
    const numeroPrueba = '51991893321@s.whatsapp.net';
    let enviadosPrueba = 0;
    for (const usuario of usuarios) {
        if (usuario.phoneNumber === numeroPrueba) {
            // Solo limitar a 5 mensajes por segundo y respetar mensajes activos
            if (enviadosPrueba >= 5) break;
            const mensajeObj = obtenerMensajeActivo();
            if (!mensajeObj) {
                console.log('No hay mensajes activos para enviar.');
                break;
            }
            await sendPublicidadMessage(usuario.phoneNumber, mensajeObj);
            enviados[usuario.phoneNumber] = {
                ultima_fecha_envio: new Date().toLocaleString('sv-SE', { timeZone: 'America/Lima' }),
                mensaje: mensajeObj
            };
            guardarEnviados(enviados);
            enviadosPrueba++;
            // Esperar para no enviar más de 5 mensajes en menos de 1 segundo
            if (enviadosPrueba % 5 === 0) {
                await new Promise(res => setTimeout(res, 1000));
            }
            continue;
        }
        // ... reglas normales para los demás números ...
        if (!CONFIG.enviar_a_todos && !CONFIG.numeros_destino.includes(usuario.phoneNumber)) continue;
        const ultimoEnvio = enviados[usuario.phoneNumber]?.ultima_fecha_envio;
        if (!puedeEnviar(ultimoEnvio, CONFIG.frecuencia_minima_dias, CONFIG.solo_una_vez)) continue;
        const horaPref = horaPreferida(usuario.mensajes);
        if (!dentroRangoHorario(horaPref, CONFIG.rango_horario)) continue;
        const mensajeObj = obtenerMensajeActivo();
        if (!mensajeObj) {
            console.log('No hay mensajes activos para enviar.');
            break;
        }
        await sendPublicidadMessage(usuario.phoneNumber, mensajeObj);
        enviados[usuario.phoneNumber] = {
            ultima_fecha_envio: ahora.toISOString(),
            mensaje: mensajeObj
        };
        guardarEnviados(enviados);
        enviadosEnEstaEjecucion++;
        if (enviadosEnEstaEjecucion >= CONFIG.limite_envios_por_ejecucion) break;
        await new Promise(res => setTimeout(res, CONFIG.delay_entre_mensajes_ms));
    }
}

// --- NUEVO: Scheduler dinámico según intervalo_envio_min del mensaje activo ---
let publicidadInterval = null;
let publicidadTimeout = null;

async function startPublicidadScheduler() {
    if (publicidadInterval) clearInterval(publicidadInterval);
    if (publicidadTimeout) clearTimeout(publicidadTimeout);
    const CONFIG = getConfig();
    const mensajeObj = obtenerMensajeActivo();
    if (!mensajeObj || !mensajeObj.intervalo_envio_min) {
        console.log('No hay mensaje activo o no tiene intervalo_envio_min. No se programa el envío automático.');
        return;
    }
    const intervaloMs = mensajeObj.intervalo_envio_min * 60 * 1000;
    // Primer envío a los 10 segundos
    publicidadTimeout = setTimeout(async () => {
        await exports.enviarPublicidad();
        publicidadInterval = setInterval(exports.enviarPublicidad, intervaloMs);
    }, 10000);
}

// Llama a startPublicidadScheduler() al cargar el módulo
startPublicidadScheduler();

// Si quieres exponer la función para reiniciar el scheduler tras cambios manuales:
module.exports.startPublicidadScheduler = startPublicidadScheduler;

module.exports = {
    enviarPublicidad,
    getConfig
}; 