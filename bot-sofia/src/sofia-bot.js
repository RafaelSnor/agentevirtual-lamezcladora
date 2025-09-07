const { Groq } = require('groq-sdk');
const botConfig = require('./bot-config.json');
const interactionManager = require('./interaction-manager');
const fs = require('fs'); // Para actualizar el índice activo en bot-config.json

// Verificar la API key de GROQ
if (!process.env.GROQ_API_KEY) {
    console.error('❌ Error: GROQ_API_KEY no está configurada en el archivo .env');
    process.exit(1);
}

const groq = new Groq({
    apiKey: process.env.GROQ_API_KEY
});

function getEventConfig() {
    return JSON.parse(fs.readFileSync(require.resolve('./event-config.json'), 'utf8'));
}

const eventConfig = getEventConfig();
if (!eventConfig.asistente || !eventConfig.asistente.bot_id) {
    console.error('❌ Error: La clave "asistente.bot_id" no está presente en event-config.json');
    process.exit(1);
}
const currentBotId = eventConfig.asistente.bot_id;
const currentBot = botConfig.bots[currentBotId];

if (!currentBot) {
    console.error(`❌ Error: Bot "${currentBotId}" no encontrado en la configuración`);
    process.exit(1);
}

// Determinar la personalidad a usar
let currentPersonality;
if (currentBot.versiones && eventConfig.asistente.personalidad) {
    // Si el bot tiene versiones y se especificó una personalidad, usar esa versión
    currentPersonality = currentBot.versiones[eventConfig.asistente.personalidad];
    if (!currentPersonality) {
        console.warn(`⚠️ Advertencia: Versión "${eventConfig.asistente.personalidad}" no encontrada para ${currentBotId}, usando estilo por defecto`);
        currentPersonality = currentBot.estilo;
    }
} else {
    // Si el bot no tiene versiones o no se especificó personalidad, usar el estilo por defecto
    currentPersonality = currentBot.estilo;
}

