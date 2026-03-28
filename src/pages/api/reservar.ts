import type { APIRoute } from 'astro';
import { supabase } from "../../lib/supabase";

// Función auxiliar para escapar HTML (Defensa contra XSS persistente)
const sanitize = (str: string | undefined): string => {
    if (!str) return '';
    return str
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
};

export const POST: APIRoute = async ({ request }) => {
  try {
    const data = await request.formData();

    // --- 0. PROTECCIÓN BÁSICA CONTRA BOTS (HONEYPOT) ---
    if (data.get("_hp_email")) {
        return new Response(JSON.stringify({ success: false, error: "Bot detected" }), { status: 400 });
    }

    // --- 0.1 CLOUDFLARE TURNSTILE (ANTI-SPAM) ---
    const turnstileToken = data.get("cf-turnstile-response")?.toString();
    const turnstileSecret = import.meta.env.TURNSTILE_SECRET_KEY;

    if (turnstileSecret) {
      if (!turnstileToken) {
        return new Response(JSON.stringify({ success: false, error: "Verificación de seguridad requerida. Recarga la página e intenta de nuevo." }), { status: 400 });
      }

      const turnstileRes = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          secret: turnstileSecret,
          response: turnstileToken,
        }),
      });

      const turnstileData = await turnstileRes.json() as { success: boolean };

      if (!turnstileData.success) {
        return new Response(JSON.stringify({ success: false, error: "Verificación de seguridad fallida. Intenta de nuevo." }), { status: 403 });
      }
    }

    // Estructuramos el objeto de reserva (Escapando TODOS los campos de texto)
    const reserva = {
      nombre: sanitize(data.get("nombre")?.toString()),
      email: sanitize(data.get("email")?.toString()), 
      telefono: sanitize(data.get("telefono")?.toString()),
      fecha: sanitize(data.get("fecha")?.toString()),
      hora: sanitize(data.get("hora")?.toString()),
      personas: Number(data.get("personas")), 
      comentarios: sanitize(data.get("comentarios")?.toString() || ''),
      estado: "pendiente"
    };

    // --- 1. VALIDACIONES DE CAMPOS BÁSICOS ---
    if (!reserva.nombre || !reserva.email || !reserva.telefono || !reserva.fecha || !reserva.hora) {
      return new Response(JSON.stringify({ success: false, error: "Datos incompletos" }), { status: 400 });
    }

    // Validación extra de Formato de Email (Después de sanitizar)
    // Nota: El email sanitizado es seguro para ser guardado y mostrado.
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!reserva.email || !emailRegex.test(data.get("email")?.toString() || "")) {
        return new Response(JSON.stringify({ success: false, error: "Email no válido" }), { status: 400 });
    }

    // --- 2. VALIDACIÓN DE REGLAS DE NEGOCIO ---
    if (reserva.personas > 10) {
      return new Response(JSON.stringify({ success: false, error: "Máximo 10 personas" }), { status: 400 });
    }

    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    const fechaReserva = new Date(reserva.fecha);
    if (isNaN(fechaReserva.getTime()) || fechaReserva < hoy) {
      return new Response(JSON.stringify({ success: false, error: "Fecha inválida" }), { status: 400 });
    }

    const horariosPermitidos = ["18:00", "18:30", "19:00", "19:30", "20:00", "20:30", "21:00", "21:30", "22:00"];
    if (!horariosPermitidos.includes(reserva.hora)) {
      return new Response(JSON.stringify({ success: false, error: "Horario fuera de rango" }), { status: 400 });
    }

    // --- 3. REVISIÓN DE DISPONIBILIDAD ---
    const { data: reservasExistentes, error: checkError } = await supabase
      .from("reservas")
      .select("id")
      .eq("fecha", reserva.fecha)
      .eq("hora", reserva.hora);

    if (checkError) {
      return new Response(JSON.stringify({ success: false, error: "Error de servidor" }), { status: 500 });
    }

    const LIMITE_MESAS = 5;
    if (reservasExistentes && reservasExistentes.length >= LIMITE_MESAS) {
        return new Response(JSON.stringify({ 
            success: false, 
            error: `Lo sentimos, ya no quedan mesas disponibles.` 
        }), { status: 400 });
    }

    // --- 4. GUARDAR EN BASE DE DATOS ---
    const { error: dbError } = await supabase
      .from("reservas")
      .insert([reserva]);

    if (dbError) {
      console.error('--- ERROR AL INSERTAR RESERVA ---', dbError);
      return new Response(JSON.stringify({ success: false, error: "Error interno al procesar la reserva" }), { status: 500 });
    }

    return new Response(JSON.stringify({ success: true }), { status: 200 });

  } catch (err: any) {
    return new Response(JSON.stringify({ success: false, error: 'Error inesperado' }), { status: 500 });
  }
};
