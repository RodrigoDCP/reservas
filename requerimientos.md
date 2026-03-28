# Requerimientos: Mejora del Panel de Gestión de Reservas 🚀

Este documento detalla las funcionalidades necesarias para transformar el panel de administración simple en una herramienta de gestión operativa completa para el restaurante.

---

## 📋 Resumen del Proyecto
El objetivo es permitir que el administrador no solo vea las reservas, sino que tome acción sobre ellas. Al aceptar una reserva, el sistema debe facilitar la comunicación con el cliente a través de canales directos de forma automatizada.

---

## 🛠️ Especificaciones Técnicas (Fases 1-3)

### 1. Gestión de Estados (Database & API)
- [x] **Modificar/Asegurar Estados en BD**: La tabla `reservas` ya cuenta con la columna `estado`. Definiremos los valores oficiales: `pendiente`, `aceptada`, `cancelada`.
- [x] **Nueva API de Actualización**: Crear `POST /api/update-status.js` para procesar los cambios de estado de forma segura (usando `supabaseAdmin`).
- [x] **Seguridad**: Validar el `ADMIN_API_TOKEN` en todas las peticiones de actualización.

### 2. Interfaz del Panel de Administración (`admin.astro`)
- [x] **Botones de Acción Reales**: Sustituir el botón "Gestionar" (actualmente deshabilitado) por un grupo de acciones rápidas o un menú desplegable.
- [x] **Feedback Visual**: Implementar estados de carga (loading) mientras se actualiza la reserva en la base de datos.
- [x] **Refresco de Datos**: La tabla debe actualizar el color del "pill" de estado inmediatamente tras la acción sin necesidad de recargar toda la página (Reactividad básica con Vanilla JS o Astro).

### 3. Integración con WhatsApp 📱 *(Deprecado por Fase 4)*
- [x] **Generador de Mensajes**: Crear una función que construya un mensaje personalizado.
- [x] **Disparador de WhatsApp**: Automatización mediante API de Meta (WhatsApp Business).
- [x] **Formato de Teléfono**: Asegurar que los números de teléfono tengan el código de país.

---

# Requerimientos: Migración de Notificaciones (WhatsApp ➡️ E-mail con Resend) 📧

Este apartado detalla la transición del sistema de confirmaciones por WhatsApp hacia un sistema de notificaciones por correo electrónico profesional utilizando la infraestructura de Resend.

---

## 📋 Resumen de la Nueva Fase
Sustituir la integración de la API de Meta (WhatsApp) por **Resend**. El sistema enviará un correo electrónico estilizado al cliente en cuanto su reserva pase a estado `aceptada`.

---

## 🛠️ Especificaciones Técnicas (Fase 4)

### 1. Base de Datos (Supabase)
- [x] **Añadir Columna `email`**: La tabla `public.reservas` no cuenta actualmente con un campo de correo. Es obligatorio añadirlo para capturar este dato en el formulario de reserva.
- [x] **Modificación de RLS**: Asegurar que las políticas permitan la inserción del nuevo campo desde el frontend.

### 2. Integración con Resend (Backend)
- [x] **Configuración de Variables de Envío**: Añadir `RESEND_API_KEY` al archivo `.env`. (Remover credenciales de WhatsApp obsoletas).
- [x] **Lógica de Envío en `update-status.js`**:
    - [x] Eliminar la lógica de la API de Meta (WhatsApp).
    - [x] Implementar el cliente de Resend (via `fetch` o SDK).
    - [x] Crear el template de correo en HTML (diseño premium/restaurante).

### 3. Interfaz de Usuario (Astro)
- [x] **Actualización del Formulario de Reserva**: Añadir el campo de entrada para el correo electrónico con validación en `reservar.astro`.
- [x] **Actualización del Panel Admin**:
    - [x] Mostrar el email del cliente en la tabla de reservas de `admin.astro`.
    - [x] Actualizar el feedback visual para confirmar el "Email Enviado" en lugar de WhatsApp.

---

## 📑 Checklist de Implementación: Fase 4

### Subfase 4.1: Preparación de Datos
- [x] Ejecutar migración SQL para añadir columna `email` a `reservas`.
- [ ] Actualizar el formulario de entrada en el frontend para capturar el email.

### Subfase 4.2: Conectividad Resend
- [ ] Obtener API Key de Resend.
- [ ] Probar envío de correo simple desde un script de prueba en `/api/test-email`.

### Subfase 4.3: Refactorización del Sistema
- [ ] Modificar `src/pages/api/update-status.js` para integrar Resend.
- [ ] Diseñar el template HTML para el correo de confirmación.
- [ ] Ajustar la UI del Panel Admin para mostrar el estado del envío del correo.

---

## 📝 Notas de Calidad
- **UX**: El administrador debe ver claramente si el correo fue enviado correctamente.
- **Seguridad**: Validar que el email ingresado por el usuario tenga un formato correcto antes de guardarlo.
- **Aesthetics**: El correo electrónico debe verse premium (usar sombras, tipografía limpia y colores de marca).