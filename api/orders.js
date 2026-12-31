const { neon } = require("@neondatabase/serverless");

function send(res, status, body) {
  return res.status(status).json(body);
}

function isAdmin(req) {
  const secret = process.env.TM_UPLOAD_SECRET;
  return !!secret && String(req.headers["x-tm-admin-key"] || "") === secret;
}

module.exports = async function handler(req, res) {
  try {
    if (!process.env.DATABASE_URL) {
      return send(res, 500, { error: "DATABASE_URL ainda não foi configurada na Vercel." });
    }
    const sql = neon(process.env.DATABASE_URL);

    if (req.method === "POST") {
      const admin = isAdmin(req);
      if (req.body && req.body.status && !admin) {
        return send(res, 403, { error: "Não é permitido escolher o status do pedido." });
      }
      const { codigo, nome, telefone, email = "", servico, detalhes = "", pagamento = "A combinar", valor = 0, status } = req.body || {};
      if (![codigo, nome, telefone, servico].every(v => typeof v === "string" && v.trim())) {
        return send(res, 400, { error: "Preencha nome, WhatsApp e serviço." });
      }
      if (String(codigo).length > 40 || String(nome).length > 100 || String(telefone).length > 40 || String(email).length > 150 || String(servico).length > 120 || String(detalhes).length > 5000) {
        return send(res, 400, { error: "Um dos campos ultrapassou o limite permitido." });
      }
      const cliente = await sql`INSERT INTO public.clientes (nome, telefone, email) VALUES (${nome.trim()}, ${telefone.trim()}, ${String(email).trim()}) RETURNING id`;
      const estado = admin && status ? String(status) : "Aguardando confirmação";
      const allowed = ["Aguardando confirmação", "Aguardando pagamento", "Em andamento", "Entregue", "Cancelado"];
      if (!allowed.includes(estado)) return send(res, 400, { error: "Status inválido." });
      await sql`INSERT INTO public.pedidos (codigo, cliente_id, nome, telefone, email, servico, detalhes, pagamento, valor, status) VALUES (${codigo.trim()}, ${cliente[0].id}, ${nome.trim()}, ${telefone.trim()}, ${String(email).trim()}, ${servico.trim()}, ${String(detalhes)}, ${String(pagamento)}, ${Math.max(0, Number(valor) || 0)}, ${estado})`;
      return send(res, 201, { ok: true, codigo });
    }

    if (req.method === "GET" && req.query.codigo) {
      const codigo = String(req.query.codigo).trim().toUpperCase();
      if (!codigo || codigo.length > 40) return send(res, 400, { error: "Código inválido." });
      const rows = await sql`SELECT codigo, servico, valor, status FROM public.pedidos WHERE codigo = ${codigo} LIMIT 1`;
      if (!rows.length) return send(res, 404, { error: "Pedido não encontrado." });
      return send(res, 200, { order: rows[0] });
    }

    if (req.method === "GET") {
      if (!isAdmin(req)) return send(res, 401, { error: "Chave de administrador inválida." });
      const rows = await sql`SELECT id, codigo, nome, telefone, email, servico, detalhes, pagamento, valor, status, criado_em FROM public.pedidos ORDER BY criado_em DESC LIMIT 500`;
      return send(res, 200, { orders: rows });
    }

    if (req.method === "PATCH") {
      if (!isAdmin(req)) return send(res, 401, { error: "Chave de administrador inválida." });
      const { id, status } = req.body || {};
      const allowed = ["Aguardando confirmação", "Aguardando pagamento", "Em andamento", "Entregue", "Cancelado"];
      if (!id || !allowed.includes(status)) return send(res, 400, { error: "Pedido ou status inválido." });
      const rows = await sql`UPDATE public.pedidos SET status = ${status} WHERE id = ${id} RETURNING id`;
      if (!rows.length) return send(res, 404, { error: "Pedido não encontrado." });
      return send(res, 200, { ok: true });
    }

    return send(res, 405, { error: "Método não permitido." });
  } catch (error) {
    console.error("TM DESIGN Neon API:", error);
    return send(res, 500, { error: error.message || "Erro interno ao acessar o banco." });
  }
};
