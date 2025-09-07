require('dotenv').config();
const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys');
//const crypto = require('node:crypto');
//global.crypto = crypto;
const qrcode = require('qrcode-terminal');
const { Boom } = require('@hapi/boom');
const { getSofiaResponse } = require('./sofia-bot');
const fs = require('fs').promises;
const path = require('path');
//const { downloadMediaMessage } = require('@whiskeysockets/baileys');
const { downloadMediaMessage, getContentType, extractMessageContent } = require('@whiskeysockets/baileys');
const { sendPublicidadMessage, setSockInstance } = require('./send-publicidad-message');

// Números autorizados para interactuar con el bot
const authorizedNumbers = [
    '51993860014@s.whatsapp.net',
    '51997542843@s.whatsapp.net'
];

// Configuración de Baileys
let sock;
let lastMessageTime = 0;
const MESSAGE_DELAY = 1000; // 1 segundo entre mensajes
const GROUP_INTERACTIONS_FILE = path.join(__dirname, 'group_interactions.json');
const IMAGES_DIR = path.join(__dirname, 'imagenes');
const IMAGES_INDEX_FILE = path.join(__dirname, 'imagenes_index.json');
const REGISTROS_FILE = path.join(__dirname, 'registros.json');

// Asegurar que el directorio de imágenes existe
async function ensureImagesDirectory() {
    try {
        await fs.mkdir(IMAGES_DIR, { recursive: true });
    } catch (error) {
        console.error('❌ Error al crear directorio de imágenes:', error);
    }
}

/**
 * Helper para extraer el mensaje multimedia real (soporta viewOnce)
 */
function extractMediaMessage(m) {
    let mediaMsg = m.message;
    if (mediaMsg.viewOnceMessage) {
        mediaMsg = mediaMsg.viewOnceMessage.message;
        console.log('Es viewOnceMessage, claves internas:', Object.keys(mediaMsg));
    }
    return mediaMsg;
}

/**
 * Helper para determinar tipo y extensión de archivo multimedia
 */
function getMediaTypeAndExtension(mediaMsg) {
    if (mediaMsg.imageMessage) {
        return { fileType: 'image', extension: 'jpg' };
    } else if (mediaMsg.audioMessage) {
        return { fileType: 'audio', extension: 'mp3' };
    } else if (mediaMsg.videoMessage) {
        return { fileType: 'video', extension: 'mp4' };
    } else {
        throw new Error('Tipo de archivo no soportado');
    }
}

/**
 * Guarda un archivo multimedia (imagen, audio, video) en la carpeta de imágenes y actualiza el índice
 * @param {*} m Mensaje de Baileys
 * @param {*} sender JID del remitente
 * @returns {Promise<{filename: string, type: string}|null>}
 */
async function saveMedia(m, sender) {
    try {
        console.log('Intentando guardar media. Claves del mensaje:', Object.keys(m.message));
        const mediaMsg = extractMediaMessage(m);
        const { fileType, extension } = getMediaTypeAndExtension(mediaMsg);
        console.log('Descargando buffer del archivo...');
        const buffer = await downloadMediaMessage({ ...m, message: mediaMsg }, 'buffer', {});
        console.log('Buffer descargado. Tamaño:', buffer.length);
        const timestamp = Date.now();
        const filename = `${timestamp}.${extension}`;
        const filepath = path.join(IMAGES_DIR, filename);
        console.log('Escribiendo archivo en:', filepath);
        await fs.writeFile(filepath, buffer);
        console.log('Archivo escrito correctamente:', filepath);
        // Actualizar índice
        let mediaIndex = [];
        try {
            const indexData = await fs.readFile(IMAGES_INDEX_FILE, 'utf8');
            mediaIndex = JSON.parse(indexData);
        } catch (_) { console.log('No existe o no se pudo leer imagenes_index.json, se creará uno nuevo.'); }
        mediaIndex.push({
            timestamp,
            filename,
            sender,
            type: fileType,
            caption: mediaMsg[`${fileType}Message`]?.caption || ''
        });
        console.log('Actualizando índice de imágenes...');
        await fs.writeFile(IMAGES_INDEX_FILE, JSON.stringify(mediaIndex, null, 2));
        console.log('Índice actualizado correctamente.');
        console.log(`✅ ${fileType} guardado:`, filename);
        return { filename, type: fileType };
    } catch (error) {
        console.error('❌ Error al guardar archivo multimedia:', error);
        console.log('❌ Detalle del error al guardar media:', {
            sender,
            messageKeys: Object.keys(m.message),
            error: error && error.stack ? error.stack : error
        });
        return null;
    }
}

