# Bot de ReservaYa con Baileys

Este es un bot de WhatsApp para un asistente virtual con IA para eventos, conferencias,  implementado usando la biblioteca Baileys.

## Características

- Registro de clientes y profesionales
- Agendamiento de citas
- Verificación de disponibilidad
- Recordatorios de citas
- Gestión de múltiples profesionales
- Sistema de caché para mejor rendimiento
- Manejo de estados de sesión
- Rate limiting para prevenir spam

## Requisitos

- Node.js v14 o superior
- Firebase (para la base de datos)
- Cuenta de WhatsApp

## Instalación

1. Clona el repositorio:
```bash
git clone https://github.com/tu-usuario/bot-reservaYa.git
cd bot-reservaYa
```

2. Instala las dependencias:
```bash
npm install
```

3. Configura Firebase:
   - Crea un proyecto en Firebase
   - Descarga el archivo `serviceAccountKey.json`
   - Colócalo en la raíz del proyecto

4. Inicia el bot:
```bash
node baileys-bot.js
```

## Estructura del Proyecto

- `baileys-bot.js`: Archivo principal del bot
- `database.js`: Funciones de base de datos
- `utils.js`: Funciones de utilidad y formateo
- `serviceAccountKey.json`: Credenciales de Firebase

## Uso

1. Escanea el código QR que aparece en la terminal con WhatsApp
2. Envía "menu" para ver las opciones disponibles
3. Sigue las instrucciones del bot para:
   - Registrarte con un profesional
   - Agendar una cita
   - Ver tus citas programadas
   - Administrar tus profesionales

## Comandos Disponibles

- `menu`: Muestra el menú principal
- `agendar cita`: Inicia el proceso de agendamiento
- `reset`: Reinicia la sesión actual

## Contribuir

1. Haz un fork del repositorio
2. Crea una rama para tu feature (`git checkout -b feature/AmazingFeature`)
3. Commit tus cambios (`git commit -m 'Add some AmazingFeature'`)
4. Push a la rama (`git push origin feature/AmazingFeature`)
5. Abre un Pull Request

## Licencia

Este proyecto está bajo la Licencia MIT - ver el archivo [LICENSE](LICENSE) para más detalles.

## Envío de Publicidad por WhatsApp

Para enviar mensajes publicitarios de forma responsable a los usuarios que han interactuado con el bot:

1. Edita la configuración en `src/publicidad-manager.js` para ajustar la frecuencia, rango horario, mensaje, etc.
2. Ejecuta el script:

```bash
node src/enviar-publicidad.js
```

Esto enviará mensajes solo al número 991893321 (por ahora), respetando la frecuencia y el horario configurados. Los envíos se registran en `src/mensajes_enviados.json`.

Para expandir a todos los usuarios, cambia la variable `enviar_a_todos` a `true` en la configuración del módulo.
