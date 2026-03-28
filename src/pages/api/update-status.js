import { supabaseAdmin } from "../../lib/supabaseAdmin"

// Función auxiliar para escapar HTML (Previene XSS en los correos)
const escapeHTML = (str) => {
    if (!str) return '';
    const stringValue = typeof str === 'string' ? str : String(str);
    return stringValue.replace(/[&<>"']/g, function(m) {
        switch (m) {
            case '&': return '&amp;';
            case '<': return '&lt;';
            case '>': return '&gt;';
            case '"': return '&quot;';
            case "'": return '&#039;';
            default: return m;
        }
    });
};

export async function POST({ request, cookies }) {
    // 1. Validar seguridad mediante Cookies (Evita exponer tokens en el DOM/JS frontal)
    const tokenSecreto = import.meta.env.ADMIN_API_TOKEN;
    const sessionCookie = cookies.get("admin_session")?.value;

    if (sessionCookie !== tokenSecreto) {
        return new Response(JSON.stringify({ error: "No autorizado" }), { 
            status: 401,
            headers: { "Content-Type": "application/json" }
        });
    }

    // 1.1 Protección básica Anti-CSRF (Verificar origen de la petición)
    const origin = request.headers.get('origin') || request.headers.get('referer');
    const host = request.headers.get('host');
    
    // Si hay un origin y no coincide con nuestro host (en producción), rechazamos.
    if (origin && !origin.includes(host) && !origin.includes('localhost')) {
        return new Response(JSON.stringify({ error: "Petición bloqueada por política CSRF" }), { 
            status: 403,
            headers: { "Content-Type": "application/json" }
        });
    }

    try {
        const body = await request.json();
        const { id, estado } = body;

        // 2. Validar que el estado enviado sea uno permitido
        const estadosValidos = ['pendiente', 'aceptada', 'cancelada'];
        if (!estadosValidos.includes(estado)) {
            return new Response(JSON.stringify({ error: "Estado no válido" }), { 
                status: 400,
                headers: { "Content-Type": "application/json" }
            });
        }

        // 3. Actualizar la reserva en Supabase usando el cliente Admin
        const { data, error } = await supabaseAdmin
            .from("reservas")
            .update({ estado: estado })
            .eq("id", id)
            .select()
            .single();

        if (error) {
            console.error("Error DB Supabase:", error);
            return new Response(JSON.stringify({ error: "Error interno al procesar la solicitud" }), { 
                status: 500,
                headers: { "Content-Type": "application/json" }
            });
        }

        // 4. AUTOMATIZACIÓN DE E-MAIL CON RESEND
        let emailStatus = "no_sent";
        
        if ((estado === 'aceptada' || estado === 'cancelada') && data.email) {
            try {
                const resend_key = import.meta.env.RESEND_API_KEY;
                
                const isAccepted = estado === 'aceptada';
                const mainColor = isAccepted ? '#c9a05b' : '#666';
                
                // --- SANITIZACIÓN TOTAL DE DATOS PARA EL HTML DEL EMAIL ---
                const nombreSeguro = escapeHTML(data.nombre);
                const horaSegura = escapeHTML(data.hora);
                const personasSeguras = escapeHTML(data.personas);
                // La fecha se procesa como objeto Date, lo que ya es una forma de validación/limpieza
                const fechaTexto = new Date(data.fecha + 'T12:00:00').toLocaleDateString('es-ES', { 
                    weekday: 'long', 
                    day: 'numeric', 
                    month: 'long' 
                });
                
                const subjectText = isAccepted ? '✨ Tu reservación ha sido aceptada' : 'Reserva No Disponible - Restaurante';
                
                const messageText = isAccepted 
                    ? `Nos complace informarte que tu solicitud de reserva ha sido <strong>ACEPTADA</strong>. Estamos ansiosos por recibirte.`
                    : `Lamentamos informarte que no hemos podido confirmar tu reserva para la fecha solicitada debido a falta de disponibilidad o cupo completo.`;

                const callToAction = isAccepted
                    ? `<a href="https://maps.google.com" style="background-color: #1a1a1a; color: #fff; text-decoration: none; padding: 12px 25px; border-radius: 50px; font-weight: bold; font-size: 0.9rem; display: inline-block;">VER UBICACIÓN</a>`
                    : `<a href="${request.headers.get('origin')}/reservar" style="background-color: #1a1a1a; color: #fff; text-decoration: none; padding: 12px 25px; border-radius: 50px; font-weight: bold; font-size: 0.9rem; display: inline-block;">INTENTAR OTRA FECHA</a>`;

                const htmlTemplate = `
                <div style="background-color: #f5f5f7; padding: 40px 20px; font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Helvetica Neue', Arial, sans-serif;">
                    <div style="max-width: 520px; margin: 0 auto;">
                        
                        <!-- Header -->
                        <div style="text-align: center; padding: 32px 0 24px;">
                            <h1 style="margin: 0; font-size: 1.4rem; font-weight: 700; letter-spacing: 3px; color: #1d1d1f;">RODRIGO DCP</h1>
                        </div>

                        <!-- Card Principal -->
                        <div style="background: #ffffff; border-radius: 20px; overflow: hidden; box-shadow: 0 2px 12px rgba(0,0,0,0.06);">
                            
                            <!-- Status Banner -->
                            <div style="background: ${isAccepted ? '#f0faf0' : '#fef5f5'}; padding: 28px 32px; text-align: center; border-bottom: 1px solid ${isAccepted ? '#e0f0e0' : '#fde8e8'};">
                                <div style="font-size: 2.2rem; margin-bottom: 8px;">${isAccepted ? '✓' : '✕'}</div>
                                <h2 style="margin: 0; font-size: 1.15rem; font-weight: 600; color: ${isAccepted ? '#1a7a1a' : '#c53030'}; letter-spacing: -0.3px;">
                                    ${isAccepted ? 'Reserva Confirmada' : 'Reserva No Disponible'}
                                </h2>
                            </div>

                            <!-- Body -->
                            <div style="padding: 32px;">
                                <p style="margin: 0 0 20px; font-size: 0.95rem; color: #424245; line-height: 1.6;">
                                    Hola <strong style="color: #1d1d1f;">${nombreSeguro}</strong>,
                                </p>
                                <p style="margin: 0 0 28px; font-size: 0.9rem; color: #6e6e73; line-height: 1.7;">
                                    ${isAccepted 
                                        ? 'Tu solicitud de reserva ha sido <strong style="color:#1d1d1f;">aceptada</strong>. Estamos ansiosos por recibirte.' 
                                        : 'Lamentablemente no pudimos confirmar tu reserva para la fecha solicitada. Te invitamos a intentar con otra fecha u horario.'}
                                </p>

                                <!-- Detalles de la Reserva -->
                                <div style="background: #f5f5f7; border-radius: 14px; padding: 24px; margin-bottom: 28px;">
                                    <div style="display: flex; margin-bottom: 16px;">
                                        <div style="width: 100%;">
                                            <p style="margin: 0 0 4px; font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.8px; color: #86868b; font-weight: 600;">Fecha</p>
                                            <p style="margin: 0; font-size: 0.95rem; color: #1d1d1f; font-weight: 500;">${fechaTexto}</p>
                                        </div>
                                    </div>
                                    <div style="display: flex; gap: 20px;">
                                        <div style="flex: 1;">
                                            <p style="margin: 0 0 4px; font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.8px; color: #86868b; font-weight: 600;">Hora</p>
                                            <p style="margin: 0; font-size: 0.95rem; color: #1d1d1f; font-weight: 500;">${horaSegura} hrs</p>
                                        </div>
                                        <div style="flex: 1;">
                                            <p style="margin: 0 0 4px; font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.8px; color: #86868b; font-weight: 600;">Comensales</p>
                                            <p style="margin: 0; font-size: 0.95rem; color: #1d1d1f; font-weight: 500;">${personasSeguras} personas</p>
                                        </div>
                                    </div>
                                </div>

                                <!-- CTA -->
                                <div style="text-align: center; padding-top: 4px;">
                                    ${isAccepted 
                                        ? `<a href="https://maps.google.com" style="display: inline-block; background: #1d1d1f; color: #ffffff; text-decoration: none; padding: 14px 36px; border-radius: 980px; font-size: 0.85rem; font-weight: 500; letter-spacing: -0.1px;">Ver Ubicación</a>`
                                        : `<a href="${request.headers.get('origin')}/reservar" style="display: inline-block; background: #1d1d1f; color: #ffffff; text-decoration: none; padding: 14px 36px; border-radius: 980px; font-size: 0.85rem; font-weight: 500; letter-spacing: -0.1px;">Intentar Otra Fecha</a>`
                                    }
                                </div>
                            </div>
                        </div>

                        <!-- Footer -->
                        <div style="text-align: center; padding: 28px 0 8px;">
                            <p style="margin: 0 0 6px; font-size: 0.7rem; color: #86868b; letter-spacing: 0.3px;">© 2026 RODRIGO DCP. Todos los derechos reservados.</p>
                            <p style="margin: 0; font-size: 0.65rem; color: #aeaeb2;">Este correo ha sido enviado automáticamente, no es necesario responder.</p>
                        </div>
                    </div>
                </div>
                `;

                const resendResponse = await fetch('https://api.resend.com/emails', {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${resend_key}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        from: 'Reservas <reservas@rodrigodcp.com>',
                        to: data.email,
                        subject: subjectText,
                        html: htmlTemplate
                    })
                });

                if (resendResponse.ok) {
                    emailStatus = "sent";
                } else {
                    const resendResult = await resendResponse.json();
                    console.error("Error API Resend:", resendResult);
                    emailStatus = "error";
                }

            } catch (mailErr) {
                console.error("Error enviando E-mail:", mailErr);
                emailStatus = "exception";
            }
        }

        return new Response(JSON.stringify({ 
            success: true, 
            data,
            notification: {
                type: 'email',
                status: emailStatus
            }
        }), {
            status: 200,
            headers: { "Content-Type": "application/json" }
        });

    } catch (err) {
        return new Response(JSON.stringify({ error: "Error en el formato de la petición" }), { 
            status: 400,
            headers: { "Content-Type": "application/json" }
        });
    }
}
