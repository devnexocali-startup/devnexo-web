(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const cfg = window.DEVNEXO || {};
  const phone = (cfg.whatsapp || "").replace(/\D/g, ""), mail = (cfg.correo || "").trim(), key = (cfg.web3forms || "").trim();
  $("#anio").textContent = new Date().getFullYear();

  // Menú móvil
  const btn = $("#menu-btn"), nav = $("#menu");
  const setMenu = open => { btn.setAttribute("aria-expanded", open); nav.classList.toggle("abierto", open); };
  btn.addEventListener("click", () => setMenu(btn.getAttribute("aria-expanded") !== "true"));
  nav.addEventListener("click", e => e.target.closest("a") && setMenu(false));
  addEventListener("keydown", e => {
    if (e.key === "Escape" && nav.classList.contains("abierto")) { setMenu(false); btn.focus(); }
  });

  // Proceso: un cubo de 2x2x2 que se completa paso a paso
  const cube = (x, y, z) => {
    const s = 34, cx = 80 + (x - z) * s * .866, cy = 104 + (x + z) * s * .5 - y * s;
    const p = pts => pts.map(([a, b]) => `${(cx + a * s).toFixed(1)},${(cy + b * s).toFixed(1)}`).join(" ");
    return `<polygon points="${p([[0, -1], [.866, -.5], [0, 0], [-.866, -.5]])}" fill="#fff"/>
      <polygon points="${p([[-.866, -.5], [0, 0], [0, 1], [-.866, .5]])}" fill="#1f7f98"/>
      <polygon points="${p([[.866, -.5], [0, 0], [0, 1], [.866, .5]])}" fill="#1a1e40"/>`;
  };
  const order = [[0, 0, 0], [1, 0, 0], [0, 0, 1], [1, 0, 1], [0, 1, 0], [1, 1, 0], [0, 1, 1], [1, 1, 1]];
  $$("[data-piezas]").forEach(el => {
    el.innerHTML = `<svg viewBox="14 30 132 146" aria-hidden="true">${order.slice(0, +el.dataset.piezas).map(c => cube(...c)).join("")}</svg>`;
  });

  // Formulario
  const form = $("#form"), status = $("#estado"), waBtn = $("#por-whatsapp"), mailBtn = $("#por-correo");
  const progress = () => {
    const f = new FormData(form);
    const done = ["nombre", "email", "necesidad", "mensaje"].filter(k => (f.get(k) || "").trim()).length;
    window.cuboFormulario?.(done / 4);
  };
  form.addEventListener("input", e => {
    progress();
    if (e.target.getAttribute("aria-invalid") && e.target.value.trim()) e.target.removeAttribute("aria-invalid");
  });
  progress();

  $$("[data-necesidad]").forEach(a => a.addEventListener("click", () => {
    const r = $$('input[name="necesidad"]', form).find(i => i.value === a.dataset.necesidad);
    if (r) { r.checked = true; progress(); }
  }));

  waBtn.hidden = !phone;
  mailBtn.hidden = !mail && !key;
  if (key) mailBtn.textContent = "Enviar mensaje";
  if (!phone) mailBtn.classList.remove("linea");
  if (key) $(".nota").textContent = "Tu mensaje nos llega por correo a través de Web3Forms. Usamos tus datos solo para responderte.";
  else if (phone) $(".nota").textContent = "El mensaje sale desde tu propio WhatsApp o correo. Esta página no guarda tus datos.";
  const direct = $("#directo");
  const link = (href, text) => { const a = document.createElement("a"); a.href = href; a.textContent = text; direct.append(a); };
  if (phone) link(`https://wa.me/${phone}`, `WhatsApp +${phone}`);
  if (mail) link(`mailto:${mail}`, mail);

  const say = (text, error) => { status.className = error ? "error" : ""; status.textContent = text; };
  const required = {
    nombre: ["Escribe tu nombre para saber quién eres.", v => v],
    email: ["Escribe un correo válido para poder responderte.", v => /^\S+@\S+\.\S+$/.test(v)],
    mensaje: ["Cuéntanos qué necesitas.", v => v],
  };
  let sending = false;

  // Envío directo a la bandeja de DevNexo
  const sendDirect = async (f, subject) => {
    sending = true; mailBtn.setAttribute("aria-disabled", "true"); mailBtn.textContent = "Enviando…"; say("");
    try {
      const res = await fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          access_key: key, subject, from_name: "Página web DevNexo",
          name: f.get("nombre").trim(), email: f.get("email").trim(),
          empresa: f.get("empresa").trim() || "No indicada", necesita: f.get("necesidad") || "No indicado",
          message: f.get("mensaje").trim(), botcheck: f.has("botcheck"),
        }),
        signal: AbortSignal.timeout(20000),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || data.body?.message || res.status);
      form.reset(); progress();
      say("Recibimos tu mensaje. Te responderemos a tu correo.");
    } catch (err) {
      console.error("Formulario:", err);
      say("No pudimos enviar el mensaje. Tu texto sigue aquí: inténtalo de nuevo" + (mail ? ` o escríbenos a ${mail}.` : "."), true);
    } finally {
      sending = false; mailBtn.removeAttribute("aria-disabled"); mailBtn.textContent = "Enviar mensaje";
    }
  };

  form.addEventListener("submit", e => {
    e.preventDefault();
    if (sending) return;
    const bad = Object.keys(required).filter(id => {
      const wrong = !required[id][1]($("#" + id).value.trim());
      if (wrong) $("#" + id).setAttribute("aria-invalid", "true"); else $("#" + id).removeAttribute("aria-invalid");
      return wrong;
    });
    if (bad.length) { say(bad.map(id => required[id][0]).join(" "), true); $("#" + bad[0]).focus(); return; }

    const f = new FormData(form), empresa = f.get("empresa").trim(), nec = f.get("necesidad");
    const subject = "Proyecto" + (empresa ? " para " + empresa : " nuevo");
    const text = `Hola, DevNexo. Soy ${f.get("nombre").trim()}${empresa ? `, de ${empresa}` : ""}.\n${nec ? `Necesito: ${nec}.\n` : ""}\n${f.get("mensaje").trim()}\n\nMi correo: ${f.get("email").trim()}`;
    if (phone && e.submitter !== mailBtn) {
      window.open(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
      say("Abrimos WhatsApp con el mensaje listo. Solo falta enviarlo.");
    } else if (key) {
      sendDirect(f, subject);
    } else if (mail) {
      location.href = `mailto:${mail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
      say(`Abrimos tu correo con el mensaje listo. Si no se abrió, escríbenos a ${mail}.`);
    } else {
      say("Falta configurar un contacto en js/config.js para poder enviar.", true);
    }
  });
})();
