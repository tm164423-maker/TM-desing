// Integração Supabase TM DESIGN
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = "https://kyyhccovszphrfpmqfve.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_vuGRgjtAkg2tiz8zNaVLcA_UM-gLV_B";
const ADMIN_EMAIL = "tmiptv85@gmail.com";
const BUCKET = "artes";
const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const $ = (id) => document.getElementById(id);
const say = (id, msg) => { const el = $(id); if (el) el.textContent = msg; };

async function checkAdmin() {
  const { data: { user } } = await db.auth.getUser();
  return !!user && (user.email || "").toLowerCase() === ADMIN_EMAIL;
}

async function loadImages() {
  const { data, error } = await db.from("artes").select("*").order("criado_em", { ascending: false });
  if (error) throw error;
  const gallery = $("artesCadastradas");
  const adminList = $("listaArtesAdmin");
  if (gallery) {
    gallery.querySelectorAll("[data-supabase-arte]").forEach(n => n.remove());
    (data || []).forEach(a => {
      const card = document.createElement("article");
      card.className = "product-card";
      card.dataset.supabaseArte = "1";
      const img = document.createElement("img");
      img.src = a.imagem; img.alt = a.nome; img.loading = "lazy";
      img.style = "width:100%;height:180px;object-fit:cover;border-radius:10px;margin-bottom:12px";
      const h = document.createElement("h3"); h.textContent = a.nome;
      const p = document.createElement("p"); p.textContent = a.descricao || "";
      const price = document.createElement("div");
      price.className = "product-price";
      price.textContent = "R$ " + Number(a.preco || 0).toLocaleString("pt-BR", {minimumFractionDigits:2, maximumFractionDigits:2});
      const btn = document.createElement("button");
      btn.type = "button"; btn.className = "action-btn"; btn.textContent = "Solicitar esta arte";
      btn.addEventListener("click", () => {
        const msg = "Olá, TM DESIGN! Quero solicitar esta arte: " + a.nome + " — R$ " + Number(a.preco || 0).toFixed(2).replace(".", ",");
        window.open("https://wa.me/5589999212656?text=" + encodeURIComponent(msg), "_blank", "noopener,noreferrer");
      });
      card.append(img, h, p, price, btn);
      gallery.append(card);
    });
  }
  if (adminList) {
    adminList.replaceChildren();
    if (!data?.length) { adminList.textContent = "Nenhuma arte cadastrada."; return; }
    const table = document.createElement("table"); table.className = "simple-table";
    table.innerHTML = "<thead><tr><th>Imagem</th><th>Nome</th><th>Preço</th><th>Ação</th></tr></thead><tbody></tbody>";
    const tbody = table.querySelector("tbody");
    data.forEach(a => {
      const tr = document.createElement("tr");
      const tdImg = document.createElement("td"), img = document.createElement("img");
      img.src = a.imagem; img.alt = a.nome; img.style = "width:70px;height:55px;object-fit:cover";
      tdImg.append(img);
      const tdName = document.createElement("td"); tdName.textContent = a.nome;
      const tdPrice = document.createElement("td"); tdPrice.textContent = "R$ " + Number(a.preco || 0).toFixed(2).replace(".", ",");
      const tdAction = document.createElement("td"), btn = document.createElement("button");
      btn.type = "button"; btn.className = "action-btn outline"; btn.textContent = "Excluir";
      btn.addEventListener("click", async () => {
        if (!confirm("Excluir esta arte?")) return;
        const { error: delError } = await db.from("artes").delete().eq("id", a.id);
        if (delError) return say("novaArteMsg", "Erro ao excluir: " + delError.message);
        const marker = "/storage/v1/object/public/" + BUCKET + "/";
        const path = a.imagem?.includes(marker) ? decodeURIComponent(a.imagem.split(marker)[1]) : null;
        if (path) {
          const { error: storageError } = await db.storage.from(BUCKET).remove([path]);
          if (storageError) console.warn("Registro excluído, mas o arquivo não foi removido:", storageError.message);
        }
        say("novaArteMsg", "Arte excluída.");
        await loadImages();
      });
      tdAction.append(btn); tr.append(tdImg, tdName, tdPrice, tdAction); tbody.append(tr);
    });
    adminList.append(table);
  }
}

