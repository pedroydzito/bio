(function () {
  "use strict";
  var ENDPOINT = "https://sqwcsncrlzznxwksrche.supabase.co/rest/v1/aplicacoes_identidade";
  var ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNxd2NzbmNybHp6bnh3a3NyY2hlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTExNjI3MzEsImV4cCI6MjEwNjczODczMX0.WTdO308gbwEYOVhLdMQX7UtmnUwT6Jwf3NRdm8l6UjM";

  var d = document;
  var $ = function (id) { return d.getElementById(id); };
  var form = $("form");
  var steps = [].slice.call(d.querySelectorAll(".step"));
  var fill = $("fill");
  var pct = $("pct");
  var track = $("track");
  var back = $("back");
  var status = $("status");
  var aviso = $("aviso");
  var finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var index = {};
  var cur = -1;
  var done = false;
  var sending = false;
  var autoTimer = 0;
  var lastPct = -1;
  var intent = 0;
  var FINAL = 0;
  var OK = 0;

  var ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  var CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

  /* ---------- montagem ---------- */
  var n = 0;
  steps.forEach(function (s, i) {
    index[s.getAttribute("data-step")] = i;
    if (s.hasAttribute("data-q")) {
      n++;
      s.querySelector(".qn").innerHTML = n + " " + ARROW;
      var isFinal = s.getAttribute("data-step") === "final";
      var act = d.createElement("div");
      act.className = "act";
      act.innerHTML = isFinal
        ? '<button class="btn big" type="submit" id="enviar">Enviar aplicação ' + ARROW + "</button>"
        : '<button class="btn" type="button" data-next>OK ' + CHECK + '</button><span class="hint dk">ou aperta <b>Enter ↵</b></span>';
      s.appendChild(act);
    }
    var kids = s.children;
    for (var k = 0; k < kids.length; k++) kids[k].style.setProperty("--i", k);
  });
  FINAL = index.final;
  OK = index.ok;
  var LAST_PROGRESS = FINAL + 1;

  [].forEach.call(d.querySelectorAll(".choices"), function (fs) {
    [].forEach.call(fs.querySelectorAll(".choice"), function (c, i) {
      var key = d.createElement("span");
      key.className = "key";
      key.setAttribute("aria-hidden", "true");
      key.innerHTML = String.fromCharCode(65 + i) + CHECK.replace('stroke="currentColor"', "");
      c.insertBefore(key, c.querySelector("span"));
    });
  });

  /* ---------- navegação ---------- */
  function setProgress(i) {
    var p = i >= OK ? 100 : Math.round((i / LAST_PROGRESS) * 100);
    fill.style.transform = "scaleX(" + p / 100 + ")";
    track.setAttribute("aria-valuenow", p);
    if (p !== lastPct) {
      pct.textContent = p + "%";
      if (lastPct >= 0 && !reduce) {
        pct.classList.remove("pop");
        void pct.offsetWidth;
        pct.classList.add("pop");
      }
      lastPct = p;
    }
  }

  function focusStep(s) {
    var field = s.querySelector(".in:not([hidden])");
    if (field && !s.querySelector(".choices")) {
      field.focus({ preventScroll: true });
    } else {
      s.focus({ preventScroll: true });
    }
  }

  function show(i, quiet) {
    if (i === cur || i < 0 || i >= steps.length) return;
    clearTimeout(autoTimer);
    form.classList.toggle("voltar", i < cur);
    if (cur >= 0) steps[cur].hidden = true;
    var s = steps[i];
    s.hidden = false;
    cur = i;
    setProgress(i);
    back.disabled = i === 0 || done;
    window.scrollTo(0, 0);
    if (!quiet) focusStep(s);
  }

  function go(i, replace, quiet) {
    show(i, quiet);
    try {
      if (replace) history.replaceState({ s: i }, "");
      else history.pushState({ s: i }, "");
    } catch (e) {}
  }

  window.addEventListener("popstate", function (e) {
    if (done) {
      try { history.pushState({ s: OK }, ""); } catch (err) {}
      return;
    }
    var i = e.state && typeof e.state.s === "number" ? e.state.s : 0;
    show(Math.min(i, FINAL));
  });

  back.addEventListener("click", function () {
    if (cur > 0 && !done) history.back();
  });

  function next() {
    if (done) return;
    var s = steps[cur];
    var name = s.getAttribute("data-step");
    clearErrors(s);
    var err = V[name] ? V[name]() : null;
    if (err) {
      showError(err[0], err[1]);
      return;
    }
    if (cur === FINAL) {
      submit();
      return;
    }
    go(cur + 1);
  }

  form.addEventListener("click", function (e) {
    if (e.target.closest("[data-next]")) {
      e.preventDefault();
      next();
    }
  });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (cur === FINAL) next();
  });

  /* ---------- erros ---------- */
  function clearErrors(scope) {
    [].forEach.call(scope.querySelectorAll(".err"), function (el) { el.remove(); });
    [].forEach.call(scope.querySelectorAll("[aria-invalid]"), function (el) { el.removeAttribute("aria-invalid"); });
    if (aviso) aviso.hidden = true;
  }

  function shake(el) {
    if (reduce) return;
    el.classList.remove("shake");
    void el.offsetWidth;
    el.classList.add("shake");
  }

  function showError(anchorId, message) {
    var anchor = $(anchorId);
    var s = anchor.closest(".step");
    var note = d.createElement("p");
    note.className = "err";
    note.setAttribute("role", "alert");
    note.textContent = message;
    var host;
    if (anchor.matches("input.in, textarea")) {
      anchor.setAttribute("aria-invalid", "true");
      host = anchor.closest(".field");
      anchor.focus({ preventScroll: true });
    } else {
      host = anchor.closest(".check") || anchor;
    }
    host.insertAdjacentElement("afterend", note);
    shake(host);
    status.textContent = message;
    if (s && s.getBoundingClientRect().bottom > window.innerHeight) {
      note.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
    }
  }

  form.addEventListener("input", function (e) {
    var t = e.target;
    if (t.getAttribute("aria-invalid")) {
      t.removeAttribute("aria-invalid");
      var f = t.closest(".field");
      var nx = f && f.nextElementSibling;
      if (nx && nx.classList.contains("err")) nx.remove();
    }
    if (t.id === "nome") syncNome();
  });

  /* ---------- personalização ---------- */
  var nomeSlots = d.querySelectorAll("[data-nome]");
  function syncNome() {
    var first = $("nome").value.trim().split(/\s+/)[0] || "";
    first = first.slice(0, 30);
    for (var i = 0; i < nomeSlots.length; i++) nomeSlots[i].textContent = first ? ", " + first : "";
  }

  /* ---------- opções ---------- */
  var blocoIg = $("bloco-ig");
  var blocoWa = $("bloco-wa");
  var blocoOutro = $("bloco-outro");

  function checked(name) {
    var el = form.querySelector('input[name="' + name + '"]:checked');
    return el ? el.value : "";
  }

  function syncContato() {
    var modo = checked("contato_preferido");
    blocoIg.hidden = !(modo === "Instagram" || modo === "Os dois");
    blocoWa.hidden = !(modo === "WhatsApp" || modo === "Os dois");
  }

  function syncChegou() {
    blocoOutro.hidden = checked("chegou") !== "Outro";
  }

  function markSelected(input) {
    var fs = input.closest(".choices");
    [].forEach.call(fs.querySelectorAll(".choice"), function (c) {
      c.classList.toggle("sel", c.querySelector("input").checked);
    });
    var err = fs.nextElementSibling;
    if (err && err.classList.contains("err")) err.remove();
    if (input.name === "contato_preferido") syncContato();
    if (input.name === "chegou") syncChegou();
  }

  form.addEventListener("change", function (e) {
    var t = e.target;
    if (t.type === "radio") markSelected(t);
    if (t.id === "ciente") {
      $("check-ciente").classList.toggle("on", t.checked);
      var nx = $("check-ciente").nextElementSibling;
      if (t.checked && nx && nx.classList.contains("err")) nx.remove();
    }
  });

  /* clique (mouse, toque, espaço ou atalho de letra) seleciona e avança; setas só selecionam */
  form.addEventListener("click", function (e) {
    var t = e.target;
    if (t.type !== "radio") return;
    markSelected(t);
    var label = t.closest(".choice");
    if (!reduce) {
      label.classList.remove("pick");
      void label.offsetWidth;
      label.classList.add("pick");
    }
    clearTimeout(autoTimer);
    if (Date.now() - intent > 1200) return;
    var extra = null;
    if (t.name === "contato_preferido") extra = blocoIg.hidden ? $("whatsapp") : $("ig_contato");
    if (t.name === "chegou" && t.value === "Outro") extra = $("chegou_outro");
    if (extra) {
      setTimeout(function () { extra.focus({ preventScroll: true }); }, 30);
      return;
    }
    autoTimer = setTimeout(next, reduce ? 120 : 480);
  });

  /* ---------- teclado ---------- */
  d.addEventListener("keydown", function (e) {
    if (done || e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
    var t = e.target;
    var s = steps[cur];
    var typing = t.matches && t.matches("input.in, textarea");

    if (e.key === "Enter") {
      if (t.matches && t.matches("button, a")) return;
      if (t.tagName === "TEXTAREA" && (e.shiftKey || !finePointer)) return;
      e.preventDefault();
      if (typing) {
        var fields = [].filter.call(s.querySelectorAll(".in"), function (f) {
          return !f.closest("[hidden]");
        });
        var at = fields.indexOf(t);
        if (at > -1 && at < fields.length - 1) {
          fields[at + 1].focus();
          return;
        }
      }
      next();
      return;
    }

    if (e.key === " ") intent = Date.now();
    if (!typing && /^[a-eA-E]$/.test(e.key)) {
      intent = Date.now();
      var choices = s.querySelectorAll(".choice");
      var c = choices[e.key.toUpperCase().charCodeAt(0) - 65];
      if (c) {
        e.preventDefault();
        c.querySelector("input").click();
      }
    }
  });

  /* ---------- ripple ---------- */
  d.addEventListener("pointerdown", function (e) {
    intent = Date.now();
    if (reduce) return;
    var el = e.target.closest(".btn, .choice, .tab, .back, .work, .check");
    if (!el) return;
    var r = el.getBoundingClientRect();
    el.style.setProperty("--x", e.clientX - r.left + "px");
    el.style.setProperty("--y", e.clientY - r.top + "px");
    el.classList.remove("rip");
    void el.offsetWidth;
    el.classList.add("rip");
  }, { passive: true });

  /* ---------- abas dos pacotes ---------- */
  var rail = $("pk-rail");
  var tabs = d.querySelectorAll(".tab");
  var cards = rail.querySelectorAll(".pk");
  function setTab(i) {
    for (var k = 0; k < tabs.length; k++) {
      tabs[k].classList.toggle("on", k === i);
      tabs[k].setAttribute("aria-selected", k === i ? "true" : "false");
    }
  }
  [].forEach.call(tabs, function (tab, i) {
    tab.addEventListener("click", function () {
      setTab(i);
      var c = cards[i];
      rail.scrollTo({ left: c.offsetLeft - (rail.clientWidth - c.offsetWidth) / 2, behavior: reduce ? "auto" : "smooth" });
    });
  });
  var railTick = false;
  rail.addEventListener("scroll", function () {
    if (railTick) return;
    railTick = true;
    requestAnimationFrame(function () {
      railTick = false;
      var mid = rail.scrollLeft + rail.clientWidth / 2;
      var best = 0;
      var dist = Infinity;
      for (var k = 0; k < cards.length; k++) {
        var c = cards[k];
        var dd = Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid);
        if (dd < dist) { dist = dd; best = k; }
      }
      setTab(best);
    });
  }, { passive: true });

  /* ---------- validação ---------- */
  function val(id) { return $(id).value.trim(); }

  function isSemInstagram(value) {
    var s = value.trim().toLowerCase();
    return s === "ainda não tem" || s === "ainda nao tem" || s === "não tem" || s === "nao tem" || s === "sem instagram";
  }

  function validHandle(raw) {
    var v = raw.trim();
    v = v.replace(/^https?:\/\/(www\.)?instagram\.com\//i, "");
    v = v.split(/[/?#]/)[0];
    v = v.replace(/^@+/, "");
    if (!/^[A-Za-z0-9._]{1,30}$/.test(v)) return null;
    return "@" + v;
  }

  function phoneValue(raw) {
    var t = raw.trim();
    var digits = t.replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 15) return null;
    if (t.length <= 40) return t;
    return digits.length <= 40 ? digits : null;
  }

  var V = {
    nome: function () {
      var v = val("nome");
      if (v.length < 2 || v.length > 120) return ["nome", "Me diz como tu quer ser chamado."];
    },
    negocio: function () {
      var v = val("negocio");
      if (v.length < 2 || v.length > 200) return ["negocio", "Qual é o nome da marca?"];
    },
    vende: function () {
      var v = val("vende");
      if (v.length < 3 || v.length > 700) return ["vende", "Conta o que tu faz, ou o que a marca vende."];
    },
    presenca: function () {
      var ig = val("ig_marca");
      var site = val("site");
      if (!ig) return ["ig_marca", "Me passa o @ da marca, ou escreve que ainda não tem."];
      if (!isSemInstagram(ig) && !validHandle(ig)) return ["ig_marca", "Escreve só o @, ou diz que ainda não tem."];
      if (site.length > 200 || /\s/.test(site)) return ["site", "Confere o site. Sem espaço, e pode deixar em branco."];
    },
    momento: function () {
      if (!checked("momento")) return ["field-momento", "Escolhe o estágio da marca."];
    },
    porque: function () {
      var v = val("porque");
      if (v.length < 3 || v.length > 500) return ["porque", "Me conta por que agora."];
    },
    prazo: function () {
      if (!checked("prazo")) return ["field-prazo", "Escolhe o prazo que tu tem em mente."];
    },
    pacote: function () {
      if (!checked("pacote_interesse")) return ["field-pacote", "Escolhe o pacote, ou marca que ainda não sabe."];
    },
    pagamento: function () {
      if (!checked("pagamento_preferido")) return ["field-pagamento", "Escolhe a forma de pagamento."];
    },
    contato: function () {
      var c = checked("contato_preferido");
      if (!c) return ["field-contato", "Escolhe por onde eu te chamo."];
      syncContato();
      if (!blocoIg.hidden && !validHandle(val("ig_contato"))) return ["ig_contato", "Me passa teu @."];
      if (!blocoWa.hidden && !phoneValue(val("whatsapp"))) return ["whatsapp", "Me passa teu WhatsApp com DDD."];
    },
    chegou: function () {
      var c = checked("chegou");
      if (!c) return ["field-chegou", "Me diz como tu chegou aqui."];
      var o = val("chegou_outro");
      if (c === "Outro" && (o.length < 2 || o.length > 80)) return ["chegou_outro", "Conta por onde tu chegou."];
    },
    cidade: function () {
      var v = val("cidade");
      if (v.length < 2 || v.length > 80) return ["cidade", "Me diz a cidade e o estado."];
    },
    mais: function () {
      if (val("mais").length > 400) return ["mais", "Encurta um pouco esse último texto."];
    },
    final: function () {
      if (!$("ciente").checked) return ["check-ciente", "Marca que tu está ciente dos valores pra eu receber a aplicação."];
    }
  };

  /* ---------- envio ---------- */
  function clipOrNull(value, max) {
    var v = (value || "").trim();
    if (!v || v.length > max) return null;
    return v;
  }

  function tracking() {
    var q = new URLSearchParams(window.location.search);
    var utm = function (key) { return clipOrNull(q.get(key), 200); };
    var content = utm("utm_content");
    if (!content) {
      var parts = [];
      ["fbclid", "ad_id", "adset_id"].forEach(function (k) {
        var bit = (q.get(k) || "").trim();
        if (bit) parts.push(k + "=" + bit);
      });
      var joined = parts.join("&");
      if (joined && joined.length <= 200) content = joined;
    }
    return {
      utm_source: utm("utm_source"),
      utm_medium: utm("utm_medium"),
      utm_campaign: utm("utm_campaign"),
      utm_content: content
    };
  }

  function firstInvalid() {
    for (var i = 0; i <= FINAL; i++) {
      var name = steps[i].getAttribute("data-step");
      var err = V[name] && V[name]();
      if (err) return { step: i, err: err };
    }
    return null;
  }

  function buildPayload() {
    var chegou = checked("chegou");
    var mais = val("mais");
    var linhas = [
      val("vende"),
      "",
      "Por que agora: " + val("porque"),
      "Cidade: " + val("cidade"),
      "Chegou por: " + (chegou === "Outro" ? "Outro: " + val("chegou_outro") : chegou)
    ];
    if (mais) linhas.push("Mais: " + mais);
    var oQueVende = linhas.join("\n");
    if (oQueVende.length > 2000) return { err: ["vende", "Encurta um pouco as respostas pra eu conseguir receber."] };

    var igRaw = val("ig_marca");
    var igMarca = isSemInstagram(igRaw) ? "ainda não tem" : validHandle(igRaw);
    var site = val("site");
    var presenca = [igMarca, site].filter(Boolean).join("\n");
    if (presenca.length > 300) return { err: ["site", "Site e Instagram juntos passaram do limite. Encurta o site."] };

    syncContato();
    var payload = {
      nome: val("nome"),
      negocio: val("negocio"),
      o_que_vende: oQueVende,
      site_ou_instagram_do_negocio: presenca,
      momento: checked("momento"),
      prazo: checked("prazo"),
      pacote_interesse: checked("pacote_interesse"),
      pagamento_preferido: checked("pagamento_preferido"),
      contato_preferido: checked("contato_preferido"),
      ciente_valores: true
    };
    if (!blocoWa.hidden) payload.whatsapp = phoneValue(val("whatsapp"));
    if (!blocoIg.hidden) payload.instagram = validHandle(val("ig_contato"));
    var ua = (navigator.userAgent || "").slice(0, 500);
    if (ua) payload.user_agent = ua;
    var utm = tracking();
    for (var k in utm) if (utm[k]) payload[k] = utm[k];
    return { payload: payload };
  }

  function stepOf(id) {
    return steps.indexOf($(id).closest(".step"));
  }

  function submit() {
    if (sending) return;
    var bad = firstInvalid();
    if (bad) {
      go(bad.step);
      showError(bad.err[0], bad.err[1]);
      return;
    }
    var built = buildPayload();
    if (built.err) {
      go(stepOf(built.err[0]));
      showError(built.err[0], built.err[1]);
      return;
    }

    var button = $("enviar");
    sending = true;
    button.disabled = true;
    button.innerHTML = 'Enviando <span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>';
    status.textContent = "Enviando a aplicação.";

    fetch(ENDPOINT, {
      method: "POST",
      headers: {
        apikey: ANON,
        Authorization: "Bearer " + ANON,
        "Content-Type": "application/json",
        Prefer: "return=minimal"
      },
      body: JSON.stringify(built.payload)
    })
      .then(function (response) {
        if (response.status !== 201) {
          fail(false);
          return;
        }
        try {
          if (typeof window.fbq === "function") window.fbq("track", "Lead");
        } catch (err) {}
        success();
      })
      .catch(function () {
        fail(true);
      });

    function fail(offline) {
      sending = false;
      button.disabled = false;
      button.innerHTML = "Tentar de novo " + ARROW;
      aviso.hidden = false;
      aviso.textContent = offline
        ? "Sem conexão agora. Quando a internet voltar, tenta de novo."
        : "Não consegui enviar agora. Dá uma olhada na conexão e tenta de novo.";
      status.textContent = aviso.textContent;
      shake(button);
    }
  }

  function success() {
    done = true;
    go(OK, true);
    back.disabled = true;
    status.textContent = "Aplicação recebida.";
    if (!reduce) confetti();
  }

  function confetti() {
    var box = d.createElement("div");
    box.className = "confetti";
    box.setAttribute("aria-hidden", "true");
    var colors = ["var(--p-laranja)", "var(--p-limao)", "var(--p-lima)", "var(--lima)", "#fff"];
    var html = "";
    for (var i = 0; i < 36; i++) {
      var a = Math.random() * Math.PI * 2;
      var r = 140 + Math.random() * 260;
      html += '<i style="--c:' + colors[i % colors.length] +
        ";--x:" + Math.round(Math.cos(a) * r) + "px;--y:" + Math.round(Math.sin(a) * r + 120) +
        "px;--r:" + Math.round(Math.random() * 720 - 360) + "deg;--d:" + Math.round(Math.random() * 120) + 'ms"></i>';
    }
    box.innerHTML = html;
    d.body.appendChild(box);
    setTimeout(function () { box.remove(); }, 1800);
  }

  /* ---------- início ---------- */
  go(0, true, true);
  syncContato();
  syncChegou();
  syncNome();
  [].forEach.call(form.querySelectorAll("input:checked"), function (i) {
    if (i.type === "radio") markSelected(i);
  });
  if ($("ciente").checked) $("check-ciente").classList.add("on");

  /* depois que a página carregou: pixel da Meta e imagens dos trabalhos, sem atrasar o primeiro desenho */
  function idle(fn) {
    if ("requestIdleCallback" in window) requestIdleCallback(fn, { timeout: 1500 });
    else setTimeout(fn, 300);
  }
  function afterLoad() {
    idle(function () {
      if (window.__fbload) window.__fbload();
      [].forEach.call(d.querySelectorAll(".work img"), function (img) {
        img.loading = "eager";
      });
    });
  }
  if (d.readyState === "complete") afterLoad();
  else window.addEventListener("load", afterLoad);
})();