/**
 * Recupera el último archivo multimedia guardado por un remitente (opcionalmente filtrado por tipo)
 * @param {*} sender JID del remitente
 * @param {string|null} type Tipo de archivo ('image', 'audio', 'video')
 * @returns {Promise<{filepath: string, type: string, caption: string}|null>}
 */
async function getLastMedia(sender, type = null) {
    try {
        const indexData = await fs.readFile(IMAGES_INDEX_FILE, 'utf8');
        const mediaIndex = JSON.parse(indexData);
        // Filtrar por remitente y tipo (si se especifica)
        let senderMedia = mediaIndex
            .filter(media => media.sender === sender && (!type || media.type === type))
            .sort((a, b) => b.timestamp - a.timestamp);
        if (senderMedia.length > 0) {
            const lastMedia = senderMedia[0];
            const filepath = path.join(IMAGES_DIR, lastMedia.filename);
            return {
                filepath,
                type: lastMedia.type,
                caption: lastMedia.caption
            };
        }
        return null;
    } catch (error) {
        console.error('❌ Error al obtener último archivo multimedia:', error);
        return null;
    }
}

// Función para guardar interacciones de grupo
async function saveGroupInteraction(groupId, sender, message, response) {
    try {
        let interactions = [];
        try {
            const data = await fs.readFile(GROUP_INTERACTIONS_FILE, 'utf8');
            interactions = JSON.parse(data);
        } catch (error) {
            // Si el archivo no existe o está vacío, empezamos con un array vacío
        }

        interactions.push({
            timestamp: new Date().toISOString(),
            groupId,
            sender,
            message,
            response
        });

        await fs.writeFile(GROUP_INTERACTIONS_FILE, JSON.stringify(interactions, null, 2));
    } catch (error) {
        console.error('❌ Error al guardar interacción de grupo:', error);
    }
}

// Función para esperar si es necesario
async function waitForRateLimit() {
    const now = Date.now();
    const timeSinceLastMessage = now - lastMessageTime;
    if (timeSinceLastMessage < MESSAGE_DELAY) {
        await new Promise(resolve => setTimeout(resolve, MESSAGE_DELAY - timeSinceLastMessage));
    }
    lastMessageTime = Date.now();
}

// Función para mostrar indicador de escritura
async function showTypingIndicator(remoteJid, duration = 2000) {
    try {
        await sock.presenceSubscribe(remoteJid);
        await sock.sendPresenceUpdate('composing', remoteJid);
        
        // Esperar el tiempo especificado
        await new Promise(resolve => setTimeout(resolve, duration));
        
        // Detener el indicador de escritura
        await sock.sendPresenceUpdate('paused', remoteJid);
    } catch (error) {
        console.error('❌ Error al mostrar indicador de escritura:', error);
    }
}

