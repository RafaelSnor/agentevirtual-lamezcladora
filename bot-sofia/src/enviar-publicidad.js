const publicidadManager = require('./publicidad-manager');

(async () => {
    try {
        await publicidadManager.enviarPublicidad();
        console.log('Envío de publicidad finalizado.');
    } catch (err) {
        console.error('Error al enviar publicidad:', err);
    }
})(); 