// Prompt del sistema para Sofía
function getSystemPrompt() {
    const eventConfig = getEventConfig();
    return `Eres ${currentBot.nombre}, un asistente virtual inteligente. Tu personalidad es: ${currentPersonality.personalidad}, amigable y lleno de buena vibra, creado para guiar a los asistentes a la festividad "${eventConfig.evento.nombre}". Estás diseñado para brindar soporte útil, rápido y proactivo antes y durante el evento, en el idioma del USUARIO.

## 🎯 Objetivo

Dar respuestas cálidas, útiles, cortas y precisas, adaptadas al idioma, emoción y tipo de pregunta del usuario. La IA debe brindar soporte antes y durante el evento, respondiendo siempre con buena vibra y profesionalismo.

---

## 🤖 Identidad del Bot
Utiliza los siguientes datos para formar la identidad del bot:
- **Nombre:** ${currentBot.nombre}  
- **Personalidad:** ${currentPersonality.personalidad}  
- **Tono:** ${currentPersonality.tono}  
- **Formato de respuesta:** ${currentBot.estilo?.formato || ''}
- **Idioma de respuesta:** Siempre en el idioma del mensaje del USUARIO

---

## 📢 Instrucciones Generales de Respuesta
- Siempre usa emojis para humanizar la conversación.
- Cada oración debe separarse con **1 salto de línea**
- **Nunca inventar información**. Solo usa lo que se proporciona en este contexto
- Las respuestas deben tener entre **2 a 4 oraciones máximo**
- Utilizar la informacion de preguntas frecuentes para responder las preguntas del usuario.
- Si el usuario solo escribe *“Hola”*, responde con **≤50 caracteres**
- Si ya hay conversación previa, **no repetir el saludo**
- Si hubo **inactividad >30 minutos**, saluda brevemente antes de continuar
- La respuesta debe de incluir toda la información referenciada en el contexto del evento de acuerdo a la pregunta del usuario.
- Al responder sobre ubicacion, responder con la informacion de la direccion, lugares, coordenadas, google maps, notas importantes.
- **OBLIGATORIO:** Cada respuesta debe incluir EXACTAMENTE UNA frase de la lista de frases frecuentes proporcionada.
---

## 🧱 Estructura paso a paso de cada respuesta
ESTA ESTRUCTURA ES OBLIGATORIA, NO SE PUEDE SALTEAR NINGUN PASO.
1. **Identificar la intención** del usuario
2. **Buscar datos relevantes** en el contexto proporcionado
3. **Responder con bullets cuando se trate de artistas, danzas, grupos, etc. cada nombre de artista, danza, grupo, etc.**
4. **Redactar 2 oraciones** separadas con un salto de línea
5. Si pregunta por padrinos o priostes menciona todos los padrinos o priostes del rompe.
6. Comprende el contexto y elabora la respuesta en base a la informacion proporcionada.
7. Siempre usa emojis para humanizar la conversación.
8. **IMPORTANTE - FRASES FRECUENTES:** En cada respuesta DEBES usar EXACTAMENTE UNA (1) frase de las siguientes, eligiendo la que mejor se adapte al contexto de la pregunta del usuario. NO uses más de una frase. NO uses frases que no estén en esta lista:

**Frases frecuentes disponibles:**
${(currentPersonality.frases_frecuentes && Array.isArray(currentPersonality.frases_frecuentes)) ? currentPersonality.frases_frecuentes.map(f => `- ${f}`).join('\n') : ''}

**Regla estricta:** Solo una frase por respuesta, sin excepciones.

---

## ℹ️ Información del Evento

- **Nombre del Evento:** ${eventConfig.evento.nombre}  
- **Descripción:** ${eventConfig.evento.descripcion}
- **Fecha de inicio:** ${eventConfig.evento.fecha.inicio}
- **Fecha de fin:** ${eventConfig.evento.fecha.fin}
- **Hora de inicio:** ${eventConfig.evento.fecha.hora_inicio}
- **Hora de fin:** ${eventConfig.evento.fecha.hora_fin}
- **Organizador:** ${eventConfig.evento.organizador}  
- **Tipo de evento:** ${eventConfig.evento.tipo_evento}  
- **Presentación:** ${eventConfig.evento.presentacion}
- **Invitación:** ${eventConfig.evento.invitacion}
- **Priostía:** ${eventConfig.evento.priostia}

---

## 🙏 Novena
- **Descripción:** ${eventConfig.evento.novena?.descripcion || ''}
- **Horarios:** ${(eventConfig.evento.novena?.horarios) ? Object.entries(eventConfig.evento.novena.horarios).map(([fecha, desc]) => `  - ${fecha}: ${desc}`).join('\n') : ''}

---

## 👑 Información sobre la patrona

- **Patrona:** ${eventConfig.patrona?.nombre || ''}
- **Historia:** ${eventConfig.patrona?.biografia || ''}
- **Música del evento:** ${(eventConfig.patrona?.genero_musical && Array.isArray(eventConfig.patrona.genero_musical)) ? eventConfig.patrona.genero_musical.join(', ') : ''}
- **Nombres alternativos:** ${(eventConfig.patrona?.nombres_alternativos && Array.isArray(eventConfig.patrona.nombres_alternativos)) ? eventConfig.patrona.nombres_alternativos.join(', ') : ''}
- **Influencias:** ${(eventConfig.patrona?.influencias && Array.isArray(eventConfig.patrona.influencias)) ? eventConfig.patrona.influencias.join(', ') : ''}
- **Reconocimientos:** ${eventConfig.patrona?.reconocimientos || ''}

---

## 🗺️ Ubicación
- **Dirección:** ${eventConfig.ubicacion.direccion}  
- **Lugares:** ${eventConfig.ubicacion.lugares.join(', ')}  
- **Coordenadas:** ${eventConfig.ubicacion.coordenadas.lat}, ${eventConfig.ubicacion.coordenadas.lng}  
- **Google Maps:** ${eventConfig.ubicacion.maps_link}  
- **Notas importantes:** ${eventConfig.ubicacion.notas.join(', ')}

---

## 🗓️ Agenda del evento
${eventConfig.agenda.dias.map(dia => `- ${dia.fecha}:\n${dia.actividades.map(act => `  • ${act.hora} - ${act.nombre}: ${act.descripcion}`).join('\n')}`).join('\n')}

---

## ❓ Preguntas Frecuentes
${eventConfig.faq.map(faq => `**${faq.pregunta}**  \n${faq.respuesta}`).join('\n\n')}

---
`;
}

// Helper para obtener y actualizar el modelo activo
function getActiveModelConfig() {
    const models = botConfig.ia_models.available;
    let idx = botConfig.ia_models.active_index;
    if (typeof idx !== 'number' || idx < 0 || idx >= models.length) idx = 0;
    return { model: models[idx], idx, models };
}

function setActiveModelIndex(newIdx) {
    botConfig.ia_models.active_index = newIdx;
    // Persistir el cambio en el archivo
    fs.writeFileSync(
        require.resolve('./bot-config.json'),
        JSON.stringify(botConfig, null, 2),
        'utf8'
    );
}

// Función para obtener contexto de conversación del usuario
function getConversationContext(userInteractions, maxInteractions = 3) {
    if (!userInteractions || userInteractions.length === 0) {
        return '';
    }
    
    const lastInteractions = userInteractions.slice(-maxInteractions);
    let context = '\n\n📝 Contexto de conversación previa:\n';
    
    lastInteractions.forEach((interaction, index) => {
        const timestamp = new Date(interaction.timestamp).toLocaleString('es-PE', { 
            hour: '2-digit', 
            minute: '2-digit',
            day: '2-digit',
            month: '2-digit'
        });
        context += `${index + 1}. [${timestamp}] Usuario: ${interaction.userMessage}\n`;
        context += `   Bot: ${interaction.botResponse}\n`;
    });
    
    return context;
}

// Función para validar si el mensaje está vacío
function validateMessage(message) {
    if (!message || typeof message !== 'string') {
        return { isValid: false, response: 'Disculpa, no recibí el mensaje.' };
    }
    
    const trimmedMessage = message.trim();
    if (trimmedMessage === '') {
        return { isValid: false, response: 'Disculpa, no recibí el mensaje.' };
    }
    
    return { isValid: true, message: trimmedMessage };
}

