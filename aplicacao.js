(function () {
  "use strict";
  var ENDPOINT = "https://sqwcsncrlzznxwksrche.supabase.co/rest/v1/aplicacoes_identidade";
  var ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNxd2NzbmNybHp6bnh3a3NyY2hlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTExNjI3MzEsImV4cCI6MjEwNjczODczMX0.WTdO308gbwEYOVhLdMQX7UtmnUwT6Jwf3NRdm8l6UjM";
  var STORE = "aplicacao-respostas-v2";
  /* rascunho no localStorage: vale 30 min e renova a cada interação. Depois do envio, o obrigado fica 10 min. */
  var DRAFT = "aplicacao-rascunho-v4";
  var DRAFT_TTL = 30 * 60 * 1000;
  var THANKS = "aplicacao-obrigado-v1";
  var THANKS_TTL = 10 * 60 * 1000;
  var LOAD_MS = 3000;
  var TESTE = /[?&]teste=(1|seco)(&|$)/.test(location.search);
  /* ?teste=seco: não grava nada no banco (nem visita nem etapas); o envio finge 201 e tudo fica em window.__dbLog */
  var SECO = /[?&]teste=seco(&|$)/.test(location.search);
  if (SECO) window.__dbLog = [];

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
  var leadSent = false;
  var autoTimer = 0;
  var lastPct = -1;
  var intent = 0;
  var lastNav = 0;
  var pacoteVisto = false;
  var loadTimers = [];
  var lastTouch = 0;

  var ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  var CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

  /* prazo muda sozinho com o calendário de São Paulo. Do dia 1 ao 21 entra "ainda neste mês"; do 22 em diante, só o próximo. */
  var MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  function dataSaoPaulo(agora) {
    var base = agora || new Date();
    try {
      var fmt = new Intl.DateTimeFormat("en-US", {
        timeZone: "America/Sao_Paulo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
      });
      var tz = fmt.resolvedOptions && fmt.resolvedOptions().timeZone;
      if (tz !== "America/Sao_Paulo") throw new Error("fuso");
      var parts = fmt.formatToParts(base);
      var dia = 0;
      var mes = 0;
      for (var i = 0; i < parts.length; i++) {
        if (parts[i].type === "day") dia = parseInt(parts[i].value, 10);
        if (parts[i].type === "month") mes = parseInt(parts[i].value, 10);
      }
      if (dia >= 1 && dia <= 31 && mes >= 1 && mes <= 12) return { dia: dia, mes: mes };
    } catch (e) {}
    return { dia: base.getDate(), mes: base.getMonth() + 1 };
  }
  function opcoesPrazo(info) {
    var atual = MESES[info.mes - 1];
    var prox = MESES[info.mes % 12];
    var resto = [
      { t: "Tenho uns 30 a 60 dias", v: "Tenho uns 30 a 60 dias" },
      { t: "Sem prazo ainda, quero entender o processo", v: "Ainda não tenho prazo, quero entender o processo" }
    ];
    if (info.dia >= 1 && info.dia <= 21) {
      return [
        { t: "Ainda em " + atual, v: "Preciso ainda em " + atual },
        { t: "Quero começar em " + prox, v: "Quero começar em " + prox },
        resto[0], resto[1]
      ];
    }
    return [
      { t: "Quero começar agora em " + prox, v: "Quero começar agora em " + prox },
      resto[0], resto[1]
    ];
  }
  function montarPrazo() {
    var fs = $("field-prazo");
    if (!fs) return;
    var ops = opcoesPrazo(dataSaoPaulo());
    while (fs.firstChild) fs.removeChild(fs.firstChild);
    for (var n = 0; n < ops.length; n++) {
      var lab = d.createElement("label");
      lab.className = "choice";
      var inp = d.createElement("input");
      inp.type = "radio";
      inp.name = "prazo";
      inp.value = ops[n].v;
      var sp = d.createElement("span");
      sp.textContent = ops[n].t;
      lab.appendChild(inp);
      lab.appendChild(sp);
      fs.appendChild(lab);
    }
  }

  /* ---------- montagem ---------- */
  var questions = [];
  steps.forEach(function (s, i) {
    index[s.getAttribute("data-step")] = i;
    if (s.hasAttribute("data-q")) {
      questions.push(i);
      s.querySelector(".qn").textContent = questions.length;
      var act = d.createElement("div");
      act.className = "act";
      act.innerHTML = '<button class="btn" type="button" data-next><span class="lbl-next">Continuar</span> ' + ARROW +
        '</button><span class="hint dk">ou aperta <b>Enter ↵</b></span>';
      s.appendChild(act);
    }
    var kids = s.children;
    for (var k = 0; k < kids.length; k++) kids[k].style.setProperty("--i", k);
  });
  var INSTAGRAM = index.instagram;
  var CARREGANDO = index.carregando;
  var PACOTES = index.pacotes;

  montarPrazo();
  [].forEach.call(d.querySelectorAll(".choices"), function (fs) {
    [].forEach.call(fs.querySelectorAll(".choice"), function (c, i) {
      var key = d.createElement("span");
      key.className = "key";
      key.setAttribute("aria-hidden", "true");
      key.innerHTML = String.fromCharCode(65 + i) + CHECK.replace('stroke="currentColor"', "");
      c.insertBefore(key, c.querySelector("span"));
    });
  });

  /* ---------- respostas ---------- */
  function val(id) { return $(id).value.trim(); }
  function checked(name) {
    var el = form.querySelector('input[name="' + name + '"]:checked');
    return el ? el.value : "";
  }
  function checkedAll(name) {
    return [].map.call(form.querySelectorAll('input[name="' + name + '"]:checked'), function (el) { return el.value; });
  }

  /* as três primeiras são as faixas atuais. As outras ficam pra rascunho antigo ainda salvo. */
  var ALTO_INVEST = [
    "R$ 2.200 a 4.500", "R$ 4.500 a 8.000", "acima de R$ 8.000",
    "R$ 2.200 a 4.000", "R$ 4.000 a 8.000",
    "R$ 2.200 a 3.500", "R$ 3.500 a 5.000", "acima de R$ 5.000"
  ];
  var ALTO_FAT = ["R$ 15 a 30 mil", "R$ 30 a 60 mil", "acima de R$ 60 mil"];
  function rota() {
    var nec = checkedAll("necessidades");
    var ident = nec.indexOf("identidade visual") > -1;
    var alto = ALTO_INVEST.indexOf(checked("investimento_faixa")) > -1 || ALTO_FAT.indexOf(checked("faturamento_faixa")) > -1;
    if (ident && alto) return "identidade";
    if (ident || nec.indexOf("site") > -1 || nec.indexOf("apresentação comercial") > -1) return "servico";
    return "outro";
  }

  /* ---------- rascunho (localStorage) ---------- */
  /* v2 guardava só o índice, na ordem em que o contato vinha logo depois do nome */
  var ORDEM_V2 = ["intro", "nome", "whatsapp", "instagram", "negocio", "cidade", "momento", "necessidades", "faturamento", "investimento", "prazo", "chegou", "pacotes"];
  function lsGet(key, ttl) {
    try {
      var data = JSON.parse(localStorage.getItem(key) || "null");
      if (!data || typeof data.t !== "number") return null;
      if (Date.now() - data.t > ttl || data.t > Date.now() + 60000) {
        localStorage.removeItem(key);
        return null;
      }
      return data;
    } catch (e) {
      return null;
    }
  }
  function lsDel(key) { try { localStorage.removeItem(key); } catch (e) {} }
  function save() {
    if (done) return;
    lastTouch = Date.now();
    try {
      var data = { v: 4, t: lastTouch, sid: sessao, step: cur >= 0 ? steps[cur].getAttribute("data-step") : "intro", f: {}, c: {} };
      [].forEach.call(form.querySelectorAll(".in"), function (el) { data.f[el.id] = el.value; });
      [].forEach.call(form.querySelectorAll("input[type=radio]:checked, input[type=checkbox]:checked"), function (el) {
        (data.c[el.name] = data.c[el.name] || []).push(el.value);
      });
      if (cur <= 0 && !Object.keys(data.c).length && !val("negocio")) {
        lsDel(DRAFT);
        return;
      }
      localStorage.setItem(DRAFT, JSON.stringify(data));
    } catch (e) {}
  }
  /* qualquer toque ou tecla renova os 30 minutos */
  function touch() {
    if (done || Date.now() - lastTouch < 5000) return;
    save();
  }
  function restore() {
    try {
      var data = lsGet(DRAFT, DRAFT_TTL);
      if (!data) {
        /* aba aberta antes da troca pro localStorage */
        data = JSON.parse(sessionStorage.getItem(STORE) || "null");
        sessionStorage.removeItem(STORE);
      }
      if (!data) return 0;
      Object.keys(data.f || {}).forEach(function (id) { if ($(id)) $(id).value = data.f[id]; });
      Object.keys(data.c || {}).forEach(function (name) {
        [].forEach.call(form.querySelectorAll('input[name="' + name + '"]'), function (el) {
          el.checked = data.c[name].indexOf(el.value) > -1;
        });
      });
      var step = data.v >= 3 ? data.step : ORDEM_V2[typeof data.s === "number" ? data.s : 0];
      if (step === "carregando") step = "pacotes";
      var s = step && typeof index[step] === "number" ? index[step] : 0;
      ligaInvestAntigo(data);
      return s > 0 && s <= PACOTES ? s : 0;
    } catch (e) {
      return 0;
    }
  }
  /* faixa alta que saiu da lista: a resposta continua valendo na rota, sem opção fantasma na tela */
  function ligaInvestAntigo(data) {
    var lista = (data.c && data.c.investimento_faixa) || [];
    var saved = lista.length ? lista[0] : "";
    if (!saved || checked("investimento_faixa")) return;
    var visivel = false;
    [].forEach.call(form.querySelectorAll('input[name="investimento_faixa"]'), function (el) {
      if (el.value === saved) visivel = true;
    });
    if (visivel || !VALOR.hasOwnProperty(saved)) return;
    var ghost = d.createElement("input");
    ghost.type = "radio";
    ghost.name = "investimento_faixa";
    ghost.value = saved;
    ghost.checked = true;
    ghost.hidden = true;
    ghost.tabIndex = -1;
    ghost.setAttribute("aria-hidden", "true");
    var sec = d.querySelector('.step[data-step="investimento"]');
    if (sec) sec.appendChild(ghost);
  }


  /* ---------- perguntas que usam as respostas anteriores ---------- */
  function firstName() { return (val("nome").split(/\s+/)[0] || "").slice(0, 30); }
  function negName() { var v = val("negocio"); return v.length > 40 ? "" : v; }
  var ART = { "identidade visual": ["na", "da"], "site": ["no", "do"], "apresentação comercial": ["na", "da"] };
  function needsList(prep) {
    var items = checkedAll("necessidades").filter(function (x) { return ART[x]; }).map(function (x) {
      return (prep ? ART[x][1] : ART[x][0]) + " " + x;
    });
    if (!items.length) return "";
    return items.length === 1 ? items[0] : items.slice(0, -1).join(", ") + " e " + items[items.length - 1];
  }
  var TITLES = {
    cidade: function (n, g) { return g ? "Em que cidade fica " + g + "?" : "De onde tu é?"; },
    momento: function (n, g) { return g ? "Em que momento " + g + " está hoje?" : "Em que momento a marca está?"; },
    necessidades: function (n, g) { return g ? "Do que " + g + " precisa agora?" : "Do que tu precisa agora?"; },
    faturamento: function (n, g) { return g ? "Quanto " + g + " fatura por mês, mais ou menos?" : "Quanto o negócio fatura por mês, mais ou menos?"; },
    investimento: function () { var l = needsList(false); return l ? "Quanto tu pretende investir " + l + "?" : "Quanto tu pretende investir nesse projeto?"; },
    prazo: function () { var l = needsList(true); return l ? "Pra quando tu precisa " + l + "?" : "Pra quando tu precisa disso?"; }
  };
  function personalize(s) {
    var f = TITLES[s.getAttribute("data-step")];
    if (!f) return;
    var qt = s.querySelector(".qt");
    var target = qt.querySelector("label") || qt;
    /* nome no meio da frase fica no HTML, via [data-nome], pra não apagar a tag opcional */
    if (target.querySelector("[data-nome], .opt")) return;
    target.textContent = f(firstName(), negName());
  }

  /* ---------- navegação ---------- */
  function setProgress(i) {
    var total = questions.length;
    var q = questions.indexOf(i === CARREGANDO ? INSTAGRAM : i);
    var p = steps[i].hasAttribute("data-end") ? 100 : q < 0 ? 0 : Math.round(((q + 1) / (total + 1)) * 100);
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

  function isLast(i) {
    return i === PACOTES;
  }
  /* o "Enviar aplicação" só libera depois da caixa de ciência marcada */
  function syncLock() {
    var btn = steps[PACOTES].querySelector("[data-next]");
    if (!btn || sending) return;
    var off = !$("ciente").checked;
    btn.disabled = off;
    btn.classList.toggle("lock", off);
    btn.setAttribute("aria-disabled", off ? "true" : "false");
  }
  function syncNextLabel() {
    var s = steps[cur];
    var lbl = s && s.querySelector(".lbl-next");
    if (!lbl) return;
    if (isLast(cur)) lbl.textContent = "Enviar aplicação";
    else if (s.getAttribute("data-step") === "instagram" && !val("instagram")) lbl.textContent = "Pular";
    else lbl.textContent = "Continuar";
  }

  function focusStep(s) {
    var field = s.querySelector(".in");
    if (finePointer && field && !s.querySelector(".choices") && !field.closest("[hidden]")) field.focus({ preventScroll: true });
    else s.focus({ preventScroll: true });
  }

  function show(i, quiet) {
    if (i === cur || i < 0 || i >= steps.length) return;
    clearTimeout(autoTimer);
    while (loadTimers.length) clearTimeout(loadTimers.pop());
    if (i === PACOTES) montarPacotes();
    if (!quiet) lastNav = Date.now();
    form.classList.toggle("voltar", i < cur);
    form.classList.toggle("tall", steps[i].getAttribute("data-step") === "pacotes");
    if (cur >= 0) steps[cur].hidden = true;
    personalize(steps[i]);
    steps[i].hidden = false;
    cur = i;
    aviso.hidden = true;
    setProgress(i);
    syncNextLabel();
    back.disabled = i === 0 || done;
    $("bar").classList.toggle("off", i === 0);
    window.scrollTo(0, 0);
    if (!quiet) focusStep(steps[i]);
    if (i === CARREGANDO) carregar();
    if (i === PACOTES) {
      syncLock();
      centraRecomendado();
    }
    if (i === PACOTES && !pacoteVisto && !done) {
      pacoteVisto = true;
      var pid = uuid();
      px("trackCustom", "FormStep", { etapa: questions.indexOf(PACOTES) + 1, pergunta: "pacote_visto", progresso: 100, rota: rota() }, pid);
      sendRow(questions.indexOf(PACOTES) + 1, "pacote_visto", "", false, pid);
    }
    save();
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
      try { history.pushState({ s: cur }, ""); } catch (err) {}
      return;
    }
    var i = e.state && typeof e.state.s === "number" ? e.state.s : 0;
    show(Math.min(i, PACOTES));
  });

  back.addEventListener("click", function () {
    if (cur > 0 && !done) history.back();
  });

  function next() {
    if (done || sending || cur === CARREGANDO) return;
    var s = steps[cur];
    clearErrors(s);
    var v = V[s.getAttribute("data-step")];
    var err = v ? v() : null;
    if (err) {
      showError(err[0], err[1]);
      return;
    }
    if (!isLast(cur)) sendEtapa(cur, false);
    if (steps[cur].getAttribute("data-step") === "whatsapp") matchPhone();
    if (isLast(cur)) {
      submit();
      return;
    }
    if (cur === 0) sendRow(0, "inicio", "", false);
    /* pacotes já carregados com as mesmas respostas: pula o loading */
    if (cur + 1 === CARREGANDO && carregadoCom === chavePacotes()) { go(PACOTES); return; }
    go(cur + 1);
  }

  form.addEventListener("click", function (e) {
    if (e.target.closest("[data-next]")) {
      e.preventDefault();
      /* toque duplo ou toque que "atravessa" pra tela nova: ignora (teclado não tem esse problema) */
      if (e.detail > 0 && Date.now() - lastNav < 400) return;
      next();
    }
  });
  form.addEventListener("submit", function (e) {
    e.preventDefault();
  });

  /* ---------- erros ---------- */
  function clearErrors(scope) {
    [].forEach.call(scope.querySelectorAll(".err"), function (el) { el.remove(); });
    [].forEach.call(scope.querySelectorAll("[aria-invalid]"), function (el) { el.removeAttribute("aria-invalid"); });
  }
  function shake(el) {
    if (reduce) return;
    el.classList.remove("shake");
    void el.offsetWidth;
    el.classList.add("shake");
  }
  function showError(anchorId, message) {
    var anchor = $(anchorId);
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
      host = anchor;
    }
    host.insertAdjacentElement("afterend", note);
    shake(host);
    status.textContent = message;
    if (note.getBoundingClientRect().bottom > window.innerHeight) {
      note.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
    }
  }
  function dropErrAfter(el) {
    var nx = el && el.nextElementSibling;
    if (nx && nx.classList.contains("err")) nx.remove();
  }

  form.addEventListener("input", function (e) {
    var t = e.target;
    if (t.getAttribute("aria-invalid")) {
      t.removeAttribute("aria-invalid");
      dropErrAfter(t.closest(".field"));
    }
    if (t.id === "nome") syncNome();
    if (t.id === "whatsapp") maskPhone(t, e.inputType);
    if (t.id === "instagram" && /[@\s]|instagram\.com/i.test(t.value)) t.value = t.value.replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/[@\s]/g, "").split(/[/?#]/)[0];
    if (t.id === "instagram" && /[^A-Za-z0-9._]/.test(t.value)) t.value = t.value.replace(/[^A-Za-z0-9._]/g, "").slice(0, 30);
    if (t.id === "instagram") syncNextLabel();
    save();
  });


  var prevPhone = "";
  function maskPhone(el, how) {
    var digits = el.value.replace(/\D/g, "");
    /* digitou o 55 por cima do +55 que já estava: não vira DDD 55 (um DDD 55 de verdade dá no máximo 13 dígitos) */
    if (/^5555/.test(digits) && digits.length > 13) digits = digits.slice(2);
    digits = digits.slice(0, 15);
    if (digits && el.value.trim().charAt(0) !== "+" && !(digits.slice(0, 2) === "55" && digits.length >= 12)) digits = ("55" + digits).slice(0, 15);
    if (how === "deleteContentBackward" && digits === prevPhone.replace(/\D/g, "") && el.value.length < prevPhone.length) digits = digits.slice(0, -1);
    var v;
    if (!digits) v = "";
    else if (digits.slice(0, 2) === "55") {
      var r = digits.slice(2, 13), dd = r.slice(0, 2), n = r.slice(2);
      v = "+55";
      if (dd) v += " (" + dd + (dd.length === 2 ? ")" : "");
      if (n) {
        var cut = n.length > 8 ? 5 : 4;
        v += " " + (n.length > cut ? n.slice(0, cut) + "-" + n.slice(cut) : n);
      }
    } else v = "+" + digits;
    if (el.value !== v) el.value = v;
    prevPhone = v;
  }
  /* ---------- personalização ---------- */
  var nomeSlots = d.querySelectorAll("[data-nome]");
  function syncNome() {
    var first = (val("nome").split(/\s+/)[0] || "").slice(0, 30);
    for (var i = 0; i < nomeSlots.length; i++) nomeSlots[i].textContent = first ? ", " + first : "";
  }

  /* ---------- opções ---------- */
  var blocoOutro = $("bloco-outro");
  var blocoNecOutro = $("bloco-nec-outro");

  function syncExtras() {
    blocoOutro.hidden = checked("chegou") !== "Outro";
    blocoNecOutro.hidden = checkedAll("necessidades").indexOf("outro") < 0;
  }
  function markSelected(input) {
    var fs = input.closest(".choices");
    [].forEach.call(fs.querySelectorAll(".choice"), function (c) {
      c.classList.toggle("sel", c.querySelector("input").checked);
    });
    dropErrAfter(fs);
    syncExtras();
    if (input.name === "necessidades") {
      syncNextLabel();
      setProgress(cur);
    }
  }

  form.addEventListener("change", function (e) {
    var t = e.target;
    if (t.type === "radio" || (t.type === "checkbox" && t.closest(".choices"))) markSelected(t);
    if (t.id === "ciente") {
      $("check-ciente").classList.toggle("on", t.checked);
      if (t.checked) dropErrAfter($("check-ciente"));
      syncLock();
    }
    save();
  });

  /* toque, clique, espaço ou atalho de letra: escolhe e avança. Setas só escolhem. */
  form.addEventListener("click", function (e) {
    var t = e.target;
    if (t.type !== "radio" && !(t.type === "checkbox" && t.closest(".choices"))) return;
    if (e.detail > 0 && Date.now() - lastNav < 400) {
      e.preventDefault();
      return;
    }
    markSelected(t);
    var label = t.closest(".choice");
    if (!reduce) {
      label.classList.remove("pick");
      void label.offsetWidth;
      label.classList.add("pick");
    }
    clearTimeout(autoTimer);
    if (t.type === "checkbox") {
      if (t.value === "outro" && t.checked) setTimeout(function () { $("necessidade_outro").focus({ preventScroll: true }); }, 30);
      return;
    }
    if (Date.now() - intent > 1200 || isLast(cur)) return;
    if (t.name === "chegou" && t.value === "Outro") {
      setTimeout(function () { $("chegou_outro").focus({ preventScroll: true }); }, 30);
      return;
    }
    autoTimer = setTimeout(next, reduce ? 120 : 480);
  });

  /* ---------- teclado ---------- */
  d.addEventListener("keydown", function (e) {
    touch();
    if (done || e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
    var t = e.target;
    var s = steps[cur];
    var typing = t.matches && t.matches("input.in, textarea");

    if (e.key === "Enter") {
      if (t.matches && t.matches("button, a")) return;
      if (t.tagName === "TEXTAREA" && (e.shiftKey || !finePointer)) return;
      e.preventDefault();
      if (typing) {
        var fields = [].filter.call(s.querySelectorAll(".in"), function (f) { return !f.closest("[hidden]"); });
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
    if (!typing && /^[a-fA-F]$/.test(e.key)) {
      var c = s.querySelectorAll(".choice")[e.key.toUpperCase().charCodeAt(0) - 65];
      if (c) {
        intent = Date.now();
        e.preventDefault();
        c.querySelector("input").click();
      }
    }
  });

  /* ---------- ripple ---------- */
  d.addEventListener("pointerdown", function (e) {
    intent = Date.now();
    touch();
    if (reduce) return;
    var el = e.target.closest(".btn, .choice, .tab, .back, .check");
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
  var cards = [];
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
        var dd = Math.abs(cards[k].offsetLeft + cards[k].offsetWidth / 2 - mid);
        if (dd < dist) { dist = dd; best = k; }
      }
      setTab(best);
    });
  }, { passive: true });

  /* ---------- carregamento (3s) entre o Instagram e os pacotes ---------- */
  var carregadoCom = null;
  function chavePacotes() { return faixa() + "|" + negName(); }
  function carregar() {
    var t = $("load-t");
    var f = $("load-fill");
    var g = negName();
    t.classList.remove("out");
    t.textContent = "Analisando o momento da " + (g || "sua marca") + "...";
    f.style.transition = "none";
    f.style.transform = "scaleX(0)";
    void f.offsetWidth;
    var pc = $("load-pct"), t0 = Date.now();
    pc.textContent = "0%";
    (function tick() {
      if (cur !== CARREGANDO) return;
      var k = Math.min(1, (Date.now() - t0) / LOAD_MS);
      var e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      pc.textContent = Math.round(e * 100) + "%";
      f.style.transform = "scaleX(" + e + ")";
      if (k < 1) requestAnimationFrame(tick);
    })();
    loadTimers.push(setTimeout(function () {
      if (cur !== CARREGANDO) return;
      t.classList.add("out");
      loadTimers.push(setTimeout(function () {
        t.textContent = "Separando as melhores opções...";
        t.classList.remove("out");
      }, reduce ? 0 : 250));
    }, LOAD_MS / 2));
    /* replaceState: voltar dos pacotes cai direto no Instagram, nunca no carregamento */
    loadTimers.push(setTimeout(function () {
      if (cur === CARREGANDO && !done) { carregadoCom = chavePacotes(); go(PACOTES, true); }
    }, LOAD_MS));
  }

  /* ---------- pacotes por faixa de investimento ---------- */
  /* t: nome curto da aba no celular; dias: prazo no canto do card (vazio quando não tem) */
  function pk(nome, t, preco, parc, cor, dias, itens) { return { n: nome, t: t, p: preco, x: parc, c: cor, dias: dias, li: itens }; }
  var LARANJA = pk("Laranja", "Laranja", "2.200", "220", "laranja", "7 dias de produção", [
    "diagnóstico estratégico profundo", "logotipo + variações", "tipografia", "paleta de cores"]);
  var LIMAO = pk("Limão", "Limão", "3.400", "340", "limao", "15 dias de produção", [
    "tudo do Laranja", "aplicação em materiais impressos", "apresentação da marca em situações reais", "manual da marca completo"]);
  var LIMA = pk("Lima", "Lima", "4.500", "450", "lima", "25 dias de produção", [
    "tudo do Limão", "animação da logo", "vídeo de apresentação da marca", "documento de arquétipo", "site completo + implementação"]);
  /* Lima como primeiro card: a pessoa não viu Laranja nem Limão, então lista tudo */
  var LIMA_CHEIO = pk("Lima", "Lima", "4.500", "450", "lima", "25 dias de produção", [
    "diagnóstico estratégico profundo", "logotipo + variações", "tipografia e paleta de cores",
    "aplicação em materiais impressos e situações reais", "manual da marca completo",
    "animação da logo e vídeo de apresentação da marca", "documento de arquétipo", "site completo + implementação"]);
  var PRATA = pk("Prata", "Prata", "6.800", "680", "prata", "30 dias de produção", [
    "tudo do Lima", "apresentação de vendas editável", "guia de tom de voz e posicionamento verbal",
    "kit completo de redes sociais e presença digital (templates de feed, carrossel, stories, destaques, capas, foto de perfil e assinatura de e-mail)"]);
  var BLACK = pk("Black", "Black", "9.500", "950", "black", "40 dias de produção + 30 dias", [
    "tudo do Prata", "design system pra equipe", "direção criativa de lançamento por 30 dias", "workshop de entrega ao vivo com a equipe + gravação da reunião"]);
  /* r: posição do card recomendado */
  var FAIXAS = {
    1: { r: 1, l: [
      pk("Apresentação de vendas", "Apresentação", "400", "40", "simples", "", ["deck comercial no padrão da marca, pensada pra fechar clientes com mais autoridade"]),
      pk("Landing page", "Landing page", "700", "70", "simples", "", ["página única no padrão da marca, pensada pra converter cliques em conversas no WhatsApp"]),
      LARANJA] },
    2: { r: 1, l: [
      pk("Site completo", "Site", "1.200", "120", "simples", "", ["site institucional completo", "publicado no ar", "visual alinhado à marca"]),
      LARANJA, LIMAO] },
    3: { r: 1, l: [LARANJA, LIMAO, LIMA] },
    4: { r: 1, l: [LIMA_CHEIO, PRATA, BLACK] },
    5: { r: 2, l: [LIMA_CHEIO, PRATA, BLACK] }
  };
  /* faixas antigas (rascunho salvo) caem na faixa nova mais próxima */
  var FAIXA_DE = {
    "até R$ 1.000": 1, "R$ 1.000 a 2.200": 2,
    "R$ 2.200 a 4.500": 3, "ainda não sei": 3, "R$ 2.200 a 4.000": 3, "R$ 2.200 a 3.500": 3,
    "R$ 4.500 a 8.000": 4, "R$ 4.000 a 8.000": 4, "R$ 3.500 a 5.000": 4, "acima de R$ 5.000": 4,
    "acima de R$ 8.000": 5
  };
  function faixa() { return FAIXA_DE[checked("investimento_faixa")] || 3; }
  var montada = 0;
  function montarPacotes() {
    var fx = faixa();
    var g = negName();
    $("pk-titulo").textContent = g ? "Separei esses caminhos pra " + g : "Separei esses caminhos pra ti";
    $("pk-sub").textContent = "Escolhidos a partir das tuas respostas. Os entregáveis podem ser ajustados na conversa.";
    if (montada === fx) return;
    montada = fx;
    var f = FAIXAS[fx];
    while (rail.firstChild) rail.removeChild(rail.firstChild);
    f.l.forEach(function (x, k) {
      var rec = k === f.r;
      var a = d.createElement("article");
      a.className = "pk " + x.c + (rec && x.c !== "simples" ? " rec" : "");
      var top = d.createElement("div");
      top.className = "pk-top";
      var nm = d.createElement("h3");
      nm.className = "pk-name";
      nm.textContent = x.n;
      var lado = d.createElement("span");
      lado.className = "days";
      lado.textContent = x.dias;
      top.appendChild(nm);
      top.appendChild(lado);
      a.appendChild(top);
      if (rec) {
        var bd = d.createElement("span");
        bd.className = "badge";
        bd.textContent = "Recomendado";
        a.appendChild(bd);
      }
      var pr = d.createElement("p");
      pr.className = "price";
      pr.innerHTML = "R$&nbsp;" + x.p;
      var pc = d.createElement("p");
      pc.className = "parc";
      pc.innerHTML = "à vista ou até 12x de R$&nbsp;" + x.x + " no cartão";
      a.appendChild(pr);
      a.appendChild(pc);
      var ul = d.createElement("ul");
      x.li.forEach(function (t) { var li = d.createElement("li"); li.textContent = t; ul.appendChild(li); });
      a.appendChild(ul);
      rail.appendChild(a);
      tabs[k].className = "tab " + x.c + (k === f.r ? " on" : "");
      tabs[k].textContent = x.t;
    });
    cards = rail.querySelectorAll(".pk");
  }
  function centraRecomendado() {
    var k = FAIXAS[faixa()].r;
    var c = cards[k];
    setTab(k);
    if (!c || rail.scrollWidth <= rail.clientWidth + 4) return;
    rail.scrollLeft = c.offsetLeft - (rail.clientWidth - c.offsetWidth) / 2;
  }

  /* ---------- validação ---------- */
  function semInstagram(value) {
    return /^(ainda )?n[ãa]o (tem|tenho)$|^sem instagram$|^-$/.test(value.trim().toLowerCase());
  }
  function validHandle(raw) {
    var v = raw.trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").split(/[/?#]/)[0].replace(/^@+/, "");
    return /^[A-Za-z0-9._]{1,30}$/.test(v) ? "@" + v : null;
  }
  function phoneValue(raw) {
    var t = raw.trim();
    var digits = t.replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 15) return null;
    if (digits.slice(0, 2) === "55" && t.charAt(0) === "+" && (digits.length < 12 || digits.length > 13)) return null;
    return t.length <= 40 ? t : digits;
  }

  var V = {
    nome: function () {
      var v = val("nome");
      if (v.length < 2 || v.length > 120) return ["nome", "Me diz como tu prefere ser chamado."];
    },
    whatsapp: function () {
      if (!phoneValue(val("whatsapp"))) return ["whatsapp", "Confere o número. Precisa do DDD."];
    },
    instagram: function () {
      var v = val("instagram");
      if (v && !semInstagram(v) && !validHandle(v)) return ["instagram", "Escreve só o @, ou deixa em branco."];
    },
    negocio: function () {
      var n = val("negocio");
      var v = val("vende");
      if (n.length < 2 || n.length > 200) return ["negocio", "Qual o nome do negócio?"];
      if (v.length < 3 || v.length > 700) return ["vende", "Conta em poucas palavras o que ele vende."];
    },
    cidade: function () {
      var v = val("cidade");
      if (v.length < 2 || v.length > 80) return ["cidade", "Me diz a cidade e o estado."];
    },
    momento: function () {
      if (!checked("momento")) return ["field-momento", "Escolhe a opção mais próxima do teu momento."];
    },
    necessidades: function () {
      var nec = checkedAll("necessidades");
      if (!nec.length) return ["field-necessidades", "Marca pelo menos uma opção."];
      var o = val("necessidade_outro");
      if (nec.indexOf("outro") > -1 && (o.length < 2 || o.length > 200)) return ["necessidade_outro", "Me conta o que seria."];
    },
    faturamento: function () {
      if (!checked("faturamento_faixa")) return ["field-faturamento", "Escolhe uma faixa. Pode ser aproximada."];
    },
    investimento: function () {
      if (!checked("investimento_faixa")) return ["field-investimento", "Escolhe uma faixa, ou marca que ainda não sabe."];
    },
    prazo: function () {
      if (!checked("prazo")) return ["field-prazo", "Escolhe o prazo mais próximo."];
    },
    chegou: function () {
      var c = checked("chegou");
      if (!c) return ["field-chegou", "Me diz como tu chegou aqui."];
      var o = val("chegou_outro");
      if (c === "Outro" && (o.length < 2 || o.length > 80)) return ["chegou_outro", "Conta onde foi."];
    },
    pacotes: function () {
      if (!$("ciente").checked) return ["check-ciente", "Marca a caixa pra confirmar que viu os valores."];
    }
  };

  /* ---------- envio ---------- */
  function clipOrNull(value, max) {
    var v = (value || "").trim();
    return !v || v.length > max ? null : v;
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
    return { utm_source: utm("utm_source"), utm_medium: utm("utm_medium"), utm_campaign: utm("utm_campaign"), utm_content: content };
  }

  function firstInvalid() {
    for (var i = 1; i <= PACOTES; i++) {
      var v = V[steps[i].getAttribute("data-step")];
      var err = v && v();
      if (err) return { step: i, err: err };
    }
    return null;
  }

  function buildPayload(r) {
    var chegou = checked("chegou");
    var oQueVende = [
      val("vende"),
      "",
      "Cidade: " + val("cidade"),
      "Chegou por: " + (chegou === "Outro" ? "Outro: " + val("chegou_outro") : chegou)
    ].join("\n");
    var igRaw = val("instagram");
    var ig = igRaw && !semInstagram(igRaw) ? validHandle(igRaw) : null;
    var nec = checkedAll("necessidades");
    var payload = {
      nome: val("nome"),
      negocio: val("negocio"),
      o_que_vende: oQueVende.slice(0, 2000),
      site_ou_instagram_do_negocio: ig || "não informado",
      momento: checked("momento"),
      prazo: checked("prazo"),
      pacote_interesse: "Ainda não sei, quero uma indicação",
      pagamento_preferido: "Ainda vou ver",
      contato_preferido: "WhatsApp",
      ciente_valores: true,
      whatsapp: phoneValue(val("whatsapp")),
      faturamento_faixa: checked("faturamento_faixa"),
      investimento_faixa: checked("investimento_faixa"),
      necessidades: nec.join(", "),
      rota: r
    };
    if (nec.indexOf("outro") > -1) payload.necessidade_outro = val("necessidade_outro");
    if (ig) payload.instagram = ig;
    var ua = (navigator.userAgent || "").slice(0, 500);
    if (ua) payload.user_agent = ua;
    var utm = tracking();
    for (var k in utm) if (utm[k]) payload[k] = utm[k];
    return payload;
  }
  function leadExtras() {
    var x = extras();
    x.event_id = leadIds.lead;
    x.event_id_qualificado = leadIds.qual;
    x.sessao_id = sessao;
    return x;
  }

  function submit() {
    if (sending) return;
    var bad = firstInvalid();
    if (bad) {
      go(bad.step);
      showError(bad.err[0], bad.err[1]);
      return;
    }
    var r = rota();
    var button = steps[cur].querySelector("[data-next]");
    sending = true;
    button.disabled = true;
    button.classList.remove("lock");
    back.disabled = true;
    button.innerHTML = 'Enviando <span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>';
    status.textContent = "Enviando a aplicação.";

    if (!leadIds) leadIds = { lead: uuid(), qual: null };
    leadIds.qual = qualificado(r) ? leadIds.qual || uuid() : null;
    var nEtapa = questions.indexOf(cur) + 1;
    sendRow(nEtapa, "envio_tentado", r, false);
    post(ENDPOINT, buildPayload(r), leadExtras(), false)
      .then(function (response) {
        if (response.status !== 201) {
          sendRow(nEtapa, "envio_erro", "HTTP " + response.status, false);
          fail(false);
          return;
        }
        success(r);
      })
      .catch(function () {
        sendRow(nEtapa, "envio_erro", "sem conexão", false);
        fail(true);
      });

    function fail(offline) {
      sending = false;
      button.disabled = false;
      back.disabled = false;
      syncLock();
      button.innerHTML = '<span class="lbl-next">Tentar de novo</span> ' + ARROW;
      aviso.hidden = false;
      aviso.textContent = offline
        ? "Sem conexão agora. Quando a internet voltar, tenta de novo."
        : "Não consegui enviar agora. Tenta de novo em instantes.";
      steps[cur].appendChild(aviso);
      status.textContent = aviso.textContent;
      shake(button);
    }
  }

  function success(r) {
    sendEtapa(cur, true);
    if (!leadSent) {
      leadSent = true;
      matchPhone();
      var inv = checked("investimento_faixa");
      px("track", "Lead", {
        rota: r, faixa_investimento: inv, faixa_faturamento: checked("faturamento_faixa"),
        content_name: "Aplicação identidade", value: VALOR[inv] || 0, currency: "BRL"
      }, leadIds.lead);
      if (!TESTE && typeof window.gtag === "function") {
        try { window.gtag("event", "conversion", { send_to: "AW-17746659207/QEJKCK6Y3cQdEIePoo5C", value: 0.0, currency: "BRL" }); } catch (e) {}
      }
      if (leadIds.qual) px("trackCustom", "LeadQualificado", { rota: r, faixa_investimento: inv, value: VALOR[inv] || 0, currency: "BRL" }, leadIds.qual);
      if (r === "identidade") px("trackCustom", "LeadIdentidade", { rota: r }, uuid());
    }
    sendRow(questions.length + 1, "rota", r, true, leadIds.lead);
    var fim = { t: Date.now(), r: r, nome: val("nome").slice(0, 120), neg: val("negocio").slice(0, 200) };
    done = true;
    lsDel(DRAFT);
    try { localStorage.setItem(THANKS, JSON.stringify(fim)); } catch (e) {}
    try { sessionStorage.removeItem("aplicacao-sessao"); sessionStorage.removeItem("aplicacao-visita"); } catch (e) {}
    mostrarFim(fim, false);
    status.textContent = "Aplicação recebida.";
    if (!reduce) confetti();
  }
  function linkWhats(fim, identidade) {
    var msg = identidade
      ? "Oi Pedro, acabei de enviar a aplicação. Sou " + fim.nome + ", da marca " + fim.neg + "."
      : "Oi Pedro, acabei de preencher a aplicação. Sou " + fim.nome + ", do " + fim.neg + ".";
    return "https://wa.me/555499947886?text=" + encodeURIComponent(msg);
  }
  function mostrarFim(fim, quiet) {
    $("whats").href = linkWhats(fim, false);
    $("whats-id").href = linkWhats(fim, true);
    var r = fim.r;
    go(r === "identidade" ? index["fim-identidade"] : r === "servico" ? index["fim-servico"] : index["fim-contato"], true, quiet);
    back.disabled = true;
  }
  /* "Enviar outra aplicação": limpa tudo e recomeça na hora */
  form.addEventListener("click", function (e) {
    if (!e.target.closest("[data-again]")) return;
    lsDel(THANKS);
    lsDel(DRAFT);
    try { ["aplicacao-sessao", "aplicacao-visita", "aplicacao-fstart", STORE].forEach(function (k) { sessionStorage.removeItem(k); }); } catch (err) {}
    location.replace(location.pathname + location.search);
  });

  function confetti() {
    var box = d.createElement("div");
    box.className = "confetti";
    box.setAttribute("aria-hidden", "true");
    var colors = ["var(--p-laranja)", "var(--p-limao)", "var(--p-lima)", "var(--lima)", "#fff"];
    var html = "";
    for (var i = 0; i < 36; i++) {
      var a = Math.random() * Math.PI * 2;
      var rad = 140 + Math.random() * 260;
      html += '<i style="--c:' + colors[i % colors.length] +
        ";--x:" + Math.round(Math.cos(a) * rad) + "px;--y:" + Math.round(Math.sin(a) * rad + 120) +
        "px;--r:" + Math.round(Math.random() * 720 - 360) + "deg;--d:" + Math.round(Math.random() * 120) + 'ms"></i>';
    }
    box.innerHTML = html;
    d.body.appendChild(box);
    setTimeout(function () { box.remove(); }, 1800);
  }


  /* ---------- progresso por etapa (análise de abandono) ---------- */
  var ETAPAS = "https://sqwcsncrlzznxwksrche.supabase.co/rest/v1/aplicacao_etapas";
  var sessao = (function () {
    var id = "";
    try { id = sessionStorage.getItem("aplicacao-sessao") || ""; } catch (e) {}
    /* rascunho reaberto noutra aba: continua a mesma sessão de etapas */
    if (!id) {
      var dr = lsGet(DRAFT, DRAFT_TTL);
      if (dr && typeof dr.sid === "string") id = dr.sid;
    }
    if (!/^[A-Za-z0-9-]{8,64}$/.test(id)) {
      id = window.crypto && crypto.randomUUID ? crypto.randomUUID() : (Date.now().toString(36) + Math.random().toString(36).slice(2, 12));
      try { sessionStorage.setItem("aplicacao-sessao", id); } catch (e) {}
    }
    return id;
  })();
  var KEYS = {
    nome: "nome", whatsapp: "whatsapp", instagram: "instagram", negocio: "negocio", cidade: "cidade",
    momento: "momento", necessidades: "necessidade", faturamento: "faturamento", investimento: "investimento",
    prazo: "prazo", chegou: "chegou", pacotes: "pacote"
  };
  function respostaDe(step) {
    switch (step) {
      case "whatsapp": return phoneValue(val("whatsapp")) || "";
      case "instagram": var ig = val("instagram"); return ig ? validHandle(ig) || ig : "";
      case "negocio": return val("negocio") + " | " + val("vende");
      case "momento": return checked("momento");
      case "necessidades":
        var nec = checkedAll("necessidades").join(", ");
        return nec.indexOf("outro") > -1 ? nec + " (" + val("necessidade_outro") + ")" : nec;
      case "faturamento": return checked("faturamento_faixa");
      case "investimento": return checked("investimento_faixa");
      case "prazo": return checked("prazo");
      case "chegou": var c = checked("chegou"); return c === "Outro" ? "Outro: " + val("chegou_outro") : c;
      case "pacotes": return $("ciente").checked ? "ciente dos valores" : "";
      default: return val(step);
    }
  }
  function sendRow(etapa, chave, resposta, concluido, eventId) {
    var utm = tracking();
    var row = {
      sessao_id: sessao, etapa: etapa, etapa_chave: chave, resposta: (resposta || "").slice(0, 1000),
      total_etapas: questions.length,
      concluido: !!concluido, user_agent: (navigator.userAgent || "").slice(0, 500)
    };
    for (var k in utm) row[k] = utm[k];
    var x = extras();
    x.event_id = eventId || null;
    try { post(ETAPAS, row, x, true).catch(function () {}); } catch (e) {}
  }
  var sentAnswer = {};
  function sendEtapa(i, concluido) {
    var step = steps[i].getAttribute("data-step");
    if (!KEYS[step]) return;
    var resposta = respostaDe(step).slice(0, 1000);
    if (!concluido && sentAnswer[step] === resposta) return;
    sentAnswer[step] = resposta;
    var n = questions.indexOf(i) + 1;
    var total = questions.length;
    var params = { etapa: n, pergunta: KEYS[step], progresso: Math.min(100, Math.round((n / total) * 100)) };
    if (n >= questions.indexOf(index.investimento) + 1) params.rota = rota();
    var extra = PX_RESP[step] && PX_RESP[step]();
    if (extra) params[extra[0]] = extra[1];
    if (step === "nome" && !flag("aplicacao-fstart")) px("trackCustom", "FormStart", {}, "start-" + sessao);
    var id = uuid();
    px("trackCustom", "FormStep", params, id);
    sendRow(n, KEYS[step], resposta, concluido, id);
  }

  /* ---------- pixel e rastreamento ---------- */
  var PIXEL = "928613629805900";
  var T0 = Date.now();
  var REF = (d.referrer || "").slice(0, 1000);
  var leadIds = null;
  var VALOR = {
    "até R$ 1.000": 0, "R$ 1.000 a 2.200": 1000,
    "R$ 2.200 a 4.500": 2200, "R$ 4.500 a 8.000": 4500, "acima de R$ 8.000": 8000,
    "R$ 2.200 a 4.000": 2200, "R$ 4.000 a 8.000": 4000,
    "ainda não sei": 0,
    "R$ 2.200 a 3.500": 2200, "R$ 3.500 a 5.000": 3500, "acima de R$ 5.000": 5000
  };
  var CURTO = {
    "Estou começando do zero e quero nascer com um visual forte": "do zero",
    "Já atuo, mas a marca de hoje não passa o valor do que eu faço": "marca não passa valor",
    "Já sou consolidado e quero subir o nível": "consolidado",
    "Estou mudando de nicho ou de formato": "mudando de nicho",
    "Preciso ainda em dezembro": "dezembro",
    "Quero começar em janeiro": "janeiro",
    "Tenho uns 30 a 60 dias": "30 a 60 dias",
    "Ainda não tenho prazo, quero entender o processo": "sem prazo"
  };
  function curto(v) {
    if (CURTO[v]) return CURTO[v];
    var prefixes = ["Preciso ainda em ", "Quero começar em ", "Quero começar agora em "];
    for (var i = 0; i < prefixes.length; i++) {
      if (v && v.indexOf(prefixes[i]) === 0) {
        var mes = v.slice(prefixes[i].length);
        if (MESES.indexOf(mes) > -1) return prefixes[i] === "Quero começar agora em " ? "agora em " + mes : mes;
      }
    }
    return v;
  }
  /* só respostas de múltipla escolha que não identificam a pessoa (nunca texto livre) */
  var PX_RESP = {
    momento: function () { return ["momento", curto(checked("momento"))]; },
    necessidades: function () { return ["necessidades", checkedAll("necessidades").join(", ")]; },
    faturamento: function () { return ["faixa_faturamento", checked("faturamento_faixa")]; },
    investimento: function () { return ["faixa_investimento", checked("investimento_faixa")]; },
    prazo: function () { return ["prazo", curto(checked("prazo"))]; },
    chegou: function () { return ["origem", checked("chegou")]; }
  };
  function qualificado(r) { return r === "identidade" && (VALOR[checked("investimento_faixa")] || 0) >= 2000; }
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var b = new Uint8Array(16);
    try { crypto.getRandomValues(b); } catch (e) { for (var i = 0; i < 16; i++) b[i] = Math.random() * 256; }
    b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    var h = [].map.call(b, function (x) { return (x + 256).toString(16).slice(1); }).join("");
    return h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20);
  }
  function flag(key) {
    try {
      if (sessionStorage.getItem(key)) return true;
      sessionStorage.setItem(key, "1");
    } catch (e) {}
    return false;
  }
  function px(kind, name, params, id) {
    try { if (typeof window.fbq === "function") window.fbq(kind, name, params || {}, { eventID: id }); } catch (e) {}
  }
  var lastPh = "";
  function matchPhone() {
    var p = phoneValue(val("whatsapp"));
    var digits = p ? p.replace(/\D/g, "") : "";
    if (digits && digits.length <= 11) digits = "55" + digits;
    if (!digits || digits === lastPh) return;
    lastPh = digits;
    try { if (typeof window.fbq === "function") window.fbq("init", PIXEL, { ph: digits }); } catch (e) {}
  }
  function cookie(name) {
    var m = d.cookie.match(new RegExp("(?:^|; )" + name + "=([^;]*)"));
    try { return m ? decodeURIComponent(m[1]) : null; } catch (e) { return null; }
  }
  function device() {
    var ua = navigator.userAgent || "";
    if (/iPad|Tablet/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) return "tablet";
    if (/Mobi|iPhone|iPod|Android/i.test(ua)) return "mobile";
    return "desktop";
  }
  function horaLocal() {
    var t = new Date(), o = -t.getTimezoneOffset();
    var p = function (n) { return (n < 10 ? "0" : "") + n; };
    return t.getFullYear() + "-" + p(t.getMonth() + 1) + "-" + p(t.getDate()) + " " + p(t.getHours()) + ":" + p(t.getMinutes()) + ":" + p(t.getSeconds()) +
      " " + (o >= 0 ? "+" : "-") + p(Math.floor(Math.abs(o) / 60)) + ":" + p(Math.abs(o) % 60);
  }
  function extras() {
    var q = new URLSearchParams(window.location.search);
    var fbclid = clipOrNull(q.get("fbclid"), 500);
    return {
      utm_term: clipOrNull(q.get("utm_term"), 200),
      fbclid: fbclid,
      gclid: clipOrNull(q.get("gclid"), 500),
      fbc: clipOrNull(cookie("_fbc"), 600) || (fbclid ? "fb.1." + T0 + "." + fbclid : null),
      fbp: clipOrNull(cookie("_fbp"), 200),
      referrer: REF || null,
      device: device(),
      hora_local: horaLocal()
    };
  }
  /* manda com os campos extras; se o banco ainda não tiver essas colunas (400), reenvia só o formato antigo */
  var semExtras = {};
  function post(url, base, extra, keepalive) {
    var body = base;
    if (!semExtras[url]) {
      body = {};
      for (var k in base) body[k] = base[k];
      for (var j in extra) if (extra[j] != null) body[j] = extra[j];
    }
    var send = function (b) {
      if (SECO) {
        var tab = url.split("/").pop();
        window.__dbLog.push({ tabela: tab, linha: b });
        /* window.__secoFalha = 500 simula erro no envio final (só no modo seco) */
        return Promise.resolve({ status: tab === "aplicacoes_identidade" && window.__secoFalha ? window.__secoFalha : 201 });
      }
      return fetch(url, {
        method: "POST", keepalive: !!keepalive,
        headers: { apikey: ANON, Authorization: "Bearer " + ANON, "Content-Type": "application/json", Prefer: "return=minimal" },
        body: JSON.stringify(b)
      });
    };
    return send(body).then(function (res) {
      if (res.status === 400 && body !== base) {
        semExtras[url] = true;
        return send(base);
      }
      return res;
    });
  }
  var whatsSent = false;
  function whatsClick(r) {
    if (whatsSent) return;
    whatsSent = true;
    var id = uuid();
    px("track", "Contact", { rota: r }, id);
    if (!TESTE && typeof window.gtag === "function") {
      try { window.gtag("event", "conversion", { send_to: "AW-17746659207", event_category: "whatsapp", value: 0.0, currency: "BRL" }); } catch (e) {}
    }
    sendRow(questions.length + 2, "whatsapp_clicado", r, true, id);
  }
  $("whats").addEventListener("click", function () { whatsClick("servico"); });
  $("whats-id").addEventListener("click", function () { whatsClick("identidade"); });
  var agenda = $("agenda");
  var agendaSent = false;
  agenda.addEventListener("click", function () {
    if (agendaSent) return;
    agendaSent = true;
    var id = uuid();
    px("trackCustom", "AgendaClick", { rota: "identidade" }, id);
    sendRow(questions.length + 2, "agenda", "clicou na agenda", true, id);
  });


  /* ---------- teclado do celular: a tela acompanha a área visível ---------- */
  var vv = window.visualViewport;
  var root = d.documentElement;
  var kbTick = false;
  var fullH = 0;
  function fitViewport() {
    kbTick = false;
    var h = vv ? vv.height : window.innerHeight;
    root.style.setProperty("--vvh", Math.round(h) + "px");
    var el = d.activeElement;
    var typing = el && el.matches && el.matches("input.in, textarea");
    if (!typing || h > fullH) fullH = Math.max(h, typing ? fullH : h);
    var open = typing && !finePointer && fullH - h > 150;
    root.classList.toggle("kb", !!open);
    if (open) {
      window.scrollTo(0, 0);
      var r = el.closest(".field").getBoundingClientRect();
      if (r.bottom > h - 8 || r.top < 64) el.scrollIntoView({ block: "center" });
    }
  }
  function queueFit() {
    if (kbTick) return;
    kbTick = true;
    requestAnimationFrame(fitViewport);
  }
  if (vv) vv.addEventListener("resize", queueFit);
  window.addEventListener("resize", queueFit);
  d.addEventListener("focusin", function () { setTimeout(queueFit, 60); setTimeout(queueFit, 350); });
  d.addEventListener("focusout", function () { setTimeout(queueFit, 60); });
  fitViewport();

  /* ---------- início ---------- */
  var obrigado = lsGet(THANKS, THANKS_TTL);
  if (obrigado) {
    /* recarregou logo depois de enviar: continua no obrigado, com agenda e WhatsApp */
    done = true;
    lsDel(DRAFT);
    $("nome").value = typeof obrigado.nome === "string" ? obrigado.nome : "";
    obrigado.nome = $("nome").value;
    obrigado.neg = typeof obrigado.neg === "string" ? obrigado.neg : "";
    syncNome();
    steps[0].hidden = true;
    mostrarFim(obrigado, true);
  } else {
    try {
      if (!sessionStorage.getItem("aplicacao-visita")) {
        sessionStorage.setItem("aplicacao-visita", "1");
        sendRow(0, "visita", "", false);
      }
    } catch (e) { sendRow(0, "visita", "", false); }
    var startAt = restore();
    if (!val("whatsapp")) $("whatsapp").value = "+55 ";
    syncExtras();
    syncNome();
    [].forEach.call(form.querySelectorAll(".choices input:checked"), function (i) { i.closest(".choice").classList.add("sel"); });
    if ($("ciente").checked) $("check-ciente").classList.add("on");
    if (startAt > 1) {
      for (var gi = 1; gi < startAt; gi++) {
        var gv = V[steps[gi].getAttribute("data-step")];
        if (gv && gv()) { startAt = gi; break; }
      }
    }
    if (startAt > 0) steps[0].hidden = true;
    go(startAt, true, true);
  }

  /* depois do carregamento: pixel da Meta (só PageView) sem atrasar o primeiro desenho */
  function afterLoad() {
    var run = function () { if (window.__fbload) window.__fbload(); };
    if ("requestIdleCallback" in window) requestIdleCallback(run, { timeout: 1500 });
    else setTimeout(run, 300);
  }
  if (d.readyState === "complete") afterLoad();
  else window.addEventListener("load", afterLoad);
})();
