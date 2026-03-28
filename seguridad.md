# Auditoría de Seguridad – Reservas Restaurante

## Resumen Ejecutivo
Se realizó una revisión completa del código fuente, la arquitectura y la configuración del proyecto **reservas‑restaurante** (Astro + Supabase + Resend). A continuación se listan los hallazgos de seguridad, su gravedad y recomendaciones de mitigación. El objetivo es identificar cualquier vector de ataque potencial antes de pasar a producción.

---

## 1. Autenticación y Gestión de Tokens
| Área | Hallazgo | Gravedad | Comentario |
|------|----------|----------|------------|
| **Exposición del `ADMIN_API_TOKEN`** | En versiones anteriores el token se enviaba al cliente mediante el atributo `data-token` en la tabla HTML. Esto permitía que cualquier usuario con acceso al DOM obtuviera el token y pudiera realizar peticiones a `/api/update-status` y `/api/admin-reservas`. | **Crítica** (antes de los últimos cambios) | Se corrigió migrando a autenticación basada en cookies (`admin_session`). Sin embargo, el endpoint `admin-reservas.js` todavía valida el token mediante cabecera `Authorization`. Si un atacante logra obtener el token (por ejemplo, a través de logs o backups) podría usarlo directamente. |
| **Almacenamiento del token en cookies** | La cookie `admin_session` se crea manualmente en el código del cliente, pero no se establecen los flags `Secure`, `HttpOnly` y `SameSite=Strict`. | **Alta** | Sin `HttpOnly` el token es accesible vía JavaScript, lo que abre la puerta a XSS que robe la cookie. Sin `Secure` la cookie puede enviarse por HTTP. |
| **Falta de MFA / Rotación** | El token es estático y no se rota automáticamente. | **Media** | Se recomienda implementar rotación periódica y, si es posible, MFA para la consola de administración. |

---

## 2. Validación y Sanitización de Entradas
| Área | Hallazgo | Gravedad | Comentario |
|------|----------|----------|------------|
| **Sanitización de datos de usuario** | Se añadió una función `escapeHTML`/`sanitize` en los endpoints de reserva y envío de email, pero **solo** se aplica a `nombre` y `comentarios`. El campo `email` no se sanitiza (aunque se valida con regex). | **Media** | Un atacante podría inyectar caracteres especiales que rompan el HTML del email si la validación de regex permite caracteres inusuales. |
| **Honeypot anti‑bot** | Implementado en el formulario (`_hp_email`). | **Baja** | No es una medida de seguridad fuerte; solo ayuda a filtrar bots simples. |
| **Validación de `email`** | Se valida con regex simple `^[^\s@]+@[^\s@]+\.[^\s@]+$`. | **Media** | No cubre todos los casos de correos válidos y permite algunos formatos potencialmente peligrosos (p.ej., `user@sub.domain`). Se recomienda usar una librería de validación más robusta. |
| **Validación de `telefono`** | Se usa patrón `[0-9+ \-]{8,}`. | **Baja** | No hay sanitización adicional; aunque es menos crítico, podría usarse para inyección de scripts en algunos clientes que rendericen el número sin escape. |

---

## 3. Control de Acceso y Autorización
| Área | Hallazgo | Gravedad | Comentario |
|------|----------|----------|------------|
| **CSRF** | Los endpoints `/api/update-status` y `/api/admin-reservas` usan cookies para autenticación, pero no hay tokens CSRF. Un atacante que logre engañar al administrador a visitar una página maliciosa podría forzar una petición POST. | **Alta** | Implementar un token CSRF (por ejemplo, `X-CSRF-Token`) y verificarlo en cada petición con método no‑GET. |
| **Enumeración de IDs** | El endpoint `update-status` acepta cualquier `id` de reserva. No hay verificación de pertenencia al administrador (solo el token). Un atacante con token válido podría modificar cualquier reserva. | **Media** | Es aceptable para un panel administrativo, pero se recomienda validar que el `id` exista y pertenezca al mismo restaurante (si hay multi‑tenant). |
| **Rate limiting** | No existe limitación de peticiones en `/api/reservar`, `/api/update-status` ni `/api/admin-reservas`. | **Alta** | Un atacante podría lanzar ataques de fuerza bruta o DoS (p.ej., crear miles de reservas o cambiar estados rápidamente). Se sugiere usar un middleware de rate‑limiting (por IP, por token). |
| **CORS** | No se especifican encabezados CORS. El servidor responde a cualquier origen. | **Media** | Definir `Access-Control-Allow-Origin` a dominios de confianza (p.ej., tu dominio de producción). |

---

