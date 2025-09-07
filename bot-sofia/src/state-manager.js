const fs = require('fs').promises;
const path = require('path');

// Estados posibles
const STATES = {
    NO_REGISTRADO: 'NO_REGISTRADO',
    REGISTRANDO_NOMBRE: 'REGISTRANDO_NOMBRE',
    REGISTRADO: 'REGISTRADO'
};

// Almacenamiento de estados
const userStates = new Map();
const userData = new Map();

// Cargar registros existentes
let registros = [];
const REGISTROS_FILE = path.join(__dirname, 'registros.json');

async function loadRegistros() {
    try {
        const data = await fs.readFile(REGISTROS_FILE, 'utf8');
        registros = JSON.parse(data).registros;
    } catch (error) {
        console.error('❌ Error al cargar registros:', error);
        registros = [];
    }
}

// Guardar registros
async function saveRegistros() {
    try {
        await fs.writeFile(REGISTROS_FILE, JSON.stringify({
            registros,
            ultima_actualizacion: new Date().toISOString()
        }, null, 2));
    } catch (error) {
        console.error('❌ Error al guardar registros:', error);
    }
}

// Verificar si un usuario está registrado
function isUserRegistered(phoneNumber) {
    return registros.some(reg => reg.phoneNumber === phoneNumber);
}

// Obtener datos de un usuario registrado
function getUserData(phoneNumber) {
    return registros.find(reg => reg.phoneNumber === phoneNumber);
}

// Obtener estado actual del usuario
function getUserState(phoneNumber) {
    if (!userStates.has(phoneNumber)) {
        userStates.set(phoneNumber, isUserRegistered(phoneNumber) ? STATES.REGISTRADO : STATES.NO_REGISTRADO);
    }
    return userStates.get(phoneNumber);
}

// Actualizar estado del usuario
function setUserState(phoneNumber, state) {
    userStates.set(phoneNumber, state);
}

// Guardar datos temporales del usuario
function setUserTempData(phoneNumber, data) {
    userData.set(phoneNumber, { ...userData.get(phoneNumber), ...data });
}

// Obtener datos temporales del usuario
function getUserTempData(phoneNumber) {
    return userData.get(phoneNumber) || {};
}

// Completar registro de usuario
async function completeRegistration(phoneNumber) {
    const tempData = getUserTempData(phoneNumber);
    const registro = {
        phoneNumber,
        nombre: tempData.nombre,
        fecha_registro: new Date().toISOString()
    };
    
    registros.push(registro);
    await saveRegistros();
    
    // Limpiar datos temporales
    userData.delete(phoneNumber);
    setUserState(phoneNumber, STATES.REGISTRADO);
    
    return registro;
}

// Iniciar proceso de registro
function startRegistration(phoneNumber) {
    setUserState(phoneNumber, STATES.REGISTRANDO_NOMBRE);
    userData.set(phoneNumber, {});
}

// Cargar registros al iniciar
loadRegistros();

module.exports = {
    STATES,
    getUserState,
    setUserState,
    getUserData,
    setUserTempData,
    getUserTempData,
    isUserRegistered,
    startRegistration,
    completeRegistration
}; 