async function loadOrders() {
  const target = $("listaAdmin");
  if (!target) return;
  const { data, error } = await db.from("pedidos").select("*").order("criado_em", { ascending: false });
  if (error) { target.textContent = "Não foi possível carregar pedidos: " + error.message; return; }
  if (!data?.length) { target.textContent = "Nenhum pedido recebido ainda."; return; }
  target.replaceChildren();
  const table = document.createElement("table"); table.className = "simple-table";
  table.innerHTML = "<thead><tr><th>Código</th><th>Cliente</th><th>Telefone</th><th>Serviço</th><th>Status</th></tr></thead><tbody></tbody>";
  const tbody = table.querySelector("tbody");
  data.forEach(p => {
    const tr = document.createElement("tr");
    [p.codigo, p.nome, p.telefone, p.servico].forEach(v => {
      const td = document.createElement("td"); td.textContent = v || ""; tr.append(td);
    });
    const td = document.createElement("td"), select = document.createElement("select");
    select.className = "form-control";
    ["Aguardando confirmação", "Recebido", "Em produção", "Concluído", "Aguardando pagamento"].forEach(s => {
      const o = document.createElement("option"); o.value = s; o.textContent = s; o.selected = s === p.status; select.append(o);
    });
    select.addEventListener("change", async () => {
      const { error: e } = await db.from("pedidos").update({ status: select.value }).eq("id", p.id);
      if (e) alert("Não foi possível atualizar: " + e.message);
    });
    td.append(select); tr.append(td); tbody.append(tr);
  });
  target.append(table);
}

