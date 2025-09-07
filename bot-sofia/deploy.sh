#!/bin/bash

# Actualizar el sistema
 apt-get update
 apt-get upgrade -y

# Instalar dependencias del sistema
 apt-get install -y build-essential python3 make gcc g++ libcairo2-dev libpango1.0-dev libjpeg-dev libgif-dev librsvg2-dev

# Instalar Node.js 16.x (versión compatible con Baileys)
#curl -fsSL https://deb.nodesource.com/setup_16.x |  -E bash -
# apt-get install -y nodejs

# Verificar la instalación
node --version
npm --version

# Instalar PM2 globalmente
 npm install -g pm2

# Limpiar caché de npm
npm cache clean --force

# Eliminar node_modules y package-lock.json
rm -rf node_modules package-lock.json

# Limpiar logs
rm -rf logs/*

# Instalar dependencias del proyecto
npm install

# Crear directorio de logs si no existe
mkdir -p logs

# Configurar variables de entorno
export NODE_OPTIONS="--no-warnings"

# Detener y eliminar procesos existentes
pm2 stop bot-reservaya-ia
pm2 delete bot-reservaya-ia

# Limpiar PM2
pm2 flush
pm2 save --force

# Iniciar la aplicación con PM2
pm2 start ecosystem.config.js

# Configurar PM2 para iniciar con el sistema
#pm2 startup
# env PATH=$PATH:/usr/bin /usr/lib/node_modules/pm2/bin/pm2 startup systemd -u ubuntu --hp /home/ubuntu

# Guardar la configuración de PM2
pm2 save

# Mostrar estado de la aplicación
pm2 status
