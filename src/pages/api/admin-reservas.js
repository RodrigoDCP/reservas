import { supabaseAdmin } from "../../lib/supabaseAdmin"

export async function GET({ request, cookies }) {
    // 1. Validar el token administrativo mediante Cookies para mayor seguridad
    const tokenSecreto = import.meta.env.ADMIN_API_TOKEN;
    const sessionCookie = cookies.get("admin_session")?.value;

    if (sessionCookie !== tokenSecreto) {
        return new Response(JSON.stringify({ error: "No autorizado" }), { 
            status: 401,
            headers: { "Content-Type": "application/json" }
        });
    }

    // Protección básica Anti-CSRF
    const origin = request.headers.get('origin') || request.headers.get('referer');
    const host = request.headers.get('host');
    if (origin && !origin.includes(host) && !origin.includes('localhost')) {
        return new Response(JSON.stringify({ error: "Bloqueado por CSRF" }), { status: 403 });
    }

    const { data, error } = await supabaseAdmin
        .from("reservas")
        .select("*")
        .order("fecha", { ascending: true })

    if (error) {
        console.error("Error admin-reservas:", error);
        return new Response(JSON.stringify({ error: "Error de servidor al obtener reservas" }), { status: 500 })
    }

    return new Response(JSON.stringify(data), {
        headers: { "Content-Type": "application/json" }
    })
}