async function connectToWhatsApp() {
    await ensureImagesDirectory();
    const { state, saveCreds } = await useMultiFileAuthState('auth_info_baileys');
   
    try {
        sock = makeWASocket({
            printQRInTerminal: true,
            auth: state,
            defaultQueryTimeoutMs: 60000,
            connectTimeoutMs: 60000,
            emitOwnEvents: false,
            markOnlineOnConnect: false,
            browser: ['Sofia - Asistente de Eventos', 'Chrome', '1.0.0'],
            getMessage: async () => {
                return { conversation: '' };
            },
            // Configuración adicional para manejar errores
            retryRequestDelayMs: 250,
            maxRetries: 5,
            // Deshabilitar características problemáticas
            generateHighQualityLinkPreview: false,
            syncFullHistory: false,
            // Deshabilitar completamente la generación de previews
            linkPreviewImageThumbnailWidth: 0,
            // Configuración de reconexión
            shouldIgnoreJid: jid => false,
            // Configuración de caché
            patchMessageBeforeSending: (message) => {
                const requiresPatch = !!(
                    message.buttonsMessage ||
                    message.templateMessage ||
                    message.listMessage
                );
                if (requiresPatch) {
                    message = {
                        viewOnceMessage: {
                            message: {
                                messageContextInfo: {
                                    deviceListMetadataVersion: 2,
                                    deviceListMetadata: {},
                                },
                                ...message,
                            },
                        },
                    };
                }
                return message;
            }
        });
        setSockInstance(sock); // <-- NUEVO: pasar sock a send-publicidad-message
    } catch (error) {
        console.error('❌ Error creating socket:', error);
        throw error;
    }

    sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update;
        
        if (qr) {
            console.log('\n\n');
            console.log('╔════════════════════════════════════════════════════════════════════════════╗');
            console.log('║                           ESCANEA EL CÓDIGO QR                            ║');
            console.log('╚════════════════════════════════════════════════════════════════════════════╝');
            console.log('\n');
            qrcode.generate(qr, { small: true });
            console.log('\n');
            console.log('╔════════════════════════════════════════════════════════════════════════════╗');
            console.log('║                           ESCANEA EL CÓDIGO QR                            ║');
            console.log('╚════════════════════════════════════════════════════════════════════════════╝');
            console.log('\n\n');
        }
        
        if (connection === 'close') {
            const shouldReconnect = (lastDisconnect?.error instanceof Boom)?.output?.statusCode !== DisconnectReason.loggedOut;
            console.log('❌ Conexión cerrada debido a:', lastDisconnect?.error);
            
            if (shouldReconnect) {
                console.log('🔄 Reconectando...');
                // Esperar un poco antes de reconectar
                await new Promise(resolve => setTimeout(resolve, 5000));
                connectToWhatsApp();
            }
        } else if (connection === 'open') {
            console.log('✅ Conexión establecida');
        }
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('messages.upsert', async ({ messages, type }) => {
        const m = messages[0];
        if (!m.key.fromMe && m.message) {
            const remoteJid = m.key.remoteJid;
            
            // Ignorar completamente mensajes de status@broadcast
            if (remoteJid === 'status@broadcast' || remoteJid === '51961783946@s.whatsapp.net') {
                console.log('🚫 Ignorando mensaje de status@broadcast');
                return;
            }
            
            const messageContent = m.message?.conversation || 
                                 m.message?.extendedTextMessage?.text || 
                                 m.message?.imageMessage?.caption || 
                                 m.message?.videoMessage?.caption || 
                                 m.message?.audioMessage?.caption || 
                                 '';
            const isGroup = remoteJid.endsWith('@g.us');
            const sender = m.key.participant || remoteJid;
            const isMentioned = messageContent.includes('@126611424813162') || messageContent.includes('viterBOT') || messageContent.includes('Viterbot') || messageContent.includes('viterbot')|| messageContent.includes('ViterBOT') || messageContent.includes('@51903550961');
            const shouldSaveMedia = messageContent.includes('@guarda');
            const shouldGetMedia = messageContent.includes('@envia');
            const isVoiceMessage = m.message.audioMessage?.ptt === true;
            // Detectar si el mensaje es un reply a un mensaje del bot
            const messageType = Object.keys(m.message || {})[0];
            const content = m.message[messageType];
            const contextInfo = content?.contextInfo || {};
            const quoted = contextInfo?.quotedMessage || null;

            // --- Comando para enviar mensaje masivo a todos los usuarios registrados ---
            if (
                sender === '51991893321@s.whatsapp.net' &&
                messageContent.startsWith('#mensaje')
            ) {
                try {
                    const interactionsPath = path.join(__dirname, 'user-interactions.json');
                    const data = await fs.readFile(interactionsPath, 'utf8');
                    const json = JSON.parse(data);
                    const phoneNumbers = Array.from(new Set(
                        (json.interactions || [])
                            .map(i => i.phoneNumber)
                            .filter(pn => pn && pn !== '51991893321@s.whatsapp.net')
                    ));
                    const mensaje = messageContent.replace(/^#mensaje\n+/, '').trim();
                    if (!mensaje) {
                        await sock.sendMessage(remoteJid, { text: '❌ Debes escribir un mensaje. Ejemplo: #mensaje Hola a todos!' });
                        return;
                    }
                    let enviados = 0;
                    for (const jid of phoneNumbers) {
                        try {
                            await sock.sendMessage(jid, { text: mensaje });
                            enviados++;
                            // Esperar entre 20 y 40 segundos de forma aleatoria
                            const delay = 20000 + Math.floor(Math.random() * 20001); // 20000-40000 ms
                            await new Promise(resolve => setTimeout(resolve, delay));
                        } catch (e) {
                            console.error('❌ Error enviando a', jid, e);
                        }
                    }
                    await sock.sendMessage(remoteJid, { text: `✅ Mensaje enviado a ${enviados} usuarios.` });
                } catch (e) {
                    await sock.sendMessage(remoteJid, { text: '❌ Error al enviar mensaje masivo: ' + e.message });
                }
                return;
            }

            // Enviar reacción de OK a cualquier mensaje multimedia (audio, imagen, video)
            if (m.message.imageMessage || m.message.audioMessage || m.message.videoMessage) {
                try {
                    await sock.sendMessage(remoteJid, {
                        react: {
                            text: '✅',
                            key: m.key
                        }
                    });
                } catch (e) {
                    console.error('❌ Error al enviar reacción:', e);
                }
            }

            // Guardar automáticamente mensajes de voz (siempre)
            if (isVoiceMessage) {
                const result = await saveMedia(m, sender);
                if (result) {
                    await sock.sendMessage(remoteJid, {
                        text: '✅ Mensaje de voz guardado correctamente'
                    });
                }
                return;
            }

            // Registrar todos los mensajes recibidos
            console.log('📥 Mensaje recibido:', {
                type,
                from: remoteJid,
                sender: sender,
                message: messageContent,
                isGroup,
                isMentioned,
                shouldSaveMedia,
                shouldGetMedia,
                isVoiceMessage,
                quoted,
                messageType: Object.keys(m.message)[0]
            });

            if (isGroup) {
                // En grupo: guardar multimedia si hay @guarda
                if (shouldSaveMedia && (m.message.imageMessage || m.message.audioMessage || m.message.videoMessage)) {
                    const result = await saveMedia(m, sender);
                    if (result) {
                        await sock.sendMessage(remoteJid, {
                            text: `✅ ${result.type === 'image' ? 'Imagen' : result.type === 'audio' ? 'Audio' : 'Video'} se ha guardado correctamente`
                        });
                    }
                    return;
                }
                // Solo responder si es mención o @envia
                const shouldRespond = (isMentioned || shouldGetMedia);
                if (shouldRespond) {
                    try {
                        if (!m.message.imageMessage && !m.message.audioMessage && !m.message.videoMessage) {
                            await sock.sendMessage(remoteJid, {
                                react: {
                                    text: '✅',
                                    key: m.key
                                }
                            });
                        }
                        if (shouldGetMedia) {
                            const lastMedia = await getLastMedia(sender);
                            if (lastMedia) {
                                const message = {
                                    [lastMedia.type]: { url: lastMedia.filepath },
                                    caption: lastMedia.caption || `Aquí está tu último ${lastMedia.type === 'image' ? 'imagen' : lastMedia.type === 'audio' ? 'audio' : 'video'} se ha guardado correctamente`
                                };
                                await sock.sendMessage(remoteJid, message);
                                return;
                            } else {
                                await sock.sendMessage(remoteJid, {
                                    text: 'No tienes archivos multimedia guardados. Envía una imagen, audio o video con @guarda para guardarlo.'
                                });
                                return;
                            }
                        }
                        if (isMentioned) {
                            // Mostrar indicador de escritura
                            await showTypingIndicator(remoteJid, 1500);
                            const response = await getSofiaResponse(remoteJid, messageContent);
                            await waitForRateLimit();
                            await sock.sendMessage(remoteJid, { text: response });
                            console.log('✅ Respuesta enviada a mención:', remoteJid);
                            await saveGroupInteraction(remoteJid, sender, messageContent, response);
                        }
                    } catch (error) {
                        console.error('❌ Error al procesar mensaje:', error);
                        await waitForRateLimit();
                        await sock.sendMessage(remoteJid, { 
                            text: 'Lo siento, hubo un error al procesar tu mensaje. Por favor, intenta de nuevo.' 
                        });
                    }
                }
                return;
            } else {
                // Chat individual
                // Notificar al admin cada vez que alguien escribe al bot en privado
                try {
                    const adminNumbers = ['51991893321@s.whatsapp.net', '51997542843@s.whatsapp.net'];
                    const now = new Date();
                    const fechaHora = now.toLocaleString('es-PE', { timeZone: 'America/Lima' });
                    const notificationMessage = `🟢 Nuevo mensaje privado al bot\nDe: ${sender}\nMensaje: ${messageContent}\nFecha y hora: ${fechaHora}`;
                    
                    // Enviar notificación a todos los admins
                    for (const adminNumber of adminNumbers) {
                        try {
                            await sock.sendMessage(adminNumber, { text: notificationMessage });
                        } catch (e) {
                            console.error(`❌ Error al notificar al admin ${adminNumber}:`, e);
                        }
                    }
                } catch (e) {
                    console.error('❌ Error al notificar a los admins:', e);
                }
                // Guardar multimedia con @guarda antes de cualquier otra respuesta
                if (shouldSaveMedia && (m.message.imageMessage || m.message.audioMessage || m.message.videoMessage)) {
                    const result = await saveMedia(m, sender);
                    if (result) {
                        await sock.sendMessage(remoteJid, {
                            text: `✅ ${result.type === 'image' ? 'Imagen' : result.type === 'audio' ? 'Audio' : 'Video'} guardado correctamente`
                        });
                    }
                    return;
                }
                // Primero, verificar si el usuario está registrado
                const registrationResponse = await getSofiaResponse(remoteJid, messageContent);
                if (registrationResponse) {
                    // Mostrar indicador de escritura
                    await showTypingIndicator(remoteJid, 1500);
                    // Reacción de OK antes de responder
                    try {
                        await sock.sendMessage(remoteJid, {
                            react: {
                                text: '✅',
                                key: m.key
                            }
                        });
                    } catch (e) {
                        console.error('❌ Error al enviar reacción:', e);
                    }
                    await sock.sendMessage(remoteJid, { text: registrationResponse });
                    return;
                }
                // Solo usuarios registrados pueden usar @guarda/@envia
                if (shouldGetMedia) {
                    const lastMedia = await getLastMedia(sender);
                    if (lastMedia) {
                        const message = {
                            [lastMedia.type]: { url: lastMedia.filepath },
                            caption: lastMedia.caption || `Aquí está tu último ${lastMedia.type === 'image' ? 'imagen' : lastMedia.type === 'audio' ? 'audio' : 'video'} guardado`
                        };
                        await sock.sendMessage(remoteJid, message);
                        return;
                    } else {
                        await sock.sendMessage(remoteJid, {
                            text: 'No tienes archivos multimedia guardados. Envía una imagen, audio o video con @guarda para guardarlo.'
                        });
                        return;
                    }
                }
                // Si no es @guarda/@envia, responder normalmente
                try {
                    // Reacción de OK antes de responder
                    await sock.sendMessage(remoteJid, {
                        react: {
                            text: '✅',
                            key: m.key
                        }
                    });
                    if (isMentioned) {
                        // Solo responde a mención si NO es reply a mensaje del bot
                        // Mostrar indicador de escritura
                        await showTypingIndicator(remoteJid, 1500);
                        const response = await getSofiaResponse(remoteJid, messageContent);
                        await waitForRateLimit();
                        await sock.sendMessage(remoteJid, { text: response });
                        console.log('✅ Respuesta enviada a mención:', remoteJid);
                        await saveGroupInteraction(remoteJid, sender, messageContent, response);
                    }
                } catch (error) {
                    console.error('❌ Error al procesar mensaje:', error);
                    await waitForRateLimit();
                    await sock.sendMessage(remoteJid, { 
                        text: 'Lo siento, hubo un error al procesar tu mensaje. Por favor, intenta de nuevo.' 
                    });
                }
            }
        }
    });

    // Agregar manejador para actualizaciones de grupo
    sock.ev.on('groups.update', async (updates) => {
        for (const update of updates) {
            console.log('📢 Actualización de grupo:', update);
        }
    });

    // Agregar manejador para mensajes de grupo
    sock.ev.on('group-participants.update', async (update) => {
        console.log('👥 Actualización de participantes:', update);
    });

    return sock;
}

// --- PUBLICIDAD AUTOMÁTICA PROGRAMADA ---
const publicidadManager = require('./publicidad-manager');

// Intervalo en milisegundos (ejemplo: 1 hora = 3600000 ms)
const INTERVALO_PUBLICIDAD_MS = 2 * 60 * 1000; // Cambia este valor según lo que necesites

async function publicidadScheduler() {
    try {
        await publicidadManager.enviarPublicidad();
        console.log('✅ Publicidad enviada automáticamente');
    } catch (err) {
        console.error('❌ Error al enviar publicidad automática:', err);
    }
}

// Ejecutar al iniciar y luego cada intervalo
setTimeout(publicidadScheduler, 10000); // Primer envío a los 10 segundos de iniciar el bot
setInterval(publicidadScheduler, INTERVALO_PUBLICIDAD_MS);

// Manejar señales de terminación
process.on('SIGINT', async () => {
    console.log('Cerrando aplicación...');
    process.exit(0);
});

process.on('SIGTERM', async () => {
    console.log('Cerrando aplicación...');
    process.exit(0);
});

// Iniciar el bot
connectToWhatsApp().catch(err => {
    console.error('❌ Error al iniciar el bot:', err);
    process.exit(1);
});

module.exports = {};