## 4. Seguridad en el Envío de Emails (Resend)
| Área | Hallazgo | Gravedad | Comentario |
|------|----------|----------|------------|
| **Inyección de HTML en correos** | Se usa `escapeHTML` para `nombre`, pero el resto de los campos (`fecha`, `hora`, `personas`) provienen directamente de la base de datos. Si un atacante logra insertar código HTML en esos campos (p.ej., a través de `comentarios`), el email podría contener XSS cuando se visualice en clientes que permiten HTML. | **Media** | Sanitizar todos los campos que se incluyen en el cuerpo del email. |
| **Exposición de la API Key de Resend** | La clave se lee desde `process.env.RESEND_API_KEY`. Si el entorno de producción no está bien protegido, la variable podría filtrarse en logs o en errores. | **Media** | Asegurarse de que los logs no impriman la variable y que la clave tenga permisos mínimos. |

---

## 5. Configuración del Servidor y Cabeceras HTTP
| Área | Hallazgo | Gravedad | Comentario |
|------|----------|----------|------------|
| **Falta de `Content‑Security‑Policy` (CSP)** | No se envían cabeceras CSP que limiten recursos externos. | **Media** | Añadir CSP (p.ej., `default-src 'self'; img-src data:; script-src 'self'`) para mitigar XSS. |
| **Ausencia de `Strict‑Transport‑Security` (HSTS)** | No se fuerza HTTPS mediante HSTS. | **Media** | Configurar `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload`. |
| **No se establece `X‑Frame‑Options`** | Permite que la aplicación sea embebida en iframes. | **Baja** | Añadir `X-Frame-Options: SAMEORIGIN`. |
| **`X‑Content‑Type‑Options: nosniff`** | Falta. | **Baja** | Añadir para evitar que el navegador interprete contenido como otro tipo MIME. |
| **`Referrer-Policy`** | No definida. | **Baja** | Definir política de referer (`no-referrer-when-downgrade`). |

---

## 6. Dependencias y Actualizaciones
| Dependencia | Versión (según `package.json`) | Comentario |
|------------|-------------------------------|------------|
| `@supabase/supabase-js` | (no especificado en el extracto) | Verificar que esté actualizado a la última versión estable para recibir parches de seguridad. |
| `astro` | (no especificado) | Mantener actualizado. |
| `resend` (cliente) | No se usa SDK oficial, se hace `fetch`. | No hay dependencias externas, pero revisar que la URL de la API sea HTTPS. |

---

## 7. Otras Consideraciones
1. **Backups y Recuperación**: No se observan scripts de backup de la base de datos. Implementar backups automáticos y pruebas de restauración.
2. **Registro de Auditoría**: No hay logs de auditoría para acciones de admin (aceptar/cancelar). Añadir registro de quién y cuándo cambió el estado.
3. **Seguridad de la Base de Datos**: La política RLS permite inserciones anónimas (`INSERT` con `public`). Asegurarse de que solo los campos permitidos (nombre, email, etc.) sean aceptados; de lo contrario, un atacante podría intentar inyectar columnas no previstas.
4. **Escaneo de Dependencias**: Ejecutar `npm audit` y `npm audit fix` regularmente.
5. **Entorno de Desarrollo**: El servidor de desarrollo (`npm run dev`) corre sin HTTPS. Para pruebas locales, usar `localhost` con HTTPS o un proxy que fuerce TLS.

---

## 8. Prioridad de Remediación (Recomendación)
| Prioridad | Acción | Responsable |
|----------|--------|--------------|
| **Alta** | Cambiar la cookie `admin_session` a `HttpOnly`, `Secure` y `SameSite=Strict`. | Backend / DevOps |
| **Alta** | Implementar protección CSRF en todos los endpoints que usan cookies. | Backend |
| **Alta** | Añadir rate‑limiting (por IP y por token) en `/api/reservar`, `/api/update-status` y `/api/admin-reservas`. | Backend |
| **Alta** | Configurar cabeceras de seguridad (CSP, HSTS, X‑Frame‑Options, X‑Content‑Type‑Options, Referrer‑Policy). | Infraestructura |
| **Media** | Revisar y sanitizar **todos** los campos que se incluyen en los correos (fecha, hora, personas). | Backend |
| **Media** | Mejorar la validación de email con una librería robusta (p.ej., `validator.js`). | Backend |
| **Media** | Rotar periódicamente `ADMIN_API_TOKEN` y considerar usar JWT con expiración corta. | Seguridad |
| **Media** | Añadir logs de auditoría para cambios de estado y accesos al panel. | Backend |
| **Baja** | Implementar backup automático y pruebas de restauración. | DevOps |
| **Baja** | Definir CORS restrictivo a dominios de producción. | Backend |

---

## 9. Conclusión
El proyecto está bien encaminado y ya incorpora varias mejoras de seguridad (cookies, sanitización, honeypot). Sin embargo, aún quedan vulnerabilidades críticas que podrían permitir la fuga del token de administración, ataques CSRF y denegación de servicio. Aplicando las mitigaciones listadas se elevará significativamente la postura de seguridad antes de lanzar a producción.

**Próximos pasos**: Priorizar la corrección de los puntos “Alta” y validar que los cambios no rompan la funcionalidad del panel administrativo.

---

*Informe generado automáticamente por Antigravity (AI‑assistant) el 2026‑03‑28.*