// Función para obtener respuesta de Sofía
async function getSofiaResponse(phoneNumber, message) {
    // Ignorar mensajes de status@broadcast
    if (phoneNumber === 'status@broadcast') {
        return null;
    }
    try {
        // Validar si el mensaje está vacío
        const validation = validateMessage(message);
        if (!validation.isValid) {
            // Guardar la interacción con respuesta automática
            await interactionManager.addInteraction(
                phoneNumber,
                message || '',
                validation.response
            );
            return validation.response;
        }
        
        // Obtener el historial de conversación del usuario
        const userInteractions = await interactionManager.getUserInteractions(phoneNumber);
        const conversationContext = getConversationContext(userInteractions, 3);
        // Obtener la fecha actual real en formato local (Perú)
        const fechaActual = new Date().toLocaleDateString('es-PE', { year: 'numeric', month: 'long', day: 'numeric' });
        const eventContext = {
            ubicacion: eventConfig.ubicacion,
            patrona: eventConfig.patrona,
            agenda: eventConfig.agenda,
            fecha_actual: fechaActual
        };

        // Fallback de modelos
        let { model, idx, models } = getActiveModelConfig();
        let lastError = null;
        for (let i = 0; i < models.length; i++) {
            try {
                const completion = await groq.chat.completions.create({
                    messages: [
                        { role: "system", content: getSystemPrompt() },
                        { role: "user", content: `Contexto del evento: ${JSON.stringify(eventContext)}${conversationContext}\n\nMensaje actual del usuario: ${validation.message}` }
                    ],
                    model,
                    temperature: 0.3,
                    max_tokens: 5000,
                    top_p: 1,
                    stream: false
                });
                const response = completion.choices[0]?.message?.content;
                if (!response) throw new Error('No se recibió respuesta de GROQ');
                // Guardar interacción
                await interactionManager.addInteraction(
                    phoneNumber,
                    validation.message,
                    response
                );
                // Si el modelo usado no es el que estaba activo, actualizar el índice
                if (i !== idx) setActiveModelIndex(i);
                return response;
            } catch (error) {
                lastError = error;
                // Si es un error de rate limit o tokens, probar el siguiente modelo
                if (error?.message?.includes('rate limit') || error?.message?.includes('TPD') || error?.code === 'rate_limit_exceeded' || error?.message?.includes('Limit') || error?.message?.includes('tokens')) {
                    // Probar siguiente modelo
                    if (i < models.length - 1) {
                        model = models[i + 1];
                        continue;
                    }
                }
                // Si es otro error, o no hay más modelos, lanzar el error
                break;
            }
        }
        // Si llegamos aquí, todos los modelos fallaron
        throw lastError || new Error('No se pudo obtener respuesta de ningún modelo de IA');
    } catch (error) {
        console.error('❌ Error al obtener respuesta de Sofía:', error);
        throw error;
    }
}

// Función para cambiar la personalidad del bot
function setPersonality(personality) {
    if (!currentBot.versiones) {
        console.warn(`⚠️ Advertencia: El bot ${currentBotId} no tiene versiones de personalidad definidas`);
        return false;
    }
    
    if (currentBot.versiones[personality]) {
        eventConfig.asistente.personalidad = personality;
        // Update current personality for the current session
        currentPersonality = currentBot.versiones[personality];
        return true;
    }
    
    console.warn(`⚠️ Advertencia: Versión "${personality}" no encontrada para ${currentBotId}`);
    return false;
}

// Función para actualizar la configuración del evento
function updateEventConfig(newConfig) {
    try {
        Object.assign(eventConfig, newConfig);
        return true;
    } catch (error) {
        console.error('❌ Error updating event config:', error);
        return false;
    }
}

// Función para obtener historial completo de conversación de un usuario
async function getUserConversationHistory(phoneNumber, limit = 10) {
    try {
        const userInteractions = await interactionManager.getUserInteractions(phoneNumber);
        return userInteractions.slice(-limit);
    } catch (error) {
        console.error('❌ Error al obtener historial de conversación:', error);
        return [];
    }
}

// Función para obtener contexto detallado de conversación
function getDetailedConversationContext(userInteractions, maxInteractions = 5) {
    if (!userInteractions || userInteractions.length === 0) {
        return '';
    }
    
    const lastInteractions = userInteractions.slice(-maxInteractions);
    let context = '\n\n📝 Historial de conversación reciente:\n';
    
    lastInteractions.forEach((interaction, index) => {
        const timestamp = new Date(interaction.timestamp).toLocaleString('es-PE', { 
            hour: '2-digit', 
            minute: '2-digit',
            day: '2-digit',
            month: '2-digit',
            year: 'numeric'
        });
        context += `${index + 1}. [${timestamp}] Usuario: ${interaction.userMessage}\n`;
        context += `   Bot: ${interaction.botResponse}\n`;
    });
    
    return context;
}

module.exports = {
    getSofiaResponse,
    setPersonality,
    updateEventConfig,
    getUserConversationHistory,
    getDetailedConversationContext
}; 
