# Imagen base de Ubuntu
FROM ubuntu:latest

# Evita preguntas interactivas durante instalación
ENV DEBIAN_FRONTEND=noninteractive

# Actualiza el sistema e instala bash (aunque ya está instalado por defecto)
RUN apt-get update && apt-get upgrade -y && apt-get install -y bash

# Directorio de trabajo dentro del contenedor
WORKDIR /app

# Comando por defecto: abrir bash
CMD ["bash"]

