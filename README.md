# 🟢 Banner LED — Letrero luminoso (PWA)

Convierte la pantalla de tu móvil, tablet u ordenador en un **letrero LED animado** para mostrar mensajes. Es una **PWA**: se instala como una app y funciona **sin conexión**.

## ✨ Funciones

- **Texto desplazable** estilo panel LED real (píxel a píxel), con soporte de **emojis a color**.
- **Direcciones**: izquierda, derecha, arriba, abajo o fijo.
- **Modos de color**: sólido, degradado de dos colores y arcoíris animado, más color de fondo.
- **Personalización**: 4 fuentes, forma del LED (círculo/cuadrado/redondeado), tamaño del texto, separación de píxeles, resplandor (glow) y rejilla de LEDs apagados.
- **Efectos**: parpadeo, estrobo, espejo 🪞 y giro 180°.
- **Pantalla completa** con bloqueo de orientación horizontal y **Wake Lock** (la pantalla no se apaga).
- Controles en pantalla: toca para ver los botones, doble toque para pausar, 🐢/🐇 para la velocidad.
- **Mensajes guardados** (hasta 50) y **plantillas** listas para usar.
- **Compartir**: enlace con el mensaje y estilos codificados, botón de compartir nativo y **código QR**.
- **Dictado por voz** en español (Web Speech API, según navegador).
- **Instalable** (botón de instalación en Android/escritorio, instrucciones para iOS) y **offline** mediante service worker.

## 🚀 Uso

Es una app estática, sin dependencias ni compilación. Sirve la carpeta con cualquier servidor HTTP:

```bash
python3 -m http.server 8000
# → http://localhost:8000
```

> El service worker y la instalación PWA requieren HTTPS (o `localhost`). Funciona perfecto en GitHub Pages.

## 🗂 Estructura

| Archivo | Descripción |
|---|---|
| `index.html` | Interfaz (editor + modo pantalla) |
| `styles.css` | Estilos (tema oscuro, móvil primero) |
| `app.js` | Renderizador LED en canvas, estado, compartir, voz, PWA |
| `sw.js` | Service worker (caché offline) |
| `manifest.webmanifest` | Manifiesto de la PWA |
| `qrcode.js` | Generador de QR ([qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator), licencia MIT) |
| `tools/gen_icons.py` | Regenera los iconos PNG de `icons/` |

## 🔒 Privacidad

Todo se guarda **localmente** en tu dispositivo (`localStorage`). No hay servidores, cuentas ni rastreo.