document.addEventListener("DOMContentLoaded", async () => {
  const authForm = $("adminAuthForm");
  if (authForm) {
    const userInput = $("adminUser");
    if (userInput) { userInput.type = "email"; userInput.placeholder = ADMIN_EMAIL; userInput.value = ADMIN_EMAIL; }
    const confirmWrap = $("adminConfirmWrap");
    if (confirmWrap) confirmWrap.style.display = "none";
    const title = $("adminAuthTitle"); if (title) title.textContent = "Login do administrador";
    const intro = $("adminAuthIntro"); if (intro) intro.textContent = "Entre com o e-mail e a senha cadastrados no Supabase.";
    const submit = $("adminAuthSubmit"); if (submit) submit.textContent = "Entrar no painel";
    authForm.addEventListener("submit", async (ev) => {
      ev.preventDefault(); ev.stopImmediatePropagation();
      say("adminAuthMsg", "Verificando acesso...");
      const email = (userInput?.value || "").trim().toLowerCase();
      const password = $("adminPass")?.value || "";
      if (email !== ADMIN_EMAIL) return say("adminAuthMsg", "Use o e-mail administrador autorizado.");
      const { error } = await db.auth.signInWithPassword({ email, password });
      if (error) return say("adminAuthMsg", "Falha no login: " + error.message);
      if (!(await checkAdmin())) { await db.auth.signOut(); return say("adminAuthMsg", "Esta conta não está autorizada."); }
      if ($("adminAuth")) $("adminAuth").style.display = "none";
      if ($("adminArea")) $("adminArea").style.display = "block";
      await loadOrders(); await loadImages();
    }, true);
  }

  const uploadForm = $("novaArteForm");
  if (uploadForm) uploadForm.addEventListener("submit", async (ev) => {
    ev.preventDefault(); ev.stopImmediatePropagation();
    const msg = $("novaArteMsg");
    const submit = uploadForm.querySelector('button[type="submit"]');
    try {
      if (!(await checkAdmin())) throw new Error("Entre no painel administrativo primeiro.");
      const file = $("novaArteArquivo")?.files?.[0];
      const title = $("novaArteNome")?.value.trim();
      const description = $("novaArteDescricao")?.value.trim() || "";
      const price = Number($("novaArtePreco")?.value || 0);
      if (!file || !title) throw new Error("Informe o nome e escolha uma imagem.");
      if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) throw new Error("Use PNG, JPG ou WEBP.");
      if (file.size > 5 * 1024 * 1024) throw new Error("A imagem deve ter no máximo 5 MB.");
      if (!Number.isFinite(price) || price < 0) throw new Error("Informe um preço válido.");
      if (submit) { submit.disabled = true; submit.textContent = "Enviando imagem..."; }
      msg.textContent = "Enviando imagem para o Supabase...";
      const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      const path = Date.now() + "-" + crypto.randomUUID() + "." + ext;
      const { error: upError } = await db.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
      if (upError) throw upError;
      const { data: pub } = db.storage.from(BUCKET).getPublicUrl(path);
      const { error: rowError } = await db.from("artes").insert({
        nome: title, descricao: description, preco: price, imagem: pub.publicUrl
      });
      if (rowError) {
        await db.storage.from(BUCKET).remove([path]);
        throw rowError;
      }
      msg.textContent = "Imagem salva no Supabase e publicada no site!";
      uploadForm.reset();
      await loadImages();
    } catch (e) {
      msg.textContent = "Falha ao enviar imagem: " + (e.message || "Erro desconhecido");
    } finally {
      if (submit) { submit.disabled = false; submit.textContent = "＋ Salvar imagem no site"; }
    }
  }, true);

  const orderForm = $("orcamentoForm");
  if (orderForm) orderForm.addEventListener("submit", async (ev) => {
    ev.preventDefault(); ev.stopImmediatePropagation();
    const button = $("btnEnviarPedido");
    const status = $("emailStatus");
    if (button) { button.disabled = true; button.textContent = "Salvando pedido..."; }
    const whatsappWindow = window.open("about:blank", "_blank");
    try {
      const nome = $("nome")?.value.trim() || "";
      const telefone = $("telefonePedido")?.value.trim() || "";
      const servico = $("servico")?.value || "";
      const formato = $("formatoPedido")?.value || "";
      const quantidade = Number($("quantidadePedido")?.value || 1);
      const total = $("totalPedido")?.value || "";
      const codigo = "TM-" + Math.floor(100000 + Math.random() * 900000);
      const prazo = $("prazoPedido")?.value || "A combinar";
      const orcamento = $("orcamentoPedido")?.value || "Não informado";
      const uso = $("usoPedido")?.value || "Não informado";
      const textoArte = $("textoArte")?.value.trim() || "Não informado";
      const detalhes = $("detalhes")?.value.trim() || "";
      const referencia = $("referenciaPedido")?.value.trim() || "Não enviada";
      const { error } = await db.from("pedidos").insert({
        codigo, nome, telefone, servico, email: "", pagamento: "A combinar",
        detalhes: ["Formato: " + formato, "Quantidade: " + quantidade,
          "Total: " + total, "Prazo: " + prazo, "Orçamento: " + orcamento,
          "Uso: " + uso, "Texto: " + textoArte, detalhes,
          "Referência: " + referencia].join("\\n"),
        status: "Aguardando confirmação"
      });
      if (error) throw error;
      const mensagem = "NOVO PEDIDO - TM DESIGN\\nCódigo: " + codigo +
        "\\nCliente: " + nome + "\\nWhatsApp: " + telefone +
        "\\nServiço: " + servico + "\\nFormato: " + formato +
        "\\nQuantidade: " + quantidade + "\\nTotal: " + total +
        "\\nPrazo: " + prazo + "\\nDetalhes: " + detalhes;
      if (whatsappWindow) whatsappWindow.location.href =
        "https://wa.me/5589999212656?text=" + encodeURIComponent(mensagem);
      if (window.emailjs) {
        try {
          emailjs.init({ publicKey: "QQJjQQPL2pHfBaSCJ" });
          await emailjs.send("service_8405dv9", "template_1bt8j0u", {
            nome, telefone, servico, formato, quantidade, total,
            prazo, orcamento, uso, textoArte, detalhes, referencia, codigo,
            formaPagamento: "A combinar", parcelas: "Não se aplica"
          });
          if (status) status.textContent = "Pedido salvo no banco de dados e e-mail enviado. Código: " + codigo;
        } catch (mailError) {
          if (status) status.textContent = "Pedido salvo no banco de dados. O e-mail não foi confirmado; envie a mensagem pelo WhatsApp. Código: " + codigo;
        }
      } else if (status) status.textContent = "Pedido salvo no banco de dados. Código: " + codigo;
      alert("Pedido registrado! Código: " + codigo + ". Confira o WhatsApp para enviar a notificação.");
      orderForm.reset();
    } catch (e) {
      if (whatsappWindow) whatsappWindow.close();
      if (status) status.textContent = "Não foi possível salvar o pedido: " + e.message;
      alert("Falha ao salvar o pedido: " + e.message);
    } finally {
      if (button) { button.disabled = false; button.textContent = "✉️ Enviar pedido por e-mail"; }
    }
  }, true);

  const consult = $("consultaPedido");
  if (consult) consult.addEventListener("submit", (ev) => {
    ev.preventDefault(); ev.stopImmediatePropagation();
    say("resultadoPedido", "Para proteger os dados dos clientes, a consulta online ainda precisa de uma validação adicional. Fale com a TM DESIGN pelo WhatsApp e informe seu código.");
    window.open("https://wa.me/5589999212656?text=" + encodeURIComponent("Olá, TM DESIGN! Quero consultar meu pedido: " + ($("codigoPedido")?.value.trim() || "")), "_blank", "noopener,noreferrer");
  }, true);

  const openAdmin = $("abrirAdmin");
  if (openAdmin) openAdmin.addEventListener("click", async () => {
    const { data: { user } } = await db.auth.getUser();
    if (user && user.email?.toLowerCase() === ADMIN_EMAIL) {
      if ($("adminAuth")) $("adminAuth").style.display = "none";
      if ($("adminArea")) $("adminArea").style.display = "block";
      await loadOrders(); await loadImages();
    }
  });
  const logout = $("adminSair");
  if (logout) logout.addEventListener("click", async () => { await db.auth.signOut(); });
  await loadImages().catch(err => console.warn("Galeria Supabase:", err.message));
});
